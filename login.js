import { configurado } from './firebase-config.js';

const $ = id => document.getElementById(id);
const splash = $('splash');
const mostrar = (el, txt) => { if (txt != null) el.textContent = txt; el.classList.remove('hidden'); };
const ocultar = el => el.classList.add('hidden');
const liberar = () => { splash.classList.add('hidden'); };

// ---------- interface (funciona mesmo sem Firebase configurado) ----------
$('verSenha').onclick = () => {
  const campo = $('senha'), ver = campo.type === 'password';
  campo.type = ver ? 'text' : 'password';
  $('verSenha').setAttribute('aria-pressed', String(ver));
  $('verSenha').setAttribute('aria-label', ver ? 'Ocultar senha' : 'Mostrar senha');
  $('icOlho').classList.toggle('hidden', ver); $('icOlhoRisco').classList.toggle('hidden', !ver);
  campo.focus();
};
const trocarTela = reset => {
  $('formEntrar').classList.toggle('hidden', reset); $('formReset').classList.toggle('hidden', !reset);
  if (reset) { $('emailReset').value = $('email').value.trim(); ocultar($('erroReset')); ocultar($('okReset')); $('emailReset').focus(); }
  else $('email').focus();
};
$('irReset').onclick = () => trocarTela(true);
$('voltar').onclick = () => trocarTela(false);
const ocupado = (btn, giro, txt, on, rotulo) => { btn.disabled = on; giro.classList.toggle('hidden', !on); txt.textContent = on ? rotulo : txt.dataset.normal; };
$('txtEntrar').dataset.normal = 'Entrar'; $('txtReset').dataset.normal = 'Enviar link';

if (!configurado) {
  mostrar($('avisoConfig')); $('btnEntrar').disabled = true; $('btnReset').disabled = true; liberar();
} else {
  iniciar().catch(e => { console.error(e); liberar(); mostrar($('erro'), 'Não foi possível carregar o login. Verifique a conexão e recarregue.'); });
}

async function iniciar() {
  const [{ auth }, acesso, fa] = await Promise.all([
    import('./firebase.js'), import('./acesso.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js')
  ]);
  const { carregarPerfil, mensagemErro, NEGADO } = acesso;
  const { onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, setPersistence, browserLocalPersistence, browserSessionPersistence, signOut } = fa;
  const destino = 'index.html';
  let entrando = false;   // durante o envio do formulário, quem decide é o próprio envio

  // Sessão já existente? Vai direto ao painel, sem mostrar o formulário.
  onAuthStateChanged(auth, async user => {
    if (entrando) return;
    if (!user) { liberar(); return; }
    try {
      const p = await carregarPerfil(user);
      if (p.autorizado) { location.replace(destino); return; }
      await signOut(auth); mostrar($('erro'), NEGADO);
    } catch (e) { console.error(e); await signOut(auth).catch(() => {}); mostrar($('erro'), mensagemErro(e)); }
    liberar();
  });

  $('formEntrar').addEventListener('submit', async ev => {
    ev.preventDefault(); ocultar($('erro'));
    const email = $('email').value.trim(), senha = $('senha').value;
    if (!email) return mostrar($('erro'), 'Digite o e-mail.'), $('email').focus();
    if (!senha) return mostrar($('erro'), 'Digite a senha.'), $('senha').focus();
    entrando = true; ocupado($('btnEntrar'), $('giroEntrar'), $('txtEntrar'), true, 'Entrando…');
    try {
      await setPersistence(auth, $('manter').checked ? browserLocalPersistence : browserSessionPersistence);
      const cred = await signInWithEmailAndPassword(auth, email, senha);
      const p = await carregarPerfil(cred.user);
      if (!p.autorizado) { await signOut(auth); throw Object.assign(new Error('negado'), { negado: true }); }
      $('txtEntrar').textContent = 'Acessando…';
      location.replace(destino);
    } catch (e) {
      entrando = false; ocupado($('btnEntrar'), $('giroEntrar'), $('txtEntrar'), false);
      mostrar($('erro'), e.negado ? NEGADO : mensagemErro(e)); $('senha').select();
    }
  });

  $('formReset').addEventListener('submit', async ev => {
    ev.preventDefault(); ocultar($('erroReset')); ocultar($('okReset'));
    const email = $('emailReset').value.trim();
    if (!email) return mostrar($('erroReset'), 'Digite o e-mail.'), $('emailReset').focus();
    ocupado($('btnReset'), $('giroReset'), $('txtReset'), true, 'Enviando…');
    try {
      await sendPasswordResetEmail(auth, email);
      mostrar($('okReset'), 'Se este e-mail tiver acesso ao portal, você receberá o link em instantes. Confira também o spam.');
    } catch (e) {
      // não revela se o e-mail existe: só erros de formato, limite e rede aparecem
      if (['auth/invalid-email', 'auth/too-many-requests', 'auth/network-request-failed'].includes(e.code)) mostrar($('erroReset'), mensagemErro(e));
      else mostrar($('okReset'), 'Se este e-mail tiver acesso ao portal, você receberá o link em instantes. Confira também o spam.');
    }
    ocupado($('btnReset'), $('giroReset'), $('txtReset'), false);
  });
}
