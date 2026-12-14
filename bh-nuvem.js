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
  // sem dados no aparelho, o aviso da nuvem aparece também dentro do quadro vazio, em destaque
  const avisoVazio = document.createElement('span');
  avisoVazio.id = 'bhNuvemVazio'; avisoVazio.hidden = true;
  avisoVazio.style.cssText = 'margin-top:8px;padding:8px 12px;border:1px solid #d8b46a;border-radius:8px;background:#f7ecd5;color:#5a3d17;font-weight:500';
  $('bhVazio').appendChild(avisoVazio);

  const vazio = () => !$('bhVazio').hidden;
  const quando = ms => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const aviso = (txt, erro) => {
    info.hidden = !txt || (erro && vazio()); info.textContent = txt || ''; info.classList.toggle('is-error', !!erro);
    avisoVazio.hidden = !(txt && erro); avisoVazio.textContent = txt || '';
  };
  let ocupado = false;

  // estado da nuvem para o ponto: { semNuvem } | { erro } | { ponto } (ponto = item do índice ou undefined)
  async function estado() {
    const e = await window.Pasta.estadoNuvem();
    if (e.erro) return e.semNuvem ? { semNuvem: true } : { erro: e.erro };
    return { ponto: e.indice && e.indice.ponto, status: e.status };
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
      if (!p) {
        // o programa do computador lê a mesma pasta dos outros relatórios: diz quando olhou e que não achou o ponto lá
        const s = e.status, olhou = s && Date.parse(s.execucao);
        aviso((olhou ? 'O programa do computador conferiu a pasta dos relatórios em ' + quando(olhou) + ' e não achou o cartão de ponto. '
          : 'O cartão de ponto ainda não está na nuvem. ') +
          'Salve o relatorio_cartaoponto.csv na mesma pasta dos outros relatórios: ele sobe na próxima rodada do programa e abre aqui sozinho.', true);
        return;
      }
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

  // Envio à mão (computador): depois de ler o arquivo, guarda uma cópia na nuvem, sem CPF, PIS, CTPS, CNPJ e salário,
  // para o celular abrir sem reenviar. O arquivo é pego antes de banco-horas.js limpar o campo (captura no document).
  const SENSIVEIS = new Set(['cpf', 'pis', 'pasep', 'nis', 'ctps', 'cnpj', 'salario', 'rg']);
  const sensivel = h => String(h).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).some(w => SENSIVEIS.has(w));
  function dividir(linha, sep) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < linha.length; i++) {
      const ch = linha[i];
      if (q) { if (ch === '"') { if (linha[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true; else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur); return out;
  }
  const juntar = (cs, sep) => cs.map(c => /["\r\n]/.test(c) || c.includes(sep) ? '"' + c.replace(/"/g, '""') + '"' : c).join(sep);
  function limpar(txt) {
    const linhas = txt.replace(/^\ufeff/, '').split(/\r?\n/), i0 = linhas.findIndex(l => l.trim());
    if (i0 < 0) return txt;
    const sep = [';', '\t', ','].map(s => [s, linhas[i0].split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const manter = dividir(linhas[i0], sep).map(h => !sensivel(h));
    return linhas.map((l, i) => i < i0 || !l.trim() ? l : juntar(dividir(l, sep).filter((c, j) => manter[j] !== false), sep)).join('\r\n');
  }
  async function guardar(file) {
    try {
      const e = await estado();
      if (e.semNuvem || e.erro) return;   // sem nuvem (ex.: artifact) ou sessão vencida: segue só neste navegador
      if (e.ponto && e.ponto.mtime > file.lastModified) return;   // a nuvem já tem um ponto mais novo
      const txt = await window.Util.lerTexto(file);
      window.BancoHoras.ler(txt);   // só sobe o que é mesmo um cartão de ponto (lança erro se não for)
      const r = await fetch('/api/dados?tipo=ponto', { method: 'POST', credentials: 'same-origin', body: limpar(txt),
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'X-Nome': encodeURIComponent(file.name), 'X-Mtime': String(file.lastModified || Date.now()) } });
      const res = await r.json().catch(() => ({}));
      if (!r.ok) {
        aviso(r.status === 413 ? 'Arquivo lido neste aparelho, mas grande demais para guardar na nuvem.' : 'Arquivo lido neste aparelho, mas não foi possível guardar na nuvem (' + (res.erro || 'HTTP ' + r.status) + ').', true);
        return;
      }
      if (window.Pasta.marcarNuvem) window.Pasta.marcarNuvem({ escolhidos: { ponto: { enviadoEm: res.ponto.enviadoEm } } }, ['ponto']);
      btn.hidden = false;
      aviso('Cartão de ponto guardado na nuvem (sem CPF, PIS e CTPS): o celular abre o mesmo arquivo sem reenviar.');
    } catch (err) { /* arquivo que não é cartão de ponto: banco-horas.js já mostra o erro */ }
  }
  document.addEventListener('change', e => {
    if (e.target && e.target.id === 'bhArquivo' && e.target.files[0]) guardar(e.target.files[0]);
  }, true);

  window.BhNuvem = { buscar, limpar };
})();
