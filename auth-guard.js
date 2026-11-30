// Guarda do portal (index.html): sem sessão válida, vai para login.html. Enquanto confere, a página fica oculta (sem piscar).
// Firebase não configurado (firebase-config.js com "COLE_AQUI") = portal aberto como antes.
// ATENÇÃO: isto controla a tela. Os arquivos do site continuam públicos na Vercel; os dados do portal ficam só no navegador de cada pessoa.
import { configurado } from './firebase-config.js';

const raiz = document.documentElement;
const liberar = () => raiz.classList.add('auth-ok');
const irLogin = () => location.replace('login.html');
const CACHE = 'umbeer_auth_perfil';   // último perfil confirmado: permite abrir sem internet (PWA) com sessão já existente

if (!configurado) liberar();
else (async () => {
  const [{ auth }, acesso, fa] = await Promise.all([
    import('./firebase.js'), import('./acesso.js'), import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js')
  ]);
  const { onAuthStateChanged, signOut } = fa;
  let primeira = true;

  const barra = p => {
    const css = document.createElement('style');
    css.textContent = `.auth-chip{margin-left:auto;display:flex;align-items:center;gap:10px;font:13px Roboto,Arial,sans-serif;color:#3a3229;white-space:nowrap}
      .auth-chip b{font-weight:500}.auth-chip small{color:#7a5424;margin-left:4px}
      .auth-chip a,.auth-chip button{font:inherit;color:#7a5424;background:none;border:1px solid #d9cfbf;border-radius:6px;padding:4px 9px;cursor:pointer;text-decoration:none}
      .auth-chip a:hover,.auth-chip button:hover{background:#f6ecd9}
      @media(max-width:700px){.auth-chip span{display:none}}`;
    document.head.appendChild(css);
    const chip = document.createElement('div'); chip.className = 'auth-chip';
    const nome = document.createElement('span');
    const b = document.createElement('b'); b.textContent = p.nome; const s = document.createElement('small'); s.textContent = acesso.PERFIS[p.perfil] || '';
    nome.append(b, s); chip.appendChild(nome);
    if (p.master) { const a = document.createElement('a'); a.href = 'usuarios.html'; a.textContent = 'Usuários'; chip.appendChild(a); }
    const sair = document.createElement('button'); sair.type = 'button'; sair.textContent = 'Sair';
    sair.onclick = async () => { try { localStorage.removeItem(CACHE); } catch (e) {} await signOut(auth).catch(() => {}); irLogin(); };
    chip.appendChild(sair);
    const topo = document.querySelector('.topbar'); if (topo) topo.appendChild(chip);
  };

  onAuthStateChanged(auth, async user => {
    if (!user) { try { localStorage.removeItem(CACHE); } catch (e) {} if (primeira || document.documentElement.classList.contains('auth-ok')) irLogin(); return; }
    if (!primeira) return;
    primeira = false;
    let p = null;
    try { p = await acesso.carregarPerfil(user); }
    catch (e) {   // sem internet: usa o último perfil confirmado deste mesmo usuário
      try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c && c.uid === user.uid && c.autorizado) p = c; } catch (e2) {}
    }
    if (!p || !p.autorizado) { await signOut(auth).catch(() => {}); irLogin(); return; }
    try { localStorage.setItem(CACHE, JSON.stringify(p)); } catch (e) {}
    window.UmbeerAuth = p;
    if (window.CadAcesso && window.CadAcesso.aplicar) window.CadAcesso.aplicar();
    barra(p); liberar();
  });
})().catch(e => { console.error('Portal UMBEER: falha no login', e); irLogin(); });
