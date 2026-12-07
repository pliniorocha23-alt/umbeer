// Aba "Pedidos em Trânsito": lê o relatório listagem_pedidos_atlas.csv (Atlas, pedidos de D-1 até D+2).
// Situação pela Data Puxada: antes de hoje = em trânsito (já saiu da fábrica), hoje = puxada hoje, depois = marcado.
// Quantidades: as do pedido (Qtde Pallets/QtdeSKUs/Qtde Hecto - Item), cuja soma fecha o tamanho do pedido.
// As colunas "- Marcado" não servem para somar: ficam zeradas nos complementos e o Atlas repete o total do produto
// no dia em cada pedido (SKOL GFA 1L em 2 carretas = 56 nas duas linhas). Aparecem só como referência na visão por pedido.
// Pedidos cancelados ficam fora dos totais.
// Código Produto do Atlas = CodProdDV; convertido para o Promax pelo cadastro (produtos.js).
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const num1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const KEY = 'marcacao_pedidos_atlas';
  const VISAO_KEY = 'marcacao_transito_visao';
  const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const n = s => Number(String(s == null ? '' : s).trim().replace(/\./g, '').replace(',', '.')) || 0;
  const chave = d => d ? d.split('/').reverse().join('') : '';   // dd/mm/aaaa -> aaaammdd (ordena)

  let dados = null;   // { lidoEm, itens: [...] }
  dados = window.Util.lerSalvo(KEY, null, v => Array.isArray(v.itens));   // dado ilegível ou em formato antigo: tela fica como sem listagem
  let visao = 'produto';
  try { visao = localStorage.getItem(VISAO_KEY) || 'produto'; } catch (e) { window.Util.falha('ler a visão escolhida em Pedidos em trânsito', e); }
  if (visao !== 'produto' && visao !== 'pedido') visao = 'produto';
  let busca = '';
  let cancelados = false;
  const ordens = { produto: { key: 'total', dir: -1 }, pedido: { key: 'data', dir: 1 } };
  const filtros = { produto: {}, pedido: {} };

  function lerPedidos(text) {
    const bruto = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
    // Separador: o que mais aparece no cabeçalho (; tabulação ou vírgula). Campos entre aspas podem conter o separador.
    const sep = [';', '\t', ','].map(s => [s, (bruto[0] || '').split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const dividir = l => { const o = []; let c = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { o.push(c); c = ''; } else c += ch; } o.push(c); return o; };
    const linhas = bruto.map(dividir);
    const head = (linhas.shift() || []).map(norm);
    const idx = nome => head.indexOf(norm(nome));
    const C = {
      data: idx('Data Puxada'), fabrica: idx('Fábrica'), placa: idx('Placa Veículo'), viagem: idx('Numero da Viagem'),
      pedido: idx('Nº - Pedido'), origem: idx('Origem - Pedido'), stPedido: idx('Status - Pedido'), stItem: idx('Status - Item'),
      cod: idx('Código Produto'), nome: idx('Produto - Item'),
      pl: idx('Qtde Pallets - Item'), plM: idx('Qtde Pallets - Item - Marcado'),
      sku: idx('QtdeSKUs - Item'), skuM: idx('QtdeSKUs - Item - Marcado'),
      hl: idx('Qtde Hecto - Item'), hlM: idx('Qtde Hecto - Item - Marcado'),
      tipo: idx('Complemento - Item'), realoc: idx('Realocação - Item'), criacao: idx('Data Criação - Pedido')
    };
    const falta = ['data', 'pedido', 'cod', 'pl', 'sku'].filter(k => C[k] < 0);
    if (falta.length) {
      const NOMES = { data: 'Data Puxada', pedido: 'Nº - Pedido', cod: 'Código Produto', pl: 'Qtde Pallets - Item', sku: 'QtdeSKUs - Item' };
      throw new Error('Este arquivo não parece a listagem de pedidos do Atlas. Faltam as colunas: ' + falta.map(k => NOMES[k]).join(', ') + '.');
    }
    const produtos = window.PRODUTOS || {};
    const porDv = {};
    Object.keys(produtos).forEach(k => { if (produtos[k].dv) porDv[produtos[k].dv] = k; });
    const v = (r, k) => C[k] >= 0 ? String(r[C[k]] == null ? '' : r[C[k]]).trim() : '';
    const itens = linhas.filter(r => v(r, 'pedido')).map(r => {
      const dv = v(r, 'cod');
      const promax = porDv[dv] || '';
      return {
        data: v(r, 'data'), fabrica: v(r, 'fabrica'), placa: v(r, 'placa'), viagem: v(r, 'viagem'),
        pedido: v(r, 'pedido').replace(/^'/, ''), origem: v(r, 'origem'), stPedido: v(r, 'stPedido'), stItem: v(r, 'stItem'),
        dv, promax, nome: promax ? (produtos[promax].nome || v(r, 'nome')) : v(r, 'nome'),
        pl: n(v(r, 'pl')), plM: n(v(r, 'plM')), sku: n(v(r, 'sku')), skuM: n(v(r, 'skuM')), hl: n(v(r, 'hl')), hlM: n(v(r, 'hlM')),
        tipo: v(r, 'tipo'), realoc: v(r, 'realoc'), criacao: v(r, 'criacao')
      };
    });
    if (!itens.length) throw new Error('Nenhum pedido encontrado na listagem do Atlas.');
    return { lidoEm: new Date().toISOString(), itens };
  }


  async function carregar(file) {
    dados = lerPedidos(await window.Util.lerTexto(file));   // UTF-8 ou Latin-1
    dataPuxada = null; montarData();
    window.Util.salvar(KEY, dados);
    Object.values(filtros).forEach(f => Object.keys(f).forEach(k => delete f[k]));
    render();
    return resumo();
  }

  // Hoje (data local) e posição de cada data de puxada: D-1, D0, D+1…
  // "Hoje" do portal = Data da puxada (campo da aba Estoque). Padrão: o dia de hoje do relógio se houver
  // pedidos nessa data no Atlas; senão a próxima data da listagem; senão a última.
  const fmtData = d => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  let dataPuxada = null, aoMudar = null;
  const hojeReal = () => fmtData(new Date());
  const hojeChave = () => chave(dataPuxada || hojeReal());
  function relativo(data) {
    const p = s => { const [d, m, a] = s.split('/').map(Number); return new Date(a, m - 1, d); };
    // Conta dias de puxada (seg a sáb), como nas Cotas: de sábado para segunda é D+1, não D+2. O domingo só conta se for a própria data.
    const alvo = p(data), x = p(hojeReal()), passo = alvo > x ? 1 : -1;
    let dias = 0;
    while (x.getTime() !== alvo.getTime()) { x.setDate(x.getDate() + passo); if (x.getDay() !== 0 || x.getTime() === alvo.getTime()) dias += passo; }
    return dias === 0 ? 'D0' : dias > 0 ? `D+${dias}` : `D${dias}`;
  }
  const SITUACAO = { transito: 'Em trânsito', hoje: 'Puxada hoje', marcado: 'Marcado' };
  const situacao = data => { const k = chave(data), h = hojeChave(); return k < h ? 'transito' : k === h ? 'hoje' : 'marcado'; };
  // "Puxada hoje" só quando a data é mesmo o dia de hoje; na data escolhida para a puxada (D+1/D+2) o texto diz isso.
  const rotulo = data => { const s = situacao(data); return s === 'hoje' && chave(data) !== chave(hojeReal()) ? 'Na data da puxada' : SITUACAO[s]; };
  const ativo = it => it.stPedido !== 'Cancelado';
  const itensVisiveis = () => (dados ? dados.itens : []).filter(it => cancelados || ativo(it));
  const datas = () => [...new Set((dados ? dados.itens : []).filter(ativo).map(it => it.data))].sort((a, b) => chave(a).localeCompare(chave(b)));
  const nomeProduto = r => r.promax ? `${r.promax} - ${r.nome}` : `${r.dv} - ${r.nome}`;
  const fabricaCurta = f => f.replace(/^\d+\s*-\s*/, '');

  // A puxada é sempre D+1 ou D+2 (seg a sáb): cota subida no D0 costuma dar errado porque o carro ainda sai da revenda.
  const diaUtil = n => { const x = new Date(); x.setHours(0, 0, 0, 0); while (n > 0) { x.setDate(x.getDate() + 1); if (x.getDay() !== 0) n--; } return fmtData(x); };
  const dataPadrao = () => diaUtil(1);
  function montarData() {
    const sel = $('pullDate');
    if (!sel) return;
    const op = [diaUtil(1), diaUtil(2)];
    if (!op.includes(dataPuxada)) dataPuxada = dataPadrao();
    sel.innerHTML = op.map((d, i) => `<option value="${d}"${d === dataPuxada ? ' selected' : ''}>${d} (D+${i + 1})</option>`).join('');
    sel.title = 'A puxada é sempre D+1 ou D+2: no D0 o carro ainda sai da revenda. Pedidos do Atlas de datas anteriores contam como em trânsito.';
  }

  function resumo() {
    const ativos = dados.itens.filter(ativo);
    return {
      pedidos: new Set(ativos.map(it => it.pedido)).size,
      cancelados: new Set(dados.itens.filter(it => !ativo(it)).map(it => it.pedido)).size,
      datas: datas()
    };
  }

  // Visão por produto: uma linha por produto, paletes marcados em cada data de puxada
  function porProduto() {
    const m = new Map();
    itensVisiveis().forEach(it => {
      const k = it.promax || 'dv' + it.dv;
      const o = m.get(k) || { promax: it.promax, dv: it.dv, nome: it.nome, fabricas: new Set(), porData: {}, pl: 0, sku: 0, hl: 0, transito: 0, futuro: 0 };
      o.fabricas.add(fabricaCurta(it.fabrica));
      o.porData[it.data] = (o.porData[it.data] || 0) + it.pl;
      o.pl += it.pl; o.sku += it.sku; o.hl += it.hl;
      if (situacao(it.data) === 'transito') o.transito += it.pl; else o.futuro += it.pl;
      m.set(k, o);
    });
    return [...m.values()].map(o => ({ ...o, fabrica: [...o.fabricas].sort().join(', ') }));
  }

  const badge = data => { const s = situacao(data); return `<span class="sit sit--${s}">${rotulo(data)}</span>`; };
  const dataRel = d => `${d.slice(0, 5)} (${relativo(d)})`;
  const qtd = (v, casas) => v ? (casas ? num1 : num0).format(v) : '<span class="muted">-</span>';

  // [chave, título, ordenar, texto (filtro), html]
  function colunas() {
    if (visao === 'pedido') return [
      ['situacao', 'Situação', r => chave(r.data), r => rotulo(r.data), r => badge(r.data)],
      ['data', 'Data puxada', r => chave(r.data), r => dataRel(r.data), r => esc(dataRel(r.data))],
      ['fabrica', 'Fábrica', r => r.fabrica, r => r.fabrica, r => esc(r.fabrica)],
      ['pedido', 'Nº pedido', r => r.pedido, r => r.pedido, r => `<span title="Viagem ${esc(r.viagem)}${r.placa ? ' · placa ' + esc(r.placa) : ''}">${esc(r.pedido)}</span>`],
      ['status', 'Status pedido', r => r.stPedido, r => r.stPedido || '-', r => r.stPedido === 'Cancelado' ? `<span class="cut">Cancelado</span>` : esc(r.stPedido) + (r.stItem && r.stItem !== 'Transporte aceito' ? ` <span class="note">${esc(r.stItem)}</span>` : '')],
      ['origem', 'Origem', r => r.origem, r => r.origem || '-', r => esc(r.origem)],
      ['produto', 'Código/Produto', r => Number(r.promax || r.dv), nomeProduto, r => `<span title="${esc(r.nome)} · cód. Atlas ${esc(r.dv)}">${esc(nomeProduto(r))}</span>${r.promax ? '' : ' <span class="cut" title="Código do Atlas fora do cadastro">sem Promax</span>'}`],
      ['tipo', 'Tipo do item', r => r.tipo, r => r.tipo || '-', r => esc(r.tipo)],
      ['pl', 'Paletes', r => r.pl, r => num1.format(r.pl), r => `<b>${qtd(r.pl, 1)}</b>`],
      ['sku', 'Qtd SKU', r => r.sku, r => num0.format(r.sku), r => qtd(r.sku)],
      ['hl', 'HL', r => r.hl, r => num1.format(r.hl), r => qtd(r.hl, 1)],
      ['plM', 'Paletes marcados<br>(ref. Atlas)', r => r.plM, r => num1.format(r.plM), r => `<span class="muted" title="Coluna Marcado do Atlas: zerada nos complementos e repetida quando o produto está em mais de um pedido no dia">${r.plM ? num1.format(r.plM) : '-'}</span>`],
      ['realoc', 'Realocação', r => r.realoc, r => r.realoc || '-', r => r.realoc === 'Sim' ? '<span class="note">Sim</span>' : esc(r.realoc)]
    ];
    return [
      ['produto', 'Código/Produto', r => Number(r.promax || r.dv), nomeProduto, r => `<span title="${esc(r.nome)} · cód. Atlas ${esc(r.dv)}">${esc(nomeProduto(r))}</span>${r.promax ? '' : ' <span class="cut" title="Código do Atlas fora do cadastro">sem Promax</span>'}`],
      ['fabrica', 'Fábrica', r => r.fabrica, r => r.fabrica, r => esc(r.fabrica)],
      ...datas().map(d => ['d' + chave(d), `Paletes ${d.slice(0, 5)}<br>(${relativo(d)})`, r => r.porData[d] || 0, r => num1.format(r.porData[d] || 0), r => qtd(r.porData[d], 1)]),
      ['total', 'Total paletes', r => r.pl, r => num1.format(r.pl), r => `<b>${qtd(r.pl, 1)}</b>`],
      ['transito', 'Em trânsito<br>(paletes)', r => r.transito, r => num1.format(r.transito), r => qtd(r.transito, 1)],
      ['futuro', 'Puxada hoje e marcado<br>(paletes)', r => r.futuro, r => num1.format(r.futuro), r => qtd(r.futuro, 1)],
      ['hl', 'HL', r => r.hl, r => num1.format(r.hl), r => qtd(r.hl, 1)]
    ];
  }
  const col = k => colunas().find(c => c[0] === k);
  const TEXTO = ['produto', 'fabrica', 'pedido', 'status', 'situacao', 'data', 'origem', 'tipo', 'realoc'];   // colunas de texto (A → Z, alinhadas à esquerda)
  const linhasBase = () => visao === 'pedido' ? itensVisiveis() : porProduto();
  const funil = '<svg viewBox="0 0 24 24" width="12" height="12"><path d="M4 5h16l-6 7v6l-4 2v-8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

  function filtradas(todas, exceto) {
    const q = busca.trim().toLowerCase();
    const f = filtros[visao];
    return todas.filter(r => {
      if (q && !`${r.promax} ${r.dv} ${r.nome} ${r.pedido || ''} ${r.fabrica}`.toLowerCase().includes(q)) return false;
      return Object.entries(f).every(([k, set]) => k === exceto || !col(k) || set.has(col(k)[3](r)));
    });
  }

  function abrirFiltro(k, anchor) {
    const todas = linhasBase();
    const [, titulo, ordenar, texto] = col(k);
    const amostra = new Map(todas.map(r => [texto(r), ordenar(r)]));
    const values = [...new Set(filtradas(todas, k).map(texto))].sort((a, b) => {
      const va = amostra.get(a), vb = amostra.get(b);
      return typeof va === 'string' ? va.localeCompare(vb, 'pt-BR') : va - vb;
    });
    window.ColFilter.open({
      anchor, title: titulo.replace(/<br>/g, ' '), values, current: filtros[visao][k] || null,
      onApply: set => { if (set) filtros[visao][k] = set; else delete filtros[visao][k]; render(); },
      onSort: dir => { ordens[visao] = { key: k, dir }; render(); }
    });
  }

  function renderKpis() {
    const ativos = dados.itens.filter(ativo);
    const soma = (lista, c) => lista.reduce((t, it) => t + it[c], 0);
    const cards = datas().map(d => {
      const its = ativos.filter(it => it.data === d);
      const peds = new Set(its.map(it => it.pedido)).size;
      const fabs = [...new Set(its.map(it => fabricaCurta(it.fabrica)))].join(', ');
      return [`${d.slice(0, 5)} (${relativo(d)}) · ${rotulo(d)}`, `${num1.format(soma(its, 'pl'))} paletes`,
        `${peds} pedido${peds > 1 ? 's' : ''} · ${num0.format(soma(its, 'hl'))} HL · ${fabs}`, situacao(d)];
    });
    $('transitoKpis').innerHTML = cards.map(([t, v, s, sit]) =>
      `<div class="kpi kpi--${sit}"><span class="kpi__label">${esc(t)}</span><strong class="kpi__value">${esc(v)}</strong><span class="kpi__sub">${esc(s)}</span></div>`).join('');
  }

  function render() {
    const tbody = $('transitoRows');
    if (!tbody) return;
    document.querySelectorAll('#transitoVisao [data-visao]').forEach(b => {
      const on = b.dataset.visao === visao;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const cols = colunas();
    const ordem = ordens[visao];
    const f = filtros[visao];
    montarData();
    $('transitoCols').innerHTML = cols.map(([k]) => `<col style="width:${{ produto: 380, fabrica: visao === 'pedido' ? 190 : 230, pedido: 200, status: 170, situacao: 130, data: 130, origem: 130, tipo: 160 }[k] || 120}px">`).join('');
    $('transitoHead').innerHTML = cols.map(([k, t]) =>
      `<th data-key="${k}"${ordem.key === k ? ` aria-sort="${ordem.dir === 1 ? 'ascending' : 'descending'}"` : ''}><div class="th">` +
      `<span class="th__label" data-sort="${k}">${t}</span><i class="sort"></i>` +
      `<button type="button" class="th__filter${f[k] ? ' is-active' : ''}" data-filtro="${k}" aria-label="Filtrar ${t.replace(/<br>/g, ' ')}">${funil}</button></div></th>`).join('');
    const nFiltros = Object.keys(f).length;
    $('btnTransitoLimpar').hidden = nFiltros === 0;
    $('btnTransitoLimpar').textContent = `Limpar filtros (${nFiltros})`;

    if (!dados) {
      $('transitoKpis').innerHTML = '';
      $('transitoFonte').innerHTML = '<b>Sem listagem de pedidos</b> · envie o listagem_pedidos_atlas pelo botão de upload da aba Estoque.';
      tbody.innerHTML = `<tr><td class="empty" colspan="${cols.length}">Envie a Listagem de Pedidos Atlas (pedidos de D-1 até D+2) para ver o que está em trânsito e o que já foi marcado.</td></tr>`;
      return;
    }
    renderKpis();
    const r = resumo();
    const semPromax = new Set(dados.itens.filter(it => !it.promax).map(it => it.dv)).size;
    $('transitoFonte').innerHTML = `Listagem Atlas lida em <b>${esc(new Date(dados.lidoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))}</b> · ` +
      `${r.pedidos} pedidos ativos` + (r.cancelados ? `, ${r.cancelados} cancelado${r.cancelados > 1 ? 's' : ''} ${cancelados ? 'exibidos' : 'fora dos totais'}` : '') +
      `. Quantidades = as do pedido. <b>Em trânsito</b> = data de puxada antes de hoje.` +
      (semPromax ? ` ${semPromax} código${semPromax > 1 ? 's' : ''} do Atlas sem Promax no cadastro.` : '');

    const get = (col(ordem.key) || cols[0])[2];
    const lista = filtradas(linhasBase(), null).sort((a, b) => {
      const va = get(a), vb = get(b);
      return (typeof va === 'string' ? va.localeCompare(vb, 'pt-BR') : va - vb) * ordem.dir;
    });
    tbody.innerHTML = lista.length ? lista.map(r => `<tr${r.stPedido === 'Cancelado' ? ' class="is-off"' : ''}>` +
      cols.map(([k, , , , html]) => `<td${TEXTO.includes(k) ? '' : ' class="num"'}>${html(r)}</td>`).join('') + '</tr>').join('')
      : `<tr><td class="empty" colspan="${cols.length}">Nenhum item encontrado.</td></tr>`;
  }

  function iniciar() {
    if (!$('transitoRows')) return;
    if ($('pullDate')) $('pullDate').addEventListener('change', e => { dataPuxada = e.target.value; render(); if (aoMudar) aoMudar(); });
    $('transitoBusca').addEventListener('input', e => { busca = e.target.value; render(); });
    $('transitoCancelados').addEventListener('change', e => { cancelados = e.target.checked; render(); });
    $('btnTransitoLimpar').addEventListener('click', () => { Object.keys(filtros[visao]).forEach(k => delete filtros[visao][k]); render(); });
    $('transitoVisao').addEventListener('click', e => {
      const b = e.target.closest('[data-visao]');
      if (!b || b.dataset.visao === visao) return;
      visao = b.dataset.visao;
      try { localStorage.setItem(VISAO_KEY, visao); } catch (err) { window.Util.falha('salvar a visão escolhida em Pedidos em trânsito', err); }
      render();
    });
    $('transitoHead').addEventListener('click', e => {
      const fb = e.target.closest('[data-filtro]');
      if (fb) { abrirFiltro(fb.dataset.filtro, fb); return; }
      const th = e.target.closest('[data-sort]');
      if (!th) return;
      const k = th.dataset.sort;
      const o = ordens[visao];
      ordens[visao] = o.key === k ? { key: k, dir: -o.dir } : { key: k, dir: TEXTO.includes(k) ? 1 : -1 };
      render();
    });
    render();
  }

  // Para a aba Estoque: { promax: { qtd, detalhe } } na unidade da Grade/CORA.
  // Unidade: paletes do pedido × paletização do cadastro (o Atlas conta caixa onde a Grade conta dúzia, ex. 600 ml:
  // 42 cx por palete no Atlas, 84 Dz no cadastro). Sem paletização, usa a QtdeSKUs.
  // ate: 'transito' = puxados antes de hoje; 'hoje' = + puxada de hoje; 'todos' = + marcados dos próximos dias.
  const INCLUI = { transito: ['transito'], hoje: ['transito', 'hoje'], todos: ['transito', 'hoje', 'marcado'] };
  function paraEstoque(ate) {
    const out = {};
    if (!dados || !INCLUI[ate]) return out;
    // paletização igual à da aba Estoque: a do Cadastro de Produtos quando preenchida, senão a da base
    const produtos = window.CadLigacao ? window.CadLigacao.produtos() : window.PRODUTOS || {};
    dados.itens.filter(it => ativo(it) && it.promax && INCLUI[ate].includes(situacao(it.data))).forEach(it => {
      const porPalete = (produtos[it.promax] || {}).paletes;
      const q = porPalete > 0 && it.pl > 0 ? it.pl * porPalete : it.sku;
      if (!q) return;
      const o = out[it.promax] || (out[it.promax] = { qtd: 0, porData: {} });
      o.qtd += q;
      o.porData[it.data] = (o.porData[it.data] || 0) + it.pl;
    });
    Object.values(out).forEach(o => {
      o.detalhe = Object.entries(o.porData).sort((a, b) => chave(a[0]).localeCompare(chave(b[0])))
        .map(([d, pl]) => `${d.slice(0, 5)} (${relativo(d)}): ${num1.format(pl)} PL`).join(' · ');
    });
    return out;
  }
  // Paletes por data de puxada (pedidos ativos), com D0 = hoje; para a página Início
  function porDia() {
    const m = new Map();
    (dados ? dados.itens : []).filter(ativo).forEach(it => m.set(it.data, (m.get(it.data) || 0) + it.pl));
    return [...m.entries()].sort((a, b) => chave(a[0]).localeCompare(chave(b[0]))).map(([data, pl]) => ({ data, rel: relativo(data), pl }));
  }
  const temDados = () => !!dados;

  const filtro = { colunas: () => colunas().map(([k, t]) => [k, t.replace(/<br>/g, ' ')]), abrir: abrirFiltro };   // versão celular
  window.PedidosTransito = { porDia, aoMudarData: f => { aoMudar = f; }, dataPuxada: () => dataPuxada || dataPadrao(), carregar, lerPedidos, iniciar, filtro, paraEstoque, temDados };
})();
