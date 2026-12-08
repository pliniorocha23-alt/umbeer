// Aba "Valor Estoque": valoriza o estoque da revenda pelo custo médio das fábricas.
// Custo: arquivo "Custo Médio Pontual.xlsm" (pasta Pontual Fabricas), aba "Resumo de Custos":
// coluna A = Código (Promax) e coluna I = Custo Médio Geral, por unidade da Grade (cx, Dz, L…).
// Produtos de outros fornecedores (não Ambev): custo de compra do relatório 03.02.37_MKT (notas de entrada),
// média ponderada no período = soma do Total da nota ÷ soma da Qtde. Notas e produtos Ambev são ignorados.
// Estoque: SaldoDisponivel da Grade Cora + o que estiver em trânsito na aba Estoque (pedidos do Atlas ou digitado).
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const brl2 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const num1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const pct = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
  const CUSTO_KEY = 'marcacao_custo_medio';
  const COMPRAS_KEY = 'marcacao_compras_mkt';
  const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

  // dado salvo ilegível ou sem porCodigo (formato antigo) volta a "sem arquivo" em vez de quebrar a aba
  const temPorCodigo = v => window.Util.objeto(v) && window.Util.objeto(v.porCodigo);
  let custo = window.Util.lerSalvo(CUSTO_KEY, null, temPorCodigo);   // { lidoEm, porCodigo: { cod: custoMedioGeral } }
  let compras = null;   // { lidoEm, periodo, porCodigo: { cod: { custo, qtde, total, notas, fornecedor, ultima } } }
  compras = window.Util.lerSalvo(COMPRAS_KEY, null, temPorCodigo);
  let dados = { grade: null, transito: {}, previsao: [] };
  let busca = '';
  let ordem = { key: 'valor', dir: -1 };
  const filtros = {};   // coluna -> Set de valores exibidos permitidos (mesmo menu da aba Estoque)
  let totalGeral = 0;   // base do "% do valor"
  let ultima = null;    // linhas exibidas na última renderização (para exportar)

  function lerCusto(matriz) {
    const head = (matriz[0] || []).map(h => norm(h || ''));
    let iCod = head.indexOf('codigo'), iCusto = head.indexOf('customediogeral');
    if (iCod < 0) iCod = 0;          // coluna A
    if (iCusto < 0) iCusto = 8;      // coluna I
    const porCodigo = {};
    matriz.slice(1).forEach(r => {
      const cod = String(parseInt(r && r[iCod], 10));
      const v = Number(r && r[iCusto]);
      if (cod !== 'NaN' && v > 0) porCodigo[cod] = v;
    });
    if (!Object.keys(porCodigo).length) throw new Error('Nenhum custo encontrado. Confira se é o arquivo Custo Médio Pontual (Código na coluna A e Custo Médio Geral na coluna I).');
    return { lidoEm: new Date().toISOString(), porCodigo };
  }

  async function carregarCusto(file) {
    custo = lerCusto(await window.Xlsx.primeiraAba(await file.arrayBuffer()));
    window.Util.salvar(CUSTO_KEY, custo);
    render();
    return custo;
  }

  // 03.02.37 (notas de entrada): Produto, Qtde, Total, Nome (fornecedor), Dt. Operacao, Status
  function lerCompras(matriz) {
    const head = (matriz[0] || []).map(h => norm(h || ''));
    const idx = n => head.indexOf(norm(n));
    const C = { prod: idx('Produto'), qtde: idx('Qtde'), total: idx('Total'), forn: idx('Nome'), data: idx('Dt. Operacao'), status: idx('Status') };
    const falta = Object.entries(C).filter(([k, i]) => i < 0 && k !== 'status').map(([k]) => k);
    if (falta.length) throw new Error('Este arquivo não parece o relatório 03.02.37 (faltam colunas: ' + falta.join(', ') + ').');
    const produtos = window.PRODUTOS || {};
    const ehAmbev = (cod, forn) => (produtos[cod] || {}).fornecedor === 'AMBEV' || /ambev/i.test(forn);
    const porCodigo = {};
    let min = Infinity, max = -Infinity, ignoradas = 0;
    matriz.slice(1).forEach(r => {
      if (!r) return;
      const cod = String(parseInt(r[C.prod], 10));
      const q = Number(r[C.qtde]), total = Number(r[C.total]);
      const forn = String(r[C.forn] || '').trim();
      if (cod === 'NaN' || !(q > 0) || !(total > 0)) return;
      const st = C.status >= 0 ? String(r[C.status] || '').trim() : '';
      if (st && st !== 'E') return;   // só notas emitidas
      if (ehAmbev(cod, forn)) { ignoradas++; return; }
      const data = Number(r[C.data]);
      if (data) { min = Math.min(min, data); max = Math.max(max, data); }
      const o = porCodigo[cod] || (porCodigo[cod] = { qtde: 0, total: 0, notas: 0, fornecedor: forn, ultima: null });
      o.qtde += q; o.total += total; o.notas++;
      if (!o.ultima || data >= o.ultima.serial) o.ultima = { serial: data, custo: total / q, fornecedor: forn };
    });
    Object.values(porCodigo).forEach(o => { o.custo = o.total / o.qtde; });
    if (!Object.keys(porCodigo).length) throw new Error('Nenhuma compra de outro fornecedor encontrada no relatório.');
    const dt = n => n && isFinite(n) ? new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10).split('-').reverse().join('/') : '';
    return { lidoEm: new Date().toISOString(), periodo: [dt(min), dt(max)], ignoradasAmbev: ignoradas, porCodigo };
  }

  async function carregarCompras(file) {
    compras = lerCompras(await window.Xlsx.primeiraAba(await file.arrayBuffer()));
    window.Util.salvar(COMPRAS_KEY, compras);
    render();
    return compras;
  }

  // Custo de cada produto: Ambev pelo custo médio das fábricas, os demais pela compra (03.02.37)
  function custoDe(cod) {
    const forn = ((window.PRODUTOS || {})[cod] || {}).fornecedor;
    if (forn !== 'AMBEV' && compras && compras.porCodigo[cod]) {
      const c = compras.porCodigo[cod];
      return { valor: c.custo, fonte: 'Compra (03.02.37)', detalhe: `${c.notas} nota${c.notas > 1 ? 's' : ''} · ${c.fornecedor} · última ${brl2.format(c.ultima.custo)}` };
    }
    if (custo && custo.porCodigo[cod] != null) return { valor: custo.porCodigo[cod], fonte: 'Custo médio fábrica', detalhe: 'Custo Médio Geral' };
    return null;
  }

  // Por que o produto está sem custo e qual arquivo resolve (custo = Custo Médio Pontual, compras = 03.02.37)
  function motivoSemCusto(r) {
    if (r.fornecedor === 'AMBEV') return { txt: 'falta no Custo Médio', arquivo: 'custo' };
    if (!r.fornecedor) return { txt: 'fora do cadastro', arquivo: 'custo' };
    return { txt: 'sem compra no 03.02.37', arquivo: 'compras' };
  }

  function linhas() {
    const { grade, transito, previsao } = dados;
    if (!grade) return [];
    const produtos = window.PRODUTOS || {};
    const cobertura = {};
    previsao.forEach(r => { if (cobertura[r.cod] == null) cobertura[r.cod] = { dias: r.days, status: r.status }; });
    const cods = new Set([...Object.keys(grade).filter(c => grade[c].saldo > 0), ...Object.keys(transito).filter(c => transito[c] > 0)]);
    return [...cods].map(cod => {
      const g = grade[cod] || {};
      const cad = produtos[cod] || {};
      const fonte = custoDe(cod);
      const cm = fonte ? fonte.valor : null;
      const saldo = g.saldo || 0, tr = Number(transito[cod]) || 0;
      return {
        cod, nome: g.nome || cad.nome || cod, unidade: g.unidade || '', fornecedor: cad.fornecedor || '',
        saldo, transito: tr, custo: cm, fonte,
        valorSaldo: cm != null ? saldo * cm : null, valorTransito: cm != null ? tr * cm : null,
        valor: cm != null ? saldo * cm : null,
        cobertura: cobertura[cod] ? cobertura[cod].dias : null, status: cobertura[cod] ? cobertura[cod].status : null
      };
    });
  }

  // [chave, título, valor para ordenar, texto exibido (usado no filtro)]
  const COLS = [
    ['produto', 'Código/Produto', r => Number(r.cod), r => `${r.cod} - ${r.nome}`],
    ['fornecedor', 'Fornecedor', r => r.fornecedor, r => r.fornecedor || '-'],
    ['saldo', 'Saldo disponível', r => r.saldo, r => `${num1.format(r.saldo)} ${r.unidade}`],
    ['transito', 'Em trânsito', r => r.transito, r => r.transito ? `${num1.format(r.transito)} ${r.unidade}` : '-'],
    ['custo', 'Custo (unid.)', r => r.custo ?? -1, r => r.custo != null ? brl2.format(r.custo) : 'sem custo'],
    ['fonte', 'Fonte do custo', r => r.fonte ? r.fonte.fonte : 'zz', r => r.fonte ? r.fonte.fonte : motivoSemCusto(r).txt],
    ['valorSaldo', 'Valor do saldo', r => r.valorSaldo ?? -1, r => r.valorSaldo != null ? brl.format(r.valorSaldo) : '-'],
    ['valorTransito', 'Valor em trânsito', r => r.valorTransito ?? -1, r => r.valorTransito ? brl.format(r.valorTransito) : '-'],
    ['valor', 'Valor total', r => r.valor ?? -1, r => r.valor != null ? brl.format(r.valor) : '-'],
    ['part', '% do valor', r => r.valor ?? -1, r => r.valor != null && totalGeral ? pct.format(r.valor / totalGeral) : '-'],
    ['cobertura', 'Cobertura', r => r.cobertura ?? 999, r => r.cobertura != null ? `${num1.format(r.cobertura)} d` : '-']
  ];
  const col = k => COLS.find(c => c[0] === k);
  const funil = '<svg viewBox="0 0 24 24" width="12" height="12"><path d="M4 5h16l-6 7v6l-4 2v-8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

  // Linhas que passam pela busca e pelos filtros, menos o da coluna `exceto`
  function filtradas(todas, exceto) {
    const q = busca.trim().toLowerCase();
    return todas.filter(r => {
      if (q && !`${r.cod} ${r.nome} ${r.fornecedor}`.toLowerCase().includes(q)) return false;
      return Object.entries(filtros).every(([k, set]) => k === exceto || set.has(col(k)[3](r)));
    });
  }

  function abrirFiltro(k, anchor) {
    const todas = linhas();
    const [, titulo, ordenar, texto] = col(k);
    const amostra = new Map(todas.map(r => [texto(r), ordenar(r)]));
    const values = [...new Set(filtradas(todas, k).map(texto))].sort((a, b) => {
      const va = amostra.get(a), vb = amostra.get(b);
      return typeof va === 'string' ? va.localeCompare(vb, 'pt-BR') : va - vb;
    });
    window.ColFilter.open({
      anchor, title: titulo, values, current: filtros[k] || null,
      onApply: set => { if (set) filtros[k] = set; else delete filtros[k]; render(); },
      onSort: dir => { ordem = { key: k, dir }; render(); }
    });
  }

  // Resumo dos produtos sem custo, com atalho para ver a lista e para o arquivo que corrige cada caso
  function avisoSemCusto(semCusto) {
    if (!semCusto.length) return '';
    const n = { custo: 0, compras: 0, fora: 0 };
    semCusto.forEach(r => { const m = motivoSemCusto(r); n[m.txt === 'fora do cadastro' ? 'fora' : m.arquivo]++; });
    const partes = [n.custo && `${n.custo} Ambev fora do Custo Médio Pontual`, n.compras && `${n.compras} de outros fornecedores sem compra no 03.02.37`, n.fora && `${n.fora} fora do cadastro de produtos`].filter(Boolean);
    const saldo = semCusto.filter(r => r.saldo > 0).length;
    const btn = (attr, txt) => ` <button type="button" class="btn btn--outline btn--small" ${attr}>${txt}</button>`;
    const soSemCusto = filtros.custo && filtros.custo.size === 1 && filtros.custo.has('sem custo');
    return `<span class="data-info__avisos"><b>Sem custo (${semCusto.length})</b> · ${esc(partes.join(' · '))}. ${saldo} com saldo ficam fora do valor total.` +
      (soSemCusto ? '' : btn('data-sem-custo="lista"', 'Ver lista')) +
      (n.custo || n.fora ? btn('data-sem-custo="custo"', 'Enviar Custo Médio') : '') +
      (n.compras ? btn('data-sem-custo="compras"', 'Enviar 03.02.37') : '') + '</span>';
  }

  // Abre o balão de upload já no arquivo que falta
  function abrirUpload(arquivo) {
    const pop = $('uploadPopover'), botao = $('btnUpload'), campo = $(arquivo + 'File');
    if (!pop || !botao || !campo) return;
    const aba = $('tab-estoque');   // o botão de upload fica na aba Estoque
    if (aba && aba.getAttribute('aria-selected') !== 'true') aba.click();
    if (pop.hidden) botao.click();
    const item = campo.closest('.upload-item');
    if (item) item.scrollIntoView({ block: 'center' });
    campo.focus();
  }

  function render() {
    const tbody = $('valorRows');
    if (!tbody) return;
    $('valorHead').innerHTML = COLS.map(([k, t]) =>
      `<th data-key="${k}"${ordem.key === k ? ` aria-sort="${ordem.dir === 1 ? 'ascending' : 'descending'}"` : ''}><div class="th">` +
      `<span class="th__label" data-sort="${k}">${t}</span><i class="sort"></i>` +
      `<button type="button" class="th__filter${filtros[k] ? ' is-active' : ''}" data-filtro="${k}" aria-label="Filtrar ${t}">${funil}</button></div></th>`).join('');
    const nFiltros = Object.keys(filtros).length;
    $('btnValorLimpar').hidden = nFiltros === 0;
    $('btnValorLimpar').textContent = `Limpar filtros (${nFiltros})`;
    ultima = null;
    if ($('btnValorExportar')) $('btnValorExportar').disabled = true;

    if (!dados.grade || (!custo && !compras)) {
      const falta = [!dados.grade && 'Grade Cora', !custo && !compras && 'Custo Médio Pontual'].filter(Boolean).join(' e ');
      $('valorKpis').innerHTML = '';
      $('valorFonte').innerHTML = `<b>Faltam dados</b> · envie ${esc(falta)} pelo botão de upload da aba Estoque.`;
      tbody.innerHTML = `<tr><td class="empty" colspan="${COLS.length}">Envie ${esc(falta)} para calcular o valor do estoque.</td></tr>`;
      return;
    }

    const base = linhas();
    totalGeral = base.reduce((t, r) => t + (r.valor || 0), 0);
    const todas = filtradas(base, null);
    const total = todas.reduce((t, r) => t + (r.valor || 0), 0);
    const totSaldo = todas.reduce((t, r) => t + (r.valorSaldo || 0), 0);
    const totTr = todas.reduce((t, r) => t + (r.valorTransito || 0), 0);
    const semCusto = todas.filter(r => r.custo == null);
    const semCustoAmbev = semCusto.filter(r => r.fornecedor === 'AMBEV' || !r.fornecedor);
    const baixo = todas.filter(r => r.valor && r.cobertura != null && r.cobertura < 3).reduce((t, r) => t + r.valor, 0);
    const excesso = todas.filter(r => r.valor && r.cobertura != null && r.cobertura > 30).reduce((t, r) => t + r.valor, 0);

    $('valorKpis').innerHTML = [
      [todas.length < base.length ? 'Valor do estoque filtrado' : 'Valor total do estoque', brl.format(total), todas.length < base.length ? `${pct.format(totalGeral ? total / totalGeral : 0)} do total de ${brl.format(totalGeral)}` : `Grade Cora · ${num0.format(todas.length - semCusto.length)} produtos com custo`],
      ['Em trânsito', brl.format(totTr), 'Atlas e digitado · fora do total'],
      ['Acima de 30 dias de cobertura', brl.format(excesso), total ? `${pct.format(excesso / total)} do valor` : ''],
      ['Sem custo', `${semCusto.length} produtos`, semCustoAmbev.length ? `${semCustoAmbev.length} Ambev ou fora do cadastro` : 'todos de outros fornecedores']
    ].map(([t, v, s]) => `<div class="kpi"><span class="kpi__label">${esc(t)}</span><strong class="kpi__value">${esc(v)}</strong><span class="kpi__sub">${esc(s)}</span></div>`).join('');
    const nCompra = todas.filter(r => r.fonte && r.fonte.fonte.startsWith('Compra')).length;
    $('valorFonte').innerHTML = (custo ? `Produtos Ambev: <b>Custo Médio Geral</b> do Custo Médio Pontual (${Object.keys(custo.porCodigo).length} produtos). ` : '<b>Sem Custo Médio Pontual</b> para os produtos Ambev. ') +
      (compras ? `Outros fornecedores: <b>custo de compra</b> do 03.02.37 (${esc(compras.periodo.join(' a '))}, ${nCompra} produtos com saldo). ` : '<b>Sem 03.02.37</b> para os produtos de outros fornecedores. ') +
      'Valor do estoque = saldo da Grade Cora × custo (em trânsito é só informativo).' +
      (baixo ? ` Produtos com menos de 3 dias de cobertura somam ${esc(brl.format(baixo))}.` : '') + avisoSemCusto(semCusto);

    const get = (col(ordem.key) || col('valor'))[2];
    const lista = todas.slice()
      .sort((a, b) => { const va = get(a), vb = get(b); return (typeof va === 'string' ? va.localeCompare(vb, 'pt-BR') : va - vb) * ordem.dir; });

    ultima = lista;
    if ($('btnValorExportar')) $('btnValorExportar').disabled = !lista.length;
    tbody.innerHTML = lista.length ? lista.map(r => `<tr>
        <td title="${esc(r.nome)}">${esc(r.cod)} - ${esc(r.nome)}</td>
        <td>${r.fornecedor ? esc(r.fornecedor) : '<span class="muted">-</span>'}</td>
        <td class="num">${num1.format(r.saldo)} <span class="muted">${esc(r.unidade)}</span></td>
        <td class="num">${r.transito ? `${num1.format(r.transito)} <span class="muted">${esc(r.unidade)}</span>` : '<span class="muted">-</span>'}</td>
        <td class="num">${r.custo != null ? brl2.format(r.custo) : '<span class="cut" title="Sem custo médio (Ambev) nem compra no 03.02.37 (outros fornecedores)">sem custo</span>'}</td>
        <td>${r.fonte ? `<span class="${r.fonte.fonte.startsWith('Compra') ? 'supplier' : 'note'}" title="${esc(r.fonte.detalhe)}">${esc(r.fonte.fonte)}</span>` : `<span class="muted">${esc(motivoSemCusto(r).txt)}</span>`}</td>
        <td class="num">${r.valorSaldo != null ? brl.format(r.valorSaldo) : '-'}</td>
        <td class="num">${r.valorTransito ? brl.format(r.valorTransito) : '<span class="muted">-</span>'}</td>
        <td class="num"><b>${r.valor != null ? brl.format(r.valor) : '-'}</b></td>
        <td class="num">${r.valor != null && totalGeral ? `<span class="bar" style="--w:${Math.min(100, r.valor / totalGeral * 100 * 4)}%"></span>${pct.format(r.valor / totalGeral)}` : '-'}</td>
        <td class="num">${r.cobertura != null ? `<span class="status status--${r.status}"><span>${num1.format(r.cobertura)} d</span></span>` : '<span class="muted">-</span>'}</td>
      </tr>`).join('')
      : `<tr><td class="empty" colspan="${COLS.length}">Nenhum produto encontrado.</td></tr>`;
  }

  // Exporta o que está na tela (busca e filtros aplicados, mesma ordem) em .xlsx, gerado no navegador
  function exportar() {
    if (!ultima || !window.Xlsx || !window.Xlsx.criar) return;
    const r2 = v => v == null ? '' : Math.round(v * 100) / 100;
    const linhas = [['Código', 'Produto', 'Fornecedor', 'Unidade', 'Saldo disponível', 'Em trânsito', 'Custo (unid.)', 'Fonte do custo', 'Valor do saldo', 'Valor em trânsito', 'Valor total', '% do valor', 'Cobertura (dias)']];
    ultima.forEach(r => linhas.push([/^\d+$/.test(r.cod) ? Number(r.cod) : r.cod, r.nome, r.fornecedor, r.unidade, r2(r.saldo), r2(r.transito), r2(r.custo),
      r.fonte ? r.fonte.fonte : 'Sem custo: ' + motivoSemCusto(r).txt, r2(r.valorSaldo), r2(r.valorTransito), r2(r.valor),
      r.valor != null && totalGeral ? Math.round(r.valor / totalGeral * 10000) / 10000 : '', r.cobertura != null ? Math.round(r.cobertura * 10) / 10 : '']));
    linhas.push([], ['', 'Total (' + ultima.length + ' produtos)', '', '', '', '', '', '', r2(ultima.reduce((t, r) => t + (r.valorSaldo || 0), 0)), r2(ultima.reduce((t, r) => t + (r.valorTransito || 0), 0)), r2(ultima.reduce((t, r) => t + (r.valor || 0), 0))]);
    const d = new Date(), p = n => String(n).padStart(2, '0');
    const url = URL.createObjectURL(window.Xlsx.criar(linhas, { aba: 'Valor Estoque', largura: 18 }));
    const link = document.createElement('a');
    link.href = url; link.download = `Valor Estoque ${p(d.getDate())}.${p(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}.xlsx`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function atualizar(grade, transito, previsao) {
    dados = { grade, transito: transito || {}, previsao: previsao || [] };
    render();
  }

  function iniciar() {
    if (!$('valorRows')) return;
    $('valorBusca').addEventListener('input', e => { busca = e.target.value; render(); });
    if ($('btnValorExportar')) $('btnValorExportar').addEventListener('click', exportar);
    $('btnValorLimpar').addEventListener('click', () => { Object.keys(filtros).forEach(k => delete filtros[k]); render(); });
    $('valorFonte').addEventListener('click', e => {
      const b = e.target.closest('[data-sem-custo]');
      if (!b) return;
      e.stopPropagation();   // senão o clique fora do balão fecha o upload recém-aberto
      const acao = b.dataset.semCusto;
      if (acao === 'lista') { filtros.custo = new Set(['sem custo']); ordem = { key: 'saldo', dir: -1 }; render(); }
      else abrirUpload(acao);
    });
    $('valorHead').addEventListener('click', e => {
      const f = e.target.closest('[data-filtro]');
      if (f) { abrirFiltro(f.dataset.filtro, f); return; }
      const th = e.target.closest('[data-sort]');
      if (!th) return;
      const k = th.dataset.sort;
      ordem = ordem.key === k ? { key: k, dir: -ordem.dir } : { key: k, dir: k === 'produto' || k === 'fornecedor' || k === 'cobertura' ? 1 : -1 };
      render();
    });
  }

  const filtro = { colunas: () => COLS.map(([k, t]) => [k, t]), abrir: abrirFiltro };   // versão celular
  window.ValorEstoque = { custoDe, atualizar, iniciar, carregarCusto, lerCusto, carregarCompras, lerCompras, filtro };
})();
