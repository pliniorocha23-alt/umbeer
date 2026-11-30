// Logística › Frota › Documentos: cálculos da planilha "1.1 - Gestão de Documentos" (DPO 2026, Pilar Frota › 1.0 › 1.1).
// Mesma memória de cálculo da planilha: idade, tara, vencimento do CRLV pelo final da placa, dias, situação, pior situação,
// bloqueio, campos em branco, placas repetidas, painel, base de documentos, prioridades e nota da Questão 1.1.
// Funções puras (sem tela e sem gravar nada); testáveis em node. A tela fica em frota-docs-ui.js.
(function (root) {
  const CHAVE = 'umbeer_frota_docs';   // {v:1, itens:[...], par:{...}, dpo:{V1:{sit,obs},...}, atualizado, arquivo}
  const CLASSES = ['Entrega', 'Cavalo', 'Carreta', 'Empilhadeira', 'Paleteira'];
  const ROTULO = { Entrega: 'Entrega', Cavalo: 'Cavalo', Carreta: 'Carreta', Empilhadeira: 'Empilhadeira', Paleteira: 'Paleteira' };
  const AREA = { Entrega: 'Entrega (caminhões)', Cavalo: 'Puxada · Cavalos', Carreta: 'Puxada · Carretas', Empilhadeira: 'Empilhadeiras', Paleteira: 'Paleteiras' };
  const FROTA = { Entrega: 'Entrega', Cavalo: 'Puxada · Cavalo', Carreta: 'Puxada · Carreta' };   // coluna "Frota" da Base Documentos
  const TEM_CRLV = ['Entrega', 'Cavalo', 'Carreta'];
  const TEM_CRONO = ['Entrega', 'Cavalo'];            // carreta (semi-reboque) não tem cronotacógrafo
  const STATUS = ['Ativa', 'Reserva', 'Inativa'];
  const SIT = ['Vencido', 'Crítico', 'Alerta', 'OK', 'N/A'];
  const DPO_SIT = ['Atende', 'Atende parcialmente', 'Não atende', 'Não avaliado'];

  // Campos de cada aba, na ordem da planilha. t: txt | num | ano | data | url | tel (1/0/N/A) | status | calc (calculado, cinza)
  const F = (k, rot, t) => ({ k, rot, t: t || 'txt' });
  const ID = [F('placa', 'Placa'), F('telemetria', 'Telemetria', 'tel'), F('nFrota', 'Nº Frota (Adesivo)'), F('promax', 'Promax'), F('proprietario', 'Proprietário'),
    F('cnpj', 'CNPJ Proprietário'), F('cidade', 'Cidade/ Estado'), F('renavam', 'Renavan'), F('chassi', 'Chassis'), F('marca', 'Marca'), F('modelo', 'Modelo'), F('cor', 'Cor')];
  const FIPE = [F('fipeAtual', 'Tabela Fipe Atual', 'num'), F('fipeCodigo', 'Código Fipe'), F('fipeUrl', 'URL Fipe Atual', 'url'),
    F('fipeCompra', 'Valor FIPE Agosto/ Ano Fabricação', 'num'), F('fipeUrlCompra', 'URL Fipe Compra', 'url')];
  const ANOS = [F('anoFab', 'Ano Fabricação', 'ano'), F('anoMod', 'Ano Modelo', 'ano'), F('idade', 'Idade', 'calc')];
  const CRLV = [F('crlvExercicio', 'Exercício', 'ano'), F('crlvVenc', 'Vencimento CRLV', 'calc'), F('crlvDias', 'Dias pra Vencer', 'calc'), F('crlvSit', 'Situação CRLV', 'calc')];
  const CRONO = [F('cronoCertificado', 'Certificado'), F('cronoEmissao', 'Emissão', 'data'), F('cronoVencimento', 'Vencimento', 'data'),
    F('cronoDias', 'Dias pra Vencer', 'calc'), F('cronoSit', 'Situação Cronotacógrafo', 'calc')];
  const CAMPOS = {
    Entrega: [...ID, F('combustivel', 'Combustível'), F('tanque', 'Capacidade do Tanque (L)', 'num'), ...FIPE, F('tipoVeic', 'Tipo'), ...ANOS,
      F('capPaletes', 'Capacidade (Pallets)'), F('capCaixas', 'Capacidade (Caixas)'), F('tara', 'Tara', 'calc'), F('lotacao', 'Lotação', 'num'), F('pbt', 'PBT', 'num'),
      F('status', 'Status', 'status'), ...CRLV, ...CRONO],
    Cavalo: [...ID, F('combustivel', 'Combustível'), ...FIPE, F('tipoVeic', 'Espécie/ Tipo'), ...ANOS, F('pbt', 'PBT', 'num'), F('status', 'Status', 'status'), ...CRLV, ...CRONO],
    Carreta: [...ID, F('tipoVeic', 'Espécie/ Tipo'), ...ANOS, F('tara', 'Tara', 'calc'), F('lotacao', 'Lotação', 'num'), F('pbt', 'PBT', 'num'), F('status', 'Status', 'status'), ...CRLV],
    Empilhadeira: [F('placa', 'Placa'), F('telemetria', 'Telemetria', 'tel'), F('gestran', 'Gestran'), F('proprietario', 'Proprietário'), F('cnpj', 'CNPJ Proprietário'),
      F('serie', 'Nº de Série'), F('marca', 'Marca'), F('modelo', 'Modelo'), F('valor', 'Valor de Mercado', 'num'), F('anoFab', 'Ano Fabricação', 'ano'),
      F('capElevacao', 'Capacidade de Elevação (ton)', 'num'), F('idade', 'Idade', 'calc'), F('status', 'Status', 'status')],
    Paleteira: [F('placa', 'Nº Patrimônio'), F('telemetria', 'Telemetria', 'tel'), F('tipoEquip', 'Tipo'), F('proprietario', 'Proprietário'), F('cnpj', 'CNPJ Proprietário'),
      F('marca', 'Marca'), F('modelo', 'Modelo'), F('serie', 'Nº de Série'), F('local', 'Setor / Localização atual'), F('valor', 'Valor de Mercado', 'num'),
      F('anoFab', 'Ano Fabricação', 'ano'), F('capKg', 'Capacidade (kg)', 'num'), F('idade', 'Idade', 'calc'), F('horimetro', 'Horímetro (h)'),
      F('ultimaManut', 'Última Manutenção', 'data'), F('status', 'Status', 'status')]
  };
  // "Campos em branco (aux)" da planilha: os obrigatórios de cada aba
  const OBRIG = {
    Entrega: ['placa', 'telemetria', 'renavam', 'chassi', 'marca', 'modelo', 'anoFab', 'lotacao', 'pbt', 'status', 'crlvExercicio'],
    Cavalo: ['placa', 'telemetria', 'renavam', 'chassi', 'marca', 'modelo', 'anoFab', 'pbt', 'status', 'crlvExercicio'],
    Carreta: ['placa', 'renavam', 'chassi', 'marca', 'modelo', 'anoFab', 'lotacao', 'pbt', 'status', 'crlvExercicio'],
    Empilhadeira: ['placa', 'telemetria', 'serie', 'marca', 'modelo', 'anoFab', 'status'],
    Paleteira: ['placa', 'telemetria', 'tipoEquip', 'serie', 'local', 'anoFab', 'status']
  };
  // Aba Parâmetros (valores da planilha). anoForcado vazio = ano de hoje.
  const PADRAO = { anoForcado: '', critico: 30, alerta: 60, idadeVerde: 10, idadeAmarelo: 15,
    mesCRLV: { 1: 8, 2: 8, 3: 9, 4: 9, 5: 10, 6: 10, 7: 11, 8: 11, 9: 12, 0: 12 } };
  const ACAO = { Vencido: 'Renovar já e bloquear o veículo até regularizar', 'Crítico': 'Renovar com urgência', Alerta: 'Programar a renovação' };
  const acao = s => ACAO[s] || 'Sem ação';
  const PESO = { Vencido: 4, 'Crítico': 3, Alerta: 2, OK: 1, 'N/A': 0 };
  const VERIF = [
    ['V1', 'V.1', 'Documentos disponíveis dentro de cada veículo e legalizados junto às autoridades de trânsito competentes (podem ser documentos eletrônicos, se legalmente permitidos).'],
    ['V2', 'V.2', 'Lista de cada equipamento com: tipo de bem, número do bem, VIN ou série, placa, fabricante, ano/modelo, Km ou horas, capacidade (tara), localização atual, telemetria e status dos documentos.'],
    ['V3', 'V.3', 'Processo definido e seguido para manter o veículo fora de serviço (bloqueado) até regularizar documentos vencidos, perdidos ou roubados.'],
    ['V4', 'V.4', 'Processo definido e seguido para manter a documentação atualizada, na renovação de rotina e nas novas exigências locais (ex.: laudo da vigilância sanitária).'],
    ['V5', 'V.5', 'Percentual de não conformidade rastreado ao longo do tempo e revisado com ferramentas de gestão quando afeta a disponibilidade do veículo.']
  ];

  const p2 = n => String(n).padStart(2, '0');
  const vazio = v => v == null || String(v).trim() === '';
  const numero = v => { if (typeof v === 'number') return v; const s = String(v == null ? '' : v).trim(); if (!s) return NaN; return Number(/,\d+$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s); };
  const placaLimpa = s => String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const par = p => { const o = Object.assign({}, PADRAO, p || {}); o.mesCRLV = Object.assign({}, PADRAO.mesCRLV, (p && p.mesCRLV) || {}); return o; };
  // datas como "AAAA-MM-DD": aceita Date, DD/MM/AAAA, AAAA-MM-DD e número de série do Excel
  function iso(v) {
    if (v instanceof Date) return isNaN(v) ? '' : v.getFullYear() + '-' + p2(v.getMonth() + 1) + '-' + p2(v.getDate());
    if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()); }
    const s = String(v == null ? '' : v).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? m[3] + '-' + m[2] + '-' + m[1] : '';
  }
  const diaN = s => { const m = iso(s).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5 : NaN; };
  const dias = (venc, hoje) => { const d = diaN(venc) - diaN(hoje); return isNaN(d) ? null : d; };
  const ultimoDia = (ano, mes) => ano + '-' + p2(mes) + '-' + p2(new Date(Date.UTC(ano, mes, 0)).getUTCDate());
  // Parâmetros › ano de referência: o forçado ou o ano de hoje
  const anoRef = (hoje, p) => { const P = par(p), f = Number(P.anoForcado); return f > 1900 ? f : Number(iso(hoje).slice(0, 4)); };
  const classe = v => CLASSES.includes(v && v.classe) ? v.classe : 'Entrega';
  const status = v => STATUS.includes(String(v.status || '').trim()) ? String(v.status).trim() : (vazio(v.status) ? '' : String(v.status).trim());

  // Vencimento do CRLV (mesma fórmula da planilha): último dia do mês do final da placa; se o Exercício já é o ano de
  // referência, vence no ano seguinte; se é anterior, vence no próprio ano de referência (CRLV atrasado).
  function vencCRLV(placa, exercicio, ref, p) {
    const P = par(p), fim = placaLimpa(placa).slice(-1), ex = Number(exercicio);
    if (!/\d/.test(fim) || vazio(exercicio) || !(ex > 0) || !(ref > 1900)) return '';
    const mes = Number(P.mesCRLV[fim]); if (!(mes >= 1 && mes <= 12)) return '';
    return ultimoDia(ref + (ex >= ref ? 1 : 0), mes);
  }
  // Situação: dias < 0 Vencido; < crítico Crítico; <= alerta Alerta; acima OK; sem data N/A
  function situacao(d, p) {
    const P = par(p);
    if (d == null || isNaN(d)) return 'N/A';
    return d < 0 ? 'Vencido' : d < P.critico ? 'Crítico' : d <= P.alerta ? 'Alerta' : 'OK';
  }
  const faixaIdade = (idade, p) => { const P = par(p); return idade == null ? '' : idade > P.idadeAmarelo ? 'vermelho' : idade > P.idadeVerde ? 'amarelo' : 'verde'; };

  // Uma linha da aba de frota com as colunas calculadas (cinza)
  function analisar(v, hoje, p) {
    const P = par(p), cl = classe(v), ref = anoRef(hoje, P), st = status(v);
    const af = numero(v.anoFab), lot = numero(v.lotacao), pbt = numero(v.pbt);
    const r = { v, classe: cl, placa: String(v.placa == null ? '' : v.placa).trim(), status: st,
      idade: af > 0 ? ref - af : null, tara: lot >= 0 && pbt >= 0 && !vazio(v.lotacao) && !vazio(v.pbt) ? pbt - lot : null, docs: [] };
    r.faixaIdade = faixaIdade(r.idade, P);
    if (TEM_CRLV.includes(cl)) {
      const venc = vencCRLV(v.placa, v.crlvExercicio, ref, P), d = venc ? dias(venc, hoje) : null;
      r.crlv = { doc: 'CRLV', venc, dias: d, sit: situacao(d, P) }; r.docs.push(r.crlv);
    }
    if (TEM_CRONO.includes(cl)) {
      const venc = iso(v.cronoVencimento), d = venc ? dias(venc, hoje) : null;
      r.crono = { doc: 'Cronotacógrafo', venc, dias: d, sit: situacao(d, P) }; r.docs.push(r.crono);
    }
    r.docs.forEach(d => { d.acao = acao(d.sit); });
    const pior = Math.max(0, ...r.docs.map(d => PESO[d.sit]));
    r.pior = SIT.find(s => PESO[s] === pior) || 'N/A';
    r.bloquear = st === 'Ativa' && r.docs.some(d => d.sit === 'Vencido');                          // DPO 1.1 V.3
    r.exercicioAnterior = TEM_CRLV.includes(cl) && !vazio(v.crlvExercicio) && Number(v.crlvExercicio) < ref;
    r.faltam = OBRIG[cl].filter(k => vazio(v[k]));
    r.semCrono = st === 'Ativa' && !!r.crono && r.crono.sit === 'N/A';
    return r;
  }

  // Tudo o que as abas Painel, Vencimentos e Base Documentos mostram
  function painel(lista, hoje, p) {
    const P = par(p);
    const an = (lista || []).filter(v => v && !vazio(v.placa)).map(v => analisar(v, hoje, P));
    const cont = {}; an.forEach(a => { const k = placaLimpa(a.placa); cont[k] = (cont[k] || 0) + 1; });
    an.forEach(a => { a.repetida = cont[placaLimpa(a.placa)] > 1; });
    const de = cl => an.filter(a => a.classe === cl);
    // 1. Frota por área
    const valorDe = a => a.classe === 'Entrega' || a.classe === 'Cavalo' ? numero(a.v.fipeAtual) : a.classe === 'Carreta' ? 0 : numero(a.v.valor);
    const frota = CLASSES.map(cl => {
      const l = de(cl), ids = l.filter(a => a.idade != null), tel = l.filter(a => String(a.v.telemetria).trim() === '1').length;
      return { classe: cl, area: AREA[cl], veiculos: l.length, ativos: l.filter(a => a.status === 'Ativa').length,
        idadeMedia: ids.length ? ids.reduce((s, a) => s + a.idade, 0) / ids.length : null,
        valor: l.reduce((s, a) => s + (valorDe(a) || 0), 0), telemetria: tel, pctTelemetria: l.length ? tel / l.length : null,
        incompletos: l.filter(a => a.faltam.length).length };
    });
    const N = frota.reduce((s, f) => s + f.veiculos, 0);
    const idadeOk = frota.every(f => !f.veiculos || f.idadeMedia != null);
    const totFrota = { area: 'Total', veiculos: N, ativos: frota.reduce((s, f) => s + f.ativos, 0),
      idadeMedia: N && idadeOk ? frota.reduce((s, f) => s + (f.veiculos ? f.idadeMedia * f.veiculos : 0), 0) / N : null,
      valor: frota.reduce((s, f) => s + f.valor, 0), telemetria: frota.reduce((s, f) => s + f.telemetria, 0), incompletos: frota.reduce((s, f) => s + f.incompletos, 0) };
    totFrota.pctTelemetria = N ? totFrota.telemetria / N : null;
    // 2 e 3. CRLV e cronotacógrafo por situação
    const linha = (rot, docs) => { const o = { area: rot, Vencido: 0, 'Crítico': 0, Alerta: 0, OK: 0, 'N/A': 0 }; docs.forEach(d => o[d.sit]++);
      o.avaliados = o.Vencido + o['Crítico'] + o.Alerta + o.OK; o.regular = o.avaliados ? (o.avaliados - o.Vencido) / o.avaliados : null; return o; };
    const soma = (rot, ls) => { const o = { area: rot }; ['Vencido', 'Crítico', 'Alerta', 'OK', 'N/A', 'avaliados'].forEach(k => { o[k] = ls.reduce((s, l) => s + l[k], 0); });
      o.regular = o.avaliados ? (o.avaliados - o.Vencido) / o.avaliados : null; return o; };
    const crlv = TEM_CRLV.map(cl => linha(AREA[cl], de(cl).map(a => a.crlv)));
    const crono = TEM_CRONO.map(cl => linha(AREA[cl], de(cl).map(a => a.crono)));
    crono.push(Object.assign(linha(AREA.Carreta, []), { 'N/A': de('Carreta').length }));   // carreta não tem cronotacógrafo: aparece como N/A
    const crlvT = soma('Total', crlv), cronoT = soma('Total', crono);
    // Indicadores-chave
    const kpi = { ativos: totFrota.ativos, crlvRegular: crlvT.regular, crlvVencidos: crlvT.Vencido, cronoVencidos: cronoT.Vencido,
      vencem60: crlvT['Crítico'] + crlvT.Alerta + cronoT['Crítico'] + cronoT.Alerta,
      naoConformidade: crlvT.avaliados + cronoT.avaliados ? (crlvT.Vencido + cronoT.Vencido) / (crlvT.avaliados + cronoT.avaliados) : null, valor: totFrota.valor };
    // 4. Alertas de integridade do cadastro (zero = em ordem)
    const alertas = [
      ['Placas repetidas no cadastro (todas as abas)', an.filter(a => a.repetida)],
      ['Veículos com campo obrigatório em branco', an.filter(a => a.faltam.length)],
      ['CRLV de exercício anterior ao ano de referência (não renovado)', an.filter(a => a.exercicioAnterior)],
      ['Veículos ATIVOS com documento vencido (devem ficar bloqueados · DPO 1.1 V.3)', an.filter(a => a.bloquear)],
      ['Caminhões e cavalos ativos sem certificado de cronotacógrafo', an.filter(a => a.semCrono)]
    ].map(([rot, l]) => ({ rot, qtd: l.length, placas: l.map(a => a.placa), situacao: l.length ? 'Atenção' : 'Em ordem' }));
    // Base Documentos: CRLV e cronotacógrafo de todos, na ordem da planilha (Entrega CRLV, Entrega crono, Cavalo CRLV, Cavalo crono, Carreta CRLV)
    const base = [];
    [['Entrega', 'crlv'], ['Entrega', 'crono'], ['Cavalo', 'crlv'], ['Cavalo', 'crono'], ['Carreta', 'crlv']].forEach(([cl, k]) =>
      de(cl).forEach(a => base.push({ frota: FROTA[cl], classe: cl, placa: a.placa, doc: a[k].doc, venc: a[k].venc, dias: a[k].dias, sit: a[k].sit, status: a.status })));
    base.forEach((b, i) => { b.ordem = i; });
    // Vencimentos: os 40 mais urgentes (inativos fora), por dias para vencer
    const prioridades = base.filter(b => b.dias != null && b.status !== 'Inativa').sort((x, y) => x.dias - y.dias || x.ordem - y.ordem).slice(0, 40)
      .map((b, i) => Object.assign({ n: i + 1, acao: acao(b.sit) }, b));
    return { an, frota, totFrota, crlv, crlvT, crono, cronoT, kpi, alertas, base, prioridades };
  }

  // Aba Questão 1.1: indicadores da ferramenta e nota projetada (3 / 1 / 0)
  function dpo(sits, pn) {
    const pct = x => x == null ? '–' : Math.round(x * 100) + '%';
    const pct1 = x => x == null ? '–' : (x * 100).toFixed(1).replace('.', ',') + '%';
    const ind = {
      V1: 'CRLV regular: ' + pct(pn.crlvT.regular) + ' · CRLV vencidos: ' + pn.crlvT.Vencido + ' · cronotacógrafo vencidos: ' + pn.cronoT.Vencido + '. Confira também o documento dentro do veículo (evidência manual).',
      V2: 'Veículos: ' + pn.totFrota.veiculos + ' · com campo obrigatório em branco: ' + pn.totFrota.incompletos,
      V3: 'Veículos ativos com documento vencido hoje: ' + pn.alertas[3].qtd + ' (o ideal é zero ou status Inativa/Reserva). Processo: evidência manual.',
      V4: 'Vencem em até 60 dias: ' + pn.kpi.vencem60 + ' (a aba Vencimentos lista as prioridades de renovação).',
      V5: 'Não conformidade hoje: ' + pct1(pn.kpi.naoConformidade) + '.'
    };
    const s = k => (sits && sits[k] && sits[k].sit) || 'Não avaliado';
    let nota = null;
    if (!VERIF.some(([k]) => s(k) === 'Não avaliado')) nota = ['V1', 'V2', 'V3'].some(k => s(k) !== 'Atende') ? 0 : (s('V4') === 'Atende' && s('V5') === 'Atende' ? 3 : 1);
    const msg = nota == null ? 'Selecione a situação das 5 verificações para ver a nota projetada.'
      : nota === 3 ? 'Todas as verificações atendidas: nota 3.'
        : nota === 1 ? 'V.1, V.2 e V.3 atendidas, mas V.4 ou V.5 pendente: nota 1. Veja a aba Vencimentos.'
          : 'V.1, V.2 ou V.3 não atendida: nota 0. Regularize documentos, cadastro e o bloqueio de veículos com documento vencido.';
    return { ind, nota, msg, sit: s };
  }

  // ---------- leitura da planilha ----------
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const cpf = s => String(s || '').replace(/\D/g, '').length === 11;
  // abas: { "Entrega": matriz, ... } (linhas de valores). Devolve { itens, par, dpo, avisos } ou { erro }.
  function deAbas(abas) {
    const nomes = Object.keys(abas || {}), achar = n => nomes.find(x => norm(x) === norm(n));
    const itens = [], avisos = []; let cpfs = 0;
    CLASSES.forEach(cl => {
      const nome = achar(cl); if (!nome) return;
      const M = abas[nome] || [], chave = norm(CAMPOS[cl][0].rot);
      const h = M.findIndex((r, i) => i < 20 && (r || []).some(c => norm(c) === chave));
      if (h < 0) { avisos.push('Aba ' + nome + ': cabeçalho não encontrado.'); return; }
      const idx = {}; (M[h] || []).forEach((c, i) => { const k = norm(c); if (k && idx[k] == null) idx[k] = i; });
      const cols = CAMPOS[cl].filter(f => f.t !== 'calc').map(f => [f, idx[norm(f.rot)]]);
      const falta = cols.filter(([, i]) => i == null).map(([f]) => f.rot);
      if (falta.length) avisos.push('Aba ' + nome + ': colunas não encontradas (' + falta.join(', ') + ').');
      for (let r = h + 1; r < M.length; r++) {
        const L = M[r] || [], val = i => i == null || L[i] == null ? '' : L[i];
        if (vazio(val(idx[chave]))) continue;
        const o = { classe: cl };
        cols.forEach(([f, i]) => {
          let x = val(i);
          if (f.t === 'data') x = iso(x);
          else if (f.t === 'ano' || f.t === 'num') x = vazio(x) ? '' : (isNaN(numero(x)) ? String(x).trim() : numero(x));
          else x = String(x).trim();
          o[f.k] = x;
        });
        if (o.cnpj && cpf(o.cnpj)) { o.cnpj = ''; cpfs++; }   // CPF de pessoa física não entra no portal (decisão de 25/11/2026)
        itens.push(o);
      }
    });
    if (!itens.length) return { erro: 'Não encontrei as abas de frota (Entrega, Cavalo, Carreta, Empilhadeira, Paleteira) com a coluna Placa ou Nº Patrimônio. Envie a planilha "Gestão de Documentos" sem mudar os nomes das abas e das colunas.' };
    if (cpfs) avisos.push(cpfs + ' documento(s) de proprietário pessoa física (CPF) não foram guardados.');
    // Parâmetros
    const p = {}, pa = abas[achar('Parâmetros')];
    if (pa) {
      const lin = t => pa.find(r => (r || []).some(c => norm(c).startsWith(norm(t))));
      const valor = t => { const r = lin(t); return r ? r.slice(2).find(c => !vazio(c) && !isNaN(numero(c))) : undefined; };
      const f = valor('Forçar outro ano'); p.anoForcado = f == null ? '' : numero(f);
      [['critico', 'Crítico: faltam menos de'], ['alerta', 'Alerta: faltam até'], ['idadeVerde', 'Idade da frota: verde até'], ['idadeAmarelo', 'Idade da frota: amarelo até']]
        .forEach(([k, t]) => { const x = valor(t); if (x != null) p[k] = numero(x); });
      const h = pa.findIndex(r => (r || []).some(c => norm(c) === 'finaldaplaca'));
      if (h >= 0) {
        const ci = pa[h].findIndex(c => norm(c) === 'finaldaplaca'), mes = {};
        for (let r = h + 1; r < h + 11 && r < pa.length; r++) { const fz = numero((pa[r] || [])[ci]), m = numero((pa[r] || [])[ci + 1]); if (fz >= 0 && fz <= 9 && m >= 1 && m <= 12) mes[fz] = m; }
        if (Object.keys(mes).length === 10) p.mesCRLV = mes;
      }
    }
    // Questão 1.1: situação e observações de cada verificação
    const d = {}, qa = abas[achar('Questão 1.1')];
    if (qa) qa.forEach(r => {
      const i = (r || []).findIndex(c => /^V\.[1-5]$/.test(String(c || '').trim())); if (i < 0) return;
      const k = 'V' + String(r[i]).trim().slice(2), sit = (r || []).find(c => DPO_SIT.includes(String(c || '').trim()));
      const si = (r || []).findIndex(c => DPO_SIT.includes(String(c || '').trim()));
      d[k] = { sit: sit ? String(sit).trim() : 'Não avaliado', obs: si >= 0 && !vazio(r[si + 1]) ? String(r[si + 1]).trim() : '' };
    });
    return { itens, par: p, dpo: d, avisos };
  }

  const api = { CHAVE, CLASSES, ROTULO, AREA, FROTA, CAMPOS, OBRIG, PADRAO, STATUS, SIT, DPO_SIT, VERIF, TEM_CRLV, TEM_CRONO,
    vencCRLV, situacao, dias, iso, anoRef, analisar, painel, dpo, deAbas, acao, faixaIdade, numero, placaLimpa, norm, par };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FrotaDocs = api;
})(typeof window !== 'undefined' ? window : globalThis);
