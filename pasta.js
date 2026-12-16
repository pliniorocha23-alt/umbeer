// Leitura automática de uma pasta (ex.: pasta do OneDrive sincronizada no computador).
// Reconhece cada relatório pelo cabeçalho (não pelo nome do arquivo) e, havendo mais de um do mesmo tipo,
// usa o mais recente. Funciona no Chrome e no Edge (File System Access API). A pasta fica lembrada no navegador.
(function (root) {
  const norm = h => String(h == null ? '' : h).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const NOMES = {
    pedidos: 'Pedidos CORA', grade: 'Grade Cora', malha: 'Malha', custo: 'Custo médio', compras: 'Compras 03.02.37',
    tri: '05.12', atlas: 'Atlas', corte: 'Corte O9', inv: '02.05.02', ponto: 'Cartão de ponto'
  };
  // Cada tipo é reconhecido por colunas que só ele tem (cabeçalhos normalizados)
  const ASSINATURAS = [
    ['pedidos', ['dataentregaoriginal', 'quantvenda']],
    ['grade', ['codigoproduto', 'gradecadastrada']],
    ['malha', ['malhadisponivelsku']],
    ['tri', ['codmercadoria', 'qtdejaneiro']],
    ['atlas', ['qtdepalletsitem', 'codigoproduto']],
    ['inv', ['saldoatual', 'inventario']],
    ['ponto', ['nomedofuncionario', 'bancototal']],
    ['corte', ['idpedidoo9']],
    ['compras', ['dtoperacao', 'qtde', 'total']],
    ['custo', ['customediogeral']]
  ];
  const classificar = cabecalhos => {
    const set = new Set(cabecalhos.map(norm));
    const a = ASSINATURAS.find(([, cols]) => cols.every(c => set.has(c)));
    return a ? a[0] : null;
  };

  // ----- pasta lembrada (IndexedDB) -----
  const bd = () => new Promise((ok, falha) => {
    const r = indexedDB.open('umbeer_pasta', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('h');
    r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error);
  });
  const guardar = async h => { const d = await bd(); return new Promise((ok, f) => { const t = d.transaction('h', 'readwrite'); t.objectStore('h').put(h, 'raiz'); t.oncomplete = ok; t.onerror = () => f(t.error); }); };
  const lembrada = async () => { try { const d = await bd(); return await new Promise(ok => { const q = d.transaction('h').objectStore('h').get('raiz'); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); } catch (e) { return null; } };

  // cache do tipo de cada arquivo já examinado (nome + tamanho + data): evita reabrir os .xlsx a cada atualização
  const CACHE_KEY = 'marcacao_pasta_tipos';
  let cache = {};
  try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch (e) { cache = {}; }
  const salvarCache = () => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch (e) { /* cheio: só perde o atalho */ } };

  async function tipoDe(file, caminho) {
    const chave = `${caminho}|${file.size}|${file.lastModified}`;
    if (chave in cache) return cache[chave];
    let tipo = null;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    try {
      if (ext === 'csv' || ext === 'txt') {
        const topo = await root.Util.lerTexto(file.slice(0, 16384));
        const linha = topo.replace(/^﻿/, '').split(/\r?\n/).find(l => l.trim()) || '';
        tipo = classificar(linha.split(/[;\t,]/));
      } else if ((ext === 'xlsx' || ext === 'xlsm') && file.size < 60 * 1024 * 1024) {
        const m = await root.Xlsx.primeiraAba(await file.arrayBuffer());
        tipo = classificar((m && m[0]) || []);
      }
    } catch (e) { tipo = null; }
    cache[chave] = tipo;
    return tipo;
  }

  async function* arquivos(dir, prefixo, nivel) {
    for await (const [nome, h] of dir.entries()) {
      if (nome.startsWith('~$') || nome.startsWith('.')) continue;
      if (h.kind === 'file') yield [prefixo + nome, h];
      else if (nivel < 2) yield* arquivos(h, prefixo + nome + '/', nivel + 1);
    }
  }

  const suportado = () => typeof root.showDirectoryPicker === 'function';

  // Devolve { pasta, escolhidos: {tipo: {file, caminho}}, ignorados: [caminhos], total }
  async function ler(trocar) {
    if (!suportado()) throw new Error('Este navegador não permite ler pastas. Use o Chrome ou o Edge no computador.');
    let h = trocar ? null : await lembrada();
    if (h) {
      let p = await h.queryPermission({ mode: 'read' });
      if (p !== 'granted') p = await h.requestPermission({ mode: 'read' });
      if (p !== 'granted') h = null;
    }
    if (!h) {
      try { h = await root.showDirectoryPicker({ id: 'umbeer-dados', mode: 'read' }); }
      catch (e) {
        if (e && e.name === 'AbortError') throw new Error('Nenhuma pasta escolhida.');
        throw new Error('O navegador bloqueou o acesso à pasta nesta janela. Abra o portal em uma aba própria (fora do quadro) e tente de novo.');
      }
      await guardar(h);
    }
    const escolhidos = {}, ignorados = [];
    let total = 0;
    for await (const [caminho, fh] of arquivos(h, '', 0)) {
      if (!/\.(csv|txt|xlsx|xlsm)$/i.test(caminho)) continue;
      total++;
      const file = await fh.getFile();
      const tipo = await tipoDe(file, caminho);
      if (!tipo) { ignorados.push(caminho); continue; }
      const atual = escolhidos[tipo];
      if (!atual || file.lastModified > atual.file.lastModified) escolhidos[tipo] = { file, caminho };
    }
    salvarCache();
    return { pasta: h.name, escolhidos, ignorados, total };
  }

  const css = document.createElement('style');
  css.textContent = '.pasta-bloco{padding:10px 14px;border-bottom:1px solid var(--line,#e3ddd3);display:flex;flex-wrap:wrap;gap:8px;align-items:center}.pasta-bloco p{flex-basis:100%;margin:0;font-size:12px;color:#6b6259}.pasta-bloco p.is-error{color:#b3261e}';
  document.head.appendChild(css);

  // ----- nuvem: relatórios enviados pelo programa do computador (tools/sincronizar.js) e guardados na Vercel -----
  const CHAVE_NUVEM = 'umbeer_nuvem_enviado';   // "enviadoEm" de cada relatório já aplicado neste navegador
  const CHAVE_FALHOU = 'umbeer_nuvem_falhou';   // "enviadoEm" do relatório que falhou: o mesmo arquivo não é tentado de novo sozinho
  const lerLS = k => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) { return {}; } };
  const gravarLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const aplicados = () => lerLS(CHAVE_NUVEM);
  class ErroNuvem extends Error { constructor(msg, semNuvem, sessao) { super(msg); this.semNuvem = !!semNuvem; this.sessao = !!sessao; } }
  async function indiceNuvem() {
    let r;
    try { r = await fetch('/api/dados', { credentials: 'same-origin', cache: 'no-store' }); }
    catch (e) { throw new ErroNuvem('Sem internet: os relatórios na tela são os da última atualização.'); }
    // 401 sem login ligado (ex.: endereço de teste da Vercel) não é sessão vencida: só não há nuvem aqui
    if (r.status === 401) throw new ErroNuvem('Sua sessão expirou: entre de novo para receber os relatórios novos.', !root.UmbeerAuth, !!root.UmbeerAuth);
    if (r.status === 404) throw new ErroNuvem('A nuvem de relatórios ainda não está ligada neste endereço.', true);
    if (!r.ok) throw new ErroNuvem('A nuvem de relatórios não respondeu agora. Tente de novo em alguns minutos.');
    const ind = await r.json();
    Object.keys(ind).forEach(t => { if (!NOMES[t]) delete ind[t]; });   // ignora o que o portal não conhece
    return ind;
  }
  // Situação do programa do computador (último contato, erros). Sem o arquivo (programa antigo), devolve null.
  async function statusNuvem() {
    try {
      const r = await fetch('/api/dados?status=1', { credentials: 'same-origin', cache: 'no-store' });
      if (!r.ok) return null;
      const s = await r.json();
      return s && s.execucao ? s : null;
    } catch (e) { return null; }
  }
  // Confere a nuvem sem baixar relatórios: índice, situação do programa e se há algo novo para aplicar.
  async function estadoNuvem() {
    try {
      const [indice, status] = await Promise.all([indiceNuvem(), statusNuvem()]);
      const ap = aplicados(), fa = lerLS(CHAVE_FALHOU);
      const mudou = Object.keys(indice).some(t => indice[t].enviadoEm !== ap[t] && indice[t].enviadoEm !== fa[t]);
      return { indice, status, mudou };
    } catch (e) { return { erro: e.message, semNuvem: !!e.semNuvem, sessao: !!e.sessao }; }
  }
  async function nuvemMudou() { const e = await estadoNuvem(); return !!e.mudou; }
  // Mesmo formato de ler(): { pasta, escolhidos, ignorados, total } + iguais (já aplicados), falhas (não baixou),
  // atualizadoEm, indice e status. Um relatório que não baixa não impede os outros.
  async function lerNuvem(forcar) {
    const [ind, status] = await Promise.all([indiceNuvem(), statusNuvem()]);
    const ap = aplicados(), escolhidos = {}, iguais = [], falhas = [];
    const tipos = Object.keys(ind);
    if (!tipos.length) throw new Error('Ainda não há relatórios na nuvem. Rode o programa de envio no computador.');
    for (const t of tipos) {
      if (!forcar && ap[t] === ind[t].enviadoEm) { iguais.push(t); continue; }
      try {
        const r = await fetch('/api/dados?tipo=' + encodeURIComponent(t), { credentials: 'same-origin', cache: 'no-store' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const buf = await r.arrayBuffer();
        escolhidos[t] = { file: new File([buf], ind[t].nome, { lastModified: ind[t].mtime }), caminho: ind[t].nome, enviadoEm: ind[t].enviadoEm };
      } catch (e) { falhas.push(`${NOMES[t] || t}: não foi possível baixar da nuvem (${e.message})`); }
    }
    const ult = Math.max(...tipos.map(t => Date.parse(ind[t].enviadoEm) || 0));
    return { pasta: 'nuvem', escolhidos, ignorados: [], total: tipos.length, iguais, falhas, atualizadoEm: ult, indice: ind, status };
  }
  // Marca como aplicados só os tipos que entraram; os que falharam ficam guardados para não repetir o mesmo erro a cada 10 min.
  const marcarNuvem = (r, ok) => {
    const ap = aplicados(), fa = lerLS(CHAVE_FALHOU);
    Object.keys(r.escolhidos).forEach(t => {
      const env = r.escolhidos[t].enviadoEm; if (!env) return;
      if (!ok || ok.includes(t)) { ap[t] = env; delete fa[t]; } else fa[t] = env;
    });
    gravarLS(CHAVE_NUVEM, ap); gravarLS(CHAVE_FALHOU, fa);
  };

  // ----- quadro "relatórios na nuvem": data de cada relatório, o que falta, o que está antigo e o último contato do programa -----
  // Horas até um relatório ser considerado antigo (ajuste à rotina de cada um).
  const VALIDADE_H = { pedidos: 30, atlas: 30, corte: 30, malha: 30, inv: 30, ponto: 54, grade: 24 * 8, tri: 24 * 35, custo: 24 * 35, compras: 24 * 35 };
  const PROGRAMA_PARADO_H = 2;   // o programa roda a cada 30 min; sem contato por 2 h, algo parou (computador desligado, sem internet…)
  const dataCurta = ms => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function resumoNuvem(ancora) {
    if (!ancora) return null;
    const caixa = document.createElement('div');
    caixa.className = 'nuvem-resumo'; caixa.hidden = true; caixa.setAttribute('aria-live', 'polite');
    ancora.insertAdjacentElement('afterend', caixa);
    return (indice, status, extra) => {
      if (!indice) return;
      const agora = Date.now(), fa = lerLS(CHAVE_FALHOU), linhas = [];
      if (status) {
        const h = (agora - Date.parse(status.execucao)) / 3.6e6;
        const parado = h > PROGRAMA_PARADO_H, comErro = (status.erros || []).length > 0;
        linhas.push(`<li class="${parado || comErro ? 'is-alerta' : ''}"><b>Programa do computador</b>: último contato ${dataCurta(Date.parse(status.execucao))}` +
          (parado ? ' · parado há mais de ' + Math.floor(h) + ' h (computador desligado ou sem internet?)' : '') +
          (comErro ? ' · erro: ' + esc(status.erros.join('; ')) : '') + '</li>');
      }
      const faltam = [];
      Object.keys(NOMES).forEach(t => {
        const it = indice[t];
        if (!it) { faltam.push(NOMES[t]); return; }
        const h = (agora - it.mtime) / 3.6e6, antigo = VALIDADE_H[t] && h > VALIDADE_H[t], falhou = fa[t] === it.enviadoEm;
        linhas.push(`<li class="${falhou ? 'is-erro' : antigo ? 'is-alerta' : ''}" title="${esc(it.nome)}"><b>${NOMES[t]}</b>: relatório de ${dataCurta(it.mtime)}` +
          (falhou ? ' · não entrou (formato?), clique em Atualizar da nuvem depois de corrigir' : antigo ? ' · antigo' : '') + '</li>');
      });
      if (faltam.length) linhas.push(`<li class="is-alerta"><b>Não estão na nuvem</b>: ${faltam.join(', ')}</li>`);
      const erros = (extra && extra.erros) || [];
      caixa.innerHTML = '<p>Relatórios na nuvem</p><ul>' + linhas.join('') + '</ul>' +
        (erros.length ? '<p class="is-error">' + erros.map(esc).join('<br>') + '</p>' : '');
      caixa.hidden = false;
    };
  }
  css.textContent += '.nuvem-resumo{flex-basis:100%;font-size:12px;color:#6b6259}.nuvem-resumo p{margin:4px 0}.nuvem-resumo ul{margin:0;padding-left:18px;columns:2;column-gap:24px}' +
    '.nuvem-resumo li{break-inside:avoid}.nuvem-resumo li.is-alerta{color:#8a5a00}.nuvem-resumo li.is-erro,.nuvem-resumo .is-error{color:#b3261e}@media(max-width:640px){.nuvem-resumo ul{columns:1}}';

  root.Pasta = { ler, suportado, NOMES, classificar, lerNuvem, nuvemMudou, estadoNuvem, marcarNuvem, resumoNuvem };
})(window);
