// Guarda do portal (index.html). A barreira de verdade é o middleware.js (servidor); aqui só: confirma a sessão, mostra quem está logado e libera a página.
// Onde não existe servidor (/api/eu devolve 404, ex.: cópia estática), o portal abre como antes.
const raiz = document.documentElement;
const liberar = () => raiz.classList.add('auth-ok');
const irLogin = () => location.replace('login.html');
const CACHE = 'umbeer_auth_perfil';   // último perfil confirmado: abre sem internet (PWA)
const rotulo = { master: 'Master', admin: 'Administrador', gestor: 'Gestor', operador: 'Operador', consulta: 'Consulta' };

function barra(p) {
  const css = document.createElement('style');
  css.textContent = `.auth-chip{margin-left:auto;display:flex;align-items:center;gap:10px;font:13px Roboto,Arial,sans-serif;color:#3a3229;white-space:nowrap}
    .auth-chip b{font-weight:500}.auth-chip small{color:#7a5424;margin-left:4px}
    .auth-chip button{font:inherit;color:#7a5424;background:none;border:1px solid #d9cfbf;border-radius:6px;padding:4px 9px;cursor:pointer}
    .auth-chip button:hover{background:#f6ecd9}@media(max-width:700px){.auth-chip span{display:none}}`;
  document.head.appendChild(css);
  const chip = document.createElement('div'); chip.className = 'auth-chip';
  const nome = document.createElement('span'), b = document.createElement('b'), s = document.createElement('small');
  b.textContent = p.nome; s.textContent = rotulo[p.perfil] || ''; nome.append(b, s); chip.appendChild(nome);
  const sair = document.createElement('button'); sair.type = 'button'; sair.textContent = 'Sair';
  sair.onclick = async () => { try { localStorage.removeItem(CACHE); } catch (e) {} await fetch('/api/sair', { method: 'POST' }).catch(() => {}); irLogin(); };
  chip.appendChild(sair);
  const topo = document.querySelector('.topbar'); if (topo) topo.appendChild(chip);
}
function entrar(p) {
  window.UmbeerAuth = p;
  if (window.CadAcesso && window.CadAcesso.aplicar) window.CadAcesso.aplicar();
  barra(p); liberar();
}

(async () => {
  let r;
  try { r = await fetch('/api/eu', { credentials: 'same-origin', cache: 'no-store' }); }
  catch (e) {   // sem internet: usa o último perfil confirmado neste navegador
    try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c && c.perfil) return entrar(c); } catch (e2) {}
    return irLogin();
  }
  if (r.status === 404) return liberar();            // sem servidor de login (cópia estática)
  if (!r.ok) { try { localStorage.removeItem(CACHE); } catch (e) {} return irLogin(); }
  const p = await r.json();
  try { localStorage.setItem(CACHE, JSON.stringify(p)); } catch (e) {}
  entrar(p);
})().catch(e => { console.error('Portal UMBEER: falha no login', e); irLogin(); });
