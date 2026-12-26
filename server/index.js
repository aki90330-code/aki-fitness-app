// 雲端：每個人用自己的帳號同步紀錄，並讓自己的 AI 用 MCP 讀。要有邀請碼才能註冊。
import { AuthorizationError, OAuthProvider } from '@cloudflare/workers-oauth-provider';
import { sha256 } from './accounts.js';
import { consentPage, html } from './pages.js';

export { Accounts } from './accounts.js';
export { Records } from './records.js';

const SCOPES = ['fitness:read', 'offline_access'];
const DAY = 86400;
const MIN_INVITE = 8;
const MAX_BODY = 5_000_000;

const accountsOf = (env) => env.ACCOUNTS.get(env.ACCOUNTS.idFromName('all'));
const recordsOf = (env, userId) => env.RECORDS.get(env.RECORDS.idFromName(userId));
const isReady = (env) => typeof env.INVITE_CODE === 'string' && env.INVITE_CODE.length >= MIN_INVITE;
const addressOf = (request) => request.headers.get('CF-Connecting-IP') ?? 'unknown';
const list = (text) => String(text ?? '').split(',').map((s) => s.trim()).filter(Boolean);

// ── AI 連接：同意頁 ─────────────────────────────

async function authorize(request, env) {
  const oauth = env.OAUTH_PROVIDER;
  if (!isReady(env)) return html('還沒設定邀請碼', `<p>請先在 Cloudflare 設定 INVITE_CODE，至少 ${MIN_INVITE} 個字。</p>`, { status: 503 });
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
  const result = await accountsOf(env).verify({ name: form.get('name'), password: form.get('password'), address: addressOf(request) });
  if (result.problem) return html(result.problem, '<p>請按上一頁重新輸入。</p>', { status: result.status });
  const { user } = result;
  const approved = await oauth.approveConsent(request, handle, { scope: SCOPES }).catch(() => null);
  if (!approved) return expired();
  const details = await oauth.describeConsent(approved.request);
  const body = form.get('body') === '1';
  const { redirectTo } = await oauth.completeAuthorization({
    request: approved.request, userId: user.id, scope: SCOPES,
    metadata: { name: details.clientName.slice(0, 60), body },
    props: { body, user: user.id, version: user.version },
  });
  approved.headers.set('Location', redirectTo);
  return new Response(null, { status: 302, headers: approved.headers });
}

// ── 手機同步 ─────────────────────────────

const json = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
class Refused extends Error { constructor(message, status) { super(message); this.status = status; } }

async function readText(request) {
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) throw new Refused('一次傳太多了', 413);
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Refused('一次傳太多了', 413);
  return text;
}
function parse(text) {
  try { return JSON.parse(text) ?? {}; } catch { throw new Refused('格式不對', 400); }
}
/** 帳號或資料庫回報的問題，照原因回給手機 */
function unwrap(result) {
  if (result.problem) throw new Refused(result.problem, result.status);
  return result;
}

async function grantsOf(env, userId) {
  const all = [];
  let cursor;
  do {
    const page = await env.OAUTH_PROVIDER.listUserGrants(userId, { limit: 100, cursor });
    all.push(...page.items);
    cursor = page.cursor;
  } while (cursor);
  return all;
}
async function revokeAll(env, userId) {
  for (const g of await grantsOf(env, userId)) await env.OAUTH_PROVIDER.revokeGrant(g.id, userId);
}

/** 刪除一個人：登入失效 → 清空紀錄 → 收回 AI → 移除帳號。中途失敗可以再按一次 */
async function removeUser(env, userId) {
  unwrap(await accountsOf(env).lock(userId));
  await recordsOf(env, userId).erase();
  await revokeAll(env, userId);
  await accountsOf(env).remove(userId);
}

const publicUser = ({ id, name, admin }) => ({ id, name, admin });

async function api(request, env, path) {
  if (!isReady(env)) throw new Refused('雲端還沒設定好', 503);
  if (request.method !== 'POST') throw new Refused('不支援', 405);
  const accounts = accountsOf(env);
  const address = addressOf(request);
  const text = await readText(request);

  if (path === 'register' || path === 'login') {
    const { invite, name, password } = parse(text);
    const { user, token } = unwrap(path === 'login' ? await accounts.login({ name, password, address }) : await accounts.register({ invite, name, password, address }));
    return json({ token, user: publicUser(user) });
  }

  const token = request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
  const hash = token && await sha256(token);
  const user = hash && await accounts.device(hash);
  if (!user) throw new Refused('登入已失效', 401);

  if (path === 'sync') {
    const result = unwrap(await recordsOf(env, user.id).syncText(text));
    return new Response(result.text, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
  const body = parse(text);
  switch (path) {
    case 'ais': {
      const grants = await grantsOf(env, user.id);
      return json({
        ais: grants.map((g) => ({ id: g.id, name: g.metadata?.name ?? 'AI', body: Boolean(g.metadata?.body), createdAt: g.createdAt * 1000 }))
          .sort((a, b) => b.createdAt - a.createdAt),
      });
    }
    case 'ais/revoke':
      if (!(await grantsOf(env, user.id)).some((g) => g.id === body.id)) throw new Refused('找不到這個連線', 404);
      await env.OAUTH_PROVIDER.revokeGrant(body.id, user.id);
      return json({});
    case 'password': {
      const changed = unwrap(await accounts.changePassword({ name: user.name, old: body.old, password: body.password, address }));
      await revokeAll(env, user.id);
      return json({ token: changed.token });
    }
    case 'logout':
      await accounts.removeDevice(hash);
      return json({});
    case 'delete':
      await removeUser(env, user.id);
      return json({});
    default:
  }

  if (path.startsWith('members') && !user.admin) throw new Refused('只有管理的人可以用', 403);
  if (path === 'members') return json({ members: await accounts.members() });
  if (path.startsWith('members/') && body.id === user.id) throw new Refused('這裡不能改自己的帳號', 400);
  if (path === 'members/reset') {
    const { password } = unwrap(await accounts.resetPassword(String(body.id)));
    await revokeAll(env, String(body.id));
    return json({ password });
  }
  if (path === 'members/remove') {
    await removeUser(env, String(body.id));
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
        ? '<p>雲端準備好了。請到健身 app 的「備份」頁登入。</p>'
        : `<p>還差一步：到 Cloudflare 設定邀請碼 INVITE_CODE，至少 ${MIN_INVITE} 個字。</p>`);
    }
    return new Response('Not found', { status: 404 });
  },
};

const aiHandler = {
  async fetch(request, env, ctx) {
    const { user, version, body } = ctx.props ?? {};
    if (!isReady(env) || !user || !(await accountsOf(env).isCurrent(user, version))) {
      return new Response(null, { status: 401, headers: { 'WWW-Authenticate': 'Bearer error="invalid_token"' } });
    }
    const url = new URL(request.url);
    url.search = body === true ? '?body=1' : '';
    return recordsOf(env, user).fetch(new Request(url, request));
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
