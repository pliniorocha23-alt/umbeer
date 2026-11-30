const $ = id => document.getElementById(id);
const mostrar = (el, txt) => { if (txt != null) el.textContent = txt; el.classList.remove('hidden'); };
const ocultar = el => el.classList.add('hidden');
const splash = $('splash');

$('verSenha').onclick = () => {
  const campo = $('senha'), ver = campo.type === 'password';
  campo.type = ver ? 'text' : 'password';
  $('verSenha').setAttribute('aria-pressed', String(ver));
  $('verSenha').setAttribute('aria-label', ver ? 'Ocultar senha' : 'Mostrar senha');
  $('icOlho').classList.toggle('hidden', ver); $('icOlhoRisco').classList.toggle('hidden', !ver);
  campo.focus();
};
const ocupado = on => { $('btnEntrar').disabled = on; $('giroEntrar').classList.toggle('hidden', !on); $('txtEntrar').textContent = on ? 'Entrando…' : 'Entrar'; };
const MSG = {
  credencial: 'E-mail ou senha incorretos.', invalido: 'Digite o e-mail e a senha.',
  'nao-configurado': 'O login ainda não foi configurado no servidor. Fale com o administrador.'
};
const destino = 'index.html';

// Sessão já existente? Vai direto ao painel, sem mostrar o formulário.
(async () => {
  try {
    const r = await fetch('/api/eu', { credentials: 'same-origin', cache: 'no-store' });
    if (r.ok) { location.replace(destino); return; }
    if (r.status === 404 || r.status === 503) mostrar($('avisoConfig'));
  } catch (e) { /* sem internet: mostra o formulário */ }
  splash.classList.add('hidden');
})();

$('formEntrar').addEventListener('submit', async ev => {
  ev.preventDefault(); ocultar($('erro'));
  const email = $('email').value.trim(), senha = $('senha').value;
  if (!email) return mostrar($('erro'), 'Digite o e-mail.'), $('email').focus();
  if (!senha) return mostrar($('erro'), 'Digite a senha.'), $('senha').focus();
  ocupado(true);
  try {
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
      body: JSON.stringify({ email, senha, manter: $('manter').checked }) });
    if (r.ok) { $('txtEntrar').textContent = 'Acessando…'; location.replace(destino); return; }
    let cod = ''; try { cod = (await r.json()).erro; } catch (e) {}
    mostrar($('erro'), MSG[cod] || (r.status === 404 ? MSG['nao-configurado'] : 'Não foi possível entrar. Tente novamente.'));
    $('senha').select();
  } catch (e) { mostrar($('erro'), 'Sem conexão com a internet. Verifique e tente de novo.'); }
  ocupado(false);
});
