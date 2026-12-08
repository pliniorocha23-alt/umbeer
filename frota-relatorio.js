// Logística › Frota › Checklist: leitura e análise do relatório "checklist-dashboards" (uma linha por item de cada checklist).
// Dados só no navegador ("umbeer_frota_rel"). A leitura vai pelo nome das colunas, não pelo nome do arquivo.
(function (root) {
  const CHAVE = 'umbeer_frota_rel';
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const p2 = n => String(n).padStart(2, '0');

  // Colunas do relatório (nome exato do cabeçalho). Só as 6 primeiras são obrigatórias.
  const COL = {
    num: 'Número', modelo: 'Modelo Checklist', placa: 'Placa', item: 'Item', sit: 'Situação Item CheckList', dexec: 'Data Execução',
    emissao: 'Data Emissão', frota: 'Número Frota', fab: 'Fabricante Veiculo', modv: 'Modelo Veiculo', status: 'Status CheckList', exec: 'Executor',
    ini: 'Início da Execução', fim: 'Fim da Execução', tempo: 'Tempo total da Execução', seq: 'Sequencia Execução', grupo: 'Grupo',
    aval: 'Avaliação', obs: 'Observações', os: 'Número OS', incos: 'Inclusão do Serviço na OS', abros: 'Abertura OS', stos: 'Status OS',
    comp: 'Componente', serv: 'Serviço', stserv: 'Status Serviço OS'
  };
  const OBRIGATORIAS = ['num', 'modelo', 'placa', 'item', 'sit', 'dexec'];

  // Itens que, com problema, indicam "Não liberar" (ajustável aqui)
  const CRITICOS = ['freios', 'suspensao', 'embreagem', 'pneus', 'farolbaixo', 'farolalto', 'luzdefreio', 'cintodeseguranca', 'sensordocintodeseguranca',
    'crlv', 'extintor', 'travamentodasbaias', 'antiguilhotinanasbaias', 'lacretacografodiscopreenchido'].map(norm);
  const ehCritico = item => CRITICOS.includes(norm(item));
  const NEG = /(^|[^a-z])nao\s*(tem|possui|esta|ok|ha|funciona|existe)|quebrad|queimad|falt|vencid|danific|avariad|rasgad|vazament|trincad|sem\s+(estepe|macaco|chave|adesivo|carrinho|extintor|cone|triangulo)/;
  const OK_TXT = /sem\s+(problema|defeito|avaria|altera)|tudo\s+ok|^ok\b/;
  const negativa = obs => { const t = norm0(obs); return !!t && !OK_TXT.test(t) && NEG.test(t); };
  function norm0(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  const INVERTIDA = /^(nao|n)(\s+(tem|possui|ha|existe))?\.?$/;           // "não", "nao tem"
  const AVARIA = /batida|arranh|avaria|amassad|trinca|vazament/;           // item escrito como defeito: "Batidas e/ou arranhão"
  const invertido = it => it.sit === 'nc' && INVERTIDA.test(norm0(it.obs)) && AVARIA.test(norm0(it.item));

  // ---------- datas ----------
  function dt(v) {
    if (v === '' || v == null) return '';
    if (typeof v === 'number') {
      const d = new Date(Math.round((v - 25569) * 86400) * 1000);
      return isNaN(d) ? '' : d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + 'T' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) + ':' + p2(d.getUTCSeconds());
    }
    const s = String(v).trim();
    let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return m[3] + '-' + m[2] + '-' + m[1] + 'T' + p2(m[4] || 0) + ':' + p2(m[5] || 0) + ':' + p2(m[6] || 0);
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    return m ? m[1] + '-' + m[2] + '-' + m[3] + 'T' + p2(m[4] || 0) + ':' + p2(m[5] || 0) + ':' + p2(m[6] || 0) : '';
  }
  const ms = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/); return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : NaN; };
  const dia = s => String(s || '').slice(0, 10);

  // ---------- leitura ----------
  // matriz: linhas de valores (Xlsx.primeiraAba). Acha a linha de cabeçalho pelas colunas, não pela posição.
  function ler(matriz) {
    const alvo = OBRIGATORIAS.map(k => norm(COL[k]));
    let h = -1;
    for (let i = 0; i < Math.min(matriz.length, 15); i++) {
      const ns = (matriz[i] || []).map(norm);
      if (alvo.every(a => ns.includes(a))) { h = i; break; }
    }
    if (h < 0) {
      const ns = new Set(matriz.slice(0, 15).flatMap(r => (r || []).map(norm)));
      const falta = OBRIGATORIAS.filter(k => !ns.has(norm(COL[k]))).map(k => COL[k]);
      return { erro: 'Não parece o relatório de checklist. Faltam as colunas: ' + (falta.join(', ') || 'cabeçalho') + '. Envie o relatório sem mudar os nomes das colunas.' };
    }
    const idx = {}; (matriz[h] || []).forEach((n, i) => { idx[norm(n)] = i; });
    const col = (r, k) => { const i = idx[norm(COL[k])]; return i == null ? '' : (r[i] == null ? '' : r[i]); };
    const txt = (r, k) => String(col(r, k)).replace(/^'/, '').trim();
    const grupos = new Map();
    let linhas = 0, ignoradas = 0;
    for (let i = h + 1; i < matriz.length; i++) {
      const r = matriz[i]; if (!r || !r.some(v => String(v == null ? '' : v).trim() !== '')) continue;
      if (!txt(r, 'num') || !txt(r, 'item')) { ignoradas++; continue; }
      linhas++;
      const dexec = dt(col(r, 'dexec')), k = txt(r, 'num') + '|' + dia(dexec);
      let c = grupos.get(k);
      if (!c) {
        c = { k, num: txt(r, 'num'), modelo: txt(r, 'modelo'), emissao: dt(col(r, 'emissao')), placa: txt(r, 'placa').toUpperCase().replace(/[^A-Z0-9]/g, ''), frota: txt(r, 'frota'),
          fab: txt(r, 'fab'), modv: txt(r, 'modv'), status: txt(r, 'status'), exec: txt(r, 'exec'), dexec, ini: dt(col(r, 'ini')), fim: dt(col(r, 'fim')), tempoTxt: txt(r, 'tempo'),
          n: 0, nNC: 0, nNA: 0, itens: [] };
        grupos.set(k, c);
      }
      c.n++;
      const sn = norm(txt(r, 'sit')), sit = sn === 'naoconforme' ? 'nc' : sn === 'naoseaplica' ? 'na' : 'c';
      if (sit === 'nc') c.nNC++; if (sit === 'na') c.nNA++;
      let aval = txt(r, 'aval'); if (aval === '0') aval = '';
      const it = { seq: Number(col(r, 'seq')) || 0, item: txt(r, 'item'), grupo: txt(r, 'grupo'), sit, aval, obs: txt(r, 'obs'), os: txt(r, 'os').replace(/\.0$/, ''),
        comp: txt(r, 'comp'), serv: txt(r, 'serv'), stserv: txt(r, 'stserv'), incos: dt(col(r, 'incos')), abros: dt(col(r, 'abros')), stos: txt(r, 'stos') };
      // guarda só o que importa para a análise (o resto vira contagem)
      if (sit !== 'c' || it.obs || it.aval || it.os) c.itens.push(it);
    }
    const lista = [...grupos.values()];
    lista.forEach(c => {
      let seg = (ms(c.fim) - ms(c.ini)) / 1000;
      if (!(seg >= 0)) { const t = c.tempoTxt.match(/(\d+)h:(\d+)m:(\d+)s/); seg = t ? (+t[1]) * 3600 + (+t[2]) * 60 + (+t[3]) : NaN; }
      c.seg = isNaN(seg) ? null : Math.round(seg); delete c.tempoTxt;
    });
    if (!lista.length) return { erro: 'O relatório não tem nenhuma linha de checklist.' };
    return { checklists: lista, linhas, ignoradas, semData: lista.filter(c => !dia(c.dexec)).length };
  }

  // ---------- análise ----------
  function analisarUm(c) {
    const nc = c.itens.filter(i => i.sit === 'nc'), inv = nc.filter(invertido);
    const contra = c.itens.filter(i => i.sit === 'c' && negativa(i.obs));
    const problemas = nc.filter(i => !invertido(i)).map(i => ({ i, crit: ehCritico(i.item), tipo: 'Não conforme' }))
      .concat(contra.map(i => ({ i, crit: ehCritico(i.item), tipo: 'Marcado conforme, mas a observação indica problema' })));
    const criticos = problemas.filter(p => p.crit);
    const resultado = criticos.length ? 'Não liberar' : problemas.length ? 'Liberar com ressalva' : 'Liberado';
    const avaliaveis = c.n - c.nNA;
    const semOS = problemas.filter(p => p.i.sit === 'nc' && !p.i.os);
    return { c, nc, inv, contra, problemas, criticos, resultado, semOS,
      conf: avaliaveis ? (avaliaveis - problemas.length) / avaliaveis : null,
      segItem: c.seg != null && c.n ? c.seg / c.n : null,
      rapido: c.seg != null && c.n ? c.seg / c.n < 5 : false,
      aprovadoComProblema: /aprovad/i.test(c.status) && problemas.length > 0 };
  }
  function analisar(lista) {
    const an = lista.map(analisarUm);
    const por = (f) => { const m = new Map(); an.forEach(a => f(a).forEach(([k, v]) => { const x = m.get(k) || { k, n: 0, placas: new Set() }; x.n += v.n || 1; x.placas.add(a.c.placa); m.set(k, x); })); return [...m.values()]; };
    const itens = por(a => a.problemas.map(p => [p.i.item, { n: 1 }])).sort((x, y) => y.n - x.n || y.placas.size - x.placas.size);
    const grupos = por(a => a.problemas.map(p => [p.i.grupo || '(sem grupo)', { n: 1 }])).sort((x, y) => y.n - x.n);
    const exec = [...new Map(an.map(a => [a.c.exec, 1])).keys()].map(nome => {
      const l = an.filter(a => a.c.exec === nome), segs = l.filter(a => a.c.seg != null);
      return { nome, n: l.length, seg: segs.length ? segs.reduce((s, a) => s + a.c.seg, 0) / segs.length : null,
        segItem: segs.length ? segs.reduce((s, a) => s + a.segItem, 0) / segs.length : null, problemas: l.reduce((s, a) => s + a.problemas.length, 0) };
    });
    const os = new Map();
    an.forEach(a => a.c.itens.filter(i => i.os).forEach(i => {
      const o = os.get(i.os) || { os: i.os, placa: a.c.placa, aberta: i.abros || i.incos, status: i.stos, servicos: [] };
      o.servicos.push([i.comp || i.item, i.serv, i.stserv].filter(Boolean).join(' · ')); os.set(i.os, o);
    }));
    const tot = an.reduce((t, a) => ({ n: t.n + a.c.n - a.c.nNA, prob: t.prob + a.problemas.length, nc: t.nc + a.nc.length }), { n: 0, prob: 0, nc: 0 });
    return { an, itens, grupos, exec, os: [...os.values()], conformidade: tot.n ? (tot.n - tot.prob) / tot.n : null, problemas: tot.prob, semOS: an.reduce((s, a) => s + a.semOS.length, 0) };
  }

  // Evolução por data de execução (uma linha por dia, da mais antiga para a mais nova)
  function porDia(lista) {
    const m = new Map();
    lista.forEach(c => { const d = dia(c.dexec); if (d) { if (!m.has(d)) m.set(d, []); m.get(d).push(c); } });
    return [...m.keys()].sort().map(d => { const A = analisar(m.get(d)); return { dia: d, n: m.get(d).length, problemas: A.problemas, conformidade: A.conformidade, naoLiberar: A.an.filter(a => a.resultado === 'Não liberar').length }; });
  }

  // Reincidência: mesma placa com o mesmo item em problema em 2 ou mais dias diferentes (crítico e mais dias primeiro)
  function reincidencias(lista) {
    const m = new Map();
    lista.forEach(c => { const d = dia(c.dexec); if (!d) return; analisarUm(c).problemas.forEach(p => {
      const k = c.placa + '|' + norm(p.i.item); const x = m.get(k) || { placa: c.placa, item: p.i.item, crit: p.crit, dias: new Set() }; x.dias.add(d); m.set(k, x); }); });
    return [...m.values()].filter(x => x.dias.size >= 2).map(x => ({ placa: x.placa, item: x.item, crit: x.crit, dias: [...x.dias].sort() }))
      .sort((a, b) => b.crit - a.crit || b.dias.length - a.dias.length || a.placa.localeCompare(b.placa));
  }

  // Histórico de uma placa: todos os checklists guardados, do mais novo para o mais antigo
  function historico(lista, placa) {
    return lista.filter(c => c.placa === placa).map(analisarUm).sort((a, b) => String(b.c.dexec).localeCompare(String(a.c.dexec)))
      .map(a => ({ k: a.c.k, dexec: a.c.dexec, num: a.c.num, modelo: a.c.modelo, exec: a.c.exec, problemas: a.problemas.length, criticos: a.criticos.length, conf: a.conf, resultado: a.resultado }));
  }

  // Resumo por veículo para exportar (.xlsx): uma linha por checklist, na mesma ordem da tela (Não liberar primeiro)
  const ORDEM_RES = { 'Não liberar': 0, 'Liberar com ressalva': 1, 'Liberado': 2 };
  function tabelaVeiculos(an) {
    const M = [['Data', 'Placa', 'Veículo', 'Checklist', 'Checklist nº', 'Executor', 'Duração (min)', 'Itens avaliados', 'Problemas', 'Críticos', 'Sem OS', 'Conformidade (%)', 'Relatório', 'Análise do portal', 'OS']];
    [...an].sort((a, b) => ORDEM_RES[a.resultado] - ORDEM_RES[b.resultado] || a.c.placa.localeCompare(b.c.placa) || String(a.c.dexec).localeCompare(String(b.c.dexec))).forEach(a => {
      const c = a.c, d = dia(c.dexec).split('-').reverse().join('/');
      M.push([d, c.placa, [c.fab, c.modv].filter(Boolean).join(' '), c.modelo, c.num, c.exec, c.seg == null ? '' : Math.round(c.seg / 6) / 10, c.n - c.nNA,
        a.problemas.length, a.criticos.length, a.semOS.length, a.conf == null ? '' : Math.round(a.conf * 1000) / 10, c.status, a.resultado,
        [...new Set(c.itens.filter(i => i.os).map(i => i.os))].join(', ')]);
    });
    return M;
  }

  // Placas ativas sem checklist recente: último checklist de cada placa, contado até a data mais nova guardada
  // (não até hoje, porque o relatório chega com atraso). Sem checklist algum: ultimo = ''.
  function semChecklist(lista, placas, minDias) {
    minDias = minDias == null ? 2 : minDias;
    const ult = new Map(); let ref = '';
    lista.forEach(c => { const d = dia(c.dexec); if (!d) return; if (d > ref) ref = d; if (d > (ult.get(c.placa) || '')) ult.set(c.placa, d); });
    if (!ref) return [];
    const dd = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), a.slice(5, 7) - 1, +a.slice(8, 10))) / 864e5);
    return [...new Set(placas)].map(p => { const u = ult.get(p) || ''; return { placa: p, ultimo: u, dias: u ? dd(u, ref) : null }; })
      .filter(x => x.dias == null || x.dias >= minDias).sort((a, b) => (b.dias == null) - (a.dias == null) || b.dias - a.dias || a.placa.localeCompare(b.placa));
  }

  // Resumo do que o envio vai guardar: novos × já existentes (mesma chave Número|dia), com avisos de leitura
  function resumoEnvio(velhos, r) {
    const ja = new Set(velhos.map(c => c.k)), atual = r.checklists.filter(c => ja.has(c.k)).length;
    const aviso = [];
    if (r.ignoradas) aviso.push(r.ignoradas + ' linha(s) sem Número ou Item foram ignoradas');
    if (r.semData) aviso.push(r.semData + ' checklist(s) sem Data Execução não aparecem na tela');
    return { novos: r.checklists.length - atual, atualizados: atual, aviso };
  }

  const api = { ler, resumoEnvio, analisar, analisarUm, porDia, reincidencias, historico, tabelaVeiculos, semChecklist, norm, dt, ehCritico, negativa, invertido, CHAVE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FrotaRelatorio = api;
})(typeof window !== 'undefined' ? window : globalThis);
