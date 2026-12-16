(function () {
  const STATUS = {
    baixo:   { label: 'Estoque baixo', order: 0 },
    atencao: { label: 'Atenção',       order: 1 },
    ok:      { label: 'Estoque ok',    order: 2 },
    semgiro: { label: 'Sem giro',      order: 3 }
  };
  const num = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

  // Dados enviados pelo balão de upload (ficam salvos neste navegador)
  const DEMANDA_KEY = 'marcacao_demanda_cora';
  const GRADE_KEY = 'marcacao_grade_cora';
  const MALHA_KEY = 'marcacao_malha';
  const TRANSITO_KEY = 'marcacao_transito';
  const OBJETIVO_KEY = 'marcacao_objetivo_padrao';
  const load = (k, fallback, valido) => window.Util.lerSalvo(k, fallback, valido);   // dado ilegível ou em formato antigo volta ao padrão
  const eObj = window.Util.objeto;
  const save = (k, v) => window.Util.salvar(k, v);   // devolve false (e marca Util.armazenamentoCheio) se o navegador encher

  let demanda = load(DEMANDA_KEY, null, v => eObj(v) && eObj(v.porCodigo));   // { periodo, porCodigo: { cod: { nome, demandaDia, unidade, cortes, demanda } } }
  let grade = load(GRADE_KEY, null, eObj);       // { cod: { nome, unidade, saldo, … } }
  let malha = load(MALHA_KEY, null, v => eObj(v) && eObj(v.porCodigo));       // { data, porCodigo: { cod: [{ fabrica, malhaUn, malhaPl, pca }] } }
  const transito = load(TRANSITO_KEY, {}, eObj); // digitado na tabela: { cod: quantidade na unidade do produto }
  // Em trânsito vindo da Listagem de Pedidos Atlas (aba Pedidos em Trânsito). O que for digitado na tabela
  // vale no lugar do Atlas para aquele produto; apagar o campo volta ao valor do Atlas.
  const ATLAS_KEY = 'marcacao_transito_atlas';
  let atlasAte = load(ATLAS_KEY, 'hoje');   // 'transito' | 'hoje' | 'todos' | 'nao'
  let atlas = {};                           // { cod: { qtd, detalhe } }
  function transitoEfetivo() {
    atlas = window.PedidosTransito ? window.PedidosTransito.paraEstoque(atlasAte) : {};
    const t = {};
    Object.entries(atlas).forEach(([c, o]) => { t[c] = o.qtd; });
    return Object.assign(t, transito);
  }
  let objetivoPadrao = load(OBJETIVO_KEY, 8);

  // ---------- Curva ABC ----------
  // Ordena os produtos pelo que foi vendido no período do CORA (sem os cortes) e acumula:
  // até 70% do total = A, até 90% = B, o resto = C. Critério: volume em HL ou faturamento.
  // O CORA não traz preço, então o faturamento é a quantidade vendida × custo da aba Valor Estoque.
  // "tri": volume HL dos 3 últimos meses com venda no relatório 05.12 (Promax, um mês por coluna).
  const CURVA_KEY = 'marcacao_curva_criterio';
  const TRI_KEY = 'marcacao_vendas_tri';
  let tri = load(TRI_KEY, null, v => eObj(v) && Array.isArray(v.meses) && eObj(v.porCodigo));   // { meses: ['Julho', …], porCodigo: { cod: [hl por mês] } }
  const mesesTri = () => tri ? tri.meses.slice(-3) : [];
  const CRITERIOS = {
    tri: 'volume HL dos 3 últimos meses (05.12)',
    hl: 'volume HL vendido no CORA',
    faturamento: 'faturamento (qtd vendida × custo)'
  };

  // A leitura do 05.12 fica no previsao.js (Previsao.lerTri), junto das outras leituras, para entrar nos testes (testes.html)
  const lerTri = window.Previsao.lerTri;
  let criterio = load(CURVA_KEY, tri ? 'tri' : 'hl');
  if (!CRITERIOS[criterio]) criterio = 'hl';
  let curva = new Map();   // cod Promax -> { classe, valor, pct, acum, pos }
  function calcCurva() {
    curva = new Map();
    let itens;
    if (criterio === 'tri') {
      if (!tri) return;
      itens = Object.entries(tri.porCodigo).map(([cod, v]) => ({ cod, valor: v.slice(-3).reduce((t, x) => t + x, 0) }));
    } else {
    if (!demanda) return;
    const custoDe = window.ValorEstoque && window.ValorEstoque.custoDe;
    itens = Object.entries(demanda.porCodigo).map(([cod, d]) => {
      const vendida = d.atendida != null ? d.atendida : (d.demanda || 0) - (d.cortes || 0);
      if (criterio === 'hl') return { cod, valor: d.hl != null ? d.hl : vendida * (((window.PRODUTOS || {})[cod] || {}).fhl || 0) };
      const c = custoDe && custoDe(cod);
      return { cod, valor: c ? vendida * c.valor : 0 };
    });
    }
    itens = itens.filter(x => x.valor > 0).sort((a, b) => b.valor - a.valor);
    const total = itens.reduce((t, x) => t + x.valor, 0);
    let acum = 0;
    itens.forEach((x, i) => {
      const antes = acum / total;
      acum += x.valor;
      curva.set(x.cod, { classe: antes < 0.7 ? 'A' : antes < 0.9 ? 'B' : 'C', valor: x.valor, pct: x.valor / total, acum: acum / total, pos: i + 1 });
    });
  }
  const brlCurva = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const pctCurva = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
  // Coluna fixa no lugar da caixa de seleção (não entra no arraste de colunas)
  const CURVA_COL = {
    title: 'ABC', width: 80,
    text: r => (curva.get(String(r.promax)) || {}).classe || '-',
    // ordena pelo giro (volume ou valor): do maior para o menor = do produto que mais gira ao que menos gira
    sort: r => { const c = curva.get(String(r.promax)); return c ? c.valor : -Infinity; },
    html: r => {
      const c = curva.get(String(r.promax));
      if (!c) return `<span class="abc abc--none" title="${criterio === 'tri'
        ? (tri ? `Sem venda em ${mesesTri().join(', ')} no 05.12` : 'Envie o 05.12 TRI para calcular a curva dos 3 últimos meses')
        : demanda ? (criterio === 'faturamento' ? 'Sem venda no período ou sem custo' : 'Sem venda no período') : 'Envie o Consulta Pedidos Cora para calcular a curva'}">-</span>`;
      const v = criterio === 'faturamento' ? brlCurva.format(c.valor) : `${num1.format(c.valor)} HL`;
      return `<span class="abc abc--${c.classe}" title="Curva ${c.classe} por ${CRITERIOS[criterio]} · ${v} (${pctCurva.format(c.pct)} do total) · acumulado ${pctCurva.format(c.acum)} · ${c.pos}º produto">${c.classe}</span>`;
    }
  };
  const colDef = k => k === 'abc' ? CURVA_COL : COLUMNS[k];

  // Dois códigos por produto: Promax (CodProd), o que a revenda usa no dia a dia, e o código com dígito
  // (CodProdDV), usado para enviar as cotas. A tabela mostra o Promax; o de cota fica ao lado.
  // Objetivo em dias que já vem do Atlas para alguns produtos (código de cota)
  const OBJETIVOS_ATLAS = Object.fromEntries(window.ROWS.map(r => [String(r.code), r.target]));
  // Na amostra do Atlas os códigos trazem o dígito verificador no fim (3475 = produto 347 no CORA)
  const demandaDe = r => demanda && (r.demandaDia != null
    ? { demandaDia: r.demandaDia, unidade: r.unidade, cortes: r.cortes, demanda: r.demanda }
    : demanda.porCodigo[r.promax]);

  const cadastro = r => (window.PRODUTOS || {})[String(r.promax)] || {};
  const RETORNO = { RET: 'Retornável', DES: 'Descartável' };
  const fmtQtd = (v, un) => v == null ? '-' : `${num1.format(v)}${un ? ' ' + un : ''}`;

  // Colunas da tabela: text = valor exibido (e usado no filtro), sort = valor para ordenar
  const COLUMNS = {
    product:    { title: 'Código/Produto', width: 381, text: r => `${r.promax} - ${r.name}`, sort: r => Number(r.promax),
                  html: r => `${esc(r.promax)} - ${esc(r.name)}` },
    // Categoria e retornabilidade vêm da B_ProdutosCSC (produtos.js)
    categoria:  { title: 'Categoria', width: 150, text: r => cadastro(r).cat || '-', sort: r => cadastro(r).cat || '~',
                  html: r => { const p = cadastro(r); return p.cat ? `<span title="${esc(p.sub || p.cat)}">${esc(p.cat)}</span>` : '<span class="muted" title="Produto fora da B_ProdutosCSC">-</span>'; } },
    retorno:    { title: 'Retornabilidade', width: 140, text: r => RETORNO[cadastro(r).ret] || '-', sort: r => RETORNO[cadastro(r).ret] || '~',
                  html: r => { const t = RETORNO[cadastro(r).ret]; return t ? `<span class="ret ret--${cadastro(r).ret === 'RET' ? 'ret' : 'des'}">${t}</span>` : '<span class="muted" title="Produto fora da B_ProdutosCSC">-</span>'; } },
    // Ambev: fábrica e malha do dia; outros fornecedores: nome do fornecedor (B_ProdutosCSC)
    factory:    { title: 'Fábricas', width: 236, text: r => r.factory, sort: r => r.factory,
                  html: r => r.fornecedor
                    ? `${esc(r.factory)} <span class="supplier" title="Produto de outro fornecedor (não Ambev): não usa malha">fornecedor</span>`
                    : r.malhaPl == null ? esc(r.factory)
                    : r.semMalha ? `<span class="muted" title="${r.factory === 'SEM CADASTRO' ? 'Produto fora da B_ProdutosCSC e sem malha hoje' : 'Sem malha disponível hoje para este produto'}">${esc(r.factory)}</span>`
                    : `${esc(r.factory)} <span class="malha-pl" title="Malha disponível: ${num1.format(r.malhaUn)} ${esc(r.unidade)}">${num1.format(r.malhaPl)} PL</span>` },
    demand:     { title: 'Demanda CORA<br>(por dia)', width: 200, num: true,
                  text: r => { const d = demandaDe(r); return d ? fmtQtd(d.demandaDia, d.unidade) : '-'; },
                  sort: r => { const d = demandaDe(r); return d ? d.demandaDia : -Infinity; },
                  html: r => {
                    const d = demandaDe(r);
                    if (!d) return '<span title="Envie o Consulta Pedidos Cora no botão de upload">-</span>';
                    const pc = d.demanda > 0 ? d.cortes / d.demanda : 0;
                    return esc(fmtQtd(d.demandaDia, d.unidade)) +
                      (pc >= 0.05 ? ` <span class="cut" title="${num1.format(d.cortes)} ${esc(d.unidade)} cortados no período">${Math.round(pc * 100)}% corte</span>` : '');
                  } },
    stock:      { title: 'Saldo disponível<br>(Grade Cora)', width: 150, num: true,
                  text: r => r.saldo == null ? '-' : fmtQtd(r.saldo, r.unidade), sort: r => r.saldo ?? -Infinity,
                  html: r => r.saldo == null ? '-' : r.semGrade
                    ? '<span class="muted" title="Produto não está na Grade Cora: saldo considerado zero">0 (fora da grade)</span>'
                    : esc(fmtQtd(r.saldo, r.unidade)) },
    transit:    { title: 'Em trânsito', width: 190, num: true,
                  text: r => r.cod == null ? '-' : fmtQtd(r.transito, r.unidade), sort: r => r.transito ?? -Infinity,
                  html: r => {
                    if (r.cod == null) return '-';
                    const a = atlas[r.cod], manual = transito[r.cod] != null;
                    const tag = manual
                      ? (a ? ` <span class="note" title="Digitado; o Atlas tem ${esc(fmtQtd(a.qtd, r.unidade))} (${esc(a.detalhe)}). Apague o campo para voltar ao Atlas">digitado</span>` : '')
                      : (a ? ` <span class="atlas-tag" title="Pedidos do Atlas: ${esc(a.detalhe)}">Atlas</span>` : '');
                    return `<input class="cell-input${a && !manual ? ' is-atlas' : ''}" type="number" min="0" step="1" data-transit="${esc(r.cod)}" value="${r.transito ? Math.round(r.transito * 100) / 100 : ''}" placeholder="0" aria-label="Em trânsito ${esc(r.promax)}"> <span class="muted">${esc(r.unidade)}</span>${tag}`;
                  } },
    target:     { title: 'Estoque objetivo (dias)', width: 187, num: true, text: r => String(r.target), sort: r => r.target,
                  html: r => `<span title="${r.objetivoOrigem === 'cadastro' ? 'Objetivo definido no Cadastro de produtos' : r.objetivoOrigem === 'atlas' ? 'Objetivo vindo do Atlas' : 'Objetivo padrão'}">${r.target}</span>` + (r.objetivoOrigem === 'cadastro' ? ' <span class="note">Cadastro</span>' : '') },
    days:       { title: 'Estoque da revenda (dias)', width: 190, num: true, text: r => r.days == null ? '-' : num.format(r.days), sort: r => r.days ?? Infinity },
    pallets:    { title: 'Estoque da revenda<br>(pallets)', width: 190, num: true, text: r => r.pallets == null ? '-' : num.format(r.pallets), sort: r => r.pallets ?? -Infinity },
    suggestion: { title: 'Sugestão (pallets)', width: 152, num: true, text: r => r.suggestion == null ? '-' : String(r.suggestion), sort: r => r.suggestion ?? -Infinity,
                  html: r => r.suggestion == null
                    ? (r.necessidade > 0 ? `<span class="muted" title="Sem cadastro de unidades por palete">${esc(fmtQtd(r.necessidade, r.unidade))}</span>` : '-')
                    : `<span title="${r.necessidade != null ? esc(fmtQtd(r.necessidade, r.unidade)) + ' necessários · ' + r.porPalete + ' ' + esc(r.unidade) + ' por palete' + (r.transito ? ' · já marcado/em trânsito (não abatido): ' + esc(fmtQtd(r.transito, r.unidade)) : '') + (r.diasAte ? ' · estoque projetado para a puxada (' + r.diasAte + ' dia(s) de venda): ' + esc(fmtQtd(r.estoqueProj, r.unidade)) : '') + (r.demandaTri ? ' · demanda/dia: CORA ' + esc(fmtQtd(r.demandaCora, r.unidade)) + ', 05.12 ' + esc(fmtQtd(r.demandaTri, r.unidade)) : '') + (r.paleteOrigem === 'planejador' ? ' (cadastro do planejador antigo)' : r.paleteOrigem === 'cadastro-umbeer' ? ' (palete do Cadastro de produtos)' : '') : ''}">${r.suggestion}</span>` +
                      (r.acimaMalha ? ` <span class="cut" title="A malha de hoje tem ${num1.format(r.malhaTotal)} PL somando as fábricas">acima da malha</span>` : '') },
    status:     { title: 'Status de estoque atual (revenda)', width: 270, text: r => STATUS[r.status].label, sort: r => STATUS[r.status].order,
                  html: r => `<span class="status status--${r.status}"><span>${STATUS[r.status].label}</span></span>` }
  };
  const DEFAULT_ORDER = Object.keys(COLUMNS);
  const ORDER_KEY = 'marcacao_ordem_colunas';

  // Colunas escondidas pelo "Alterar colunas" (inclui 'abc', a curva ABC)
  const OCULTAS_KEY = 'marcacao_colunas_ocultas';
  let ocultas = new Set(load(OCULTAS_KEY, [], Array.isArray).filter(k => k === 'abc' || COLUMNS[k]));
  const visiveis = () => order.filter(k => !ocultas.has(k));
  const mostraAbc = () => !ocultas.has('abc');

  let order = DEFAULT_ORDER.slice();
  try {
    const saved = JSON.parse(localStorage.getItem(ORDER_KEY));
    // ordem salva antes de existirem colunas novas: mantém a ordem e encaixa as novas no lugar padrão
    if (Array.isArray(saved) && saved.every(k => COLUMNS[k])) {
      order = saved.slice();
      DEFAULT_ORDER.forEach((k, i) => { if (!order.includes(k)) order.splice(i ? order.indexOf(DEFAULT_ORDER[i - 1]) + 1 : 0, 0, k); });
    }
  } catch (e) { window.Util.falha('ler a ordem das colunas salva', e); }

  // Com pedidos e grade enviados, a tabela vira a previsão; sem eles, mostra a amostra do Atlas
  let modo = 'amostra';
  // Vendas do 05.12 em unidades/dia: HL dos 3 últimos meses fechados ÷ HL por unidade (fhl) ÷ dias de venda (seg a sáb)
  function vendasTriDia() {
    if (!tri) return null;
    const NOMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const h = new Date(), mAtual = h.getMonth();
    let idx = tri.meses.map((m, i) => i).filter(i => NOMES.indexOf(tri.meses[i]) !== mAtual).slice(-3);   // mês corrente é parcial
    if (!idx.length) idx = tri.meses.map((m, i) => i).slice(-3);
    let dias = 0;
    idx.forEach(i => {
      const m = NOMES.indexOf(tri.meses[i]), ano = m > mAtual ? h.getFullYear() - 1 : h.getFullYear();
      for (let d = new Date(ano, m, 1); d.getMonth() === m; d.setDate(d.getDate() + 1)) if (d.getDay() !== 0) dias++;
    });
    const out = {};
    Object.entries(tri.porCodigo).forEach(([cod, v]) => {
      const fhl = ((window.PRODUTOS || {})[cod] || {}).fhl;
      const hl = idx.reduce((t, i) => t + (v[i] || 0), 0);
      if (fhl > 0 && hl > 0 && dias) out[cod] = hl / fhl / dias;
    });
    return out;
  }
  // Dias de venda (seg a sáb) de amanhã até a data da puxada; hoje ou passado = 0
  function diasAteData() {
    const s = window.PedidosTransito && window.PedidosTransito.dataPuxada();
    if (!s) return 0;
    const [d, m, y] = s.split('/').map(Number), alvo = new Date(y, m - 1, d), h = new Date(); h.setHours(0, 0, 0, 0);
    let n = 0;
    for (const x = new Date(h); ; ) { x.setDate(x.getDate() + 1); if (x > alvo) break; if (x.getDay() !== 0) n++; }
    return n;
  }
  const BASE_KEY = 'marcacao_base_demanda';
  let baseDemanda = load(BASE_KEY, 'media');
  function buildRows() {
    calcCurva();
    if (demanda && grade && window.Previsao) {
      modo = 'previsao';
      const cadLig = window.CadLigacao ? window.CadLigacao.ler() : { produtos: window.PRODUTOS || {}, objetivos: {} };   // Cadastro só onde estiver preenchido
      return window.Previsao.montar({ demanda, grade, malha, produtos: cadLig.produtos, transito: transitoEfetivo(), objetivos: OBJETIVOS_ATLAS, objetivosCad: cadLig.objetivos, objetivoPadrao, diasAte: diasAteData(), vendasTri: vendasTriDia(), base: baseDemanda }).linhas;
    }
    modo = 'amostra';
    return window.ROWS.map((r, i) => ({ ...r, promax: String(r.code).slice(0, -1), key: `amostra-${i}` }));
  }
  let rows = buildRows();
  const filters = {};          // chave da coluna -> Set de valores exibidos permitidos
  let query = '';
  let sort = { key: null, dir: 1 };

  const $ = id => document.getElementById(id);
  const tbody = $('rows');

  const funnel = '<svg viewBox="0 0 24 24" width="12" height="12"><path d="M4 5h16l-6 7v6l-4 2v-8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';

  // Linhas que passam pela busca e por todos os filtros, menos o da coluna `except`
  function filtered(except) {
    const q = query.trim().toLowerCase();
    return rows.filter(r => {
      if (q && !`${r.promax} ${r.code} ${r.name}`.toLowerCase().includes(q)) return false;
      return Object.entries(filters).every(([key, allowed]) => key === except || allowed.has(colDef(key).text(r)));
    });
  }

  // Botão Filtros: conta os filtros de coluna e a busca; o clique limpa os dois
  function botaoFiltros() {
    const active = Object.keys(filters).length + (query.trim() ? 1 : 0);
    $('btnFilters').textContent = active ? `Filtros (${active})` : 'Filtros';
    $('btnFilters').classList.toggle('is-active', active > 0);
  }

  function renderHead() {
    $('cols').innerHTML = (mostraAbc() ? `<col style="width:${CURVA_COL.width}px">` : '') + visiveis().map(k => `<col style="width:${COLUMNS[k].width}px">`).join('');
    const abcSort = sort.key === 'abc' ? ` aria-sort="${sort.dir === 1 ? 'ascending' : 'descending'}"` : '';
    $('head').innerHTML = (!mostraAbc() ? '' : `<th class="c-abc"${abcSort} title="Curva ABC por ${CRITERIOS[criterio]}: A até 70% do total, B até 90%, C o restante">
        <div class="th">
          <span class="th__label" data-sort-key="abc">ABC</span>
          <i class="sort"></i>
          <button type="button" class="th__filter${filters.abc ? ' is-active' : ''}" data-filter-key="abc" aria-label="Filtrar curva ABC">${funnel}</button>
        </div>
      </th>`) + visiveis().map(k => {
      const c = COLUMNS[k];
      const ariaSort = sort.key === k ? ` aria-sort="${sort.dir === 1 ? 'ascending' : 'descending'}"` : '';
      return `<th class="c-${k}" data-key="${k}" draggable="true"${ariaSort} title="Arraste para mover a coluna">
        <div class="th">
          <span class="th__label" data-sort-key="${k}">${c.title}</span>
          <i class="sort"></i>
          <button type="button" class="th__filter${filters[k] ? ' is-active' : ''}" data-filter-key="${k}" aria-label="Filtrar ${c.title.replace('<br>', ' ')}">${funnel}</button>
        </div>
      </th>`;
    }).join('');
    botaoFiltros();
    const total = DEFAULT_ORDER.length + 1, nVis = total - ocultas.size;
    $('columns').textContent = ocultas.size ? `${nVis} de ${total} colunas` : 'Alterar colunas';
    $('columns').classList.toggle('has-value', ocultas.size > 0);
  }

  function atlasTexto() {
    if (atlasAte === 'nao') return 'só o digitado';
    if (!window.PedidosTransito || !window.PedidosTransito.temDados()) return 'sem Listagem de Pedidos Atlas: só o digitado';
    const n = Object.keys(atlas).length;
    return `${n} produto${n === 1 ? '' : 's'} pelos pedidos do Atlas ${({ transito: 'puxados antes de hoje', hoje: 'até a puxada de hoje', todos: 'até D+2' })[atlasAte]}`;
  }

  // Datas dos últimos uploads (declarado aqui porque os avisos da sugestão usam já na primeira renderização)
  const LAST_KEY = 'marcacao_ultimo_upload';
  const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  let lastUploads = {};
  try { lastUploads = JSON.parse(localStorage.getItem(LAST_KEY)) || {}; } catch (e) { window.Util.falha('ler a lista dos últimos envios', e); }
  // Avisos da sugestão: CORA antigo, 05.12 sem o último mês fechado e produtos com saldo sem demanda
  const CORA_DIAS_MAX = 7;
  function avisosSugestao() {
    const out = [], hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const fim = demanda.periodo && demanda.periodo.fim;
    if (fim) {
      const [d, m, y] = fim.split(' ')[0].split('/').map(Number);
      const dias = Math.round((hoje - new Date(y, m - 1, d)) / 864e5);
      if (dias > CORA_DIAS_MAX) out.push(`CORA desatualizado: último dia de entrega ${esc(fim.slice(0, 5))} (há ${dias} dias)`);
    }
    if (baseDemanda !== 'cora') {
      if (!tri) out.push('sem 05.12: demanda só pelo CORA');
      else {
        const NOMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
        const mes = hoje.getMonth(), up = lastUploads.tri && new Date(lastUploads.tri.at);
        const antigo = (up && up < new Date(hoje.getFullYear(), mes, 1)) || (mes > 0 && !tri.meses.includes(NOMES[mes - 1]));
        if (antigo) out.push(`05.12 desatualizado: ${up ? `enviado em ${esc(dateFmt.format(up).slice(0, 5))}, ` : ''}sem ${mes > 0 ? NOMES[mes - 1].toLowerCase() : 'dezembro'} fechado`);
      }
    }
    // Grade enviada antes de hoje: o saldo (base da sugestão) pode estar velho
    const gu = lastUploads.grade && new Date(lastUploads.grade.at);
    if (gu && !isNaN(gu) && new Date(gu).setHours(0, 0, 0, 0) < hoje.getTime())
      out.push(`Grade Cora é de ${esc(dateFmt.format(gu).slice(0, 5))}: o saldo pode estar desatualizado`);
    // Produto com demanda e fora da Grade entra com saldo zero (sugestão cheia): avisa quando acontece
    const fora = Object.entries(demanda.porCodigo).filter(([cod, d]) => d.demandaDia > 0 && !grade[cod]);
    if (fora.length) {
      const nomes = fora.slice(0, 15).map(([cod, d]) => `${cod} ${d.nome || ''}`.trim()).join('\n') + (fora.length > 15 ? `\n… e mais ${fora.length - 15}` : '');
      out.push(`<span title="${esc(nomes)}">${fora.length} produto${fora.length === 1 ? '' : 's'} com demanda e fora da Grade (saldo considerado zero; confira se a Grade está completa)</span>`);
    }
    // Código repetido na Grade: só a última linha entra no saldo (não soma); avisa para conferir o arquivo
    const rep = Object.entries(grade).filter(([, g]) => g.linhas > 1);
    if (rep.length) {
      const nomes = rep.slice(0, 15).map(([cod, g]) => `${cod} ${g.nome || ''} (${g.linhas} linhas)`.trim()).join('\n') + (rep.length > 15 ? `\n… e mais ${rep.length - 15}` : '');
      out.push(`<span title="${esc(nomes)}">${rep.length} código${rep.length === 1 ? '' : 's'} repetido${rep.length === 1 ? '' : 's'} na Grade (vale só a última linha; confira o saldo)</span>`);
    }
    // Precisa de puxada, mas sem unidades por palete no cadastro: a coluna Sugestão mostra só a quantidade, sem pallets
    const semPal = new Map();
    rows.forEach(r => { if (!r.semGiro && r.suggestion == null && r.necessidade > 0 && !semPal.has(r.cod)) semPal.set(r.cod, r); });
    if (semPal.size) {
      const l = [...semPal.values()], nomes = l.slice(0, 15).map(r => `${r.cod} ${r.name || ''}`.trim()).join('\n') + (l.length > 15 ? `\n… e mais ${l.length - 15}` : '');
      out.push(`<span title="${esc(nomes)}">${l.length} produto${l.length === 1 ? '' : 's'} com necessidade e sem unidades por palete (sem sugestão em pallets; preencha no Cadastro de produtos)</span>`);
    }
    const sem = Object.entries(grade).filter(([cod, g]) => g.saldo > 0 && !((demanda.porCodigo[cod] || {}).demandaDia > 0));
    if (sem.length) {
      const nomes = sem.slice(0, 15).map(([cod, g]) => `${cod} ${g.nome || ''}`.trim()).join('\n') + (sem.length > 15 ? `\n… e mais ${sem.length - 15}` : '');
      out.push(`<span title="${esc(nomes)}">${sem.length} produto${sem.length === 1 ? '' : 's'} com saldo e sem demanda no CORA (aparecem no fim como Sem giro, sem sugestão)</span>`);
    }
    return out;
  }

  function renderInfo() {
    const el = $('dataInfo');
    if (modo === 'previsao') {
      // dado salvo incompleto (versões antigas) não pode travar a tela: sem início/fim, omite o intervalo
      const p = demanda.periodo || {};
      const faixa = p.inicio && p.fim ? ` (${esc(p.inicio.slice(0, 5))} a ${esc(p.fim.slice(0, 5))})` : '';
      const prods = new Set(rows.map(r => r.cod)).size;
      el.innerHTML = `<b>Previsão</b> · ${prods} produtos · demanda média de ${p.dias || '?'} dias de entrega${faixa} · estoque e sugestão = só o saldo da Grade Cora (em trânsito só informativo: ${esc(atlasTexto())}) · demanda: ${({ media: 'média CORA + 05.12', cora: 'só CORA', tri: 'só 05.12' })[baseDemanda]} · sugestão para a puxada de ${esc((window.PedidosTransito && window.PedidosTransito.dataPuxada()) || 'hoje')}${diasAteData() ? ` (+${diasAteData()} dia(s) de venda)` : ''} · ` +
        (malha ? `malha de ${esc(malha.data)}` : 'sem Relatório de Malha: envie para ver as fábricas');
      const av = avisosSugestao();
      if (av.length) el.innerHTML += `<span class="data-info--warn data-info__avisos"><b>Atenção:</b> ${av.join(' · ')}</span>`;
    } else {
      const falta = [!demanda && 'Consulta Pedidos Cora', !grade && 'Grade Cora'].filter(Boolean).join(' e ');
      el.innerHTML = `<b>Amostra</b> · envie ${esc(falta)} pelo botão de upload para ver a previsão de todos os produtos`;
    }
  }

  function render() {
    let list = filtered(null);
    if (sort.key) {
      const get = colDef(sort.key).sort;
      list = list.slice().sort((a, b) => {
        const va = get(a), vb = get(b);
        return (typeof va === 'string' ? va.localeCompare(vb, 'pt-BR') : va > vb ? 1 : va < vb ? -1 : 0) * sort.dir;
      });
    }

    tbody.innerHTML = list.length
      ? list.map(r => `
        <tr>
          ${mostraAbc() ? `<td class="c-abc">${CURVA_COL.html(r)}</td>` : ''}
          ${visiveis().map(k => {
            const c = COLUMNS[k];
            return `<td class="c-${k}${c.num ? ' num' : ''}"${k === 'product' ? ` title="${esc(c.text(r))}"` : ''}>${c.html ? c.html(r) : esc(c.text(r))}</td>`;
          }).join('')}
        </tr>`).join('')
      : `<tr><td class="empty" colspan="${visiveis().length + (mostraAbc() ? 1 : 0)}">Nenhum produto encontrado.</td></tr>`;

    renderInfo();
  }

  function renderAll() { renderHead(); render(); }
  // A aba Sugestão Cotas usa a mesma previsão
  const syncCotas = () => {
    if (window.Cotas) window.Cotas.atualizar(rows, modo);
    // A aba Valor Estoque usa a grade, o trânsito e a cobertura da previsão
    if (window.ValorEstoque) window.ValorEstoque.atualizar(grade, transitoEfetivo(), modo === 'previsao' ? rows : []);
    if (window.Pavg) window.Pavg.atualizar(grade);
  };
  function recalc() { rows = buildRows(); renderAll(); syncCotas(); painel(); }
  const painel = () => { if (window.Inicio) window.Inicio.atualizar({ rows, modo, ultimos: lastUploads, tri, malhaData: malha && malha.data }); };

  tbody.addEventListener('change', e => {
    const tr = e.target.closest('[data-transit]');
    if (tr) {
      // campo vazio: volta ao Atlas (ou zero); um número, inclusive 0, vale no lugar do Atlas
      if (tr.value.trim() === '') delete transito[tr.dataset.transit];
      else transito[tr.dataset.transit] = Math.max(0, Number(tr.value) || 0);
      save(TRANSITO_KEY, transito);
      // com Tab o foco já foi para o próximo campo, que o recalc recria: guarda qual era e devolve depois
      const proximo = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.transit : null;
      recalc();
      if (proximo) { const el = tbody.querySelector(`[data-transit="${CSS.escape(proximo)}"]`); if (el) el.focus(); }
      return;
    }
  });

  $('transitoAtlas').value = atlasAte;
  $('transitoAtlas').addEventListener('change', e => { atlasAte = e.target.value; save(ATLAS_KEY, atlasAte); recalc(); });

  $('baseDemanda').value = baseDemanda;
  $('baseDemanda').addEventListener('change', e => { baseDemanda = e.target.value; save(BASE_KEY, baseDemanda); recalc(); });

  const objInput = $('objetivoPadrao');
  objInput.value = objetivoPadrao;
  objInput.addEventListener('change', () => {
    objetivoPadrao = Math.max(1, Math.round(Number(objInput.value) || 8));
    objInput.value = objetivoPadrao;
    save(OBJETIVO_KEY, objetivoPadrao);
    recalc();
  });

  const criterioSel = $('curvaCriterio');
  criterioSel.value = criterio;
  criterioSel.addEventListener('change', () => {
    criterio = criterioSel.value;
    save(CURVA_KEY, criterio);
    delete filters.abc;
    recalc();
  });

  $('search').addEventListener('input', e => { query = e.target.value; botaoFiltros(); render(); });

  $('btnFilters').addEventListener('click', () => {
    Object.keys(filters).forEach(k => delete filters[k]);
    query = ''; $('search').value = '';
    renderAll();
  });

  // Cabeçalho: clicar no nome ordena, o funil abre o filtro
  $('head').addEventListener('click', e => {
    const label = e.target.closest('[data-sort-key]');
    const fbtn = e.target.closest('[data-filter-key]');
    if (fbtn) { openFilter(fbtn.dataset.filterKey, fbtn); return; }
    if (label) {
      const key = label.dataset.sortKey;
      sort = sort.key === key ? { key, dir: -sort.dir } : { key, dir: 1 };
      renderAll();
    }
  });

  // ---------- Filtro estilo Excel ----------
  // Menu genérico (window.ColFilter.open), usado pela tabela de Estoque e pela de Valor Estoque.
  // opts: { anchor, title, values: [texto já ordenado], current: Set|null, onApply(Set|null), onSort(dir) }
  const panel = $('colFilter');
  let editing = null;   // opts + checked: Set

  function openColFilter(opts) {
    panel.classList.toggle('is-colunas', !opts.onSort);
    editing = Object.assign({}, opts, { checked: new Set(opts.current ? opts.values.filter(v => opts.current.has(v)) : opts.values) });
    $('colFilterSearch').value = '';
    $('colFilterClear').disabled = !opts.current;
    $('colFilterClearLabel').textContent = opts.clearLabel || `Limpar filtro de "${opts.title}"`;
    renderFilterList();

    panel.hidden = false;
    const r = opts.anchor.getBoundingClientRect();
    const w = panel.offsetWidth, h = panel.offsetHeight;
    let left = Math.min(r.right - w, window.innerWidth - w - 8);
    left = Math.max(8, left);
    let top = r.bottom + 4;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    $('colFilterSearch').focus();
  }
  window.ColFilter = { open: openColFilter };
  // Para o seletor de filtro da versão celular (mobile.js)
  window.EstoqueFiltro = {
    colunas: () => (mostraAbc() ? [['abc', 'Curva ABC']] : []).concat(visiveis().map(k => [k, COLUMNS[k].title.replace('<br>', ' ')])),
    abrir: (k, anchor) => openFilter(k, anchor)
  };

  function openFilter(key, anchor) {
    const c = colDef(key);
    const values = [...new Set(filtered(key).map(r => c.text(r)))];
    const sample = new Map(rows.map(r => [c.text(r), c.sort(r)]));
    if (key === 'abc') values.sort((a, b) => (a === '-') - (b === '-') || a.localeCompare(b));
    else values.sort((a, b) => {
      const va = sample.get(a), vb = sample.get(b);
      return typeof va === 'string' ? va.localeCompare(vb, 'pt-BR') : va - vb;
    });
    openColFilter({
      anchor, values, current: filters[key] || null, title: key === 'abc' ? 'Curva ABC' : c.title.replace('<br>', ' '),
      onApply: set => { if (set) filters[key] = set; else delete filters[key]; renderAll(); },
      onSort: dir => { sort = { key, dir }; renderAll(); }
    });
  }

  function visibleValues() {
    const q = $('colFilterSearch').value.trim().toLowerCase();
    return editing.values.filter(v => !q || v.toLowerCase().includes(q));
  }

  function renderFilterList() {
    const vis = visibleValues();
    const nChecked = vis.filter(v => editing.checked.has(v)).length;
    $('colFilterList').innerHTML = vis.length
      ? `<label class="colfilter__opt colfilter__opt--all"><input class="check" type="checkbox" data-all ${nChecked === vis.length ? 'checked' : ''}><span>(Selecionar tudo)</span></label>` +
        vis.map(v => `<label class="colfilter__opt"><input class="check" type="checkbox" data-i="${editing.values.indexOf(v)}" ${editing.checked.has(v) ? 'checked' : ''}><span title="${esc(v)}">${esc(v)}</span></label>`).join('')
      : '<div class="colfilter__empty">Nenhum valor encontrado.</div>';
    const all = $('colFilterList').querySelector('[data-all]');
    if (all) all.indeterminate = nChecked > 0 && nChecked < vis.length;
    $('colFilterOk').disabled = editing.checked.size === 0;
  }

  $('colFilterList').addEventListener('change', e => {
    const box = e.target;
    if (box.hasAttribute('data-all')) {
      visibleValues().forEach(v => box.checked ? editing.checked.add(v) : editing.checked.delete(v));
    } else {
      const v = editing.values[Number(box.dataset.i)];
      box.checked ? editing.checked.add(v) : editing.checked.delete(v);
    }
    renderFilterList();
  });
  $('colFilterSearch').addEventListener('input', renderFilterList);

  function closeFilter() { panel.hidden = true; editing = null; }

  $('colFilterOk').addEventListener('click', () => {
    const { values, checked, onApply } = editing;
    // Como no Excel: com texto na pesquisa, só os valores visíveis e marcados entram
    const q = $('colFilterSearch').value.trim();
    const keep = q ? visibleValues().filter(v => checked.has(v)) : values.filter(v => checked.has(v));
    closeFilter();
    onApply(!q && keep.length === values.length ? null : new Set(keep));
  });
  $('colFilterCancel').addEventListener('click', closeFilter);
  $('colFilterClear').addEventListener('click', () => { const { onApply } = editing; closeFilter(); onApply(null); });
  panel.querySelectorAll('[data-sort]').forEach(btn => btn.addEventListener('click', () => {
    const { onSort } = editing;
    closeFilter();
    onSort(Number(btn.dataset.sort));
  }));
  document.addEventListener('mousedown', e => {
    if (!panel.hidden && !panel.contains(e.target) && !e.target.closest('.th__filter, #columns')) closeFilter();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) closeFilter(); });
  window.addEventListener('resize', () => { if (!panel.hidden) closeFilter(); });
  document.querySelectorAll('.table-wrap').forEach(w => w.addEventListener('scroll', () => { if (!panel.hidden) closeFilter(); }));

  // ---------- Arrastar colunas ----------
  let dragKey = null;
  const clearDrop = () => $('head').querySelectorAll('.drop-before, .drop-after').forEach(th => th.classList.remove('drop-before', 'drop-after'));

  $('head').addEventListener('dragstart', e => {
    const th = e.target.closest('th[data-key]');
    if (!th) return;
    dragKey = th.dataset.key;
    th.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragKey);
  });
  $('head').addEventListener('dragover', e => {
    const th = e.target.closest('th[data-key]');
    if (!dragKey || !th) return;
    e.preventDefault();
    clearDrop();
    if (th.dataset.key === dragKey) return;
    const r = th.getBoundingClientRect();
    th.classList.add(e.clientX < r.left + r.width / 2 ? 'drop-before' : 'drop-after');
  });
  $('head').addEventListener('drop', e => {
    const th = e.target.closest('th[data-key]');
    if (!dragKey || !th) return;
    e.preventDefault();
    const target = th.dataset.key;
    if (target !== dragKey) {
      const r = th.getBoundingClientRect();
      const after = e.clientX >= r.left + r.width / 2;
      order = order.filter(k => k !== dragKey);
      order.splice(order.indexOf(target) + (after ? 1 : 0), 0, dragKey);
      try { localStorage.setItem(ORDER_KEY, JSON.stringify(order)); } catch (err) { window.Util.falha('salvar a ordem das colunas', err); }
    }
    dragKey = null;
    renderAll();
  });
  $('head').addEventListener('dragend', () => {
    dragKey = null;
    clearDrop();
    $('head').querySelectorAll('.is-dragging').forEach(th => th.classList.remove('is-dragging'));
  });

  renderAll();
  if (window.Cotas) window.Cotas.iniciar();
  if (window.ValorEstoque) window.ValorEstoque.iniciar();
  if (window.Pavg) window.Pavg.iniciar();
  if (window.PedidosTransito) { window.PedidosTransito.aoMudarData(recalc); window.PedidosTransito.iniciar(); }
  syncCotas();
  if (window.BancoHoras) window.BancoHoras.aoMudar(() => painel());

  // Alterar colunas: a mesma lista do filtro, com as colunas da tabela (na ordem atual)
  const nomeColuna = k => k === 'abc' ? 'Curva ABC' : COLUMNS[k].title.replace('<br>', ' ');
  $('columns').addEventListener('click', e => {
    if (!panel.hidden) { closeFilter(); return; }
    const chaves = ['abc'].concat(order);
    const nomes = chaves.map(nomeColuna);
    openColFilter({
      anchor: e.currentTarget, title: 'Colunas', values: nomes,
      current: ocultas.size ? new Set(chaves.filter(k => !ocultas.has(k)).map(nomeColuna)) : null,
      clearLabel: 'Mostrar todas as colunas',
      onApply: set => {
        ocultas = new Set(set ? chaves.filter((k, i) => !set.has(nomes[i])) : []);
        // filtro e ordenação de coluna escondida deixam de valer
        ocultas.forEach(k => delete filters[k]);
        if (ocultas.has(sort.key)) sort = { key: null, dir: 1 };
        save(OCULTAS_KEY, [...ocultas]);
        renderAll();
      }
    });
  });

  // Balão de upload: Grade Cora e Consulta Pedidos Cora
  const btnUpload = $('btnUpload');
  const popover = $('uploadPopover');
  const uploads = { grade: null, pedidos: null, malha: null, corte: null, custo: null, compras: null, tri: null, atlas: null, inv: null };

  function setPopover(open) {
    popover.hidden = !open;
    btnUpload.setAttribute('aria-expanded', String(open));
    if (!open) popover.querySelectorAll('.is-alvo').forEach(x => x.classList.remove('is-alvo'));
  }
  // Atalho de outra tela (pendências do Início): abre o balão já no arquivo pedido
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-upload]');
    if (!a) return;
    setTimeout(() => {
      setPopover(true);
      const li = popover.querySelector(`[data-file="${a.dataset.upload}"]`);
      if (!li) return;
      li.classList.add('is-alvo');
      li.scrollIntoView({ block: 'nearest' });
      const inp = li.querySelector('input');
      if (inp) inp.focus();
    }, 80);
  });
  btnUpload.addEventListener('click', e => { e.stopPropagation(); setPopover(popover.hidden); });
  $('btnUploadClose').addEventListener('click', () => { setPopover(false); btnUpload.focus(); });
  document.addEventListener('click', e => { if (!popover.hidden && !e.target.closest('.upload')) setPopover(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !popover.hidden) { setPopover(false); btnUpload.focus(); } });

  const kb = n => n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
  [['grade', 'gradeFile', 'gradeFileName'], ['pedidos', 'pedidosFile', 'pedidosFileName'], ['malha', 'malhaFile', 'malhaFileName'], ['corte', 'corteFile', 'corteFileName'], ['custo', 'custoFile', 'custoFileName'], ['compras', 'comprasFile', 'comprasFileName'], ['tri', 'triFile', 'triFileName'], ['atlas', 'atlasFile', 'atlasFileName'], ['inv', 'invFile', 'invFileName']].forEach(([key, inputId, labelId]) => {
    $(inputId).addEventListener('change', e => {
      const file = e.target.files && e.target.files[0];
      uploads[key] = file || null;
      $(labelId).textContent = file ? `${file.name} · ${kb(file.size)}` : 'Nenhum arquivo selecionado';
      $(inputId).closest('.upload-item').classList.toggle('is-ready', !!file);
      const count = Object.values(uploads).filter(Boolean).length;
      $('uploadStatus').textContent = count ? `${count} de ${Object.keys(uploads).length} arquivos selecionados` : '';
      $('btnUploadSend').disabled = count === 0;
    });
  });
  // Última data de upload de cada arquivo (fica salva neste navegador)

  function renderLastUploads() {
    [['grade', 'gradeLast'], ['pedidos', 'pedidosLast'], ['malha', 'malhaLast'], ['corte', 'corteLast'], ['custo', 'custoLast'], ['compras', 'comprasLast'], ['tri', 'triLast'], ['atlas', 'atlasLast'], ['inv', 'invLast']].forEach(([key, id]) => {
      const last = lastUploads[key];
      $(id).innerHTML = last
        ? `Último upload: <b>${dateFmt.format(new Date(last.at))}</b>`
        : 'Último upload: nunca enviado';
      $(id).title = last ? last.name : '';
    });
  }

  const readText = file => window.Util.lerTexto(file);   // UTF-8, ou Latin-1 quando o arquivo vier do Promax

  // Cada arquivo: ler valida e devolve { msg, aplicar }; só "aplicar" grava. Um erro de leitura deixa o estado
  // daquele arquivo intacto e não impede os demais. No fim a tela sempre é recalculada com o que foi gravado.
  // Custo, compras, Atlas e corte são lidos e gravados pelos próprios módulos (carregar…), que só gravam após ler.
  const ETAPAS = [
    ['pedidos', 'Calculando a demanda…', async f => {
      // Histórico por dia de entrega: o arquivo troca só os dias que traz; a demanda usa os últimos 45 dias de entrega.
      const HIST_KEY = 'marcacao_cora_hist';
      const r = window.Cora.calcular(await readText(f));
      const c = window.Cora.combinar(load(HIST_KEY, null), r, 45);
      const porCodigo = c.demanda.porCodigo, p = c.demanda.periodo;
      const aviso = p.dias < 20 ? ' · histórico curto: envie uma vez o arquivo de 45 dias' : '';
      return { msg: `Pedidos: ${Object.keys(porCodigo).length} produtos, ${p.dias} dias no histórico (${p.inicio.slice(0, 5)} a ${p.fim.slice(0, 5)}), ${r.periodo.dias} atualizados${aviso}`,
               aplicar: () => { save(HIST_KEY, c.hist); demanda = { periodo: p, porCodigo }; save(DEMANDA_KEY, demanda); } };
    }],
    ['grade', 'Lendo a grade…', async f => {
      const g = window.Previsao.lerGrade(await readText(f));
      const rep = Object.values(g).filter(x => x.linhas > 1).length;
      return { msg: `Grade: ${Object.keys(g).length} produtos${rep ? ` (${rep} com código repetido: vale a última linha)` : ''}`, aplicar: () => { grade = g; save(GRADE_KEY, grade); } };
    }],
    ['malha', 'Lendo a malha…', async f => {
      const m = window.Previsao.lerMalha(await readText(f), window.PRODUTOS || {});
      const avM = [m.datas > 1 ? `o arquivo traz ${m.datas} datas de puxada: confira, a data usada é ${m.data}` : '', m.repetidas ? `${m.repetidas} linha${m.repetidas === 1 ? '' : 's'} com produto e fábrica repetidos` : ''].filter(Boolean).join('; ');
      return { msg: `Malha ${m.data}: ${Object.keys(m.porCodigo).length} produtos${avM ? ` (${avM})` : ''}`, aplicar: () => { malha = m; save(MALHA_KEY, malha); } };
    }],
    ['custo', 'Lendo o custo médio…', async f => {
      const c = await window.ValorEstoque.carregarCusto(f);
      return { msg: `Custo médio: ${Object.keys(c.porCodigo).length} produtos`, aplicar: () => {} };
    }],
    ['compras', 'Lendo as compras (03.02.37)…', async f => {
      const c = await window.ValorEstoque.carregarCompras(f);
      return { msg: `Compras: ${Object.keys(c.porCodigo).length} produtos de outros fornecedores`, aplicar: () => {} };
    }],
    ['tri', 'Lendo o 05.12…', async f => {
      const t = lerTri(await readText(f));
      return { msg: `05.12: ${Object.keys(t.porCodigo).length} produtos, curva ABC de ${t.meses.slice(-3).join(', ')}`,
               aplicar: () => {
                 tri = t; save(TRI_KEY, tri);
                 // o 05.12 passa a ser o critério da curva
                 criterio = 'tri'; save(CURVA_KEY, criterio); $('curvaCriterio').value = criterio;
               } };
    }],
    ['atlas', 'Lendo a listagem de pedidos do Atlas…', async f => {
      const r = await window.PedidosTransito.carregar(f);
      return { msg: `Atlas: ${r.pedidos} pedidos (${r.datas.map(d => d.slice(0, 5)).join(', ')})`, aplicar: () => {} };
    }],
    ['inv', 'Lendo o inventário 02.05.02…', async f => {
      const r = await window.Pavg.carregar(f);
      return { msg: `02.05.02: ${r.itens} itens (ativos e retornáveis)`, aplicar: () => {} };
    }],
    ['corte', 'Lendo o corte do O9…', async f => {
      const c = await window.Cotas.carregarCorte(f);
      return { msg: `Corte O9: ${c.itens.length} itens cortados`, aplicar: () => {} };
    }]
  ];
  const NOME_UPLOAD = { pedidos: 'Pedidos CORA', grade: 'Grade', malha: 'Malha', custo: 'Custo médio', compras: 'Compras', tri: '05.12', atlas: 'Atlas', corte: 'Corte O9', inv: '02.05.02' };

  // O navegador se recusa a ler um arquivo que mudou no disco depois de selecionado (ex.: relatório exportado de novo com o mesmo nome).
  const naoLeu = err => !!err && (err.name === 'NotReadableError' || err.name === 'NotFoundError');
  const limparSelecao = (key, texto) => {
    uploads[key] = null;
    $(key + 'File').value = '';   // permite escolher de novo um arquivo com o mesmo nome
    $(key + 'FileName').textContent = texto;
    $(key + 'File').closest('.upload-item').classList.remove('is-ready');
  };

  // Lê e aplica os arquivos selecionados. Devolve o que entrou e o que deu erro (a leitura da nuvem usa isso
  // para só dar como "aplicado" o relatório que entrou de verdade).
  async function processarUploads() {
    const status = $('uploadStatus');
    $('btnUploadSend').disabled = true;
    window.Util.armazenamentoCheio = false;
    const now = new Date().toISOString();
    const msgs = [], erros = [], enviados = [], reselecionar = [];
    try {
      for (const [key, texto, ler] of ETAPAS) {
        const file = uploads[key];
        if (!file) continue;
        status.textContent = texto;
        try {
          const r = await ler(file);
          r.aplicar();
          lastUploads[key] = { at: now, name: file.name };
          msgs.push(r.msg);
          enviados.push(key);
        } catch (err) {
          console.warn('Falha ao ler', NOME_UPLOAD[key], err);
          if (naoLeu(err)) {
            reselecionar.push(key);
            erros.push(`${NOME_UPLOAD[key]}: o arquivo foi alterado depois de selecionado. Clique em Selecionar e escolha o arquivo de novo`);
          } else erros.push(`${NOME_UPLOAD[key]}: ${err.message}`);
        }
      }
    } finally {
      save(LAST_KEY, lastUploads);
      renderLastUploads();
  painel();
      recalc();
      const aviso = window.Util.armazenamentoCheio ? ' · Atenção: o armazenamento do navegador está cheio; parte dos dados vale só até fechar a página.' : '';
      // O que entrou sai da seleção: um novo "Enviar" manda só o que falhou.
      enviados.forEach(k => limparSelecao(k, 'Nenhum arquivo selecionado'));
      reselecionar.forEach(k => limparSelecao(k, 'Selecione o arquivo de novo'));
      const restam = Object.values(uploads).filter(Boolean).length;
      const dica = erros.length && enviados.length ? ' · Os demais já entraram; corrija e envie só o que deu erro.' : '';
      status.textContent = msgs.concat(erros.map(e => 'Erro em ' + e)).join(' · ') + dica + aviso;
      status.classList.toggle('is-error', erros.length > 0);
      $('btnUploadSend').disabled = restam === 0;
    }
    return { enviados, erros };
  }
  $('btnUploadSend').addEventListener('click', () => { processarUploads(); });
  renderLastUploads();
  painel();

  // Atualizar da pasta: o portal lê a pasta, reconhece cada relatório pelo cabeçalho e roda o mesmo envio do balão
  (function () {
    const btn = $('btnPasta'), troca = $('btnPastaTrocar'), info = $('pastaInfo');
    if (!btn || !window.Pasta) return;
    const nuv = $('btnNuvem');
    const resumo = window.Pasta.resumoNuvem && window.Pasta.resumoNuvem(info);   // quadro com a data de cada relatório
    let ultimaConferencia = 0;
    // erro na linha do painel; sessão vencida ganha o link para entrar de novo (os dados da tela ficam guardados neste navegador)
    function erroInfo(msg, sessao) {
      info.textContent = msg; info.classList.add('is-error');
      if (!sessao) return;
      const a = document.createElement('a'); a.href = 'login.html'; a.textContent = 'Entrar de novo'; a.style.marginLeft = '6px'; a.style.fontWeight = '600';
      info.append(' ', a);
    }
    async function rodar(trocar, daNuvem) {
      btn.disabled = troca.disabled = true; if (nuv) nuv.disabled = true;
      info.classList.remove('is-error');
      info.textContent = daNuvem ? 'Buscando relatórios na nuvem…' : 'Lendo a pasta…';
      try {
        const r = daNuvem ? await window.Pasta.lerNuvem(trocar) : await window.Pasta.ler(trocar);
        const achados = [], faltam = [];
        Object.keys(NOME_UPLOAD).forEach(key => {
          const e = r.escolhidos[key];
          if (!e) { if (!(r.iguais || []).includes(key)) faltam.push(NOME_UPLOAD[key]); return; }
          uploads[key] = e.file;
          $(key + 'FileName').textContent = `${e.caminho} · ${kb(e.file.size)}`;
          $(key + 'File').closest('.upload-item').classList.add('is-ready');
          achados.push(NOME_UPLOAD[key]);
        });
        // lê e aplica aqui mesmo (antes era um clique no balão): assim sabemos o que entrou de verdade
        const res = Object.values(uploads).some(Boolean) ? await processarUploads() : { enviados: [], erros: [] };
        const p = r.escolhidos.ponto;
        if (p && window.BancoHoras && window.BancoHoras.carregar) {
          if (await window.BancoHoras.carregar(p.file)) { res.enviados.push('ponto'); achados.push('Cartão de ponto'); }
          else res.erros.push('Cartão de ponto: não foi possível ler o arquivo');
        } else if (!(r.iguais || []).includes('ponto')) faltam.push('Cartão de ponto');
        if (daNuvem) {
          // só marca como aplicado o que entrou; o que falhou volta na próxima conferência
          window.Pasta.marcarNuvem(r, res.enviados);
          const falharam = Object.keys(r.escolhidos).filter(t => !res.enviados.includes(t)).length + (r.falhas || []).length;
          const quando = new Date(r.atualizadoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
          info.textContent = `Nuvem (último envio ${quando}): ${res.enviados.length} atualizado(s)` +
            ((r.iguais || []).length ? ` · ${r.iguais.length} já estava(m) em dia` : '') +
            (falharam ? ` · ${falharam} com erro, veja abaixo` : '');
          info.classList.toggle('is-error', falharam > 0);
          if (resumo) resumo(r.indice, r.status, { erros: (r.falhas || []).concat(res.erros) });
          ultimaConferencia = Date.now();
        } else
        info.textContent = `Pasta "${r.pasta}": ${achados.length} relatórios reconhecidos` +
          (faltam.length ? ` · não encontrados: ${faltam.join(', ')}` : '') +
          (r.ignorados.length ? ` · ${r.ignorados.length} arquivo(s) não reconhecido(s)` : '');
      } catch (err) {
        erroInfo(err.message || 'Não foi possível ler a pasta.', err.sessao);
      } finally { btn.disabled = troca.disabled = false; if (nuv) nuv.disabled = false; }
    }
    btn.addEventListener('click', () => rodar(false));
    troca.addEventListener('click', () => rodar(true));
    if (nuv) {
      nuv.addEventListener('click', () => rodar(false, true));
      // ao abrir, a cada 10 min e ao voltar para a aba: confere a nuvem, mostra a data de cada relatório
      // e, se houver relatório novo, aplica sozinho. Erro (ex.: sessão expirada) aparece na tela.
      const auto = async () => {
        if (document.hidden || nuv.disabled) return;
        ultimaConferencia = Date.now();
        const e = await window.Pasta.estadoNuvem();
        if (e.erro) {
          if (e.semNuvem) return;   // endereço sem a nuvem ligada: segue só com a pasta, como antes
          erroInfo(e.erro, e.sessao); return;
        }
        if (resumo) resumo(e.indice, e.status);
        if (e.mudou) rodar(false, true);
      };
      setTimeout(auto, 2500); setInterval(auto, 10 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ultimaConferencia > 10 * 60 * 1000) auto(); });
    }
  })();

  // Abas: Estoque / Sugestão Cotas / Pedidos em Trânsito / Valor Estoque
  const tabs = [...document.querySelectorAll('#steps [role="tab"]')];
  function selectTab(tab, focus) {
    tabs.forEach(t => {
      const on = t === tab;
      t.classList.toggle('steps__item--active', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) tab.focus();
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(t));
    t.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) { e.preventDefault(); selectTab(tabs[(i + d + tabs.length) % tabs.length], true); }
    });
  });

  // Menu: recolher no desktop, gaveta no celular
  const layout = $('layout');
  $('btnCollapse').addEventListener('click', () => layout.classList.toggle('is-collapsed'));
  $('btnMenu').addEventListener('click', () => layout.classList.add('is-open'));
  $('backdrop').addEventListener('click', () => layout.classList.remove('is-open'));

  // Caminho no topo (Início / Setor / Área / Subárea / Página): sobe do item ativo do menu pelos grupos.
  // "Setores" é só o agrupador do menu e não entra no caminho.
  function montarCaminho() {
    const ativo = document.querySelector('.menu .nav-item--active');
    if (!ativo) return;
    if (ativo.dataset.pagina === 'inicio') { $('breadcrumb').innerHTML = '<span class="breadcrumb__current" aria-current="page">Início</span>'; return; }
    const nome = el => el.querySelector('.nav-item__text b').textContent.trim();
    const partes = [nome(ativo)];
    for (let g = ativo.closest('.nav-group'); g; g = g.parentElement.closest('.nav-group')) {
      const btn = document.querySelector(`[aria-controls="${g.id}"]`);
      if (btn && btn.dataset.area !== 'setores') partes.unshift(nome(btn));
    }
    const sep = '<span class="breadcrumb__sep">/</span>';
    $('breadcrumb').innerHTML = '<a href="#">Início</a>' + partes.map((p, i) => sep + (i === partes.length - 1
      ? `<span class="breadcrumb__current" aria-current="page">${esc(p)}</span>`
      : `<span>${esc(p)}</span>`)).join('');
  }

  // Subáreas retráteis: cada botão abre/fecha o seu grupo; o estado fica salvo neste navegador
  const AREAS_KEY = 'marcacao_menu_fechadas';
  const fechadas = new Set(load(AREAS_KEY, [], Array.isArray));
  document.querySelectorAll('.menu__toggle').forEach(btn => {
    const grupo = $(btn.getAttribute('aria-controls'));
    const aplicar = aberto => {
      btn.setAttribute('aria-expanded', String(aberto));
      btn.classList.toggle('menu__item--open', aberto);
      grupo.hidden = !aberto;
    };
    aplicar(!fechadas.has(btn.dataset.area));
    btn.addEventListener('click', () => {
      const aberto = btn.getAttribute('aria-expanded') !== 'true';
      aplicar(aberto);
      aberto ? fechadas.delete(btn.dataset.area) : fechadas.add(btn.dataset.area);
      save(AREAS_KEY, [...fechadas]);
    });
  });

  // Páginas do portal: o endereço (#puxada, #roteirizacao) escolhe a página; o menu marca o item e o caminho acompanha
  const PAGINAS = [...document.querySelectorAll('main [data-pagina]')].map(el => el.dataset.pagina);
  function irPara() {
    const pagina = PAGINAS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'inicio';
    document.querySelectorAll('main [data-pagina]').forEach(el => { el.hidden = el.dataset.pagina !== pagina; });
    document.querySelectorAll('.menu [data-pagina]').forEach(a => {
      const on = a.dataset.pagina === pagina;
      a.classList.toggle('nav-item--active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    // abre os grupos do menu até o item da página
    const ativo = document.querySelector('.menu .nav-item--active');
    for (let g = ativo && ativo.closest('.nav-group'); g; g = g.parentElement.closest('.nav-group')) {
      const btn = document.querySelector(`[aria-controls="${g.id}"]`);
      if (btn && btn.getAttribute('aria-expanded') !== 'true') btn.click();
    }
    // o app da página embutida só carrega na primeira visita
    const frame = document.querySelector(`#pagina-${pagina} iframe[data-src]`);
    if (frame && !frame.src) frame.src = frame.dataset.src;
    montarCaminho();
    // aba do navegador e histórico mostram a tela aberta (ex.: "Banco de Horas · UMBEER · Marcação de Pedido")
    const nomeTela = pagina !== 'inicio' && ativo && ativo.querySelector('.nav-item__text b');
    document.title = (nomeTela ? nomeTela.textContent.trim() + ' · ' : '') + TITULO;
    layout.classList.remove('is-open');
  }
  const TITULO = document.title;
  window.addEventListener('hashchange', irPara);
  irPara();

})();
