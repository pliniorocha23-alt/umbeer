// Demanda diária por SKU a partir do relatório "consulta-pedidos_CORA" (CSV separado por ;).
// Funciona no navegador (window.Cora) e no Node (require('./cora.js')).
(function (root) {
  // Itens que viraram (ou vão virar) saída de estoque
  const ITEM_ATENDIDO = new Set([
    'ENTREGUE', 'FATURADO', 'FATURADO_NF_DEVOLVIDA', 'ENVIADO_FATURAMENTO',
    'AGUARDANDO_ROTEIRIZACAO', 'MPD_CARGA_MONTADA', 'MPD_EMITIDO_ORDEM_CARGA_PALETIZADA'
  ]);
  // Vasilhame não é produto puxado da fábrica
  const OPERACAO_FORA = new Set(['REMESSA DE VASILHAME']);
  // Um dia só conta como dia de entrega se movimentou pelo menos 5% de um dia típico
  // (tira feriados como 12/10 e pedidos atrasados soltos fora do período)
  const MIN_DIA = 0.05;

  // pt-BR: com vírgula, o ponto é milhar; sem vírgula, "1.234" (grupos de 3) também é milhar e "11.5" é decimal
  const num = s => {
    const t = String(s == null ? '' : s).trim();
    if (!t) return 0;
    const milhar = t.includes(',') || /^-?\d{1,3}(\.\d{3})+$/.test(t);
    const n = parseFloat(milhar ? t.replace(/\./g, '').replace(',', '.') : t);
    return isNaN(n) ? 0 : n;
  };
  const toDate = s => {
    const [d, m, y] = String(s).trim().split(' ')[0].split('/').map(Number);
    return y ? new Date(y, m - 1, d) : null;
  };
  const norm = h => String(h).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

  function parseCsv(text) {
    const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
    const head = lines[0].split(';').map(norm);
    const col = name => {
      const i = head.indexOf(norm(name));
      if (i < 0) throw new Error(`Coluna "${name}" não encontrada no arquivo. Confira se é o relatório consulta-pedidos do CORA.`);
      return i;
    };
    const C = {
      entrega: col('Data entrega original'), cliente: col('Cód. cliente'), sitPedido: col('Situação pedido'),
      motivo: col('Motivo cancelamento'), operacao: col('Desc. operação'), produto: col('Cód. produto'),
      desc: col('Desc. produto'), qtd: col('Quant. venda'), unidade: col('Unidade venda'),
      hl: col('Volume hectolitro'), cx1x1: col('Volume caixa 1x1 por item'), sitItem: col('Situação item')
    };
    return lines.slice(1).map(l => {
      const c = l.split(';');
      return {
        entrega: c[C.entrega], cliente: c[C.cliente], sitPedido: c[C.sitPedido], motivo: c[C.motivo] || '',
        operacao: c[C.operacao], produto: String(c[C.produto]).trim(), desc: c[C.desc], qtd: num(c[C.qtd]),
        unidade: c[C.unidade], hl: num(c[C.hl]), cx1x1: num(c[C.cx1x1]), sitItem: c[C.sitItem]
      };
    });
  }

  // Corte = cliente pediu e o item foi anulado, mas o pedido seguiu (típico de falta de produto)
  const isCorte = r => r.sitItem === 'CANCELADO' &&
    ((r.sitPedido !== 'CANCELADO' && !r.motivo) || r.motivo.startsWith('Pedido Cortado no gest'));

  function calcular(text) {
    // linhas sem data de entrega válida ficam fora (toDate devolveria null e quebraria a contagem dos dias)
    const linhas = parseCsv(text).filter(r => r.qtd > 0 && !OPERACAO_FORA.has(r.operacao) && toDate(r.entrega));
    const usadas = linhas.filter(r => ITEM_ATENDIDO.has(r.sitItem) || isCorte(r));

    // Unidade principal de cada produto (cx, Dz, L…); "un" avulsa é convertida pela caixa 1x1
    const porUnidade = new Map();
    usadas.forEach(r => {
      const m = porUnidade.get(r.produto) || {};
      const u = m[r.unidade] || (m[r.unidade] = { qtd: 0, cx1x1: 0 });
      u.qtd += r.qtd; u.cx1x1 += r.cx1x1;
      porUnidade.set(r.produto, m);
    });
    const fator = new Map(); // quantas unidades principais vale 1 unidade vendida
    porUnidade.forEach((m, p) => {
      const outras = Object.keys(m).filter(u => u !== 'un');
      const principal = outras.length ? outras.sort((a, b) => m[b].qtd - m[a].qtd)[0] : 'un';
      const cxPorPrincipal = m[principal].cx1x1 / m[principal].qtd;
      const f = {};
      Object.keys(m).forEach(u => {
        f[u] = u === principal ? 1 : (cxPorPrincipal > 0 && m[u].qtd > 0 ? (m[u].cx1x1 / m[u].qtd) / cxPorPrincipal : 0);
      });
      fator.set(p, { principal, f });
    });
    const emPrincipal = r => r.qtd * (fator.get(r.produto).f[r.unidade] || 0);

    // Dias de entrega: datas com movimento relevante (seg a sáb, sem feriado)
    const porDia = new Map();
    usadas.forEach(r => porDia.set(r.entrega, (porDia.get(r.entrega) || 0) + r.hl));
    const volumes = [...porDia.values()].sort((a, b) => a - b);
    const mediana = volumes.length ? volumes[volumes.length >> 1] : 0;
    const dias = [...porDia.keys()].filter(d => porDia.get(d) >= mediana * MIN_DIA && toDate(d).getDay() !== 0)
      .sort((a, b) => toDate(a) - toDate(b));
    const diasSet = new Set(dias);
    const ignorados = [...porDia.keys()].filter(d => !diasSet.has(d)).sort((a, b) => toDate(a) - toDate(b));

    const det = {}, meta = {};   // por dia de entrega: { produto: [atendida, cortes, hl] }, para montar o histórico
    const skus = new Map();
    usadas.filter(r => diasSet.has(r.entrega)).forEach(r => {
      const s = skus.get(r.produto) || {
        codigo: r.produto, nome: r.desc, unidade: fator.get(r.produto).principal,
        atendida: 0, cortes: 0, hl: 0, diasComPedido: new Set(), clientes: new Set(), porDia: {}
      };
      const q = emPrincipal(r);
      const dd = (det[r.entrega] || (det[r.entrega] = {}))[r.produto] || (det[r.entrega][r.produto] = [0, 0, 0]);
      meta[r.produto] = { nome: r.desc, unidade: s.unidade };
      if (isCorte(r)) { s.cortes += q; dd[1] += q; }
      else { s.atendida += q; s.hl += r.hl; dd[0] += q; dd[2] += r.hl; }
      s.diasComPedido.add(r.entrega);
      s.clientes.add(r.cliente);
      s.porDia[r.entrega] = (s.porDia[r.entrega] || 0) + q;
      skus.set(r.produto, s);
    });

    // sem nenhum dia de entrega o período fica sem início/fim: recusa o arquivo em vez de salvar dado incompleto
    if (!dias.length) throw new Error('Nenhum dia de entrega válido no arquivo. Confira se é o consulta-pedidos do CORA e se o período tem pedidos entregues ou faturados.');
    const nDias = dias.length;
    const produtos = [...skus.values()].map(s => ({
      codigo: s.codigo,
      nome: s.nome,
      unidade: s.unidade,
      atendida: s.atendida,
      cortes: s.cortes,
      demanda: s.atendida + s.cortes,
      demandaDia: (s.atendida + s.cortes) / nDias,
      hl: s.hl,
      diasComPedido: s.diasComPedido.size,
      clientes: s.clientes.size,
      porDia: dias.map(d => s.porDia[d] || 0)
    })).sort((a, b) => b.hl - a.hl);

    return {
      periodo: { inicio: dias[0], fim: dias[dias.length - 1], dias: nDias, listaDias: dias, ignorados },
      totais: {
        linhas: linhas.length,
        atendida: produtos.reduce((t, p) => t + p.atendida, 0),
        cortes: produtos.reduce((t, p) => t + p.cortes, 0),
        hl: produtos.reduce((t, p) => t + p.hl, 0)
      },
      produtos,
      hist: { dias: det, meta, ignorados }
    };
  }

  // Histórico por dia de entrega: cada envio troca só os dias que traz e mantém os anteriores (até 120 dias guardados).
  // A demanda usa os últimos `janela` dias de entrega do histórico.
  function combinar(hist, r, janela) {
    janela = janela || 45;
    const dias = Object.assign({}, hist && hist.dias), meta = Object.assign({}, hist && hist.meta);
    const ign = new Set((hist && hist.ignorados) || []);
    r.periodo.listaDias.forEach(d => { dias[d] = r.hist.dias[d] || {}; ign.delete(d); });
    r.hist.ignorados.forEach(d => { delete dias[d]; ign.add(d); });
    Object.assign(meta, r.hist.meta);
    const ord = Object.keys(dias).sort((a, b) => toDate(a) - toDate(b)).slice(-120);
    const guard = {}; ord.forEach(d => { guard[d] = dias[d]; });
    const jan = ord.slice(-janela), soma = {};
    jan.forEach(d => Object.keys(guard[d]).forEach(c => {
      const x = soma[c] || (soma[c] = [0, 0, 0]), v = guard[d][c]; x[0] += v[0]; x[1] += v[1]; x[2] += v[2];
    }));
    const porCodigo = {};
    Object.keys(soma).forEach(c => {
      const [a, k, h] = soma[c], m = meta[c] || {};
      porCodigo[c] = { nome: m.nome || c, unidade: m.unidade || '', atendida: a, cortes: k, demanda: a + k, demandaDia: (a + k) / jan.length, hl: h };
    });
    return {
      hist: { dias: guard, meta, ignorados: [...ign].slice(-60) },
      demanda: { periodo: { inicio: jan[0], fim: jan[jan.length - 1], dias: jan.length, listaDias: jan, ignorados: [...ign] }, porCodigo }
    };
  }

  const api = { calcular, parseCsv, combinar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Cora = api;
})(typeof window !== 'undefined' ? window : globalThis);
