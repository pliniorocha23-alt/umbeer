// Previsão de puxada: cruza a demanda do CORA com a Grade Cora (estoque) e o que está em trânsito.
// Funciona no navegador (window.Previsao) e no Node (require('./previsao.js')).
(function (root) {
  const UNIDADE = { caixa: 'cx', duzia: 'Dz', litro: 'L', unidade: 'un', kilograma: 'Kg' };
  // Mesmas faixas da tela do Atlas: abaixo de 3 dias é estoque baixo, abaixo do objetivo é atenção
  const DIAS_BAIXO = 3;

  const norm = h => String(h).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  // pt-BR: com vírgula, o ponto é milhar; sem vírgula, "1.234" (grupos de 3) também é milhar e "11.5" é decimal
  const num = s => {
    const t = String(s == null ? '' : s).trim();
    const milhar = t.includes(',') || /^-?\d{1,3}(\.\d{3})+$/.test(t);
    const n = parseFloat(milhar ? t.replace(/\./g, '').replace(',', '.') : t);
    return isNaN(n) ? 0 : n;
  };

  // Grade Cora (STOCK_PRODUCT): CodigoProduto;DescricaoProduto;UnidadeMedida;GradeEstoque;GradeCadastrada;Reserva;Saida;SaldoDisponivel
  function lerGrade(text) {
    const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
    const head = lines[0].split(';').map(norm);
    const col = name => {
      const i = head.indexOf(norm(name));
      if (i < 0) throw new Error(`Coluna "${name}" não encontrada. Confira se é o arquivo da Grade Cora.`);
      return i;
    };
    const C = { cod: col('CodigoProduto'), desc: col('DescricaoProduto'), un: col('UnidadeMedida'),
                cad: col('GradeCadastrada'), saida: col('Saida'), saldo: col('SaldoDisponivel') };
    const grade = {};
    lines.slice(1).forEach(l => {
      const c = l.split(';');
      const cod = String(parseInt(c[C.cod], 10));
      if (cod === 'NaN') return;
      // código repetido: segue valendo a última linha (como antes); `linhas` só registra quantas vezes apareceu, para avisar
      const rep = grade[cod] ? (grade[cod].linhas || 1) + 1 : 0;
      grade[cod] = { nome: c[C.desc], unidade: UNIDADE[norm(c[C.un])] || c[C.un],
                     cadastrada: num(c[C.cad]), saida: num(c[C.saida]), saldo: num(c[C.saldo]) };
      if (rep) grade[cod].linhas = rep;
    });
    return grade;
  }

  // Códigos das fábricas como aparecem no Atlas
  const COD_FABRICA = { 'f camacari': '0421', 'f pernambuco': '0950', 'f a claras': '0205' };
  const nomeFabrica = f => {
    const k = String(f).toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
    return COD_FABRICA[k] ? `${COD_FABRICA[k]} - ${f}` : f;
  };

  // Relatorio_Malha: Data Puxada;Revenda;Cód. Produto;Produto;Fábrica;Malha Disponível (SKU);Malha Disponível (Pallet)
  // O código vem com dígito; produtos (window.PRODUTOS) traz o dígito de cada código para fazer o caminho de volta.
  function lerMalha(text, produtos = {}) {
    const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
    const head = lines[0].split(';').map(norm);
    const col = (...names) => {
      const i = names.map(n => head.indexOf(norm(n))).find(i => i >= 0);
      if (i == null) throw new Error(`Coluna "${names[0]}" não encontrada. Confira se é o Relatório de Malha.`);
      return i;
    };
    const C = { data: col('Data Puxada'), cod: col('Cód. Produto', 'Cod Produto'), fab: col('Fábrica', 'Fabrica'),
                un: col('Malha Disponível (SKU)'), pl: col('Malha Disponível (Pallet)') };
    const porDv = {};
    Object.entries(produtos).forEach(([cod, p]) => { if (p.dv) porDv[String(p.dv)] = cod; });
    const malha = {};
    let data = '';
    // `datas` e `repetidas` só servem para avisar no upload: o arquivo usa a primeira "Data Puxada" como data da malha,
    // mas todas as linhas entram; e produto + fábrica repetido vira duas linhas com a mesma chave nas cotas
    const datas = new Set(), vistos = new Set();
    let repetidas = 0;
    lines.slice(1).forEach(l => {
      const c = l.split(';');
      const dv = String(c[C.cod]).trim();
      if (!dv) return;
      const cod = porDv[dv] || dv.slice(0, -1);
      const dt = String(c[C.data]).trim();
      if (dt) datas.add(dt);
      const chave = cod + '|' + nomeFabrica(String(c[C.fab]).trim());
      if (vistos.has(chave)) repetidas++; else vistos.add(chave);
      (malha[cod] = malha[cod] || []).push({ fabrica: nomeFabrica(String(c[C.fab]).trim()), malhaUn: num(c[C.un]), malhaPl: num(c[C.pl]), pca: dv });
      data = data || String(c[C.data]).trim();
    });
    Object.values(malha).forEach(fs => fs.sort((a, b) => b.malhaPl - a.malhaPl));
    // A data vem no formato do sistema (mês/dia/ano)
    const [m, d, y] = data.split('/');
    return { data: y ? `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}` : data, porCodigo: malha, datas: datas.size, repetidas };
  }

  // demanda: { porCodigo: { cod: { demandaDia, unidade, cortes, demanda } } } (do cora.js)
  // grade: resultado de lerGrade; malha: resultado de lerMalha (opcional); produtos: window.PRODUTOS
  // transito: { cod: quantidade }; objetivos: { codComDigito: dias } (Atlas); objetivoPadrao: dias para os demais
  // diasAte: dias de venda (seg a sáb) entre hoje e a data da puxada; o estoque é projetado até lá.
  // vendasTri: { cod: unidades/dia } vindo do 05.12; base: 'media' (CORA + 05.12), 'cora' ou 'tri'.
  function montar({ demanda, grade, malha = null, produtos = {}, transito = {}, objetivos = {}, objetivosCad = {}, objetivoPadrao = 8, diasAte = 0, vendasTri = null, base = 'media' }) {
    const linhas = [];
    const avisos = [];
    Object.entries(demanda.porCodigo).forEach(([cod, d]) => {
      if (!(d.demandaDia > 0)) return;
      const g = grade[cod];
      const cad = produtos[cod] || {};
      const unidade = d.unidade;
      if (g && g.unidade !== unidade) avisos.push(`${cod}: CORA em ${unidade}, grade em ${g.unidade}`);

      // Demanda diária: CORA (histórico de pedidos) e/ou 05.12 (volume vendido, em unidades/dia)
      const triDia = vendasTri && vendasTri[cod] > 0 ? vendasTri[cod] : null;
      const dem = base === 'tri' && triDia ? triDia : base === 'media' && triDia ? (d.demandaDia + triDia) / 2 : d.demandaDia;
      const saldo = g ? g.saldo : 0;
      const emTransito = Number(transito[cod]) || 0;
      const estoque = saldo;   // só o que já está na revenda (saldo da Grade Cora); o em trânsito é apenas informativo
      const cobertura = estoque / dem;
      // Estoque na data da puxada = saldo − consumo até lá (negativo = ruptura antes da chegada). Equivale a meta = demanda × (objetivo + dias até a puxada).
      const estoqueProj = estoque - dem * diasAte;
      // Produto Ambev: fábricas da malha do dia. Outros fornecedores: o nome do fornecedor (coluna Fornecedor da
      // B_ProdutosCSC). Sem fornecedor cadastrado, vale a malha se houver.
      const naMalha = malha && malha.porCodigo[cod] && malha.porCodigo[cod].length ? malha.porCodigo[cod] : null;
      const terceiro = cad.fornecedor && cad.fornecedor !== 'AMBEV';
      const fabricas = terceiro
        ? [{ fabrica: cad.fornecedor, fornecedor: true, malhaUn: null, malhaPl: null, pca: '' }]
        : naMalha || [{ fabrica: cad.fornecedor ? 'SEM MALHA' : 'SEM CADASTRO', malhaUn: 0, malhaPl: 0, pca: '' }];
      const pca = cad.dv || (fabricas[0].pca) || cod;
      // Objetivo em dias: Cadastro (só se preenchido) > Atlas > padrão
      const objetivoOrigem = objetivosCad[cod] != null ? 'cadastro' : objetivos[pca] != null ? 'atlas' : 'padrao';
      const objetivo = objetivoOrigem === 'cadastro' ? objetivosCad[cod] : objetivoOrigem === 'atlas' ? objetivos[pca] : objetivoPadrao;
      const porPalete = cad.paletes > 0 ? cad.paletes : null;
      const necessidade = Math.max(0, dem * objetivo - estoqueProj);
      const status = cobertura < DIAS_BAIXO ? 'baixo' : cobertura < objetivo ? 'atencao' : 'ok';
      const sugestao = porPalete ? Math.ceil(necessidade / porPalete) : null;
      const malhaTotal = fabricas.reduce((t, f) => t + (f.malhaPl || 0), 0);

      fabricas.forEach(f => linhas.push({
        key: `${cod}|${f.fabrica}`,
        // cod/promax = código Promax (CodProd), usado pela revenda; code = código com dígito (CodProdDV), usado nas cotas
        cod, promax: cod, code: pca, name: (g && g.nome) || d.nome || cad.nome || cod,
        factory: f.fabrica, malhaPl: f.malha === undefined ? f.malhaPl : f.malha, malhaUn: f.malhaUn, malhaTotal,
        semMalha: f.fabrica === 'SEM MALHA' || f.fabrica === 'SEM CADASTRO', fornecedor: !!f.fornecedor, paleteOrigem: cad.origem || (porPalete ? 'cadastro' : null),
        demandaDia: dem, demandaCora: d.demandaDia, demandaTri: triDia, diasAte, estoqueProj, unidade, cortes: d.cortes, demanda: d.demanda,
        target: objetivo, objetivoOrigem,
        saldo, transito: emTransito, semGrade: !g,
        days: cobertura,
        pallets: porPalete ? estoque / porPalete : null,
        necessidade,
        suggestion: sugestao,
        acimaMalha: sugestao != null && malhaTotal > 0 && sugestao > malhaTotal,
        porPalete,
        status
      }));
    });
    linhas.sort((a, b) => a.days - b.days);

    // Produtos com saldo na Grade Cora e sem demanda no CORA: aparecem no fim como "Sem giro", sem sugestão de pedido
    const semGiro = [];
    Object.entries(grade).forEach(([cod, g]) => {
      if (!(g.saldo > 0) || ((demanda.porCodigo[cod] || {}).demandaDia > 0)) return;
      const cad = produtos[cod] || {};
      const pca = cad.dv || cod;
      const origem = objetivosCad[cod] != null ? 'cadastro' : objetivos[pca] != null ? 'atlas' : 'padrao';
      const objetivo = origem === 'cadastro' ? objetivosCad[cod] : origem === 'atlas' ? objetivos[pca] : objetivoPadrao;
      const porPalete = cad.paletes > 0 ? cad.paletes : null;
      const terceiro = !!(cad.fornecedor && cad.fornecedor !== 'AMBEV');
      semGiro.push({
        key: `${cod}|SEM GIRO`, cod, promax: cod, code: pca, name: g.nome || cad.nome || cod,
        factory: terceiro ? cad.fornecedor : 'SEM GIRO', malhaPl: null, malhaUn: null, malhaTotal: 0,
        semMalha: false, fornecedor: terceiro, paleteOrigem: cad.origem || (porPalete ? 'cadastro' : null),
        demandaDia: 0, demandaCora: 0, demandaTri: null, diasAte, estoqueProj: g.saldo, unidade: g.unidade, cortes: 0, demanda: 0,
        target: objetivo, objetivoOrigem: origem,
        saldo: g.saldo, transito: Number(transito[cod]) || 0, semGrade: false,
        days: null, pallets: porPalete ? g.saldo / porPalete : null, necessidade: 0, suggestion: null, acimaMalha: false, porPalete,
        status: 'semgiro', semGiro: true
      });
    });
    semGiro.sort((a, b) => Number(a.cod) - Number(b.cod));
    linhas.push(...semGiro);
    return { linhas, avisos };
  }

  // Relatório 05.12 (CSV ;): Cod. Mercadoria + colunas "Qtde Janeiro" … "Qtde Dezembro" em HL.
  // Guarda só os meses que têm venda, na ordem do ano.
  function lerTri(text) {
    const norm = h => String(h).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    const head = lines[0].split(';').map(norm);
    const iCod = head.indexOf('codmercadoria');
    const NOMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const iMes = NOMES.map(m => head.indexOf('qtde' + norm(m)));
    if (iCod < 0 || iMes.some(i => i < 0)) throw new Error('Colunas "Cod. Mercadoria" e "Qtde Janeiro…Dezembro" não encontradas. Confira se é o relatório 05.12.');
    const n = s => { const v = parseFloat(String(s || '').trim().replace(/\./g, '').replace(',', '.')); return isNaN(v) ? 0 : v; };
    const linhas = lines.slice(1).map(l => l.split(';')).filter(c => String(c[iCod] || '').trim());
    const totais = iMes.map(i => linhas.reduce((t, c) => t + n(c[i]), 0));
    const usados = iMes.map((i, m) => m).filter(m => totais[m] > 0);
    if (!usados.length) throw new Error('O 05.12 não tem volume em nenhum mês.');
    const porCodigo = {};
    linhas.forEach(c => {
      const cod = String(Number(String(c[iCod]).trim()));
      const vals = usados.map(m => n(c[iMes[m]]));
      porCodigo[cod] = porCodigo[cod] ? porCodigo[cod].map((v, k) => v + vals[k]) : vals;
    });
    return { meses: usados.map(m => NOMES[m]), porCodigo };
  }

  const api = { lerGrade, lerMalha, lerTri, montar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Previsao = api;
})(typeof window !== 'undefined' ? window : globalThis);
