import { cookieLimpo, json } from './_sessao.js';
export default { async fetch() { return json({ ok: true }, 200, { 'Set-Cookie': cookieLimpo }); } };
