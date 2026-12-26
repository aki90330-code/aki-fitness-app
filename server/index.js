// 個人雲端：手機同步 + 讓 AI 用 MCP 讀紀錄。只給一個人用，密碼放在 Cloudflare 的加密設定裡。
import { AuthorizationError, OAuthProvider } from '@cloudflare/workers-oauth-provider';
import { checkChanges } from '../js/sync.js';
import { handleAi } from './ai.js';
import { consentPage, html } from './pages.js';

export { Records } from './records.js';

const OWNER = 'owner';
const SCOPES = ['fitness:read', 'offline_access'];
const DAY = 86400;
const MIN_PASSWORD = 12;
const MAX_BODY = 5_000_000;

const recordsOf = (env) => env.RECORDS.get(env.RECORDS.idFromName(OWNER));
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (t) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
/** 密碼的代號：改密碼後代號跟著變，舊的手機和 AI 連線就全部失效 */
const passwordTag = async (env) => (await sha256(`tag:${env.APP_PASSWORD}`)).slice(0, 24);
const isReady = (env) => typeof env.APP_PASSWORD === 'string' && env.APP_PASSWORD.length >= MIN_PASSWORD;
const list = (text) => String(text ?? '').split(',').map((s) => s.trim()).filter(Boolean);

/** 回傳 'ok'、'wrong' 或 'blocked' */
async function checkPassword(request, env, password) {
  const address = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const records = recordsOf(env);
  if (await records.blocked(address)) return 'blocked';
  const [a, b] = await Promise.all([sha256(String(password ?? '')), sha256(env.APP_PASSWORD)]);
  if (crypto.subtle.timingSafeEqual(new TextEncoder().encode(a), new TextEncoder().encode(b))) return 'ok';
  await records.failed(address);
  return 'wrong';
}
const PROBLEM = { wrong: '密碼不對', blocked: '輸錯太多次，請 15 分鐘後再試' };

// ── AI 連接：同意頁 ─────────────────────────────

async function authorize(request, env) {
  const oauth = env.OAUTH_PROVIDER;
  if (!isReady(env)) return html('還沒設定密碼', `<p>請先在 Cloudflare 設定 APP_PASSWORD，至少 ${MIN_PASSWORD} 個字。</p>`, { status: 503 });
  if (request.method === 'GET') {
    let asked;
    try {
      asked = await oauth.parseAuthRequest(request);
    } catch (err) {
      if (!(err instanceof AuthorizationError)) throw err;
      return html('沒辦法連接', '<p>連接的要求不完整，請回到 AI 重新按一次「連接」。</p>', { status: 400 });
    }
    const details = await oauth.describeConsent(asked);
    if (!list(env.AI_HOSTS).includes(details.redirectHost)) {
      return html('沒辦法連接', '<p>這個 AI 不在允許名單裡。</p>', { status: 403 });
    }
    const consent = await oauth.beginConsent(asked);
    return consentPage(details, consent.handle, consent.headers);
  }
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const form = await request.formData();
  const handle = String(form.get('handle'));
  const expired = () => html('這一頁過期了', '<p>請回到 AI 重新按一次「連接」。</p>', { status: 400 });
  if (form.get('decision') !== 'approve') {
    const denied = await oauth.denyConsent(request, handle).catch(() => null);
    return denied ? new Response(null, { status: 302, headers: denied.headers }) : expired();
  }
  const result = await checkPassword(request, env, form.get('password'));
  if (result !== 'ok') return html(PROBLEM[result], '<p>請按上一頁重新輸入。</p>', { status: result === 'wrong' ? 403 : 429 });
  const approved = await oauth.approveConsent(request, handle, { scope: SCOPES }).catch(() => null);
  if (!approved) return expired();
  const details = await oauth.describeConsent(approved.request);
  const body = form.get('body') === '1';
  const { redirectTo } = await oauth.completeAuthorization({
    request: approved.request, userId: OWNER, scope: SCOPES,
    metadata: { name: details.clientName.slice(0, 60), body },
    props: { body, password: await passwordTag(env) },
  });
  approved.headers.set('Location', redirectTo);
  return new Response(null, { status: 302, headers: approved.headers });
}

// ── 手機同步 ─────────────────────────────

const json = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
class Refused extends Error { constructor(message, status) { super(message); this.status = status; } }

async function readJson(request) {
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) throw new Refused('一次傳太多了', 413);
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Refused('一次傳太多了', 413);
  try { return JSON.parse(text) ?? {}; } catch { throw new Refused('格式不對', 400); }
}

async function listAis(env) {
  const { items } = await env.OAUTH_PROVIDER.listUserGrants(OWNER, { limit: 100 });
  return items.map((g) => ({ id: g.id, name: g.metadata?.name ?? 'AI', body: Boolean(g.metadata?.body), createdAt: g.createdAt * 1000 }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

async function api(request, env, path) {
  if (!isReady(env)) throw new Refused(`雲端還沒設定密碼（APP_PASSWORD，至少 ${MIN_PASSWORD} 個字）`, 503);
  if (request.method !== 'POST') throw new Refused('不支援', 405);
  const records = recordsOf(env);
  const tag = await passwordTag(env);
  const body = await readJson(request);

  if (path === 'login') {
    const result = await checkPassword(request, env, body.password);
    if (result !== 'ok') throw new Refused(PROBLEM[result], result === 'wrong' ? 403 : 429);
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    await records.addDevice(await sha256(token), tag);
    return json({ token });
  }

  const token = request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
  const hash = token && await sha256(token);
  if (!hash || !(await records.hasDevice(hash, tag))) throw new Refused('這支手機的登入已失效，請重新連接', 401);

  if (path === 'sync') {
    const { since, epoch = 0, changes } = body;
    if (!Number.isSafeInteger(since) || since < 0 || !Number.isSafeInteger(epoch)) throw new Refused('格式不對', 400);
    try { checkChanges(changes); } catch (err) { throw new Refused(err.message, 400); }
    return json(await records.sync({ since, epoch, changes }));
  }
  if (path === 'ais') return json({ ais: await listAis(env) });
  if (path === 'ais/revoke') {
    if (!(await listAis(env)).some((g) => g.id === body.id)) throw new Refused('找不到這個連線', 404);
    await env.OAUTH_PROVIDER.revokeGrant(body.id, OWNER);
    return json({});
  }
  if (path === 'logout') {
    await records.removeDevice(hash);
    return json({});
  }
  if (path === 'erase') {
    for (const g of await listAis(env)) await env.OAUTH_PROVIDER.revokeGrant(g.id, OWNER);
    await records.erase();
    return json({});
  }
  throw new Refused('找不到', 404);
}

async function handleApi(request, env, path) {
  const origin = request.headers.get('Origin');
  const cors = { 'Access-Control-Allow-Origin': env.APP_ORIGIN, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
  if (origin !== env.APP_ORIGIN) return json({ error: '不允許的來源' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  let response;
  try {
    response = await api(request, env, path);
  } catch (err) {
    if (!(err instanceof Refused)) console.error(err);
    response = json({ error: err instanceof Refused ? err.message : '雲端出了問題，請稍後再試' }, err.status ?? 500);
  }
  for (const [name, value] of Object.entries(cors)) response.headers.set(name, value);
  return response;
}

// ── 入口 ─────────────────────────────

const defaultHandler = {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/authorize') return authorize(request, env);
    if (pathname.startsWith('/api/')) return handleApi(request, env, pathname.slice(5));
    if (pathname === '/') {
      return html('健身紀錄雲端', isReady(env)
        ? '<p>雲端準備好了。到健身 app 的「備份」頁，貼上這個網址和你的密碼就能連接。</p>'
        : `<p>還差一步：到 Cloudflare 設定密碼 APP_PASSWORD，至少 ${MIN_PASSWORD} 個字。</p>`);
    }
    return new Response('Not found', { status: 404 });
  },
};

const aiHandler = {
  async fetch(request, env, ctx) {
    if (!isReady(env) || ctx.props?.password !== await passwordTag(env)) {
      return new Response(null, { status: 401, headers: { 'WWW-Authenticate': 'Bearer error="invalid_token"' } });
    }
    return handleAi(request, recordsOf(env), { body: ctx.props.body === true });
  },
};

const providers = new Map(); // 網址部署後才知道，所以依收到的網址建立
function providerFor(origin) {
  if (!providers.has(origin)) {
    providers.set(origin, new OAuthProvider({
      apiRoute: '/mcp', apiHandler: aiHandler, defaultHandler,
      authorizeEndpoint: '/authorize', tokenEndpoint: '/oauth/token', clientRegistrationEndpoint: '/oauth/register',
      clientIdMetadataDocumentEnabled: true,
      scopesSupported: SCOPES, requiredScopes: ['fitness:read'],
      resourceMetadata: { resource: `${origin}/mcp`, authorization_servers: [origin] },
      refreshTokenTTL: 90 * DAY, refreshTokenIdleTTL: 90 * DAY, clientRegistrationTTL: 365 * DAY,
    }));
  }
  return providers.get(origin);
}

export default { fetch: (request, env, ctx) => providerFor(new URL(request.url).origin).fetch(request, env, ctx) };
