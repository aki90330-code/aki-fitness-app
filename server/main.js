// 在一般主機上執行：接收 HTTP 要求，轉給 index.js。前面要有負責 HTTPS 的反向代理。
import { createServer } from 'node:http';
import { createApp } from './index.js';
import { Store } from './store.js';

const need = (name) => process.env[name] || (() => { throw new Error(`缺少設定 ${name}`); })();
const PUBLIC_URL = new URL(need('PUBLIC_URL')).origin;
const MAX_BODY = 5_000_000;
const HOUR = 3_600_000;
const HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'x-client-address']);

process.umask(0o077);
const store = new Store({ dir: need('DATA_DIR'), backups: need('BACKUP_DIR'), invite: need('INVITE_CODE') });
const app = createApp({
  store, OAUTH_KV: store.kv, PUBLIC_URL, INVITE_CODE: need('INVITE_CODE'),
  APP_ORIGIN: need('APP_ORIGIN'), AI_HOSTS: process.env.AI_HOSTS ?? 'claude.ai,claude.com,chatgpt.com',
});

/** 反向代理會把來源加在最後一個 */
const addressOf = (req) => String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() || req.socket.remoteAddress || 'unknown';

// 任何人都能登記新的 AI 程式，限制數量，免得被塞滿
const registered = new Map();
function tooMany(address) {
  const count = (registered.get(address) ?? 0) + 1;
  registered.set(address, count);
  return count > 20 || registered.size > 500;
}

async function readBody(req) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > MAX_BODY) return null;
    parts.push(part);
  }
  return Buffer.concat(parts);
}

async function handle(req, res) {
  if (!req.url.startsWith('/')) return res.writeHead(400).end();
  const url = new URL(PUBLIC_URL + req.url); // 網址用設定的，不相信要求裡寫的主機名稱
  const address = addressOf(req);
  if (url.pathname === '/oauth/register' && req.method === 'POST' && tooMany(address)) return res.writeHead(429).end();
  const body = await readBody(req);
  if (!body) return res.writeHead(413, { Connection: 'close' }).end();
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) if (!HOP.has(name)) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  headers.set('x-client-address', address);
  const response = await app(new Request(url, { method: req.method, headers, ...(!['GET', 'HEAD'].includes(req.method) && { body }) }));
  const out = {};
  for (const [name, value] of response.headers) if (name !== 'set-cookie') out[name] = value;
  const cookies = response.headers.getSetCookie();
  if (cookies.length) out['set-cookie'] = cookies;
  const content = Buffer.from(await response.arrayBuffer());
  return res.writeHead(response.status, out).end(req.method === 'HEAD' ? undefined : content);
}

const server = createServer((req, res) => {
  handle(req, res).catch((err) => {
    if (!req.destroyed) console.error(err);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});
server.requestTimeout = 60_000;
server.listen(Number(process.env.PORT ?? 8120), process.env.HOST ?? '0.0.0.0', () => console.log('雲端已啟動'));

function hourly() {
  registered.clear();
  try { store.kv.clean(); store.backup(); } catch (err) { console.error('備份或清理失敗', err); }
}
hourly();
setInterval(hourly, HOUR);

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(() => { store.close(); process.exit(0); });
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
