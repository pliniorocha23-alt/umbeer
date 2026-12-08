// Testes de leitura dos relatórios (página testes.html). Cada teste monta um arquivo de exemplo pequeno,
// passa pela mesma função de leitura que o portal usa e confere o resultado. Nada é salvo nem enviado.
// Ao mudar uma função de leitura, abra testes.html: tudo deve continuar "ok".
(function () {
  const testes = [];
  const teste = (nome, fn) => testes.push([nome, fn]);
  const igual = (obtido, esperado, oque) => {
    const a = JSON.stringify(obtido), b = JSON.stringify(esperado);
    if (a !== b) throw new Error(`${oque}: esperado ${b}, veio ${a}`);
  };
  const perto = (obtido, esperado, oque) => {
    if (!(Math.abs(obtido - esperado) < 1e-6)) throw new Error(`${oque}: esperado ${esperado}, veio ${obtido}`);
  };
  // a leitura de um arquivo errado tem de recusar com uma mensagem que cite o relatório
  const recusa = (fn, trecho, oque) => {
    let msg = null;
    try { fn(); } catch (e) { msg = String(e.message); }
    if (msg == null) throw new Error(`${oque}: deveria recusar o arquivo e aceitou`);
    if (!msg.includes(trecho)) throw new Error(`${oque}: a mensagem deveria citar "${trecho}", veio "${msg}"`);
  };
  const csv = linhas => linhas.map(l => l.join(';')).join('\r\n') + '\r\n';
  const OUTRO = csv([['Coluna A', 'Coluna B'], ['1', '2']]);   // um arquivo qualquer, que nenhuma leitura deve aceitar

  teste('Grade Cora (STOCK_PRODUCT)', () => {
    const g = window.Previsao.lerGrade('﻿' + csv([
      ['CodigoProduto', 'DescricaoProduto', 'UnidadeMedida', 'GradeEstoque', 'GradeCadastrada', 'Reserva', 'Saida', 'SaldoDisponivel'],
      ['9829', 'SKOL 600ML', 'Duzia', '0', '1.200', '0', '100', '1.234,5'],
      ['05033', 'SUKITA PET 2L', 'Caixa', '0', '50', '0', '0', '-3'],
      ['Total', '', '', '', '', '', '', '']
    ]));
    igual(Object.keys(g), ['5033', '9829'], 'códigos lidos');
    igual(g['9829'], { nome: 'SKOL 600ML', unidade: 'Dz', cadastrada: 1200, saida: 100, saldo: 1234.5 }, 'produto 9829');
    igual(g['5033'].saldo, -3, 'saldo negativo');
    recusa(() => window.Previsao.lerGrade(OUTRO), 'Grade Cora', 'arquivo errado');
  });

  teste('Relatório de Malha (código com dígito)', () => {
    const m = window.Previsao.lerMalha(csv([
      ['Data Puxada', 'Revenda', 'Cód. Produto', 'Produto', 'Fábrica', 'Malha Disponível (SKU)', 'Malha Disponível (Pallet)'],
      ['11/14/2026', 'UMBEER', '98293', 'SKOL 600ML', 'F. Camacari', '84', '1'],
      ['11/14/2026', 'UMBEER', '98293', 'SKOL 600ML', 'F. Pernambuco', '840', '10'],
      ['11/14/2026', 'UMBEER', '201640', 'FORA DO CADASTRO', 'F. A. Claras', '1.260', '15,5']
    ]), window.PRODUTOS);
    igual(m.data, '14/11/2026', 'data da puxada (vem mês/dia/ano)');
    igual(m.porCodigo['9829'].map(f => f.fabrica), ['0950 - F. Pernambuco', '0421 - F. Camacari'], 'fábricas, maior malha primeiro');
    igual(m.porCodigo['20164'][0], { fabrica: '0205 - F. A. Claras', malhaUn: 1260, malhaPl: 15.5, pca: '201640' }, 'sem cadastro: tira o último dígito');
    recusa(() => window.Previsao.lerMalha(OUTRO, {}), 'Relatório de Malha', 'arquivo errado');
  });

  teste('Consulta pedidos CORA (demanda por dia)', () => {
    const CAB = ['Data entrega original', 'Cód. cliente', 'Situação pedido', 'Motivo cancelamento', 'Desc. operação', 'Cód. produto',
      'Desc. produto', 'Quant. venda', 'Unidade venda', 'Volume hectolitro', 'Volume caixa 1x1 por item', 'Situação item'];
    const l = (data, cli, sitPed, op, qtd, hl, sitItem) => [data, cli, sitPed, '', op, '9829', 'SKOL 600ML', qtd, 'cx', hl, qtd, sitItem];
    const r = window.Cora.calcular(csv([CAB,
      l('02/11/2026 00:00', '10', 'FATURADO', 'VENDA', '10', '1,0', 'ENTREGUE'),
      l('03/11/2026 00:00', '11', 'FATURADO', 'VENDA', '20', '2,0', 'FATURADO'),
      l('03/11/2026 00:00', '12', 'FATURADO', 'VENDA', '5', '0,5', 'CANCELADO'),             // corte: item anulado, pedido seguiu
      l('03/11/2026 00:00', '13', 'CANCELADO', 'VENDA', '99', '9,9', 'CANCELADO'),           // pedido cancelado inteiro: fora
      l('03/11/2026 00:00', '14', 'FATURADO', 'REMESSA DE VASILHAME', '50', '5,0', 'ENTREGUE'), // vasilhame: fora
      l('08/11/2026 00:00', '15', 'FATURADO', 'VENDA', '7', '0,7', 'ENTREGUE')               // domingo: não é dia de entrega
    ]));
    igual(r.periodo.listaDias, ['02/11/2026 00:00', '03/11/2026 00:00'], 'dias de entrega');
    igual(r.periodo.ignorados, ['08/11/2026 00:00'], 'dias ignorados');
    const p = r.produtos[0];
    igual([p.codigo, p.unidade, p.atendida, p.cortes, p.demanda, p.clientes], ['9829', 'cx', 30, 5, 35, 3], 'produto 9829');
    perto(p.demandaDia, 17.5, 'demanda por dia');
    perto(r.totais.hl, 3, 'volume atendido em hl');
    recusa(() => window.Cora.calcular(OUTRO), 'consulta-pedidos do CORA', 'arquivo errado');
  });

  teste('Listagem de pedidos do Atlas', () => {
    const d = window.PedidosTransito.lerPedidos(csv([
      ['Data Puxada', 'Fábrica', 'Nº - Pedido', 'Status - Pedido', 'Status - Item', 'Código Produto', 'Produto - Item',
        'Qtde Pallets - Item', 'QtdeSKUs - Item', 'Qtde Hecto - Item', 'Complemento - Item'],
      ['14/11/2026', 'F. Pernambuco', "'4500012345", 'Confirmado', 'Confirmado', '98293', 'SKOL 600 (nome do Atlas)', '1,5', '1.260', '90,72', 'Não'],
      ['14/11/2026', 'F. Camacari', '4500012346', 'Cancelado', 'Cancelado', '777770', 'PRODUTO SEM CADASTRO', '2', '168', '10', 'Não'],
      ['', '', '', '', '', '', '', '', '', '', '']
    ]));
    igual(d.itens.length, 2, 'itens lidos (linha sem pedido fica fora)');
    const a = d.itens[0];
    igual([a.pedido, a.dv, a.promax, a.nome, a.pl, a.sku, a.hl, a.plM], ['4500012345', '98293', '9829', 'SKOL 600ML', 1.5, 1260, 90.72, 0], 'pedido com cadastro');
    igual([d.itens[1].promax, d.itens[1].nome, d.itens[1].stPedido], ['', 'PRODUTO SEM CADASTRO', 'Cancelado'], 'produto fora do cadastro');
    recusa(() => window.PedidosTransito.lerPedidos(OUTRO), 'Atlas', 'arquivo errado');
  });

  teste('Corte O9', () => {
    const CAB = ['ID Pedido O9', 'Date', 'Origem Inicial', 'CodSap6_Incial', 'CodPca_Incial', 'Origem Final', 'Produto', 'CodSap6', 'CodPca',
      'Marcação', 'Disponível', 'Não Atendido', '%', 'Status Volume Marcado', 'Status Realocação'];
    const DIA = 46340;   // 14/11/2026 em data serial do Excel
    const c = window.Cotas.lerCorte([CAB,
      ['P1', DIA, 'F. Pernambuco', 1, 950, 'F. Pernambuco', 'SKOL 600ML', 1, 98293, 10, 4, 6, 0.6, 'Corte', ''],
      ['P1', DIA, 'F. Pernambuco', 1, 950, 'F. Pernambuco', 'SKOL 600ML', 1, 98293, 0, 0, 1.5, 0, 'Corte', ''],
      ['P2', DIA, 'F. Pernambuco', 1, 950, 'F. Camacari', 'SKOL 600ML', 1, 98293, 5, 0, 5, 1, 'Realocado', ''],
      ['P2', DIA, 'F. Pernambuco', 1, 950, 'F. Camacari', 'SKOL 600ML', 1, 98293, 5, 5, -5, 0, 'Realocado', ''],   // realocação se anula
      ['Total', '', '', '', '', '', '', '', '', 20, 9, 7.5, '', '', '']                                           // rodapé do export
    ]);
    igual(c.pedidos, 2, 'pedidos do O9');
    igual(c.itens, [{ pca: '98293', data: '2026-11-14', origemCod: 950, origemNome: 'F. Pernambuco', produto: 'SKOL 600ML', hl: 7.5, status: 'Corte' }], 'itens com corte');
    recusa(() => window.Cotas.lerCorte([['Coluna A', 'Coluna B'], [1, 2]]), 'Corte O9', 'arquivo errado');
  });

  teste('02.05.02 (inventário de ativos de giro)', () => {
    const itens = window.Pavg.ler(csv([
      ['Deposito', 'Produto', 'Descricao', 'Unidade', 'Saldo Atual', 'Inventario', 'Fator'],
      ['01', '00900', 'GARRAFEIRA PLAST. 600ML', 'UN', '1.200/0', '1.150/0', '1'],
      ['01', '9829', 'SKOL 600ML', 'DZ', '10/12', '10/0-', '24'],
      ['02', '901', 'PALETE DE MADEIRA', 'UN', '30/0', '30/0', '1'],
      ['01', '5000', 'AGUA MINERAL 500ML', 'CX', '5/0', '5/0', '12']   // nem ativo nem retornável: fora
    ]));
    igual(itens.map(i => i.cod), ['900', '9829', '901'], 'itens lidos');
    igual(itens[0], { dep: '01', cod: '900', nome: 'GARRAFEIRA PLAST. 600ML', un: 'UN', saldo: 1200, inv: 1150, ret: false }, 'garrafeira');
    igual([itens[1].saldo, itens[1].inv, itens[1].ret], [10.5, -10, true], 'quantidade CX/UN com fator e negativa');
    recusa(() => window.Pavg.ler(OUTRO), '02.05.02', 'arquivo errado');
  });

  teste('Custo Médio Pontual', () => {
    const c = window.ValorEstoque.lerCusto([
      ['Código', 'Descrição', 'C', 'D', 'E', 'F', 'G', 'H', 'Custo Médio Geral'],
      [9829, 'SKOL 600ML', '', '', '', '', '', '', 54.32],
      ['05000', 'AGUA', '', '', '', '', '', '', 12],
      [7777, 'SEM CUSTO', '', '', '', '', '', '', 0]
    ]);
    igual(c.porCodigo, { '5000': 12, '9829': 54.32 }, 'custos lidos');
    recusa(() => window.ValorEstoque.lerCusto([['Coluna A', 'Coluna B'], ['x', 'y']]), 'Custo Médio Pontual', 'arquivo errado');
  });

  teste('03.02.37 (compras de outros fornecedores)', () => {
    const c = window.ValorEstoque.lerCompras([
      ['Produto', 'Qtde', 'Total', 'Nome', 'Dt. Operacao', 'Status'],
      [5000, 10, 200, 'DISTRIBUIDORA X', 46330, 'E'],
      [5000, 10, 300, 'DISTRIBUIDORA X', 46331, 'E'],
      [5000, 10, 900, 'DISTRIBUIDORA X', 46332, 'C'],   // nota cancelada: fora
      [9829, 5, 100, 'AMBEV S.A.', 46330, 'E']           // Ambev usa o Custo Médio Pontual: fora
    ]);
    igual(Object.keys(c.porCodigo), ['5000'], 'produtos com compra');
    igual([c.porCodigo['5000'].custo, c.porCodigo['5000'].notas, c.porCodigo['5000'].ultima.custo, c.ignoradasAmbev], [25, 2, 30, 1], 'custo médio e última compra');
    igual(c.periodo, ['04/11/2026', '05/11/2026'], 'período das notas');
    recusa(() => window.ValorEstoque.lerCompras([['Coluna A', 'Coluna B'], [1, 2]]), '03.02.37', 'arquivo errado');
  });

  teste('Frota: relatório de checklist (leitura e análise)', () => {
    const F = window.FrotaRelatorio;
    const CAB = ['', 'Número', 'Modelo Checklist', 'Data Emissão', 'Placa', 'Número Frota', 'Status CheckList', 'Executor', 'Data Execução',
      'Início da Execução', 'Fim da Execução', 'Tempo total da Execução', 'Item', 'Grupo', 'Situação Item CheckList', 'Avaliação', 'Observações', 'Número OS'];
    const DIA = 46350;   // 24/11/2026 em data serial do Excel
    // [num, placa, status, executor, início, fim, tempo, item, situação, observação, OS]
    const l = (num, placa, st, ex, ini, fim, tempo, item, sit, obs, os) =>
      ['', num, 'CHECKLIST ENTREGA SAIDA', DIA, placa, placa, st, ex, DIA + 0.3, ini, fim, tempo, item, 'Grupo', sit, '0', obs, os];
    const T = DIA + 0.25, T20 = DIA + 0.25 + 20 / 86400;
    const r = F.ler([[], CAB,                                                      // cabeçalho na linha 2, coluna A vazia
      l('100', 'ABC1D23', 'Aprovados', 'JOAO', T, T20, '', 'Freios', 'NaoConforme', 'Pedal baixo', '289'),
      l('100', 'ABC1D23', 'Aprovados', 'JOAO', T, T20, '', 'Batidas e/ou arranhão', 'NaoConforme', 'não', ''),   // marcação invertida: só avisa
      l('100', 'ABC1D23', 'Aprovados', 'JOAO', T, T20, '', 'Lanterna traseira', 'Conforme', 'lente quebrada', ''),  // conforme, mas a observação indica problema
      l('100', 'ABC1D23', 'Aprovados', 'JOAO', T, T20, '', 'Buzina', 'Conforme', '', ''),                           // conforme sem observação: vira só contagem
      l('100', 'ABC1D23', 'Aprovados', 'JOAO', T, T20, '', 'Rádio', 'NaoSeAplica', '', ''),
      l('101', 'xyz-9k88', 'Executados', 'MARIA', '', '', "'00h:10m:00s", 'Farol baixo', 'Conforme', 'tudo ok', ''),
      l('101', 'xyz-9k88', 'Executados', 'MARIA', '', '', "'00h:10m:00s", 'Retrovisor', 'NaoConforme', 'trincado', ''),
      ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '']                                          // linha em branco: fora
    ]);
    igual([r.erro, r.linhas, r.checklists.length], [undefined, 7, 2], 'leitura: linhas e checklists');
    const [a, b] = r.checklists;
    igual([a.num, a.placa, a.exec, a.status, a.n, a.nNC, a.nNA, a.itens.length, a.seg, a.dexec.slice(0, 10)], ['100', 'ABC1D23', 'JOAO', 'Aprovados', 5, 2, 1, 4, 20, '2026-11-24'], 'checklist 100');
    igual([b.placa, b.seg, b.itens.length], ['XYZ9K88', 600, 2], 'checklist 101 (placa limpa, tempo vindo do texto)');
    const an = F.analisar(r.checklists), x = an.an[0], y = an.an[1];
    igual([x.resultado, x.problemas.length, x.criticos.length, x.inv.length, x.semOS.length], ['Não liberar', 2, 1, 1, 0], 'análise do 100');
    igual([x.rapido, x.aprovadoComProblema, x.segItem], [true, true, 4], 'avisos do 100 (rápido, aprovado com problema)');
    perto(x.conf, 0.5, 'conformidade do 100');
    igual([y.resultado, y.problemas.length, y.semOS.length, y.rapido, y.aprovadoComProblema], ['Liberar com ressalva', 1, 1, false, false], 'análise do 101');
    igual([an.problemas, an.semOS, an.os.map(o => [o.os, o.placa])], [3, 1, [['289', 'ABC1D23']]], 'totais e OS');
    perto(an.conformidade, 0.5, 'conformidade geral');
    const pd = F.porDia(r.checklists);
    igual([pd.reduce((t, d) => t + d.n, 0), pd.reduce((t, d) => t + d.problemas, 0), pd.map(d => d.dia).join() === pd.map(d => d.dia).sort().join()], [2, 3, true], 'evolução por dia (soma e ordem)');
    const h = F.historico(r.checklists.concat([{ ...r.checklists[0], k: '90|2026-11-20', num: '90', dexec: '2026-11-20T08:00:00' }]), 'ABC1D23');
    igual([h.length, h[0].num, h[1].num, h[0].resultado], [2, '100', '90', 'Não liberar'], 'histórico da placa (mais novo primeiro)');
    const tv = F.tabelaVeiculos(an.an);
    igual([tv.length, tv[1][1], tv[1][8], tv[1][9], tv[1][13], tv[2][1], tv[2][6], tv[2][10]], [3, 'ABC1D23', 2, 1, 'Não liberar', 'XYZ9K88', 10, 1], 'exportar por veículo (ordem e colunas)');
    igual(F.reincidencias(r.checklists.concat([{ ...r.checklists[1], k: '102|2026-11-25', num: '102', dexec: '2026-11-25T08:00:00' }])).map(x => [x.placa, x.item, x.dias.length]), [['XYZ9K88', 'Retrovisor', 2]], 'reincidência (mesmo item em 2 dias)');
    const sc = F.semChecklist(r.checklists.concat([{ ...r.checklists[1], k: '103|2026-11-27', num: '103', dexec: '2026-11-27T08:00:00' }]), ['ABC1D23', 'XYZ9K88', 'NOV0A00']);
    igual(sc.map(x => [x.placa, x.ultimo, x.dias]), [['NOV0A00', '', null], ['ABC1D23', '2026-11-24', 3]], 'ativos sem checklist recente');
    igual([F.negativa('Tudo OK'), F.negativa('sem problema'), F.negativa('farol queimado')], [false, false, true], 'observação que indica problema');
    recusa(() => { const e = F.ler(OUTRO.split('\r\n').map(s => s.split(';'))); if (e.erro) throw new Error(e.erro); }, 'Faltam as colunas', 'arquivo errado');
    recusa(() => { const e = F.ler([[], CAB]); if (e.erro) throw new Error(e.erro); }, 'nenhuma linha', 'só cabeçalho');
  });

  teste('Frota: Gestão de Documentos (cálculos da planilha)', () => {
    const D = window.FrotaDocs, HOJE = '2026-11-25';
    igual([-1, 0, 29, 30, 60, 61, null].map(d => D.situacao(d)), ['Vencido', 'Crítico', 'Crítico', 'Alerta', 'Alerta', 'OK', 'N/A'], 'faixas 30/60 dias');
    // mesma fórmula da planilha: exercício do ano → vence no ano seguinte; exercício anterior → vence no ano de referência
    igual([D.vencCRLV('ABC1D23', 2026, 2026), D.vencCRLV('ABC1D29', 2025, 2026), D.vencCRLV('ABC1D21', 2026, 2026), D.vencCRLV('ABC1D20', 2024, 2026), D.vencCRLV('', 2026, 2026)],
      ['2027-09-30', '2026-12-31', '2027-08-31', '2026-12-31', ''], 'vencimento do CRLV pelo final da placa');
    igual(D.vencCRLV('ABC1D23', 2026, 2026, { mesCRLV: { 3: 4 } }), '2027-04-30', 'calendário dos Parâmetros');
    const frota = [   // placas fictícias
      { classe: 'Entrega', placa: 'AAA1B26', status: 'Ativa', crlvExercicio: 2026, cronoVencimento: '2026-12-10', anoFab: 2010, lotacao: 7000, pbt: 16000, telemetria: '1' },
      { classe: 'Cavalo', placa: 'BBB2C37', status: 'Ativa', crlvExercicio: 2025, cronoVencimento: '2026-11-20', anoFab: 2024, fipeAtual: 500000 },
      { classe: 'Carreta', placa: 'CCC3D48', status: 'Reserva', crlvExercicio: 2026 },
      { classe: 'Carreta', placa: 'DDD4E59', status: 'Inativa', crlvExercicio: 2024 },
      { classe: 'Entrega', placa: 'EEE5F61', status: 'Ativa', crlvExercicio: 2026 },
      { classe: 'Empilhadeira', placa: 'UMB01', status: 'Ativa', marca: 'X', modelo: 'Y', anoFab: 2018, telemetria: '0', valor: 60000 },
      { classe: 'Paleteira', placa: 'PL001', status: 'Ativa', tipoEquip: 'Manual', anoFab: 2023, telemetria: 'N/A', local: 'ARMAZEM', valor: 2000 },
      { classe: 'Entrega', placa: 'aaa-1b26', status: 'Ativa', crlvExercicio: 2026 }
    ];
    const a = frota.map(v => D.analisar(v, HOJE));
    igual([a[0].crlv.venc, a[0].crlv.dias, a[0].crlv.sit, a[0].crono.dias, a[0].crono.sit, a[0].pior, a[0].idade, a[0].tara, a[0].faixaIdade],
      ['2027-10-31', 340, 'OK', 15, 'Crítico', 'Crítico', 16, 9000, 'vermelho'], 'caminhão: CRLV, cronotacógrafo, idade e tara');
    igual([a[1].crlv.sit, a[1].crono.sit, a[1].bloquear, a[1].exercicioAnterior, a[1].crono.acao], ['Crítico', 'Vencido', true, true, 'Renovar já e bloquear o veículo até regularizar'], 'cavalo com cronotacógrafo vencido');
    igual([a[2].crono, a[3].crlv.sit, a[3].bloquear, a[4].semCrono, a[5].docs.length, a[5].faltam, a[6].faltam], [undefined, 'Alerta', false, true, 0, ['serie'], ['serie']], 'carreta, inativa, sem cronotacógrafo e equipamentos');
    const p = D.painel(frota, HOJE);
    igual(p.frota.map(f => [f.veiculos, f.ativos, f.incompletos, f.telemetria]), [[3, 3, 3, 1], [1, 1, 1, 0], [2, 0, 2, 0], [1, 1, 1, 0], [1, 1, 1, 0]], 'frota por área');
    igual([p.totFrota.veiculos, p.totFrota.valor], [8, 562000], 'total e valor (FIPE + valor de mercado)');
    igual([p.crlvT.Vencido, p.crlvT['Crítico'], p.crlvT.Alerta, p.crlvT.OK, p.cronoT.Vencido, p.cronoT['Crítico'], p.cronoT['N/A']], [0, 1, 1, 4, 1, 1, 4], 'documentos por situação (carreta N/A)');
    igual([p.kpi.ativos, p.kpi.vencem60], [6, 3], 'indicadores');
    perto(p.kpi.naoConformidade, 1 / 8, 'não conformidade = vencidos / avaliados');
    igual(p.alertas.map(x => x.qtd), [2, 8, 2, 1, 2], 'alertas de integridade');
    igual(p.prioridades.slice(0, 3).map(x => [x.placa, x.doc, x.dias]), [['BBB2C37', 'Cronotacógrafo', -5], ['BBB2C37', 'CRLV', 5], ['AAA1B26', 'Cronotacógrafo', 15]], 'prioridades');
    igual(p.prioridades.some(x => x.placa === 'DDD4E59'), false, 'inativa fora dos vencimentos');
    const dp = D.dpo({ V1: { sit: 'Atende' }, V2: { sit: 'Atende' }, V3: { sit: 'Atende' }, V4: { sit: 'Atende' }, V5: { sit: 'Não atende' } }, p);
    igual([dp.nota, D.dpo({}, p).nota, D.dpo({ V1: { sit: 'Não atende' }, V2: { sit: 'Atende' }, V3: { sit: 'Atende' }, V4: { sit: 'Atende' }, V5: { sit: 'Atende' } }, p).nota], [1, null, 0], 'nota projetada da Questão 1.1');
  });

  teste('Frota: importar a planilha Gestão de Documentos', async () => {
    const D = window.FrotaDocs, CAB = ['', '', '', '', '', '', '', '', '#', 'Placa', 'Telemetria', 'Nº Frota (Adesivo)', 'Promax', 'Proprietário', 'CNPJ Proprietário', 'Cidade/ Estado', 'Renavan', 'Chassis', 'Marca', 'Modelo',
      'Cor', 'Espécie/ Tipo', 'Ano Fabricação', 'Ano Modelo', 'Idade', 'Tara', 'Lotação', 'PBT', 'Status', 'Exercício', 'Vencimento CRLV', 'Dias pra Vencer', 'Situação CRLV'];
    const linha = (placa, doc) => ['', '', '', '', '', '', '', '', 1, placa, 'N/A', 1, 'N/A', 'EMPRESA X', doc, 'CIDADE AL', '123', 'CHASSI1', 'RANDON', 'SR', 'PRETA', 'SEMI-REBOQUE', 2020, 2020, 6, 10150, 19850, 30000, 'Ativa', 2026, 46691, 340, 'OK'];
    const blob = window.Xlsx.criar([['Puxada · Carretas'], CAB, linha('CCC3D48', '12.345.678/0001-90'), linha('FFF6G70', '111.222.333-44')], { aba: 'Carreta' });
    const abas = await window.FrotaDocsUI.lerAbas(await blob.arrayBuffer());
    igual(Object.keys(abas), ['Carreta'], 'aba lida pelo nome');
    const r = D.deAbas(abas);
    igual(r.itens.map(i => [i.classe, i.placa, i.cnpj, i.anoFab, i.lotacao, i.status, i.crlvExercicio]),
      [['Carreta', 'CCC3D48', '12.345.678/0001-90', 2020, 19850, 'Ativa', 2026], ['Carreta', 'FFF6G70', '', 2020, 19850, 'Ativa', 2026]], 'itens (colunas calculadas ignoradas, CPF fora)');
    igual(r.avisos.some(x => /CPF/.test(x)), true, 'aviso do CPF');
    igual(D.deAbas({ Outra: [['a', 'b']] }).erro.includes('abas de frota'), true, 'planilha errada é recusada');
    const par = D.deAbas({ Carreta: abas.Carreta, 'Parâmetros': [[], ['', 'Forçar outro ano (opcional, deixe vazio)', '', '', ''], ['', 'Crítico: faltam menos de (dias)', '', '', 20], ['', 'Final da placa', 'Mês do vencimento (1 a 12)'],
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(f => ['', f, 3])], 'Questão 1.1': [['', 'V.1', 'texto', '', '', '', '', 'ind', '', 'Atende', 'evidência X']] });
    igual([par.par.critico, par.par.anoForcado, par.par.mesCRLV[7], par.dpo.V1], [20, '', 3, { sit: 'Atende', obs: 'evidência X' }], 'Parâmetros e Questão 1.1');
  });

  teste('05.12 (vendas por mês, curva ABC)', () => {
    const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const l = (cod, v) => [cod, 'PRODUTO', ...MESES.map((m, i) => v[i] || '0,00')];   // v: { índice do mês: valor }
    const t = window.Previsao.lerTri(csv([
      ['Cod. Mercadoria', 'Descrição', ...MESES.map(m => 'Qtde ' + m)],
      l('09829', { 8: '1.234,50', 9: '100,00', 10: '10,5' }),
      l('5033', { 9: '7,25' }),
      l('9829', { 10: '2' }),                 // mesmo produto em duas linhas: soma
      l('', { 0: '999' })                     // linha sem código (total): fora
    ]));
    igual(t.meses, ['Setembro', 'Outubro', 'Novembro'], 'só os meses com venda, na ordem do ano');
    igual(t.porCodigo, { '5033': [0, 7.25, 0], '9829': [1234.5, 100, 12.5] }, 'volume por produto e mês');
    recusa(() => window.Previsao.lerTri(OUTRO), '05.12', 'arquivo errado');
    recusa(() => window.Previsao.lerTri(csv([['Cod. Mercadoria', ...MESES.map(m => 'Qtde ' + m)], ['9829', ...MESES.map(() => '0,00')]])), 'nenhum mês', 'arquivo sem volume');
  });

  teste('Cartão de ponto (Banco de Horas)', () => {
    const CAB = ['Nome do funcionário', 'CPF', 'Nome do cargo', 'Nome do departamento', 'Data de Admissão do funcionário', 'Dia', 'Previsto',
      'Entrada 1', 'Saída 1', 'Entrada 2', 'Saída 2', 'Entrada 3', 'Saída 3', 'Banco Total', 'Banco Saldo', 'Justificativas', 'Número de matrícula'];
    const l = (nome, dia, prev, marc, bt, bs) => [nome, '000.000.000-00', 'AJUDANTE', 'ENTREGA', '01/02/2020', dia, prev,
      ...[0, 1, 2, 3, 4, 5].map(i => marc[i] || ''), bt, bs, '', '1'];
    const r = window.BancoHoras.ler(csv([CAB,
      l('Fulano  de Tal', '02/11/2026 - Seg', '07:00-11:00 13:00-17:00', ['07:00 (C)', '11:00 (C)', '13:00 (M)', '17:30 (C)'], '00:30', '-03:27'),
      l('Fulano de Tal', '03/11/2026 - Ter', '22:00-06:00', ['22:00 (C)', '02:00 (C)', '03:00 (C)', '06:10 (C)'], '00:10', '-03:17'),   // vira a meia-noite
      l('Fulano de Tal', '03/11/2026 - Ter', '22:00-06:00', ['22:00 (C)', '02:00 (C)', '03:00 (C)', '06:10 (C)'], '00:10', '-03:17'),   // linha repetida: vale uma vez
      l('Beltrana Silva', '02/11/2026 - Seg', '', ['Folga'], '00:00', '10:00'),
      l('Beltrana Silva', '03/11/2026 - Ter', '07:00-11:00 13:00-17:00', ['Justificado Atestado Médico'], '00:00', '10:00'),
      l('', 'Total', '', [], '', '')                                                                                                // rodapé: fora
    ]));
    igual(r.length, 4, 'linhas lidas (repetida e rodapé ficam fora)');
    const a = r[0];
    igual([a.n, a.nome, a.c, a.d, a.w, a.k, a.pv, a.ps, a.me, a.p, a.m, a.b, a.s], ['FULANO DE TAL', 'Fulano de Tal', 'AJUDANTE', 'ENTREGA', 1, 'trab', 480, 420, 1, [420, 660, 780, 1050], 'CCMC', 30, -207], 'dia trabalhado');
    igual(Object.keys(a).sort(), ['a', 'b', 'c', 'd', 'j', 'jp', 'k', 'm', 'me', 'n', 'nome', 'p', 'ps', 'pv', 's', 't', 'w'], 'só os campos esperados ficam guardados (CPF fora)');
    igual([r[1].p, r[1].pv], [[1320, 1560, 1620, 1810], 480], 'turno que vira a meia-noite');
    igual([r[2].k, r[3].k, r[3].s], ['folga', 'atestado', 600], 'folga e atestado');
    recusa(() => window.BancoHoras.ler(OUTRO), 'cartão de ponto', 'arquivo errado');
  });

  teste('Frota: Relatório PCD (03.11.49.02) · capacidade e ocupação', () => {
    const P = window.FrotaPCD;
    const CAB = 'UNB;Nome UNB;Data Entrega;Nro do Mapa;Veículo;Placa;Motorista;Carga;Entregas;Total de caixas;% Ocupação Caixas;Total peso;% Ocupação Peso;Cidades +Entregas';
    const r = P.ler([CAB, '1;UMBEER;25/11/2026;025003;Toco;AAA1B23;000000000045;Fixa;32;247,27;73,59 ;7185;82,21 ;CIDADE A (32)',
      '1;UMBEER;25/11/2026;025005;VUC;BBB2C34;000000000012;Fixa;21;175,13;69,49 ;5033;65,53 ;CIDADE B (21)',
      '1;UMBEER;25/11/2026;025006;VUC;CCC3D45;000000000013;Freteiro;3;18,23;13,02 ;505;84,26 ;CIDADE C (3)', ''].join('\r\n'));
    igual([r.mapas.length, r.data], [3, '25/11/2026'], 'mapas lidos');
    igual(r.mapas.map(m => [m.placa, m.tipo, m.capCx, m.capPeso, m.motorista]), [['AAA1B23', 'Toco', 336, 8740, '45'], ['BBB2C34', 'Vuc', 252, 7680, '12'], ['CCC3D45', 'Vuc', 140, 599, '13']], 'capacidade = total ÷ % de ocupação');
    const cad = [{ placa: 'AAA1B23', tipo: 'Toco', ativo: true, capacidadeCaixas: '336', capacidadePeso: '8740' }, { placa: 'BBB2C34', tipo: 'Toco', ativo: true, capacidadeCaixas: '250', capacidadePeso: '' }];
    const L = P.comparar(r.mapas, cad);
    igual(L.map(x => [x.placa, x.igual, x.noCadastro]), [['AAA1B23', true, true], ['BBB2C34', false, true], ['CCC3D45', false, false]], 'comparação com o cadastro');
    igual(L[1].avisos, ['tipo no cadastro: Toco', 'caixas no cadastro: 250'], 'diferenças apontadas');
    igual(L[2].avisos.some(a => /fora do padrão Vuc/.test(a)), true, 'peso do sistema fora do padrão do tipo');
    igual(P.aplicar(L, cad, false).map(n => [n.placa, n.capacidadeCaixas, n.capacidadePeso]), [['BBB2C34', '252', '7680']], 'grava só o que muda');
    igual(P.aplicar(L, cad, true).map(n => n.placa), ['BBB2C34', 'CCC3D45'], 'com placas novas');
    igual(P.ler('Coluna A;Coluna B\r\n1;2').erro.includes('Relatório PCD'), true, 'arquivo errado é recusado');
  });

  teste('Planilha .xlsx: gera e lê de volta', async () => {
    const matriz = [['Código', 'Produto', 'Qtde'], [9829, 'SKOL 600ML <retornável> & cia', 1.5], [5033, '', -2]];
    const blob = window.Xlsx.criar(matriz, { aba: 'Teste' });
    const lida = await window.Xlsx.primeiraAba(await blob.arrayBuffer());
    igual(lida, [['Código', 'Produto', 'Qtde'], [9829, 'SKOL 600ML <retornável> & cia', 1.5], [5033, null, -2]], 'conteúdo lido');
    let msg = '';
    try { await window.Xlsx.primeiraAba(new TextEncoder().encode('isto não é uma planilha, é um texto qualquer').buffer); } catch (e) { msg = e.message; }
    igual(msg, 'O arquivo não é um .xlsx válido.', 'arquivo que não é .xlsx');
  });

  teste('Acentos: arquivo do Promax (Latin-1) e do Atlas (UTF-8)', async () => {
    const arq = bytes => ({ arrayBuffer: () => Promise.resolve(new Uint8Array(bytes).buffer) });
    igual(await window.Util.lerTexto(arq([70, 0xE1, 98, 114, 105, 99, 97])), 'Fábrica', 'Latin-1');
    igual(await window.Util.lerTexto(arq([...new TextEncoder().encode('Cód. Produto')])), 'Cód. Produto', 'UTF-8');
  });

  // ---------- Cadastro (C4.3) ----------
  // Os testes gravam no navegador de verdade; antes e depois, as chaves do Cadastro e da Escala são guardadas e devolvidas, para não mexer nos dados do usuário.
  const CHAVES_CAD = () => Object.keys(localStorage).filter(k => k.startsWith('umbeer_cad_')).concat(['escala_apoio_v1']);
  const comCadastroLimpo = fn => async () => {
    const guardado = {}; CHAVES_CAD().forEach(k => { guardado[k] = localStorage.getItem(k); });
    CHAVES_CAD().forEach(k => localStorage.removeItem(k));
    const aviso = console.warn; console.warn = () => {};   // leitura de dado ruim avisa no console de propósito
    try { await fn(); }
    finally {
      console.warn = aviso;
      CHAVES_CAD().forEach(k => localStorage.removeItem(k));
      Object.keys(guardado).forEach(k => { if (guardado[k] != null) localStorage.setItem(k, guardado[k]); });
    }
  };
  const arquivoTexto = (nome, texto) => ({ name: nome, arrayBuffer: () => Promise.resolve(new TextEncoder().encode(texto).buffer) });
  const VEIC = { placa: 'abc-1d23', tipo: 'Vuc', capacidadePaletes: '6', pontoPartida: 'SJT', ativo: true, obs: '' };

  teste('Cadastro: gravar e ler veículo, com log', comCadastroLimpo(() => {
    const t = window.Cadastro.tabela('veiculos');
    igual(t.listar(), [], 'começa vazio');
    igual(t.salvar(VEIC), true, 'grava');
    igual(t.listar().map(v => [v.placa, v.tipo, v.capacidadePaletes]), [['ABC1D23', 'Vuc', '6']], 'placa limpa e lida de volta');
    igual(t.obter('ABC1D23').tipo, 'Vuc', 'obter pela placa');
    igual(window.Cadastro.log().some(l => l.tabela === 'veiculos' && l.campo === 'tipo' && l.para === 'Vuc'), true, 'log do campo tipo');
    igual(t.salvar(Object.assign({}, VEIC, { tipo: 'Truck' })), true, 'edita');
    igual(t.listar().length, 1, 'edição não duplica');
    igual(window.Cadastro.log().filter(l => l.campo === 'tipo').pop().de, 'Vuc', 'log guarda o valor anterior');
    igual(t.remover('ABC1D23'), true, 'remove');
    igual(t.listar(), [], 'vazio de novo');
  }));

  teste('Cadastro: validação recusa e não grava', comCadastroLimpo(() => {
    const v = window.Cadastro.tabela('veiculos'), p = window.Cadastro.tabela('produtos'), c = window.Cadastro.tabela('colaboradores');
    igual(v.salvar(Object.assign({}, VEIC, { placa: 'AB12' })), false, 'placa curta');
    igual(v.ultimoErro.includes('Placa'), true, 'mensagem cita a placa');
    igual(v.salvar(Object.assign({}, VEIC, { tipo: 'Carreta' })), false, 'tipo fora da lista');
    igual(v.salvar(Object.assign({}, VEIC, { capacidadePaletes: '99' })), false, 'capacidade acima de 40');
    igual(p.salvar({ codigo: '9829', nome: 'SKOL 600ML', objetivoDias: '90' }), false, 'objetivo acima de 60');
    igual(p.salvar({ codigo: '12', codigoDV: '12', nome: 'X' }), false, 'DV curto');
    igual(c.salvar({ nome: 'Fulano', funcao: 'Motorista', horarioEscala: 'cedo' }), false, 'horário fora do formato');
    igual(c.salvar({ nome: '', funcao: 'Motorista' }), false, 'sem nome');
    igual([v.listar().length, c.listar().length, Object.keys(localStorage).filter(k => k.startsWith('umbeer_cad_')).length], [0, 0, 0], 'nada foi gravado');
  }));

  teste('Cadastro: dado salvo corrompido volta ao padrão', comCadastroLimpo(() => {
    const t = window.Cadastro.tabela('veiculos');
    localStorage.setItem('umbeer_cad_veiculos', '{isto não é json');
    igual(t.listar(), [], 'JSON quebrado');
    localStorage.setItem('umbeer_cad_veiculos', JSON.stringify({ v: 1, itens: 'texto' }));
    igual(t.listar(), [], 'itens não é lista');
    localStorage.setItem('umbeer_cad_veiculos', JSON.stringify([1, 2]));
    igual(t.listar(), [], 'formato antigo (lista solta)');
    localStorage.setItem('umbeer_cad_veiculos', JSON.stringify({ v: 1, itens: [null, 'x', { tipo: 'Vuc' }, { placa: 'ABC1D23', tipo: 'Toco' }] }));
    igual(t.listar().map(v => v.placa), ['ABC1D23'], 'itens ruins são ignorados, o bom fica');
    localStorage.setItem('umbeer_cad_log', '"lixo"');
    igual(window.Cadastro.log(), [], 'log ilegível');
    igual(t.salvar(VEIC), true, 'ainda dá para gravar depois do dado ruim');
    localStorage.setItem('escala_apoio_v1', '{"x":1}');
    igual(window.Cadastro.tabela('pontos').listar(), [], 'pontos em formato errado');
  }));

  teste('Cadastro: produtos (base + edição por cima)', comCadastroLimpo(() => {
    const t = window.Cadastro.tabela('produtos');
    igual(t.listar().map(p => p.codigo).sort(), ['5000', '9829'], 'semente vem do produtos.js');
    igual(t.obter('9829').codigoDV, '98293', 'DV da base');
    igual(t.salvar(Object.assign({}, t.obter('9829'), { objetivoDias: '12', cxPorPalete: '60' })), true, 'edita produto da base');
    igual([t.obter('9829').objetivoDias, t.obter('9829').cxPorPalete], ['12', '60'], 'edição aparece');
    igual(t.listar().length, 2, 'não duplica');
    igual(window.PRODUTOS['9829'].nome, 'SKOL 600ML', 'a base nunca é alterada');
    igual(t.salvar(Object.assign({}, t.obter('9829'), { objetivoDias: '', cxPorPalete: '' })), true, 'volta aos valores da base');
    igual(JSON.parse(localStorage.getItem('umbeer_cad_produtos')).itens, [], 'igual à base: nada fica gravado');
    igual(t.salvar({ codigo: '77777', nome: 'NOVO', fornecedor: 'OUTRO' }), true, 'produto novo');
    igual(t.listar().length, 3, 'novo entra na lista');
    t.salvar(Object.assign({}, t.obter('5000'), { obs: 'x' }));
    igual(t.remover('5000'), true, 'remover edição');
    igual(t.obter('5000').obs, '', 'produto da base volta ao original');
    igual(t.remover('9829'), false, 'sem edição: nada a remover');
  }));

  teste('Cadastro: importar linhas com erro (relatório, modos)', comCadastroLimpo(() => {
    const t = window.Cadastro.tabela('veiculos');
    const ok = placa => Object.assign({}, VEIC, { placa });
    const rel = t.importar([ok('AAA1A11'), ok('BBB2B22'), ok('curta'), Object.assign(ok('CCC3C33'), { tipo: 'Moto' }), ok('AAA1A11'), null]);
    igual([rel.novos, rel.atualizados, rel.rejeitadas.length], [2, 0, 4], 'contagem');
    igual(rel.rejeitadas.map(r => r.linha), [4, 5, 6, 7], 'linha na planilha (1 = cabeçalho)');
    igual(rel.rejeitadas[2].motivo.includes('Repetido'), true, 'repetida');
    igual(t.listar().length, 2, 'só as boas foram gravadas');
    const novos = t.importar([ok('AAA1A11'), ok('DDD4D44')], 'novos');
    igual([novos.novos, novos.ignorados], [1, 1], 'modo só novos');
    const subs = t.importar([ok('ZZZ9Z99')], 'substituir');
    igual([t.listar().map(v => v.placa), subs.novos], [['ZZZ9Z99'], 1], 'modo substituir troca tudo');
    const nada = t.importar([ok('x')]);
    igual([nada.novos, t.listar().length], [0, 1], 'importação só com erro não grava');
    igual(t.importar(null).rejeitadas.length, 1, 'sem lista');
  }));

  teste('Cadastro: importar .csv (colunas, CPF, rejeitadas, desfazer)', comCadastroLimpo(async () => {
    const IO = window.CadastroIO, t = window.Cadastro.tabela('veiculos');
    t.salvar(VEIC);
    const f = arquivoTexto('veiculos.csv', csv([
      ['Placa', 'Tipo', 'Capacidade', 'CPF', 'Ativo', 'Coluna estranha'],
      ['ABC1D23', 'toco', '8', '123.456.789-00', 'Não', 'x'],   // já existe: atualiza e mantém o ponto de partida
      ['XYZ9K88', 'Truck', '12', '', 'Sim', ''],
      ['QQ', 'Vuc', '6', '', 'Sim', ''],                        // placa inválida
      ['KKK1K11', 'Vuc', '6', '', 'talvez', '']                 // ativo ilegível
    ]));
    const rel = await IO.importarArquivo('veiculos', f, 'mesclar');
    igual([rel.ok, rel.novos, rel.atualizados, rel.rejeitadas.length], [true, 1, 1, 2], 'resultado');
    igual(rel.rejeitadas.map(r => r.linha), [4, 5], 'linhas rejeitadas');
    igual(rel.colunasSensiveis, ['CPF'], 'CPF não é importado');
    igual(rel.colunasIgnoradas, ['Coluna estranha'], 'coluna desconhecida avisada');
    igual(JSON.stringify(t.listar()).includes('123.456'), false, 'CPF não foi gravado');
    const a = t.obter('ABC1D23');
    igual([a.tipo, a.capacidadePaletes, a.ativo, a.pontoPartida], ['Toco', '8', false, 'SJT'], 'atualiza e mantém o que o arquivo não traz');
    igual(IO.podeDesfazer(), true, 'pode desfazer');
    igual((await IO.desfazer()).ok, true, 'desfaz');
    igual(t.listar().map(v => [v.placa, v.tipo]), [['ABC1D23', 'Vuc']], 'volta ao que era');
    const sem = await IO.importarArquivo('veiculos', arquivoTexto('x.csv', csv([['Tipo'], ['Vuc']])), 'mesclar');
    igual([sem.ok, sem.erro.includes('Placa')], [false, true], 'sem a coluna-chave');
    igual((await IO.importarArquivo('veiculos', arquivoTexto('x.pdf', 'a'), 'mesclar')).ok, false, 'formato não aceito');
    igual((await IO.importarArquivo('veiculos', arquivoTexto('vazio.csv', ''), 'mesclar')).ok, false, 'arquivo vazio');
  }));

  teste('Cadastro: exportar e importar .xlsx de volta', comCadastroLimpo(async () => {
    const IO = window.CadastroIO, t = window.Cadastro.tabela('colaboradores');
    igual(t.salvar({ nome: 'José  da Silva', funcao: 'Motorista', area: 'Entrega', horarioEscala: '07:00 - 16:00' }), true, 'grava colaborador');
    const blob = IO.exportar('colaboradores', 'xlsx');
    const matriz = await window.Xlsx.primeiraAba(await blob.arrayBuffer());
    igual(matriz[0], ['Id', 'Nome', 'Função', 'Área', 'Ponto base', 'Horário de escala', 'Perfil', 'Área de acesso', 'Ativo', 'Observação'], 'cabeçalho exportado');
    igual([matriz[1][1], matriz[1][2]], ['José da Silva', 'Motorista'], 'linha exportada (espaço duplo limpo)');
    t.remover(t.listar()[0].id);
    const rel = await IO.importarArquivo('colaboradores', { name: 'c.xlsx', arrayBuffer: () => blob.arrayBuffer() }, 'mesclar');
    igual([rel.ok, rel.novos, t.listar().length], [true, 1, 1], 'volta pelo .xlsx');
    igual(t.listar()[0].horarioEscala, '07:00 - 16:00', 'campos preservados');
    const bytes = new Uint8Array(await IO.exportar('colaboradores', 'csv').arrayBuffer());
    igual([...bytes.slice(0, 3)], [0xEF, 0xBB, 0xBF], 'csv começa com BOM (acentos no Excel)');
    igual(new TextDecoder().decode(bytes).split('\r\n')[0], 'Id;Nome;Função;Área;Ponto base;Horário de escala;Perfil;Área de acesso;Ativo;Observação', 'csv separado por ponto e vírgula');
    igual((await window.Xlsx.primeiraAba(await IO.modelo('produtos', 'xlsx').arrayBuffer())).length, 1, 'modelo só tem o cabeçalho');
  }));

  teste('Cadastro: pontos de apoio (semear e recusar antes)', comCadastroLimpo(() => {
    const t = window.Cadastro.tabela('pontos');
    igual(t.salvar({ n: 'SJT', c: ['A'] }), false, 'recusa antes de carregar a lista da Escala');
    igual(t.semear([{ n: 'SJT', c: ['TAPERA', 'CANAPI'] }, { n: 'ARAPIRACA', c: 'PALMEIRA; IGACI' }]), true, 'semeia');
    igual(t.semear([{ n: 'OUTRO', c: [] }]), false, 'não semeia por cima');
    igual(JSON.parse(localStorage.getItem('escala_apoio_v1')).map(p => p.n), ['SJT', 'ARAPIRACA'], 'grava no formato da Escala');
    igual(t.obter('ARAPIRACA').c, ['PALMEIRA', 'IGACI'], 'cidades de texto viram lista');
    igual(t.salvar({ n: 'SJT', c: 'TAPERA' }), true, 'edita ponto');
    igual(t.obter('SJT').c, ['TAPERA'], 'edição gravada');
  }));

  teste('Cadastro: backup e restauração (tudo ou nada)', comCadastroLimpo(async () => {
    const C = window.Cadastro;
    C.tabela('veiculos').salvar(VEIC);
    C.tabela('colaboradores').salvar({ id: 'c1', nome: 'Maria', funcao: 'Conferente' });
    C.tabela('produtos').salvar(Object.assign({}, C.tabela('produtos').obter('9829'), { objetivoDias: '10' }));
    C.tabela('pontos').semear([{ n: 'SJT', c: ['TAPERA'] }]);
    const b = JSON.parse(JSON.stringify(C.backup()));
    igual([b.app, b.v, Object.keys(b.tabelas)], ['umbeer-cadastro', 1, ['produtos', 'veiculos', 'colaboradores', 'pontos']], 'formato do backup');
    igual(b.tabelas.produtos.length, 1, 'backup de produtos só leva as edições');
    C.tabela('veiculos').remover('ABC1D23'); C.tabela('colaboradores').remover('c1'); C.tabela('produtos').remover('9829');
    const r = await C.restaurar(JSON.stringify(b));
    igual([r.ok, r.tabelas.length], [true, 4], 'restaura de texto');
    igual([C.tabela('veiculos').listar().length, C.tabela('colaboradores').obter('c1').nome, C.tabela('produtos').obter('9829').objetivoDias], [1, 'Maria', '10'], 'dados voltaram');
    igual(C.log().some(l => l.id === '(restauração)'), true, 'restauração entra no log');
    // arquivos ruins não gravam nada
    const antes = JSON.stringify(C.backup().tabelas);
    igual((await C.restaurar('isto não é json')).ok, false, 'texto qualquer');
    igual((await C.restaurar({ app: 'outro', tabelas: {} })).ok, false, 'backup de outro app');
    const ruim = JSON.parse(JSON.stringify(b)); ruim.tabelas.veiculos = [{ placa: 'ZZZ9Z99', tipo: 'Truck' }, { placa: 'x', tipo: 'Vuc' }];
    const rr = await C.restaurar(ruim);
    igual([rr.ok, rr.erro.includes('veiculos')], [false, true], 'item inválido recusa o backup todo');
    igual((await C.restaurar({ app: 'umbeer-cadastro', tabelas: { veiculos: 'x' } })).ok, false, 'tabela que não é lista');
    igual(JSON.stringify(C.backup().tabelas), antes, 'nada mudou depois das recusas');
    const s = await C.restaurar({ app: 'umbeer-cadastro', tabelas: { veiculos: [] } });
    igual([s.ok, C.tabela('veiculos').listar().length, C.tabela('colaboradores').listar().length], [true, 0, 1], 'tabela ausente no backup fica como está');
  }));

  // ---------- Perfis e acessos (cad-acesso.js) ----------
  teste('Acessos: regra de cada perfil', () => {
    const n = window.CadAcesso.nivel;
    igual(['inicio', 'puxada', 'frota-veiculos', 'cadastro'].map(t => n('admin', '', t)), ['editar', 'editar', 'editar', 'editar'], 'administrador');
    igual(['inicio', 'puxada', 'frota-veiculos', 'cadastro'].map(t => n('gestor', 'puxada', t)), ['ver', 'editar', 'ver', 'ver'], 'gestor edita só a sua área');
    igual(['inicio', 'workstation', 'puxada', 'escala', 'cadastro'].map(t => n('operador', 'entrega', t)), ['ver', 'ver', null, 'editar', null], 'operador só a sua área');
    igual(['puxada', 'banco-horas', 'cadastro'].map(t => n('consulta', '', t)), ['ver', 'ver', null], 'consulta não vê o Cadastro');
    igual([n('operador', '', 'escala'), n('admin', '', 'tela-que-nao-existe'), n('visitante', '', 'puxada')], [null, null, null], 'sem área, tela ou perfil desconhecidos: sem acesso');
  });

  teste('Acessos: perfil no Cadastro de colaboradores (validação e importação)', comCadastroLimpo(async () => {
    const t = window.Cadastro.tabela('colaboradores');
    igual(t.salvar({ nome: 'Ana', funcao: 'Conferente' }), true, 'sem perfil grava como Consulta');
    igual(t.listar()[0].perfil, 'consulta', 'padrão consulta');
    igual(t.salvar({ nome: 'Bia', funcao: 'Conferente', perfil: 'operador' }), false, 'operador sem área');
    igual(t.salvar({ nome: 'Bia', funcao: 'Conferente', perfil: 'chefe' }), false, 'perfil inexistente');
    igual(t.salvar({ nome: 'Bia', funcao: 'Conferente', perfil: 'Operador', areaAcesso: 'Armazém' }), true, 'rótulo com acento vira chave');
    const b = t.listar().find(c => c.nome === 'Bia');
    igual([b.perfil, b.areaAcesso], ['operador', 'armazem'], 'chaves gravadas');
    igual(t.salvar({ nome: 'Caio', funcao: 'Gestor', perfil: 'gestor', areaAcesso: 'logistica' }), false, 'área inexistente');
    const rel = await window.CadastroIO.importarArquivo('colaboradores', arquivoTexto('c.csv', csv([['Nome', 'Função', 'Perfil', 'Área de acesso'], ['Dora', 'Motorista', 'Gestor', 'Entrega'], ['Edu', 'Ajudante', 'Operador', '']])), 'mesclar');
    igual([rel.novos, rel.rejeitadas.length], [1, 1], 'importa; operador sem área é rejeitado');
    const m = await window.Xlsx.primeiraAba(await window.CadastroIO.exportar('colaboradores', 'xlsx').arrayBuffer());
    igual(m.find(l => l[1] === 'Dora').slice(6, 8), ['Gestor', 'Entrega'], 'exporta com os rótulos');
  }));

  teste('Acessos: quem sou eu, controle aberto e fechado', comCadastroLimpo(() => {
    const A = window.CadAcesso, t = window.Cadastro.tabela('colaboradores');
    igual([A.aberto(), A.pode('cadastro')], [true, 'editar'], 'sem ninguém cadastrado: aberto');
    t.salvar({ id: 'o1', nome: 'Opera', funcao: 'Motorista', perfil: 'operador', areaAcesso: 'entrega' });
    t.salvar({ id: 'g1', nome: 'Gesta', funcao: 'Gestor', perfil: 'gestor', areaAcesso: 'frota' });
    A.escolher('o1');
    igual(A.aberto(), true, 'sem administrador cadastrado continua aberto (ninguém fica trancado)');
    t.salvar({ id: 'a1', nome: 'Admin', funcao: 'Gestor', perfil: 'admin' });
    igual([A.aberto(), A.pode('escala'), A.pode('puxada'), A.pode('cadastro')], [false, 'editar', null, null], 'operador de Entrega com administrador cadastrado');
    A.escolher('g1');
    igual([A.pode('frota-checklist'), A.pode('escala'), A.pode('cadastro')], ['editar', 'ver', 'ver'], 'gestor de Frota');
    A.escolher('a1');
    igual(A.pode('cadastro'), 'editar', 'administrador');
    t.salvar(Object.assign({}, t.obter('g1'), { ativo: false })); A.escolher('g1');
    igual([A.eu(), A.aberto()], [null, true], 'colaborador inativo não vale como "eu"');
    A.escolher('');
    igual(A.aberto(), true, 'ninguém escolhido: aberto');
    localStorage.setItem('umbeer_cad_eu', 'id-que-nao-existe');
    igual(A.eu(), null, 'id que não existe mais');
  }));

  // ---------- Banco de Horas × Cadastro (cad-ponto.js, C3.3) ----------
  teste('Banco de Horas: Cadastro completa cargo/área só quando o ponto não trouxe; cadastrar quem falta', comCadastroLimpo(() => {
    const P = window.CadPonto, t = window.Cadastro.tabela('colaboradores');
    igual(t.salvar({ nome: 'José  da Silva', funcao: 'Motorista', area: 'Entrega', perfil: 'consulta', ativo: true }), true, 'cadastro de exemplo');
    const ind = P.indice();
    igual(P.completar(ind, 'JOSE DA SILVA', '', ''), { cargo: 'Motorista', area: 'Entrega', cad: ind.get(P.norm('José da Silva')) }, 'ponto vazio usa o Cadastro (sem acento nem caixa)');
    igual(P.completar(ind, 'JOSE DA SILVA', 'AJUDANTE', 'ARMAZEM').cargo + '|' + P.completar(ind, 'JOSE DA SILVA', 'AJUDANTE', 'ARMAZEM').area, 'AJUDANTE|ARMAZEM', 'o ponto manda quando traz o dado');
    igual(P.completar(ind, 'FULANO NOVO', '', ''), { cargo: '', area: '', cad: null }, 'sem cadastro nem ponto: vazio, como antes');
    igual(P.cadastrar({ nome: 'FULANO NOVO', cargo: '', area: 'X' }).ok, false, 'sem cargo no ponto não cadastra');
    igual(P.cadastrar({ nome: 'FULANO NOVO', cargo: 'CONFERENTE', area: 'ARMAZEM' }).ok, true, 'cadastra quem falta');
    igual(P.cadastrar({ nome: 'fulano  novo', cargo: 'CONFERENTE', area: 'ARMAZEM' }).jaExistia, true, 'não duplica');
    const novo = t.listar().find(c => c.nome === 'FULANO NOVO');
    igual([novo.funcao, novo.area, novo.perfil, novo.ativo, t.listar().length, 'cpf' in novo], ['CONFERENTE', 'ARMAZEM', 'consulta', true, 2, false], 'registro criado (perfil Consulta, sem CPF)');
  }));

  // ---------- Cadastro: ordenar e avisar no campo (cad-gente.js, C2.2) ----------
  teste('Cadastro: ordenar colunas e ligar erro ao campo', () => {
    const G = window.CadGente, d = G.DEF.colaboradores;
    const l = [{ nome: 'Zélia', funcao: 'Ajudante' }, { nome: 'Ana', funcao: 'Motorista' }, { nome: 'Bia', funcao: 'Ajudante' }];
    igual(G.ordenar(l, null, 1, d).map(r => r.nome), ['Ana', 'Bia', 'Zélia'], 'padrão: por nome');
    igual(G.ordenar(l, d.colunas[1][1], -1, d).map(r => r.nome)[0], 'Ana', 'função decrescente');
    igual(l.map(r => r.nome), ['Zélia', 'Ana', 'Bia'], 'não altera a lista original');
    igual([G.campoDoErro('Informe o nome.'), G.campoDoErro('Horário no formato 07:00 - 16:00 (ou deixe vazio).'), G.campoDoErro('Operador precisa de uma área de acesso.'), G.campoDoErro('Outra coisa')], ['nome', 'horarioEscala', 'areaAcesso', ''], 'erro → campo');
  });

  teste('Cadastro: exportar a lista da tela (colunas visíveis, ordem e aspas)', () => {
    const G = window.CadGente, d = G.DEF.colaboradores;
    const l = [{ nome: 'Ana; "Bia"', funcao: 'Motorista', area: 'Entrega', perfil: 'consulta', ativo: true }, { nome: 'Caio', funcao: 'Ajudante', perfil: 'operador', areaAcesso: 'frota', ativo: false }];
    const m = G.matrizLista(d, l);
    igual(m[0], ['Nome', 'Função', 'Área', 'Perfil de acesso', 'Ponto base', 'Horário', 'Situação'], 'cabeçalho = colunas da tela + Situação');
    igual([m.length, m[2][3], m[2][6]], [3, 'Operador · Frota', 'Inativo'], 'uma linha por registro, na ordem recebida');
    const csv = G.csvLista(m).split('\r\n');
    igual([csv[0].charCodeAt(0), csv[1].startsWith('"Ana; ""Bia""";Motorista;Entrega;Consulta;;;Ativo')], [0xFEFF, true], 'BOM, ; e aspas escapadas');
  });

  teste('Cadastro: escolher colunas (1ª sempre visível, exportação segue a tela)', () => {
    const G = window.CadGente, d = G.DEF.colaboradores;
    igual(G.visiveis(d, [2, 4]), [0, 1, 3, 5], 'esconde as marcadas');
    igual(G.visiveis(d, [0, 1, 2, 3, 4, 5]), [0], 'nunca fica sem coluna');
    igual(G.visiveis(d, null), [0, 1, 2, 3, 4, 5], 'sem escolha: todas');
    const m = G.matrizLista(G.comColunas(d, [2, 4]), [{ nome: 'Ana', funcao: 'Motorista', area: 'Entrega', pontoBase: 'X', horarioEscala: '07:00 - 16:00', perfil: 'consulta', ativo: true }]);
    igual(m, [['Nome', 'Função', 'Perfil de acesso', 'Horário', 'Situação'], ['Ana', 'Motorista', 'Consulta', '07:00 - 16:00', 'Ativo']], 'só as colunas visíveis + Situação');
    igual(d.colunas.length, 6, 'definição original não muda');
  });

  teste('Cadastro: filtros por coluna (contém, sem acento, só colunas visíveis)', () => {
    const G = window.CadGente, d = G.DEF.colaboradores;
    const l = [{ nome: 'José Ana', funcao: 'Motorista', area: 'Entrega' }, { nome: 'Bia', funcao: 'Ajudante', area: 'Entrega' }, { nome: 'Cléo', funcao: 'Motorista', area: 'Depósito' }];
    const nomes = r => r.map(x => x.nome);
    igual(nomes(G.filtrarColunas(d, l, { 1: 'motor' }, [0, 1, 2])), ['José Ana', 'Cléo'], 'contém, sem maiúscula');
    igual(nomes(G.filtrarColunas(d, l, { 1: 'motorista', 2: 'deposito' }, [0, 1, 2])), ['Cléo'], 'colunas combinam (E) e ignoram acento');
    igual(nomes(G.filtrarColunas(d, l, { 2: 'deposito' }, [0, 1])), ['José Ana', 'Bia', 'Cléo'], 'coluna oculta não filtra');
    igual(G.filtrarColunas(d, l, {}, [0, 1, 2]).length, 3, 'sem filtro: tudo');
    igual(G.filtrarColunas(d, l, { 0: '  ' }, [0]).length, 3, 'espaços não filtram');
  });

  teste('Cadastro: capacidade em caixas e peso do veículo', comCadastroLimpo(() => {
    const t = window.Cadastro.tabela('veiculos');
    igual(t.salvar(Object.assign({}, VEIC, { capacidadeCaixas: '336', capacidadePeso: '8740' })), true, 'grava');
    igual([t.obter('ABC1D23').capacidadeCaixas, t.obter('ABC1D23').capacidadePeso], ['336', '8740'], 'lê de volta');
    igual(t.salvar(Object.assign({}, VEIC, { capacidadePeso: '-5' })), false, 'peso inválido é recusado');
    igual(Object.keys(t.exportar()[0]).includes('capacidadeCaixas'), true, 'sai no exportar');
  }));

  teste('Cadastro: busca global acha produto, veículo e colaborador (C2.3)', comCadastroLimpo(() => {
    const B = window.CadBusca, C = window.Cadastro;
    igual(C.tabela('veiculos').salvar(VEIC), true, 'grava veículo');
    igual(C.tabela('colaboradores').salvar({ id: 'c1', nome: 'José Araújo', funcao: 'Motorista', perfil: 'admin', ativo: true }), true, 'grava colaborador');
    igual(C.tabela('produtos').salvar({ codigo: '777', nome: 'PRODUTO NOVO TESTE', ativo: true }), true, 'grava produto fora da base');
    igual(B.buscar(['98293']).produtos.map(p => p.cod), ['9829'], 'produto pelo código com dígito');
    igual(B.buscar(['produto', 'novo']).produtos.map(p => p.cod), ['777'], 'produto só do Cadastro também aparece');
    igual(B.buscar(['abc1d']).veiculos.map(v => v.placa), ['ABC1D23'], 'veículo pela placa');
    igual(B.buscar(['jose', 'motor']).colaboradores.map(c => c.id), ['c1'], 'colaborador sem acento, nome + função');
    igual(B.buscar([]).colaboradores.length, 0, 'sem termo: nada');
    localStorage.setItem('umbeer_cad_eu', 'c1');
    C.tabela('colaboradores').salvar({ id: 'c2', nome: 'Ana Consulta', funcao: 'Ajudante', perfil: 'consulta', ativo: true });
    localStorage.setItem('umbeer_cad_eu', 'c2');   // perfil Consulta: não vê o Cadastro, vê a Frota
    igual([B.buscar(['ana']).colaboradores.length, B.buscar(['abc1d']).veiculos.length], [0, 1], 'perfil sem Cadastro não acha colaborador');
    localStorage.removeItem('umbeer_cad_eu');
    B.pedirFicha('colaboradores', 'c1');
    const caixa = document.createElement('div'); document.body.appendChild(caixa);
    try {
      window.CadGente.montar(caixa, 'colaboradores');
      const ficha = document.querySelector('.cadg-ficha');
      igual([window.CadGente.pendente, caixa.querySelector('#cadg-q').value, !!ficha, ficha && ficha.querySelector('h2').textContent], [null, 'José Araújo', true, 'José Araújo'], 'lista filtrada e ficha aberta');
      if (ficha) ficha.remove();
    } finally { caixa.remove(); }
  }));

  teste('Cadastro: painel do Início (contagens e produtos sem cadastro, C2.4)', comCadastroLimpo(() => {
    const P = window.CadPainel, C = window.Cadastro;
    C.tabela('veiculos').salvar(VEIC);
    C.tabela('colaboradores').salvar({ id: 'c1', nome: 'Ana', funcao: 'Motorista', perfil: 'admin', ativo: true });
    C.tabela('colaboradores').salvar({ id: 'c2', nome: 'Bia', funcao: 'Ajudante', perfil: 'consulta', ativo: false });
    C.tabela('produtos').salvar({ codigo: '777', nome: 'PRODUTO NOVO', ativo: true });
    const rows = [{ cod: '9829', name: 'SKOL' }, { cod: '777', name: 'NOVO' }, { cod: '4321', name: 'SEM BASE' }, { cod: '4321', name: 'SEM BASE' }, { cod: '12', name: 'OUTRO' }];
    const r = P.resumo({ modo: 'previsao', rows });
    igual([r.colaboradores.total, r.colaboradores.ativos, r.veiculos.ativos, r.produtos.total, r.produtos.editados], [2, 1, 1, 3, 1], 'contagens');
    igual(r.semCadastro.map(p => p.cod), ['12', '4321'], 'sem cadastro: fora da base e do Cadastro, sem repetir');
    igual(P.resumo({ modo: 'amostra', rows }).semCadastro.length, 0, 'dados de exemplo não contam');
    igual(/2 produtos da Grade\/CORA sem cadastro/.test(P.html({ modo: 'previsao', rows })), true, 'aviso no HTML');
  }));

  async function rodar() {
    const lista = document.getElementById('lista'), resumo = document.getElementById('resumo');
    const falhas = [];
    for (const [nome, fn] of testes) {
      let erro = null;
      try { await fn(); } catch (e) { erro = e; }
      const li = document.createElement('li');
      li.className = erro ? 'erro' : 'ok';
      const b = document.createElement('b'); b.textContent = erro ? 'FALHOU' : 'ok';
      li.append(b, nome);
      if (erro) { const s = document.createElement('small'); s.textContent = String(erro.message || erro); li.append(s); falhas.push({ nome, erro: String(erro.message || erro) }); }
      lista.append(li);
    }
    resumo.className = falhas.length ? 'erro' : 'ok';
    resumo.textContent = falhas.length
      ? `${falhas.length} de ${testes.length} testes falharam. Não publique a alteração antes de corrigir a leitura indicada abaixo.`
      : `Os ${testes.length} testes passaram.`;
    window.TESTES_RESULTADO = { total: testes.length, falhas };   // lido pela checagem automática
  }
  window.addEventListener('load', rodar);
})();
