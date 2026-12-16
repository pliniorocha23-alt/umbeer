// Sessão por cookie assinado (HMAC-SHA256) e verificação de senha (PBKDF2). Web Crypto: roda no Node e no Edge.
// Variáveis na Vercel: SESSAO_SEGREDO (aleatório), MASTER_EMAIL, MASTER_SENHA_HASH (gerado por tools/gerar-hash.js), MASTER_NOME (opcional).
export const COOKIE = 'umbeer_sessao';
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const chave = () => crypto.subtle.importKey('raw', enc.encode(process.env.SESSAO_SEGREDO || ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function criarToken(dados, segundos) {
  const corpo = b64u(enc.encode(JSON.stringify({ ...dados, exp: Math.floor(Date.now() / 1000) + segundos })));
  const sig = await crypto.subtle.sign('HMAC', await chave(), enc.encode(corpo));
  return corpo + '.' + b64u(sig);
}
export async function lerToken(token) {
  if (!process.env.SESSAO_SEGREDO || !token || !token.includes('.')) return null;
  const [corpo, sig] = token.split('.');
  try {
    if (!(await crypto.subtle.verify('HMAC', await chave(), deb64u(sig), enc.encode(corpo)))) return null;
    const d = JSON.parse(new TextDecoder().decode(deb64u(corpo)));
    return d.exp > Math.floor(Date.now() / 1000) ? d : null;
  } catch (e) { return null; }
}
export const cookieDe = (req, nome = COOKIE) => {
  const m = (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(nome + '='));
  return m ? m.slice(nome.length + 1) : '';
};
export const sessaoDe = req => lerToken(cookieDe(req));
export const cookieSessao = (token, segundos) =>
  `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${segundos}`;
// Sessão deslizante: com o portal em uso, a sessão é renovada quando já passou da metade da validade.
// Assim quem deixa o portal aberto o dia todo não toma "sessão expirou"; quem fica 12 h (ou 30 dias) sem usar precisa entrar de novo.
// Tokens antigos (sem "dur"): sobrando mais de 12 h, eram "manter conectado" (30 dias).
export async function renovacao(s) {
  if (!s || !s.exp) return null;
  const agora = Math.floor(Date.now() / 1000), resta = s.exp - agora;
  const dur = Number(s.dur) || (resta > 12 * 3600 ? 30 * 86400 : 12 * 3600);
  if (resta > dur / 2) return null;
  const manter = dur > 12 * 3600;
  const { exp, ...dados } = s;
  const token = await criarToken({ ...dados, dur }, dur);
  const cookie = cookieSessao(token, dur);
  return manter ? cookie : cookie.replace(/; Max-Age=\d+/, '');
}
export const cookieLimpo = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

// Formato do hash: pbkdf2$<iterações>$<salt base64url>$<hash base64url>
export async function conferirSenha(senha, guardado) {
  const [alg, it, salt, hash] = String(guardado || '').split('$');
  if (alg !== 'pbkdf2' || !it || !salt || !hash) return false;
  const base = await crypto.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deb64u(salt), iterations: Number(it) }, base, 256);
  const a = new Uint8Array(bits), b = deb64u(hash);
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];   // comparação em tempo constante
  return d === 0;
}
export const json = (obj, status = 200, headers = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
