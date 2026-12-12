// Banco de Horas · cartão de ponto da nuvem (só no portal da Vercel, com login). window.BhNuvem
// O cartão de ponto que o programa do computador (tools/sincronizar.js) envia fica na nuvem do portal. Ao abrir o
// Banco de Horas sem dados neste aparelho (ex.: no celular), a página busca o cartão da nuvem sozinha; o botão
// "Buscar da nuvem" faz o mesmo a qualquer hora. Sem a nuvem ligada no endereço (ex.: artifact), não aparece nada.
// Só o arquivo é baixado; a leitura continua no navegador (BancoHoras.carregar), que descarta CPF, PIS e CTPS.
(function () {
  const $ = id => document.getElementById(id);
  if (typeof document === 'undefined' || !window.Pasta || !window.Pasta.estadoNuvem || !window.BancoHoras || !$('pagina-banco-horas')) return;

  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'btn btn--outline btn--small'; btn.id = 'btnBhNuvem'; btn.hidden = true;
  btn.textContent = 'Buscar da nuvem'; btn.title = 'Busca o cartão de ponto que o programa do computador enviou para a nuvem do portal';
  const envio = document.querySelector('label[for="bhArquivo"]');
  if (envio) envio.after(btn);
  const info = document.createElement('p');
  info.className = 'data-info'; info.id = 'bhNuvemInfo'; info.setAttribute('aria-live', 'polite'); info.hidden = true;
  $('bhInfo').after(info);

  const vazio = () => !$('bhVazio').hidden;
  const quando = ms => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const aviso = (txt, erro) => { info.hidden = !txt; info.textContent = txt || ''; info.classList.toggle('is-error', !!erro); };
  let ocupado = false;

  // estado da nuvem para o ponto: { semNuvem } | { erro } | { ponto } (ponto = item do índice ou undefined)
  async function estado() {
    const e = await window.Pasta.estadoNuvem();
    if (e.erro) return e.semNuvem ? { semNuvem: true } : { erro: e.erro };
    return { ponto: e.indice && e.indice.ponto };
  }

  async function buscar() {
    if (ocupado) return;
    ocupado = true; btn.disabled = true;
    aviso('Buscando o cartão de ponto na nuvem…');
    try {
      const e = await estado();
      if (e.semNuvem) { btn.hidden = true; aviso(''); return; }
      btn.hidden = false;
      if (e.erro) { aviso(e.erro, true); return; }
      const p = e.ponto;
      if (!p) { aviso('O cartão de ponto ainda não está na nuvem: salve o relatorio_cartaoponto.csv na pasta que o programa do computador envia.', true); return; }
      const r = await fetch('/api/dados?tipo=ponto', { credentials: 'same-origin', cache: 'no-store' });
      if (!r.ok) throw new Error('não foi possível baixar o cartão de ponto (HTTP ' + r.status + ').');
      const buf = await r.arrayBuffer();
      const ok = await window.BancoHoras.carregar(new File([buf], p.nome, { lastModified: p.mtime }));
      if (!ok) throw new Error('o cartão de ponto da nuvem não pôde ser lido. Confira se o arquivo é o relatorio_cartaoponto.csv.');
      if (window.Pasta.marcarNuvem) window.Pasta.marcarNuvem({ escolhidos: { ponto: { enviadoEm: p.enviadoEm } } }, ['ponto']);
      aviso('Cartão de ponto da nuvem: ' + p.nome + ', arquivo de ' + quando(p.mtime) + '.');
    } catch (err) {
      aviso('Nuvem: ' + (err.message || 'não foi possível buscar o cartão de ponto.'), true);
    } finally { ocupado = false; btn.disabled = false; }
  }
  btn.addEventListener('click', buscar);

  // ao abrir o Banco de Horas: sem dados, busca sozinho; com dados, só mostra o botão se a nuvem existir
  async function aoAbrir() {
    if (location.hash !== '#banco-horas') return;
    if (vazio()) { buscar(); return; }
    if (!btn.hidden || ocupado) return;
    const e = await estado();
    btn.hidden = !!e.semNuvem;
  }
  window.addEventListener('hashchange', aoAbrir);
  // espera a conferência automática do app.js (2,5 s), que pode aplicar o ponto antes
  setTimeout(aoAbrir, 4000);

  window.BhNuvem = { buscar };
})();
