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
  const aplicados = () => { try { return JSON.parse(localStorage.getItem(CHAVE_NUVEM) || '{}'); } catch (e) { return {}; } };
  async function indiceNuvem() {
    const r = await fetch('/api/dados', { credentials: 'same-origin', cache: 'no-store' });
    if (r.status === 401) throw new Error('Sessão expirada. Entre de novo.');
    if (!r.ok) throw new Error('A nuvem de relatórios ainda não está ligada neste endereço.');
    return r.json();
  }
  // Há relatório novo? (só consulta o índice; não baixa nada)
  async function nuvemMudou() {
    try { const ind = await indiceNuvem(), ap = aplicados(); return Object.keys(ind).some(t => ind[t].enviadoEm !== ap[t]); } catch (e) { return false; }
  }
  // Mesmo formato de ler(): { pasta, escolhidos, ignorados, total } + iguais (já aplicados) e atualizadoEm.
  async function lerNuvem(forcar) {
    const ind = await indiceNuvem(), ap = aplicados(), escolhidos = {}, iguais = [];
    const tipos = Object.keys(ind);
    if (!tipos.length) throw new Error('Ainda não há relatórios na nuvem. Rode o programa de envio no computador.');
    for (const t of tipos) {
      if (!forcar && ap[t] === ind[t].enviadoEm) { iguais.push(t); continue; }
      const r = await fetch('/api/dados?tipo=' + encodeURIComponent(t), { credentials: 'same-origin', cache: 'no-store' });
      if (!r.ok) throw new Error('Falha ao baixar o relatório ' + (NOMES[t] || t) + '.');
      const buf = await r.arrayBuffer();
      escolhidos[t] = { file: new File([buf], ind[t].nome, { lastModified: ind[t].mtime }), caminho: ind[t].nome, enviadoEm: ind[t].enviadoEm };
    }
    const ult = Math.max(...tipos.map(t => Date.parse(ind[t].enviadoEm) || 0));
    return { pasta: 'nuvem', escolhidos, ignorados: [], total: tipos.length, iguais, atualizadoEm: ult };
  }
  const marcarNuvem = r => { const ap = aplicados(); Object.keys(r.escolhidos).forEach(t => { if (r.escolhidos[t].enviadoEm) ap[t] = r.escolhidos[t].enviadoEm; }); try { localStorage.setItem(CHAVE_NUVEM, JSON.stringify(ap)); } catch (e) {} };

  root.Pasta = { ler, suportado, NOMES, classificar, lerNuvem, nuvemMudou, marcarNuvem };
})(window);
