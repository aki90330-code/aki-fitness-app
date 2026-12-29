import { escapeHtml as esc } from '../js/lib.js';

const page = (title, body) => `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>:root{color-scheme:light dark}body{max-width:430px;margin:0 auto;padding:32px 20px;font:17px/1.6 system-ui,sans-serif;background:light-dark(#fff,#181412);color:light-dark(#231e1c,#f5efec)}
h1{font-size:26px;line-height:1.3}label{display:block;font-weight:600}input:not([type=checkbox],[type=hidden]){box-sizing:border-box;width:100%;min-height:52px;margin-top:6px;padding:0 14px;border:1px solid #8a7d77;border-radius:10px;background:transparent;color:inherit;font-size:17px}
.next{margin-top:14px}.check{display:flex;gap:10px;align-items:flex-start;margin:18px 0;font-weight:400}.check input{width:22px;height:22px;margin-top:3px}button{width:100%;min-height:52px;margin-top:12px;border:1px solid #8a7d77;border-radius:10px;background:transparent;color:inherit;font-size:17px;font-weight:700}
button.main{border:0;background:#a8321c;color:#fff}b{overflow-wrap:anywhere}</style><body><h1>${esc(title)}</h1>${body}</body></html>`;

export const html = (title, body, { status = 200, headers = new Headers() } = {}) => {
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
  return new Response(page(title, body), { status, headers });
};

export const consentPage = (details, handle, headers) => html('讓 AI 讀你的健身紀錄？', `
<p>要求連接的是 <b>${esc(details.clientName)}</b>，同意後會連到 <b>${esc(details.redirectHost)}</b>。</p>
<p>用健身 app 的帳號登入。同意後，它可以<strong>看</strong>你的重訓、跑步紀錄和菜單，<strong>不能修改或刪除你練過的紀錄</strong>。如果不是你自己剛剛按了連接，請按「不同意」。</p>
<form method="post"><input type="hidden" name="handle" value="${esc(handle)}">
<label>名字<input name="name" autocomplete="username" autocapitalize="off" required></label>
<label class="next">密碼<input type="password" name="password" autocomplete="current-password" required></label>
<label class="check"><input type="checkbox" name="body" value="1"><span>也讓它看體重、體脂和 InBody 數字</span></label>
<label class="check"><input type="checkbox" name="plan" value="1"><span>也讓它寫菜單：可以新增、替換和刪除健身菜單</span></label>
<button class="main" name="decision" value="approve">同意</button>
<button name="decision" value="deny" formnovalidate>不同意</button></form>`, { headers });
