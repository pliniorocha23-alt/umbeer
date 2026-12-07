// Aba "Sugestão Cotas": monta as linhas da planilha de cotas (aba "Base Cotas" do arquivo
// "UMBEER 2026 - dd.mm.aa.xlsx").
// Regras do ciclo (docs/resumo_operacional_ciclo_de_puxada.md):
// - a cota recupera o volume cortado pelo O9: com o relatório "Corte O9", cada item cortado vira linha,
//   limitada ao corte; carros cheios (capacidade do veículo) vão como INCLUSÃO, o resto como COMPLEMENTO;
// - itens sem corte só entram com alinhamento da GEO: aparecem desmarcados, vindos da previsão da aba Estoque;
// - só produtos Ambev, em paletes cheios, e a fábrica precisa estar na malha do produto.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const num2 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

  // Dados fixos da revenda, como saem da aba "dexpara" da planilha
  const REVENDA = { nCom: 904, comercial: 'Com PE', nCliente: '102837-5', cliente: 'UMBEER/SÃO JOSE DA TAPERA (AL)', codGeo: 592, geo: 'GEO NE', tpCliente: 'Revenda' };
  // Tabela Fábricas/HUB da Reg NE (dexpara, colunas I:J)
  const FABRICAS = [[205, 'F. A. Claras'], [421, 'F. Camacari'], [950, 'F. Pernambuco'], [436, 'F. Aquiraz'], [428, 'F. Teresina'],
                    [433, 'F. Belem'], [991, 'F. Maranhao'], [392, 'CDR Belem'], [426, 'CDR João Pessoa'], [505, 'CDR BA']];
  const TIPOS = ['COMPLEMENTO', 'INCLUSÃO'];
  const MOTIVOS = ['ALINHAMENTO GEO', 'SEM MALHA', 'SEM OPÇÃO CMS', 'INCLUSÃO PÓS CORTE', 'NÃO REPROGRAMADO', 'FRACIONADO'];
  const EDITS_KEY = 'marcacao_cotas_edicoes';
  const CORTE_KEY = 'marcacao_corte_o9';

  const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const fabPorNome = nome => (FABRICAS.find(([, n]) => norm(n) === norm(String(nome).replace(/^\d+\s*-\s*/, ''))) || [null])[0];
  const fabNome = cod => (FABRICAS.find(([c]) => c === Number(cod)) || [null, ''])[1];

  const load = (k, d, valido) => window.Util.lerSalvo(k, d, valido);   // dado ilegível ou em formato antigo volta ao padrão
  const save = (k, v) => window.Util.salvar(k, v);
  let edits = load(EDITS_KEY, {}, window.Util.objeto);
  let corte = load(CORTE_KEY, null, v => Array.isArray(v.itens));   // { lidoEm, itens: [{ pca, data, origemCod, origemNome, hl, status }] }

  let linhas = [];
  let modo = 'amostra';

  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const hoje = () => iso(new Date());
  // Puxada da cota: só D+1 ou D+2 (seg a sáb). No D0 o carro ainda sai da revenda e a cota costuma dar errado.
  const diaUtil = n => { const x = new Date(); x.setHours(0, 0, 0, 0); while (n > 0) { x.setDate(x.getDate() + 1); if (x.getDay() !== 0) n--; } return iso(x); };
  const OPCOES_DATA = () => [diaUtil(1), diaUtil(2)];
  const dataEstoque = () => { const s = window.PedidosTransito && window.PedidosTransito.dataPuxada(); return s ? s.split('/').reverse().join('-') : diaUtil(1); };
  const optsData = sel => { const o = OPCOES_DATA(); if (sel && !o.includes(sel)) o.unshift(sel); return o.map((d, i) => `<option value="${d}"${d === sel ? ' selected' : ''}>${br(d)}${d === diaUtil(1) ? ' (D+1)' : d === diaUtil(2) ? ' (D+2)' : ' (fora de D+1/D+2)'}</option>`).join(''); };
  let dataManual = false;
  const br = isoDate => isoDate ? isoDate.split('-').reverse().join('/') : '';

  // ---------- Relatório "Corte O9" (Export do O9, em HL) ----------
  // Colunas: ID Pedido O9; Date; Origem Inicial; CodSap6_Incial; CodPca_Incial; Origem Final; …; Produto; CodSap6; CodPca;
  // Marcação; Disponível; Não Atendido; %; Status Volume Marcado; Status Realocação
  function lerCorte(matriz) {
    const head = (matriz[0] || []).map(h => norm(h || ''));
    const idx = n => head.indexOf(norm(n));
    const iProduto = idx('Produto');
    const C = { id: idx('ID Pedido O9'), data: idx('Date'), origem: idx('Origem Inicial'), origemCod: idx('CodPca_Incial'),
                produto: iProduto, pca: head.indexOf('codpca', iProduto), naoAtendido: idx('Não Atendido'),
                status: idx('Status Volume Marcado') };
    const falta = Object.entries(C).filter(([, i]) => i < 0).map(([k]) => k);
    if (falta.length) throw new Error('Este arquivo não parece o relatório Corte O9 (faltam colunas: ' + falta.join(', ') + ').');

    // Soma o não atendido por pedido do O9: realocações para outra origem se anulam (+x na origem, −x no destino)
    const porPedido = new Map();
    matriz.slice(1).forEach(r => {
      if (!r || r[C.id] == null || r[C.id] === '') return;
      // rodapé do export ('Total', 'Filtros aplicados…') não é pedido: exige data serial válida e código de produto
      if (!(Number(r[C.data]) > 40000) || r[C.pca] == null || r[C.pca] === '') return;
      const id = String(r[C.id]);
      const p = porPedido.get(id) || { pca: String(r[C.pca]), dataSerial: Number(r[C.data]), origemCod: Number(r[C.origemCod]),
                                        origemNome: r[C.origem], produto: r[C.produto], hl: 0, status: r[C.status] };
      p.hl += Number(r[C.naoAtendido]) || 0;
      porPedido.set(id, p);
    });
    const itens = [...porPedido.values()].filter(p => p.hl > 1e-6).map(p => {
      const d = new Date(Math.round((p.dataSerial - 25569) * 86400000));   // data serial do Excel
      return { pca: p.pca, data: iso(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())),
               origemCod: p.origemCod, origemNome: p.origemNome, produto: p.produto, hl: p.hl, status: p.status };
    });
    return { lidoEm: new Date().toISOString(), pedidos: porPedido.size, itens };
  }

  // ---------- Sugestão ----------
  function sugerir(previsao) {
    const produtos = window.CadLigacao ? window.CadLigacao.produtos() : window.PRODUTOS || {};
    const porDv = {};
    Object.entries(produtos).forEach(([cod, p]) => { if (p.dv) porDv[p.dv] = cod; });
    const prev = new Map();   // cod -> linhas da previsão (uma por fábrica)
    previsao.forEach(r => (prev.get(r.cod) || prev.set(r.cod, []).get(r.cod)).push(r));
    const cap = Math.max(1, Number($('cotaCapacidade').value) || 28);
    const out = [];
    const comCorte = new Set();

    if (corte) {
      corte.itens.forEach(c => {
        const cod = porDv[c.pca] || c.pca.slice(0, -1);
        const cad = produtos[cod] || {};
        const p = (prev.get(cod) || [])[0] || {};
        const porPalete = cad.paletes || p.porPalete;
        const unidades = cad.fhl ? c.hl / cad.fhl : null;
        const limitePl = unidades != null && porPalete ? Math.round(unidades / porPalete * 100) / 100 : null;
        comCorte.add(cod);
        // carros cheios = INCLUSÃO; sobra = COMPLEMENTO no pedido que já existe
        let resto = limitePl != null ? Math.floor(limitePl + 1e-6) : 0;
        const partes = [];
        while (resto >= cap) { partes.push({ pl: cap, tipo: 'INCLUSÃO' }); resto -= cap; }
        if (resto > 0 || !partes.length) partes.push({ pl: resto, tipo: 'COMPLEMENTO' });
        partes.forEach((pt, i) => out.push(linha({
          key: `corte|${c.pca}|${c.data}|${i}`, origem: 'corte', cod, codCota: c.pca, cad, p,
          fabCodigo: c.origemCod, data: c.data, paletesSugeridos: pt.pl, tipo: pt.tipo, porPalete,
          limitePl, hl: c.hl, statusCorte: c.status, produtoCorte: c.produto
        })));
      });
    }

    // Itens abaixo do objetivo sem corte: só com alinhamento GEO
    prev.forEach((fabs, cod) => {
      if (comCorte.has(cod)) return;
      const r0 = fabs[0];
      if (r0.fornecedor || !r0.porPalete || !(r0.suggestion > 0) || r0.status === 'ok') return;
      let falta = r0.suggestion;
      fabs.filter(r => !r.semMalha && r.malhaPl > 0).sort((a, b) => b.malhaPl - a.malhaPl).forEach((r, i) => {
        if (falta <= 0) return;
        const pl = Math.min(falta, Math.floor(r.malhaPl));
        if (pl <= 0) return;
        falta -= pl;
        out.push(linha({
          key: `prev|${cod}|${fabPorNome(r.factory) || r.factory}`, origem: 'previsao', cod, codCota: r.code,
          cad: produtos[cod] || {}, p: r, fabCodigo: fabPorNome(r.factory), data: null,
          paletesSugeridos: pl, tipo: 'COMPLEMENTO', porPalete: r.porPalete, limitePl: null
        }));
      });
    });

    const ordem = l => (l.origem === 'corte' ? 0 : 2) + (l.cobertura != null && l.cobertura < 1 ? 0 : 1);
    return out.sort((a, b) => ordem(a) - ordem(b) || (a.cobertura ?? 99) - (b.cobertura ?? 99));
  }

  function linha(o) {
    const { p, cad } = o;
    // malha do produto por fábrica (código -> PL), da previsão
    const malha = {};
    (o.origem === 'corte' ? (window.__cotasPrev || new Map()).get(o.cod) || [] : [p]).forEach(r => {
      const c = fabPorNome(r.factory); if (c && r.malhaPl > 0) malha[c] = r.malhaPl;
    });
    return Object.assign(o, {
      nomeProd: cad.abrev || o.produtoCorte || p.name || o.cod, nome: p.name || cad.nome || o.produtoCorte || o.cod,
      unidade: p.unidade || '', cobertura: p.days, status: p.status || 'baixo',
      necessidadePl: p.suggestion != null ? p.suggestion : null, malha
    });
  }

  // Edições valem só no dia em que foram feitas (a cota é do dia): a chave das linhas sem corte (produto + fábrica)
  // se repete de um dia para o outro e levaria paletes, marcação e Nº do pedido de ontem para a cota de hoje.
  const editDoDia = k => { const e = edits[k]; return e && e.em === hoje() ? e : null; };
  function descartarAntigas() {
    const antes = Object.keys(edits).length;
    Object.keys(edits).forEach(k => { if (!editDoDia(k)) delete edits[k]; });
    if (Object.keys(edits).length !== antes) save(EDITS_KEY, edits);
  }

  // Linha final = sugestão + o que o usuário editou
  const valor = l => {
    const e = editDoDia(l.key) || {};
    return {
      incluir: e.incluir !== undefined ? e.incluir : (l.origem === 'corte' || !corte),
      data: (e.data && OPCOES_DATA().includes(e.data) ? e.data : '') || $('cotaData').value || diaUtil(1),
      fab: e.fab !== undefined ? Number(e.fab) : l.fabCodigo,
      tipo: e.tipo || l.tipo || 'COMPLEMENTO',
      motivo: e.motivo || 'ALINHAMENTO GEO',
      pedido: e.pedido || '',
      bo: e.bo || '',
      paletes: e.paletes !== undefined ? e.paletes : l.paletesSugeridos,
      prioridade: e.prioridade || 1
    };
  };

  function avisos(l, v) {
    const a = [];
    if (!OPCOES_DATA().includes(v.data)) a.push(['warn', 'Puxada fora de D+1/D+2: no D0 o carro ainda sai da revenda']);
    if (l.origem === 'previsao') a.push(['warn', 'Sem corte do O9: só com alinhamento GEO']);
    if (!v.fab) a.push(['warn', 'Fábrica sem código na tabela da GEO']);
    else if (Object.keys(l.malha).length && !l.malha[v.fab]) a.push(['warn', 'Fábrica fora da malha do produto']);
    if (l.origem === 'corte') {
      const usado = linhas.filter(x => x.origem === 'corte' && x.codCota === l.codCota && x.data === l.data)
        .reduce((t, x) => { const vx = valor(x); return t + (vx.incluir ? vx.paletes : 0); }, 0);
      if (l.limitePl == null) a.push(['warn', 'Sem paletização/HL no cadastro para converter o corte']);
      else if (usado > l.limitePl + 1e-6) a.push(['warn', `Acima do corte (${num2.format(l.limitePl)} PL)`]);
      if (l.limitePl != null && l.limitePl < 1) a.push(['note', 'Corte menor que 1 palete: avaliar FRACIONADO']);
    }
    if (l.malha[v.fab] && v.paletes > Math.floor(l.malha[v.fab])) a.push(['warn', `Acima da malha (${num1.format(l.malha[v.fab])} PL)`]);
    if (v.tipo === 'COMPLEMENTO' && !v.pedido && v.paletes > 0) a.push(['warn', 'Complemento sem Nº do pedido']);
    if (l.necessidadePl != null && v.paletes > l.necessidadePl) a.push(['note', `Necessidade pela previsão: ${l.necessidadePl} PL`]);
    return a;
  }

  function render() {
    const tbody = $('cotaRows');
    if (!tbody) return;
    if (confirmando) { confirmando = false; $('cotaCopiaStatus').textContent = ''; }   // a lista mudou: a conferência aberta não vale mais
    const cap = Math.max(1, Number($('cotaCapacidade').value) || 28);
    const info = $('cotaFonte');
    info.innerHTML = corte
      ? `<b>Corte O9</b> lido: ${corte.itens.length} ite${corte.itens.length === 1 ? 'm' : 'ns'} com corte em ${corte.pedidos} pedidos · puxadas ${[...new Set(corte.itens.map(c => br(c.data)))].join(', ') || '-'}`
      : '<b>Sem Corte O9</b> · envie o relatório pelo botão de upload da aba Estoque. Sem ele, a lista mostra tudo o que está abaixo do objetivo.';
    if (modo !== 'previsao' && !corte) {
      tbody.innerHTML = `<tr><td class="empty" colspan="14">Envie Consulta Pedidos Cora, Grade Cora e Relatório de Malha na aba Estoque para gerar a sugestão.</td></tr>`;
      $('cotaResumo').textContent = '';
      habilitarBlocos(false);
      return;
    }
    if (!linhas.length) {
      tbody.innerHTML = `<tr><td class="empty" colspan="14">Nenhum item com corte ou abaixo do objetivo com malha disponível.</td></tr>`;
      $('cotaResumo').textContent = '';
      habilitarBlocos(false);
      return;
    }
    const opt = (list, sel) => list.map(o => `<option${o === sel ? ' selected' : ''}>${esc(o)}</option>`).join('');
    const prio = sel => Array.from({ length: 20 }, (_, i) => i + 1).map(n => `<option${n === +sel ? ' selected' : ''}>${n}</option>`).join('');
    const fabs = (sel, malha) => FABRICAS.map(([c, n]) => `<option value="${c}"${c === sel ? ' selected' : ''}>${c} - ${esc(n)}${malha[c] ? ` (${num1.format(malha[c])} PL)` : ''}</option>`).join('') +
      (sel && !fabNome(sel) ? `<option value="${sel}" selected>${sel}</option>` : '') + (!sel ? '<option value="" selected>sem código</option>' : '');

    let grupo = '';
    tbody.innerHTML = linhas.map(l => {
      const v = valor(l);
      const av = avisos(l, v);
      const qtd = v.paletes * (l.porPalete || 0);
      const titulo = l.origem !== grupo
        ? `<tr class="group-row"><td colspan="14">${l.origem === 'corte' ? 'Itens cortados pelo O9' : 'Sem corte: abaixo do objetivo (só com alinhamento GEO)'}</td></tr>` : '';
      grupo = l.origem;
      return titulo + `<tr class="${v.incluir ? '' : 'is-off'}" data-key="${esc(l.key)}">
        <td class="c-check"><input class="check" type="checkbox" data-f="incluir" ${v.incluir ? 'checked' : ''} aria-label="Incluir ${esc(l.codCota)} na cota"></td>
        <td><select class="cell-select" data-f="data">${optsData(v.data)}</select></td>
        <td><select class="cell-select" data-f="fab">${fabs(v.fab, l.malha)}</select></td>
        <td><select class="cell-select" data-f="tipo">${opt(TIPOS, v.tipo)}</select></td>
        <td><select class="cell-select" data-f="motivo">${opt(MOTIVOS, v.motivo)}</select></td>
        <td><input class="cell-input cell-input--wide" type="text" inputmode="numeric" data-f="pedido" value="${esc(v.pedido)}" placeholder="${v.tipo === 'COMPLEMENTO' ? 'obrigatório' : ''}"></td>
        <td title="${esc(l.nome)}"><b>${esc(l.codCota)}</b> - ${esc(l.nomeProd)}</td>
        <td class="num">${l.limitePl != null ? `${num2.format(l.limitePl)} PL <span class="muted" title="${num2.format(l.hl)} HL não atendidos">${esc(l.statusCorte || '')}</span>` : '<span class="muted">-</span>'}</td>
        <td class="num">${l.necessidadePl != null ? `${l.necessidadePl} PL` : '<span class="muted">-</span>'}</td>
        <td class="num"><input class="cell-input" type="number" min="0" step="1" data-f="paletes" value="${v.paletes}"></td>
        <td class="num">${num1.format(qtd)} <span class="muted">${esc(l.unidade)}</span></td>
        <td class="num"><select class="cell-select" data-f="prioridade">${prio(v.prioridade)}</select></td>
        <td class="num">${l.cobertura != null ? `<span class="status status--${l.status}"><span>${num1.format(l.cobertura)} d</span></span>` : '<span class="muted">-</span>'}</td>
        <td>${av.length ? av.map(([t, a]) => `<span class="${t === 'warn' ? 'cut' : 'note'}">${esc(a)}</span>`).join(' ') : '<span class="muted">OK</span>'}</td>
      </tr>`;
    }).join('');

    // Resumo por fábrica: paletes e carros de capacidade cheia
    const sel = linhas.map(l => [l, valor(l)]).filter(([, v]) => v.incluir && v.paletes > 0);
    const porFab = {};
    sel.forEach(([, v]) => { const k = `${v.fab || '?'} - ${fabNome(v.fab) || 'sem código'}`; porFab[k] = (porFab[k] || 0) + v.paletes; });
    const carros = pl => (pl / cap).toFixed(1).replace('.', ',');
    const partes = Object.entries(porFab).map(([k, pl]) => `${esc(k)}: <b>${pl} PL</b> (${carros(pl)} carro${pl / cap >= 2 ? 's' : ''})`);
    $('cotaResumo').innerHTML = sel.length
      ? `${sel.length} linha${sel.length > 1 ? 's' : ''} na cota · ${partes.join(' · ')}`
      : 'Nenhum item marcado para a cota.';
    habilitarBlocos(sel.length > 0);
  }

  // Linhas no formato da aba "Base Cotas" (colunas A a W), prontas para colar
  function linhasPlanilha() {
    const cap = Math.max(1, Number($('cotaCapacidade').value) || 28);
    return linhas.map(l => [l, valor(l)]).filter(([, v]) => v.incluir && v.paletes > 0).map(([l, v]) => {
      const [ano, mes, dia] = v.data.split('-').map(Number);
      return [dia, mes, ano, v.fab || '', fabNome(v.fab), REVENDA.nCom, REVENDA.comercial, REVENDA.nCliente, REVENDA.cliente,
        REVENDA.codGeo, REVENDA.geo, REVENDA.tpCliente, v.bo, '', v.motivo, v.tipo, v.pedido, v.paletes, cap,
        l.codCota, l.nomeProd, v.paletes * (l.porPalete || 0), v.prioridade];
    });
  }

  // Exporta a sugestão em .xlsx no layout da "Base Cotas" (A:W). As colunas que na planilha têm fórmula
  // (E, F, G, I, J, K, L, R, U) saem vazias e em cinza: o que vale é copiar só as colunas de preenchimento.
  const CABECALHO = ['Dia Puxada', 'Mes Puxada', 'Ano Puxada', 'Nº Fábrica\n (UNB ORI)', 'Fábrica\n(UNB ORI)', 'Nº Com.\n(UNB COM)', 'Comercial\n(Nome UNB COM)',
    'Nº Cliente \n(UNB DST)', 'Cliente \n(Nome UNB DST)', 'Cód. Geo.', 'Nome Geografia', 'TP Cliente', 'Nº BO', 'Categorização', 'Motivo COTA', 'Tipo Solicitação',
    'Nº Pedido', 'Paletes', 'Capacidade Veículo (Paletização)', 'Cod. Prod', 'Nome Prod', 'QTD SKU', 'Priorização'];
  const COL_FORMULA = [4, 5, 6, 8, 9, 10, 11, 17, 20];
  function habilitarBlocos(on) { const b = $('btnCotaExportar'); if (b) b.disabled = !on; }

  // Linhas marcadas e datas de puxada delas (cada linha pode ter data própria, diferente da do topo)
  const selecionadas = () => linhas.map(l => [l, valor(l)]).filter(([, v]) => v.incluir && v.paletes > 0);
  const dataCurta = d => { const [a, m, dia] = d.split('-'); return `${dia}.${m}.${a.slice(2)}`; };
  const nomeArquivo = sel => `Sugestao Cotas ${[...new Set(sel.map(([, v]) => v.data))].sort().map(dataCurta).join(' e ')}.xlsx`;
  let confirmando = false;

  // Antes de exportar: resumo por data de puxada e fábrica, para conferir. O arquivo só sai no "Exportar" do resumo.
  function conferir() {
    const sel = selecionadas(), status = $('cotaCopiaStatus');
    if (!sel.length || !window.Xlsx || !window.Xlsx.criar) return;
    const cap = Math.max(1, Number($('cotaCapacidade').value) || 28);
    const grupos = new Map();
    sel.forEach(([l, v]) => {
      const k = `${v.data}|${v.fab || ''}`;
      const g = grupos.get(k) || grupos.set(k, { data: v.data, fab: v.fab, n: 0, pl: 0, av: 0 }).get(k);
      g.n++; g.pl += v.paletes;
      if (avisos(l, v).some(([t]) => t === 'warn')) g.av++;
    });
    const carros = pl => `${(pl / cap).toFixed(1).replace('.', ',')} carro${pl / cap >= 2 ? 's' : ''}`;
    const tot = [...grupos.values()].reduce((t, g) => ({ pl: t.pl + g.pl, av: t.av + g.av }), { pl: 0, av: 0 });
    const itens = [...grupos.values()].sort((a, b) => a.data.localeCompare(b.data) || (a.fab || 0) - (b.fab || 0)).map(g =>
      `${br(g.data)} · ${esc(g.fab || '?')} - ${esc(fabNome(g.fab) || 'sem código')}: ${g.n} linha${g.n > 1 ? 's' : ''}, <b>${g.pl} PL</b> (${carros(g.pl)})` +
      (g.av ? ` · <span class="cut">${g.av} com aviso</span>` : ''));
    confirmando = true;
    status.innerHTML = `<b>Confira antes de exportar</b> · "${esc(nomeArquivo(sel))}"<br>${itens.join('<br>')}<br>` +
      `Total: ${sel.length} linha${sel.length > 1 ? 's' : ''}, <b>${tot.pl} PL</b>${tot.av ? ` · ${tot.av} com aviso na coluna Avisos` : ''}<br>` +
      '<button type="button" class="btn btn--primary btn--small" style="margin-top:6px" data-cota-exp="sim">Exportar</button> ' +
      '<button type="button" class="btn btn--outline btn--small" style="margin-top:6px" data-cota-exp="nao">Cancelar</button>';
  }

  function exportar() {
    confirmando = false;
    const dados = linhasPlanilha().map(r => r.map((v, c) => COL_FORMULA.includes(c) ? '' : c === 19 && /^\d+$/.test(String(v)) ? Number(v) : v));   // Cod. Prod em número, como o VLOOKUP da planilha espera
    const status = $('cotaCopiaStatus');
    if (!dados.length || !window.Xlsx || !window.Xlsx.criar) return;
    const nome = nomeArquivo(selecionadas());
    const url = URL.createObjectURL(window.Xlsx.criar([CABECALHO, ...dados], { cinza: COL_FORMULA }));
    const link = document.createElement('a');
    link.href = url; link.download = nome;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    status.textContent = `${dados.length} linha${dados.length > 1 ? 's' : ''} exportada${dados.length > 1 ? 's' : ''} em "${nome}". As colunas em cinza têm fórmula na planilha da cota e saem vazias; copie só as demais.`;
  }

  function montarDataCota() {
    const sel = $('cotaData');
    if (!sel) return;
    if (!dataManual || !OPCOES_DATA().includes(sel.value)) { const d = dataEstoque(); sel.dataset.v = OPCOES_DATA().includes(d) ? d : diaUtil(1); }
    const v = sel.dataset.v || diaUtil(1);
    sel.innerHTML = optsData(v);
    sel.value = v;
  }
  let ultimaPrevisao = [];
  function atualizar(previsao, modoAtual) {
    modo = modoAtual;
    ultimaPrevisao = modo === 'previsao' ? previsao : [];
    const prev = new Map();
    ultimaPrevisao.forEach(r => (prev.get(r.cod) || prev.set(r.cod, []).get(r.cod)).push(r));
    window.__cotasPrev = prev;
    if (!dataManual) montarDataCota();
    linhas = sugerir(ultimaPrevisao);
    render();
  }

  // Chamado pelo upload da aba Estoque
  async function carregarCorte(file) {
    const matriz = await window.Xlsx.primeiraAba(await file.arrayBuffer());
    corte = lerCorte(matriz);
    save(CORTE_KEY, corte);
    atualizar(ultimaPrevisao, modo);
    return corte;
  }

  function iniciar() {
    if (!$('cotaRows')) return;
    descartarAntigas();
    montarDataCota();
    $('cotaData').addEventListener('change', e => { dataManual = true; e.target.dataset.v = e.target.value; render(); });
    $('cotaCapacidade').addEventListener('change', () => atualizar(ultimaPrevisao, modo));
    $('btnCotaExportar').addEventListener('click', conferir);
    $('cotaCopiaStatus').addEventListener('click', e => {
      const b = e.target.closest('[data-cota-exp]');
      if (!b) return;
      if (b.dataset.cotaExp === 'sim') exportar();
      else { confirmando = false; $('cotaCopiaStatus').textContent = ''; }
    });
    habilitarBlocos(false);
    $('btnCotaLimpar').addEventListener('click', () => { edits = {}; save(EDITS_KEY, edits); render(); });
    $('cotaRows').addEventListener('change', e => {
      const f = e.target.dataset.f;
      const tr = e.target.closest('tr[data-key]');
      if (!f || !tr) return;
      const k = tr.dataset.key;
      const val = f === 'incluir' ? e.target.checked
        : f === 'paletes' ? Math.max(0, Math.round(Number(e.target.value) || 0))
        : f === 'prioridade' || f === 'fab' ? Number(e.target.value) || ''
        : e.target.value.trim();
      edits[k] = Object.assign({}, editDoDia(k), { [f]: val, em: hoje() });
      save(EDITS_KEY, edits);
      render();
    });
  }

  // Resumo para a página Início
  function resumo() {
    const cap = Math.max(1, Number($('cotaCapacidade').value) || 28);
    const sel = linhas.map(l => [l, valor(l)]).filter(([, v]) => v.incluir && v.paletes > 0);
    const fab = new Map();
    sel.forEach(([, v]) => fab.set(v.fab, (fab.get(v.fab) || 0) + v.paletes));
    return {
      itens: sel.length, cap, corte: corte ? corte.itens.length : null,
      pl: sel.reduce((t, [, v]) => t + v.paletes, 0),
      acimaMalha: sel.filter(([l, v]) => avisos(l, v).some(([, t]) => /malha/.test(t))).length,
      fabricas: [...fab.entries()].map(([cod, pl]) => ({ cod, nome: fabNome(cod) || 'sem código', pl })).sort((a, b) => b.pl - a.pl)
    };
  }
  window.Cotas = { atualizar, iniciar, linhasPlanilha, lerCorte, carregarCorte, resumo };
})();
