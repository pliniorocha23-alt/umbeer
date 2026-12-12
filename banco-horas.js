// Página "Gente › Banco de Horas": lê o relatório do cartão de ponto (relatorio_cartaoponto.csv) e monta a análise do time.
// Tudo é calculado no navegador. Do arquivo só ficam nome, cargo, área, admissão e os dados do dia: CPF, PIS, CTPS e CNPJ
// são descartados na leitura e nunca são guardados.
// Banco Total = crédito/débito do dia; Banco Saldo = saldo corrido depois do dia. Marcação (C) coletada, (M) manual, (I) incluída.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const int0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const KEY = 'marcacao_banco_horas_v2';
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

  // Limites usados na classificação (CLT: jornada de até 10h por dia, intervalo mínimo de 1h acima de 6h, 11h entre jornadas)
  // Regras de marcação suspeita: gravidade alta = quase certeza de erro; média = revisar; baixa = padrão a conferir
  const REGRAS = {
    impar: { nome: 'Batida faltando', sev: 'alta' },
    j16: { nome: 'Jornada acima de 16 h', sev: 'alta' },
    j14: { nome: 'Jornada acima de 14 h', sev: 'media' },
    int: { nome: 'Intervalo anormal', sev: 'media' },
    curta: { nome: 'Jornada muito curta', sev: 'media' },
    escala: { nome: 'Marcação fora da escala', sev: 'media' },
    ij: { nome: 'Interjornada <11h', sev: 'media' },
    imparj: { nome: 'Batida faltando (com justificativa)', sev: 'baixa' },
    manual: { nome: 'Manual no horário exato da escala', sev: 'baixa' }
  };
  const SEV = { alta: ['Alta', 'is-crit'], media: ['Média', 'is-neg'], baixa: ['Baixa', 'is-sem'] };
  const LIM = { jornadaDia: 600, intervalo: 60, interjornada: 660, seqDias: 7, critico: -100 * 60, negativo: -20 * 60, creditoAlto: 40 * 60 };

  let dados = null;                                   // { lidoEm, arquivo, linhas: [...] }
  try { dados = JSON.parse(localStorage.getItem(KEY)); } catch (e) { window.Util.falha('ler o banco de horas salvo', e); }
  const est = { regra: '', sevAl: 'alta+media', area: '', busca: '', situacao: '', incluirUltimo: false, ordem: { key: 'saldo', dir: 1 } };
  let analise = null;
  let ouvinte = null;
  const avisar = () => { if (ouvinte) ouvinte(); };

  // ---------- formatação ----------
  const hm = min => {                                 // minutos -> "-12:05"
    if (min == null || isNaN(min)) return '–';
    const s = min < 0 ? '-' : '', a = Math.abs(Math.round(min));
    return s + Math.floor(a / 60) + ':' + String(a % 60).padStart(2, '0');
  };
  const horas = min => (min < 0 ? '−' : '') + int0.format(Math.abs(min) / 60) + ' h';
  const dataBr = n => { const d = new Date(n * 86400000); return String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0'); };
  const dataBrAno = n => dataBr(n) + '/' + new Date(n * 86400000).getUTCFullYear();
  const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '0%';
  const hh = m => { const a = Math.abs(m) % 1440; return String(Math.floor(a / 60)).padStart(2, '0') + ':' + String(a % 60).padStart(2, '0'); };
  const cls = v => v < 0 ? 'bh-neg' : v > 0 ? 'bh-pos' : '';

  // ---------- leitura do CSV ----------
  const lerMin = s => {                               // "-03:27" -> -207
    const m = /^\s*(-?)(\d+):(\d\d)\s*$/.exec(String(s == null ? '' : s));
    if (!m) return null;
    const v = Number(m[2]) * 60 + Number(m[3]);
    return m[1] ? -v : v;
  };
  const PUN = /^\s*(\d\d):(\d\d)(?:\s*\((\w)\))?/;

  function lerCartao(text) {
    const linhas = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim()).map(l => l.split(';'));
    const head = (linhas.shift() || []).map(norm);
    const idx = nome => head.indexOf(norm(nome));
    const C = {
      nome: idx('Nome do funcionário'), cargo: idx('Nome do cargo'), depto: idx('Nome do departamento'), adm: idx('Data de Admissão do funcionário'),
      dia: idx('Dia'), prev: idx('Previsto'), e1: idx('Entrada 1'), s1: idx('Saída 1'), e2: idx('Entrada 2'), s2: idx('Saída 2'),
      e3: idx('Entrada 3'), s3: idx('Saída 3'), bt: idx('Banco Total'), bs: idx('Banco Saldo'), just: idx('Justificativas'), mat: idx('Número de matrícula')
    };
    const falta = ['nome', 'dia', 'e1', 'bt', 'bs'].filter(k => C[k] < 0);
    if (falta.length) throw new Error('Este arquivo não parece o relatório do cartão de ponto (faltam as colunas Nome do funcionário, Dia, Entrada 1, Banco Total ou Banco Saldo).');
    const v = (r, k) => C[k] >= 0 ? String(r[C[k]] == null ? '' : r[C[k]]).trim() : '';
    const vistos = new Map();
    linhas.forEach(r => {
      const dia = /^(\d\d)\/(\d\d)\/(\d{4})/.exec(v(r, 'dia'));
      const nome = v(r, 'nome').replace(/\s+/g, ' ');
      if (!dia || !nome) return;
      const t = Math.round(Date.UTC(Number(dia[3]), Number(dia[2]) - 1, Number(dia[1])) / 86400000);
      const reg = [v(r, 'e1'), v(r, 's1'), v(r, 'e2'), v(r, 's2'), v(r, 'e3'), v(r, 's3')];
      const p = [], m = []; let desloc = 0, ant = null;
      reg.forEach(x => {
        const q = PUN.exec(x); if (!q) return;
        let min = Number(q[1]) * 60 + Number(q[2]);
        if (ant != null && min + desloc < ant) desloc += 1440;     // virou a meia-noite (turno noturno)
        min += desloc; ant = min; p.push(min); m.push(q[3] || '');
      });
      const e1 = reg[0];
      let k;
      if (PUN.test(e1)) k = 'trab';
      else if (e1 === 'Domingo') k = 'domingo';
      else if (e1 === 'Folga') k = 'folga';
      else if (/^Feriado/.test(e1)) k = 'feriado';
      else if (e1 === 'Falta') k = 'falta';
      else if (/^Justificado/.test(e1)) {
        const j = norm(e1.replace(/^Justificado\s*/, ''));
        k = j === 'banco' ? 'banco' : /atestado/.test(j) ? 'atestado' : /abonar/.test(j) ? 'abono' : /ferias/.test(j) ? 'ferias'
          : /licenca/.test(j) ? 'licenca' : /curso|treinamento/.test(j) ? 'curso' : /eleic/.test(j) ? 'eleicao' : 'outra';
      } else k = 'semreg';
      const prev = v(r, 'prev').split(/\s+/).filter(Boolean).reduce((s, b) => {
        const q = /^(\d\d):(\d\d)-(\d\d):(\d\d)$/.exec(b); if (!q) return s;
        return s + (((Number(q[3]) * 60 + Number(q[4])) - (Number(q[1]) * 60 + Number(q[2])) + 1440) % 1440);
      }, 0);
      const blocos = v(r, 'prev').split(/\s+/).filter(Boolean).map(b => /^(\d\d):(\d\d)-(\d\d):(\d\d)$/.exec(b)).filter(Boolean);
      const limites = blocos.flatMap(q => [Number(q[1]) * 60 + Number(q[2]), Number(q[3]) * 60 + Number(q[4])]);
      const ps = limites.length ? limites[0] : null;                     // início da escala do dia
      const me = p.reduce((n2, x, i) => n2 + (m[i] === 'M' && limites.includes(x % 1440) ? 1 : 0), 0);   // manuais exatamente no horário da escala
      const jp = reg.some(x => /^Justificado/.test(x));                  // dia com justificativa parcial (ex.: ausência abonada no resto do dia)
      const linha = {
        n: nome.toUpperCase(), nome, c: v(r, 'cargo'), d: v(r, 'depto'), a: v(r, 'adm'), t, w: new Date(t * 86400000).getUTCDay(),
        k, pv: prev, ps, me, jp, p, m: m.join(''), b: lerMin(v(r, 'bt')), s: lerMin(v(r, 'bs')), j: v(r, 'just')
      };
      vistos.set(linha.n + '|' + t, linha);            // o mesmo colaborador/dia duplicado (ex.: sem matrícula) vale uma vez só
    });
    const out = [...vistos.values()];
    if (!out.length) throw new Error('Nenhuma linha de ponto encontrada no arquivo.');
    return out;
  }

  // A leitura fica disponível mesmo fora do portal (testes.html); o resto só roda onde existe a página do Banco de Horas
  window.BancoHoras = { ler: lerCartao };
  if (!$('pagina-banco-horas')) return;

  // ---------- análise ----------
  function analisar(linhas) {
    const datas = [...new Set(linhas.map(l => l.t))].sort((a, b) => a - b);
    const ultima = datas[datas.length - 1];
    const hoje = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
    // O último dia do arquivo é ignorado quando ainda está em andamento: é hoje (ou depois) ou tem faltas em volume muito acima do normal
    const faltasPorDia = {}; linhas.forEach(l => { if (l.k === 'falta') faltasPorDia[l.t] = (faltasPorDia[l.t] || 0) + 1; });
    const anteriores = datas.slice(0, -1).map(t => faltasPorDia[t] || 0);
    const mediaFalt = anteriores.length ? anteriores.reduce((a, b) => a + b, 0) / anteriores.length : 0;
    const ultimoAberto = ultima >= hoje || (faltasPorDia[ultima] || 0) >= Math.max(10, 4 * mediaFalt);
    const fim = ultimoAberto && !est.incluirUltimo ? datas[datas.length - 2] : ultima;
    const ini = datas[0];

    const quadro = new Set(linhas.map(l => l.n)).size;
    const limiteMassa = Math.max(10, Math.ceil(quadro * 0.08));
    const diasMassa = new Set(Object.keys(faltasPorDia).map(Number).filter(t => t <= fim && faltasPorDia[t] >= limiteMassa));

    const porColab = new Map();
    linhas.filter(l => l.t <= fim).forEach(l => { if (!porColab.has(l.n)) porColab.set(l.n, []); porColab.get(l.n).push(l); });

    const colabs = [];
    const alertas = [];
    const ijLista = [];                                 // interjornadas abaixo de 11 h, uma linha por ocorrência
    const semanas = new Map();
    const tot = { folgas: 0, folgasMin: 0, folgasSemSaldo: 0, folgasSemSaldoColab: new Set(), faltas: 0, faltasMin: 0, faltasMassa: 0, faltasMassaMin: 0, extrasMin: 0, atrasoMin: 0 };
    const satDia = {}, cargoManual = {}, cargoImpar = {};
    const cf = { dia10: 0, dia10Sab: 0, dia12: 0, diasTrab: 0, intCurto: 0, semInt: 0, impar: 0, ij: 0, ijErro: 0, ijImpar: 0, ijPares: 0, manual: 0, marcas: 0, satHoras: 0 };

    const indCad = window.CadPonto ? CadPonto.indice() : null;   // Cadastro de Colaboradores (C3.3): só preenche cargo/área que o ponto não trouxe
    porColab.forEach((rows, n) => {
      rows.sort((a, b) => a.t - b.t);
      const f = rows[0];
      const cp = indCad ? CadPonto.completar(indCad, f.nome, f.c, f.d) : { cargo: f.c, area: f.d, cad: null };
      const comSaldo = rows.filter(r => r.s != null);
      const c = {
        n, nome: f.nome, cargo: cp.cargo, area: cp.area, cadastrado: !!cp.cad, adm: f.a, rows,
        saldoIni: null, saldo: null, cred: 0, atraso: 0, folgas: 0, folgasMin: 0, folgasSemSaldo: 0, faltas: 0, faltasMin: 0, faltasMassa: 0, outrosDeb: 0,
        susp: { alta: 0, media: 0, baixa: 0 }, diasTrab: 0, dia10: 0, dia12: 0, intCurto: 0, semInt: 0, impar: 0, ij: 0, seq: 0, marcas: 0, manuais: 0, atest: 0, ferias: 0
      };
      if (comSaldo.length) {
        const p = comSaldo[0], u = comSaldo[comSaldo.length - 1];
        c.saldoIni = p.s - (p.b || 0); c.saldo = u.s;
      }
      let saldoAntes = c.saldoIni, seq = 0, ultTrab = null;   // ultTrab: último dia trabalhado (a sequência só continua se o dia seguinte existir no arquivo)
      rows.forEach((r, i) => {
        const b = r.b || 0;
        const semana = r.t - ((r.w + 6) % 7);                 // segunda-feira da semana
        if (!semanas.has(semana)) semanas.set(semana, { cred: 0, folga: 0, falta: 0, outros: 0 });
        const sm = semanas.get(semana);
        if (r.k === 'trab') {
          c.diasTrab++; cf.diasTrab++;
          if (b > 0) { c.cred += b; sm.cred += b; tot.extrasMin += b; } else if (b < 0) { c.atraso += b; sm.outros += b; tot.atrasoMin += b; }
          const trab = r.p.length >= 2 && r.p.length % 2 === 0 ? r.p.reduce((s, x, j) => j % 2 ? s + x : s - x, 0) : null;
          r.trab = trab;
          const al = r.al = [];
          const add = (k, det) => { const R = REGRAS[k]; al.push({ k, sev: R.sev, nome: R.nome }); alertas.push({ n, nome: c.nome, area: c.area, cargo: c.cargo, t: r.t, w: r.w, k, sev: R.sev, rn: R.nome, det }); c.susp[R.sev]++; };
          const marc = r.p.map(hh).join(' · ');
          if (r.p.length % 2 === 1) add(r.jp ? 'imparj' : 'impar', `${r.p.length} ${r.p.length === 1 ? 'marcação' : 'marcações'}: ${marc}`);
          if (trab != null) {
            if (r.pv <= LIM.jornadaDia) {
              if (trab > 960) add('j16', `${hm(trab)} trabalhadas (${marc})`);
              else if (trab > 840) add('j14', `${hm(trab)} trabalhadas (${marc})`);
            }
            if (trab < 60) add('curta', `${hm(trab)} trabalhadas (${marc})`);
            if (r.p.length >= 4 && (r.p[2] - r.p[1] < 15 || r.p[2] - r.p[1] > 180)) add('int', `intervalo de ${hm(r.p[2] - r.p[1])} (${marc})`);
          }
          if (!r.jp && r.ps != null && r.ps >= 300 && r.ps <= 900 && r.p.length) {
            const dif = ((r.p[0] % 1440 - r.ps + 2160) % 1440) - 720;
            if (Math.abs(dif) > 180) add('escala', `1ª marcação ${hh(r.p[0])}, escala começa ${hh(r.ps)}`);
          }
          if (r.me > 0) add('manual', `${r.me} marcação(ões) manual(is) no minuto exato da escala (${marc})`);
          if (r.p.length % 2 === 1) { c.impar++; cf.impar++; cargoImpar[c.cargo] = (cargoImpar[c.cargo] || 0) + 1; }
          if (trab != null) {
            // escala prevista acima de 10 h (ex.: 12x36 noturno) tem regime próprio: não entra na contagem de excesso
            const escalaLonga = r.pv > LIM.jornadaDia;
            if (trab > LIM.jornadaDia && !escalaLonga) { c.dia10++; cf.dia10++; r.f10 = true; if (r.w === 6) cf.dia10Sab++; }
            if (trab > 720 && !escalaLonga) { c.dia12++; cf.dia12++; }
            if (trab > 360 && r.p.length >= 4 && r.p[2] - r.p[1] < LIM.intervalo) { c.intCurto++; cf.intCurto++; r.fInt = true; }
            if (trab > 360 && r.p.length === 2) { c.semInt++; cf.semInt++; r.fSemInt = true; }
            if (r.w === 6) { cf.satHoras += trab; satDia[r.t] = (satDia[r.t] || 0) + Math.max(0, b); }
          }
          for (const ch of r.m) { c.marcas++; cf.marcas++; if (ch === 'M' || ch === 'I') { c.manuais++; cf.manual++; cargoManual[c.cargo] = (cargoManual[c.cargo] || 0) + 1; } }
          const prox = rows[i + 1];
          if (prox && prox.t === r.t + 1 && prox.k === 'trab' && prox.p.length && r.p.length) {
            cf.ijPares++;
            const gap = 1440 + prox.p[0] - r.p[r.p.length - 1];
            if (gap < LIM.interjornada) {
              c.ij++; cf.ij++; prox.fIj = true;
              // provável erro de marcação: a saída caiu depois da meia-noite em escala que não é noturna, ou ficou colada na entrada seguinte
              const sai = r.p[r.p.length - 1], virou = sai >= 1440;
              const noturna = r.ps != null && r.pv > 0 && r.ps + r.pv + 120 >= 1440;
              const erro = virou && (gap < 120 || (r.ps != null && !noturna));
              if (erro) { prox.fIjErro = true; cf.ijErro++; }
              // número ímpar de marcações na véspera: a última marcação pode não ser a saída (batida faltando), então o descanso é estimado
              const imp = r.p.length % 2 === 1;
              if (imp) { prox.fIjImpar = true; cf.ijImpar++; }
              ijLista.push({ n, nome: c.nome, cargo: c.cargo, area: c.area, t: r.t, sai, ent: prox.p[0], gap, erro, imp,
                obs: [erro ? `Saída às ${hh(sai)} depois da meia-noite${noturna || r.ps == null ? '' : ' em escala diurna'}${gap < 120 ? ', colada na entrada seguinte' : ''}: conferir a batida` : '',
                  imp ? `Véspera com ${r.p.length} ${r.p.length === 1 ? 'marcação' : 'marcações'} (batida faltando): descanso estimado pela última marcação, conferir` : ''].filter(Boolean).join(' · ') });
              alertas.push({ n, nome: c.nome, area: c.area, cargo: c.cargo, t: prox.t, w: prox.w, k: 'ij', sev: 'media', rn: REGRAS.ij.nome, det: `${hm(gap)} de descanso (saída ${hh(r.p[r.p.length - 1])} → entrada ${hh(prox.p[0])})` });
              c.susp.media++;
            }
          }
          seq = (ultTrab === r.t - 1 ? seq : 0) + 1; ultTrab = r.t; if (seq > c.seq) c.seq = seq;
        } else seq = 0;
        if (r.k === 'banco') {
          c.folgas++; c.folgasMin += b; sm.folga += b; tot.folgas++; tot.folgasMin += b;
          if (saldoAntes != null && saldoAntes <= 0) { c.folgasSemSaldo++; tot.folgasSemSaldo++; tot.folgasSemSaldoColab.add(n); r.semSaldo = true; }
        } else if (r.k === 'falta') {
          if (diasMassa.has(r.t)) { c.faltasMassa++; tot.faltasMassa++; tot.faltasMassaMin += b; } else { c.faltas++; c.faltasMin += b; tot.faltas++; tot.faltasMin += b; }
          sm.falta += b;
        } else if (r.k !== 'trab' && b < 0) { c.outrosDeb += b; sm.outros += b; }
        if (r.k === 'atestado') c.atest++;
        if (r.k === 'ferias') c.ferias++;
        if (r.s != null) saldoAntes = r.s;
      });
      c.var = c.saldo != null ? c.saldo - c.saldoIni : null;
      c.pctManual = c.marcas ? c.manuais / c.marcas : 0;
      c.suspeitas = c.susp.alta + c.susp.media;
      c.situacao = c.saldo == null ? 'sem' : c.saldo <= LIM.critico ? 'critico' : c.saldo <= LIM.negativo ? 'negativo' : c.saldo > LIM.creditoAlto ? 'credito' : 'ok';
      colabs.push(c);
    });

    const cb = colabs.filter(c => c.saldo != null);
    const neg = cb.filter(c => c.saldo < 0), pos = cb.filter(c => c.saldo > 0);
    const somaNeg = neg.reduce((s, c) => s + c.saldo, 0), somaPos = pos.reduce((s, c) => s + c.saldo, 0);
    const negOrd = [...neg].sort((a, b) => a.saldo - b.saldo);
    const top1 = o => Object.entries(o).sort((x, y) => y[1] - x[1]);
    cf.cargoImpar = top1(cargoImpar).slice(0, 2).map(x => x[0]); cf.cargoManual = top1(cargoManual).slice(0, 2).map(x => x[0]);
    const sab = Object.entries(satDia).sort((x, y) => y[1] - x[1])[0]; cf.satPico = sab ? { t: Number(sab[0]), min: sab[1] } : null;
    cf.manualColab = colabs.filter(c => c.marcas && c.pctManual > 0.5).length;
    cf.seq = colabs.filter(c => c.seq >= LIM.seqDias);
    cf.ijColab = colabs.filter(c => c.ij).length;

    // áreas
    const areas = new Map();
    cb.forEach(c => {
      if (!areas.has(c.area)) areas.set(c.area, { area: c.area, n: 0, saldo: 0, neg: 0, cred: 0, folgas: 0, faltas: 0, dia10: 0 });
      const a = areas.get(c.area); a.n++; a.saldo += c.saldo; if (c.saldo < 0) a.neg++; a.cred += c.cred; a.folgas += c.folgasMin; a.faltas += c.faltasMin; a.dia10 += c.dia10;
    });
    // faixas de saldo (em horas): cada faixa vai do limite de cima (exclusive) ao de baixo (inclusive)
    const faixasDef = [['até -200 h', -Infinity, -200], ['-200 a -100 h', -200, -100], ['-100 a -50 h', -100, -50], ['-50 a -20 h', -50, -20], ['-20 a 0 h', -20, 0], ['0 a 20 h', 0, 20], ['20 a 40 h', 20, 40], ['acima de 40 h', 40, Infinity]];
    const faixas = faixasDef.map(([nome, lo, hi]) => ({ nome, neg: hi <= 0, n: cb.filter(c => { const h = c.saldo / 60; return h > lo && h <= hi; }).length }));

    return {
      ini, fim, ultima, ultimoAberto, quadro, colabs, alertas, ijLista, cb, neg, pos, somaNeg, somaPos, negOrd, areas: [...areas.values()], faixas, semanas: [...semanas.entries()].sort((a, b) => a[0] - b[0]),
      tot, cf, diasMassa: [...diasMassa].sort(), semSaldo: colabs.filter(c => c.saldo == null), liquido: somaNeg + somaPos,
      varPeriodo: cb.reduce((s, c) => s + c.var, 0)
    };
  }

  // ---------- telas ----------
  function kpi(label, valor, sub, extra) {
    return `<div class="kpi ${extra || ''}"><span class="kpi__label">${esc(label)}</span><span class="kpi__value">${valor}</span><span class="kpi__sub">${sub || ''}</span></div>`;
  }

  function montarKpis(a) {
    const { tot, cf } = a;
    $('bhKpis').innerHTML =
      kpi('Saldo líquido do time', `<span class="${cls(a.liquido)}">${horas(a.liquido)}</span>`, `${a.cb.length} colaboradores com banco`) +
      kpi('Colaboradores negativos', `${a.neg.length} <small>de ${a.cb.length}</small>`, `${pct(a.neg.length, a.cb.length)} do time devem horas`, 'kpi--neg') +
      kpi('Horas devidas pelo time', `<span class="bh-neg">${horas(a.somaNeg)}</span>`, 'soma dos saldos negativos', 'kpi--neg') +
      kpi('Horas a favor dos colaboradores', `<span class="bh-pos">${horas(a.somaPos)}</span>`, `${a.pos.length} colaboradores positivos`, 'kpi--pos') +
      kpi('Variação no período', `<span class="${cls(a.varPeriodo)}">${horas(a.varPeriodo)}</span>`, `${dataBr(a.ini)} a ${dataBr(a.fim)}`) +
      kpi('Horas extras creditadas', horas(tot.extrasMin), 'dias trabalhados com saldo positivo') +
      kpi('Folgas pelo banco', `${tot.folgas} <small>dias</small>`, `${horas(tot.folgasMin)} compensadas`) +
      kpi('Faltas lançadas no banco', `${tot.faltas} <small>dias</small>`, `${horas(tot.faltasMin)}` + (tot.faltasMassa ? ` · +${tot.faltasMassa} em lote` : ''), 'kpi--neg') +
      kpi('Dias acima de 10 h', `${int0.format(cf.dia10)}`, `${pct(cf.dia10, cf.diasTrab)} dos dias trabalhados`, 'kpi--neg');
  }

  function insights(a) {
    const { tot, cf } = a; const L = [];
    // concentração só faz sentido com 5+ negativos; o grupo do topo é no máximo metade deles (senão dá 100% óbvio)
    const nTop = Math.min(10, Math.floor(a.negOrd.length / 2));
    const topSoma = a.negOrd.slice(0, nTop).reduce((s, c) => s + c.saldo, 0);
    // o título e o texto seguem os números: só é "estruturalmente negativo" se o saldo líquido for negativo ou metade do time dever horas
    const negEstr = a.liquido < 0 || a.neg.length * 2 >= a.cb.length;
    const neutro = Math.abs(a.varPeriodo) <= Math.max(60, Math.abs(a.liquido) * 0.1);   // variação até 1 h ou 10% do saldo líquido
    const txtPer = neutro ? `O período em si foi quase neutro (${horas(a.varPeriodo)})${negEstr ? ': o problema é o estoque acumulado, não o mês' : ''}.`
      : a.varPeriodo < 0 ? `No período o banco do time caiu ${horas(-a.varPeriodo)}: o negativo está crescendo agora, não é só saldo antigo.`
      : `No período o banco do time subiu ${horas(a.varPeriodo)}.`;
    if (a.cb.length) L.push(negEstr ? ['alta', 'Banco estruturalmente negativo',
      `${a.neg.length} de ${a.cb.length} colaboradores (${pct(a.neg.length, a.cb.length)}) estão com saldo negativo, somando <b>${horas(a.somaNeg)}</b>, contra ${horas(a.somaPos)} a favor de quem está positivo. ${txtPer}`]
      : ['info', 'Saldo do time',
      `Saldo líquido positivo: ${a.pos.length} de ${a.cb.length} colaboradores com horas a favor (${horas(a.somaPos)}) e ${a.neg.length} com saldo negativo (${horas(a.somaNeg)}). ${txtPer}`]);
    const abaixo100 = a.cb.filter(c => c.saldo <= -100 * 60).length, abaixo300 = a.cb.filter(c => c.saldo <= -300 * 60).length;
    const txtFundo = abaixo100 ? `${abaixo100} ${abaixo100 > 1 ? 'colaboradores estão' : 'colaborador está'} abaixo de -100 h${abaixo300 ? `, ${abaixo300} abaixo de -300 h` : ''}, o que não se recupera com compensação normal; vale checar se é saldo herdado, erro de cadastro ou falta lançada no banco.` : '';
    const partTop = a.somaNeg ? topSoma / a.somaNeg : 0;
    if (a.negOrd.length >= 5) L.push(partTop >= 0.6 ? ['alta', 'Poucos casos concentram o rombo',
      `Os ${nTop} maiores saldos negativos (de ${a.negOrd.length}) respondem por ${pct(topSoma, a.somaNeg)} do total negativo. ${txtFundo}`]
      : ['media', 'Negativo espalhado pelo time',
      `Os ${nTop} maiores saldos negativos (de ${a.negOrd.length}) respondem só por ${pct(topSoma, a.somaNeg)} do total negativo: não são casos isolados, o débito vem de muita gente. ${txtFundo}`]);
    else if (abaixo100) L.push(['alta', 'Saldo negativo muito alto', txtFundo]);
    if (tot.folgasSemSaldo) L.push(['alta', 'Folgas concedidas sem saldo',
      `${tot.folgasSemSaldo} de ${tot.folgas} folgas pelo banco (${pct(tot.folgasSemSaldo, tot.folgas)}) saíram com o saldo já zerado ou negativo, em ${tot.folgasSemSaldoColab.size} colaboradores. Na prática, é adiantamento de folga: confirme se há acordo escrito e prazo para o colaborador repor as horas.`]);
    if (tot.faltas || tot.faltasMassa) L.push(['alta', 'Faltas debitadas do banco de horas',
      `${tot.faltas} faltas injustificadas viraram débito de ${horas(tot.faltasMin)} no banco` +
      (tot.faltasMassa ? `, fora ${tot.faltasMassa} faltas lançadas em lote (${a.diasMassa.map(dataBr).join(', ')}), que somam ${horas(tot.faltasMassaMin)} e parecem pendentes de justificativa (ponte/folga). ` : '. ') +
      `Falta injustificada normalmente é desconto em folha com reflexo no DSR, e não compensação por banco; vale validar o critério com o jurídico/contabilidade antes do fechamento.`]);
    if (cf.dia10) L.push(['alta', 'Jornada acima de 10 h',
      `${int0.format(cf.dia10)} dias (${pct(cf.dia10, cf.diasTrab)} dos trabalhados) passaram de 10 h, sendo ${int0.format(cf.dia12)} acima de 12 h. ${cf.dia10Sab * 2 < cf.dia10 ? `Só ${pct(cf.dia10Sab, cf.dia10)} foram em sábados: o excesso é rotina nos dias úteis.` : `${pct(cf.dia10Sab, cf.dia10)} foram em sábados.`} O limite diário da CLT é 8 h + 2 h extras.`]);
    if (cf.semInt || cf.intCurto) L.push(['media', 'Intervalo de almoço',
      `${[cf.semInt ? `${cf.semInt} ${cf.semInt > 1 ? 'jornadas' : 'jornada'} acima de 6 h sem marcação de intervalo (só entrada e saída)` : '', cf.intCurto ? `${cf.intCurto} ${cf.semInt ? '' : cf.intCurto > 1 ? 'jornadas ' : 'jornada '}com intervalo menor que 1 h` : ''].filter(Boolean).join(' e ')}. Sem o desconto do intervalo o banco pode estar creditando horas a mais e a empresa fica exposta à indenização do intervalo suprimido (CLT art. 71, §4º).`]);
    if (cf.ij) L.push(['media', 'Descanso entre jornadas',
      `${cf.ij} situações (${pct(cf.ij, cf.ijPares)} dos pares de dias seguidos) com menos de 11 h entre a saída e a próxima entrada, em ${cf.ijColab} colaboradores (CLT art. 66).`]);
    if (cf.seq.length) L.push(['media', 'Sete dias ou mais sem folga',
      `${cf.seq.length} ${cf.seq.length > 1 ? 'colaboradores trabalharam' : 'colaborador trabalhou'} ${LIM.seqDias} dias seguidos ou mais: ${cf.seq.sort((x, y) => y.seq - x.seq).slice(0, 4).map(c => esc(c.nome) + ' (' + c.seq + ')').join(', ')}${cf.seq.length > 4 ? ` e mais ${cf.seq.length - 4}` : ''}. Isso afeta o descanso semanal remunerado.`]);
    const cargosManual = cf.cargoManual.filter(Boolean), cargosImpar = cf.cargoImpar.filter(Boolean);   // cargo vazio no ponto não entra no texto
    if (cf.manual) L.push(['info', 'Marcações fora do relógio',
      `${pct(cf.manual, cf.marcas)} das marcações são manuais ou incluídas (M/I)${cf.manualColab ? `; ${cf.manualColab} ${cf.manualColab > 1 ? 'colaboradores têm' : 'colaborador tem'} mais da metade nessa condição` : ''}. ${cargosManual.length ? `${cargosManual.length > 1 ? 'Os cargos com mais marcações assim são' : 'O cargo com mais marcações assim é'} ${cargosManual.map(esc).join(' e ')}; em` : 'Em'} quem trabalha em campo isso pode ser esperado, nos demais vale auditar, porque marcação manual é a primeira a ser questionada numa fiscalização ou ação trabalhista.`]);
    if (cf.impar) L.push(['info', 'Marcações incompletas',
      `${cf.impar} ${cf.impar > 1 ? 'dias' : 'dia'} com número ímpar de marcações (falta uma batida)${cargosImpar.length ? `, principalmente em ${cargosImpar.map(esc).join(' e ')}` : ''}. O sistema não consegue fechar a jornada desses dias.`]);
    if (a.semSaldo.length) L.push(['info', 'Fora do banco de horas',
      `${a.semSaldo.length} colaborador(es) sem saldo no relatório: ${a.semSaldo.map(c => esc(c.nome)).join(', ')}. Confirme se estão em escala própria (ex.: 12x36) ou se faltou configurar o banco.`]);
    return L;
  }

  function montarInsights(a) {
    const nome = { alta: 'Prioridade alta', media: 'Atenção', info: 'Para conferir' };
    $('bhInsights').innerHTML = insights(a).map(([sev, tit, txt]) =>
      `<article class="bh-ins bh-ins--${sev}"><span class="bh-ins__tag">${nome[sev]}</span><h3>${esc(tit)}</h3><p>${txt}</p></article>`).join('');
  }

  function montarAreas(a) {
    const max = Math.max(1, ...a.areas.map(x => Math.abs(x.saldo)));
    const linhas = [...a.areas].sort((x, y) => x.saldo - y.saldo).map(x => {
      const w = Math.round(Math.abs(x.saldo) / max * 100);
      return `<tr><td>${esc(x.area)}</td><td class="r">${x.n}</td><td class="r">${x.neg}</td>
        <td class="bh-bar"><div class="bh-bar__trk"><div class="bh-bar__fill ${x.saldo < 0 ? 'is-neg' : 'is-pos'}" style="width:${w}%"></div></div></td>
        <td class="r ${cls(x.saldo)}">${horas(x.saldo)}</td><td class="r ${cls(x.saldo / x.n)}">${hm(x.saldo / x.n)}</td><td class="r">${horas(x.cred)}</td><td class="r">${int0.format(x.dia10)}</td></tr>`;
    }).join('');
    $('bhAreas').innerHTML = `<table class="bh-tab"><thead><tr><th>Área</th><th class="r">Pessoas</th><th class="r">Negativos</th><th>Saldo</th><th class="r">Total</th><th class="r">Média</th><th class="r">Extras no período</th><th class="r">Dias &gt;10 h</th></tr></thead><tbody>${linhas}</tbody></table>`;
  }

  function montarFaixas(a) {
    const max = Math.max(1, ...a.faixas.map(f => f.n));
    $('bhFaixas').innerHTML = a.faixas.map(f =>
      `<div class="bh-hist"><span class="bh-hist__l">${f.nome}</span><div class="bh-bar__trk"><div class="bh-bar__fill ${f.neg ? 'is-neg' : 'is-pos'}" style="width:${Math.round(f.n / max * 100)}%"></div></div><span class="bh-hist__n">${f.n}</span></div>`).join('');
  }

  function montarSemanas(a) {
    const max = Math.max(1, ...a.semanas.map(([, s]) => Math.max(s.cred, -(s.folga + s.falta + s.outros))));
    $('bhSemanas').innerHTML = `<div class="bh-sem">${a.semanas.map(([t, s]) => {
      const deb = s.folga + s.falta + s.outros, liq = s.cred + deb;
      const h = v => Math.round(Math.abs(v) / max * 110);
      return `<div class="bh-sem__col" title="Créditos ${horas(s.cred)} · folgas ${horas(s.folga)} · faltas ${horas(s.falta)} · outros ${horas(s.outros)}">
        <div class="bh-sem__plot"><div class="bh-sem__bar is-pos" style="height:${h(s.cred)}px"></div><div class="bh-sem__bar is-neg" style="height:${h(deb)}px"></div></div>
        <span class="bh-sem__liq ${cls(liq)}">${liq > 0 ? '+' : ''}${horas(liq)}</span><span class="bh-sem__d">${dataBr(t)}</span></div>`;
    }).join('')}</div><p class="bh-note"><i class="bh-dot is-pos"></i>horas extras creditadas <i class="bh-dot is-neg"></i>débitos (folgas pelo banco, faltas, atrasos). Rótulo: resultado líquido da semana, começando na segunda indicada.</p>`;
  }

  function topLista(cs, fmt, n) {
    return cs.slice(0, n || 6).map(c => `<li><a href="#" data-colab="${esc(c.n)}">${esc(c.nome)}</a><span>${fmt(c)}</span></li>`).join('') || '<li class="bh-note">Nenhum caso.</li>';
  }
  function montarConformidade(a) {
    const { cf, colabs } = a;
    const por = (campo) => colabs.filter(c => c[campo] > 0).sort((x, y) => y[campo] - x[campo]);
    const blocos = [
      ['Jornada acima de 10 h', cf.dia10, `${pct(cf.dia10, cf.diasTrab)} dos dias trabalhados`, por('dia10'), c => c.dia10 + ' dias'],
      ['Sem marcação de intervalo (> 6 h)', cf.semInt, 'só entrada e saída', por('semInt'), c => c.semInt + ' dias'],
      ['Intervalo menor que 1 h', cf.intCurto, 'jornadas com 4 marcações', por('intCurto'), c => c.intCurto + ' dias'],
      ['Interjornada <11h', cf.ij, `${pct(cf.ij, cf.ijPares)} dos pares de dias seguidos` + (cf.ijErro ? ` · ${cf.ijErro} com provável erro de marcação` : '') + (cf.ijImpar ? ` · ${cf.ijImpar} com batida faltando na véspera` : ''), por('ij'), c => c.ij + ' vezes',
        cf.ij ? '<button class="btn btn--outline btn--small" type="button" data-bh-exportar-ij style="margin-top:8px">Exportar lista</button>' : ''],
      ['Marcações incompletas', cf.impar, 'dia com batida faltando', por('impar'), c => c.impar + ' dias'],
      ['Mais de 50% de marcações M/I', cf.manualColab, 'colaboradores', colabs.filter(c => c.marcas && c.pctManual > .5).sort((x, y) => y.manuais - x.manuais), c => Math.round(c.pctManual * 100) + '%']
    ];
    $('bhConf').innerHTML = blocos.map(([tit, n, sub, lista, fmt, extra]) =>
      `<div class="bh-conf"><div class="bh-conf__h"><b>${int0.format(n)}</b><span>${tit}<small>${sub}</small></span></div><ul>${topLista(lista, fmt, 5)}</ul>${extra || ''}</div>`).join('');
  }

  // Planilha com todas as interjornadas abaixo de 11 h (gerada no navegador, nada é enviado para fora)
  function exportarInterjornada() {
    const a = analise;
    if (!a || !a.ijLista.length || !window.Xlsx || !window.Xlsx.criar) return;
    const cab = ['Colaborador', 'Cargo', 'Área', 'Dia da saída', 'Saída', 'Dia da entrada', 'Entrada', 'Descanso (h:mm)', 'Faltou para 11 h', 'Provável erro de marcação', 'Véspera com batida faltando', 'Observação'];
    const linhas = [...a.ijLista].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR') || x.t - y.t).map(x => {
      const dSai = x.t + Math.floor(x.sai / 1440);       // saída depois da meia-noite pertence ao dia seguinte
      return [x.nome, x.cargo, x.area, dataBrAno(dSai), hh(x.sai), dataBrAno(x.t + 1), hh(x.ent), hm(x.gap), hm(LIM.interjornada - x.gap), x.erro ? 'Sim' : '', x.imp ? 'Sim' : '', x.obs];
    });
    const url = URL.createObjectURL(window.Xlsx.criar([cab, ...linhas], { aba: 'Interjornada', largura: 22 }));
    const link = document.createElement('a');
    link.href = url; link.download = `interjornada_${dataBr(a.ini).replace('/', '')}-${dataBr(a.fim).replace('/', '')}.xlsx`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function montarRecomendacoes(a) {
    const { tot, cf } = a; const R = [];
    // cada recomendação só aparece quando os dados do arquivo mostram o problema; cargos e números vêm do relatório
    const nCred = a.cb.filter(c => c.situacao === 'credito').length;
    if (tot.folgas && tot.folgasSemSaldo) R.push(`<b>Congelar o crescimento do negativo:</b> só liberar folga pelo banco com saldo positivo suficiente (hoje ${tot.folgasSemSaldo} das ${tot.folgas} folgas saíram sem saldo). Bloqueio no sistema ou aprovação do gestor.`);
    if (a.negOrd.length) R.push(`<b>Auditar os maiores saldos negativos:</b> começar pelos ${Math.min(10, a.negOrd.length)} primeiros da lista. Separar o que é saldo herdado/erro de cadastro do que é falta lançada no banco, e definir caso a caso: acordo de reposição, abono formal ou ajuste contábil.`);
    if (tot.faltas || tot.faltasMassa) R.push(`<b>Tirar as faltas do banco:</b> tratar falta injustificada com desconto em folha e DSR` + (tot.faltasMassa ? `, e justificar os ${tot.faltasMassa} lançamentos em lote antes de fechar o mês.` : '.'));
    if (cf.dia10) R.push(`<b>Rever escala e horário de saída:</b> ${pct(cf.dia10, cf.diasTrab)} dos dias trabalhados passam de 10 h` + (cf.dia10Sab * 2 < cf.dia10 ? ', em sua maioria em dias úteis' : '') + (cf.satPico && cf.satPico.min > 0 ? `; o sábado de pico (${dataBr(cf.satPico.t)}) creditou ${horas(cf.satPico.min)}` : '') + '. Escalar mais gente em turnos menores em vez de estender quem já cumpriu a jornada.');
    if (nCred) R.push(`<b>Compensar os saldos positivos altos:</b> ${nCred} colaboradores acima de 40 h. Programar a folga antes do prazo do acordo de banco de horas vencer.`);
    const corr = [cf.semInt || cf.intCurto ? 'exigir o registro do intervalo' : '', cf.impar ? `tratar as batidas faltantes${cf.cargoImpar.length ? ' (' + cf.cargoImpar.map(esc).join(', ') + ')' : ''}` : '',
      cf.manualColab ? `auditar as marcações manuais${cf.cargoManual.length ? ' (' + cf.cargoManual.map(esc).join(', ') + ')' : ''}` : ''].filter(Boolean);
    if (corr.length) R.push(`<b>Corrigir a marcação:</b> ${corr.join(', ')}.`);
    R.push(`<b>Documentar o acordo:</b> deixar por escrito o prazo de compensação, o teto de horas e a regra para saldo negativo na rescisão. Esta análise não tem o acordo, então o prazo de vencimento por colaborador não foi calculado.`);
    $('bhRecom').innerHTML = R.map(r => `<li>${r}</li>`).join('');
  }

  // ---------- alerta de marcações suspeitas ----------
  function montarAlerta() {
    const a = analise, L = a.alertas;
    const cont = { alta: 0, media: 0, baixa: 0 }; L.forEach(x => cont[x.sev]++);
    const relevantes = L.filter(x => x.sev !== 'baixa');
    const pessoas = new Set(relevantes.map(x => x.n)).size;
    $('bhAlerta').hidden = !L.length;
    if (!L.length) return;
    $('bhAlerta').classList.toggle('is-ok', !relevantes.length);
    $('bhAlertaTit').textContent = relevantes.length
      ? `${int0.format(relevantes.length)} possíveis marcações erradas em ${pessoas} colaboradores`
      : 'Nenhuma marcação com erro provável';
    $('bhAlertaSub').textContent = `${cont.alta} de gravidade alta, ${cont.media} média e ${cont.baixa} baixa (padrões a conferir). Revise antes de fechar o banco de horas: erro de marcação vira crédito ou débito indevido.`;
    const porRegra = {}; L.forEach(x => { porRegra[x.k] = (porRegra[x.k] || 0) + 1; });
    $('bhAlertaRegras').innerHTML = Object.keys(REGRAS).filter(k => porRegra[k]).sort((x, y) => ['alta', 'media', 'baixa'].indexOf(REGRAS[x].sev) - ['alta', 'media', 'baixa'].indexOf(REGRAS[y].sev)).map(k =>
      `<button type="button" class="bh-regra ${SEV[REGRAS[k].sev][1]}" data-regra="${k}"><b>${porRegra[k]}</b> ${REGRAS[k].nome}</button>`).join('');
    $('bhAlertaRegraSel').innerHTML = '<option value="">Todas as regras</option>' + Object.keys(REGRAS).filter(k => porRegra[k]).map(k => `<option value="${k}"${est.regra === k ? ' selected' : ''}>${REGRAS[k].nome}</option>`).join('');
    $('bhAlertaSevSel').value = est.sevAl;
    montarAlertaTabela();
  }
  // Marcações suspeitas com a regra e a gravidade escolhidas na tela (a tabela e a exportação usam a mesma lista)
  function alertasFiltrados() {
    const ordSev = { alta: 0, media: 1, baixa: 2 };
    return analise.alertas.filter(x => (!est.regra || x.k === est.regra) &&
      (est.sevAl === 'todas' || (est.sevAl === 'alta' ? x.sev === 'alta' : est.sevAl === 'alta+media' ? x.sev !== 'baixa' : true)))
      .sort((x, y) => ordSev[x.sev] - ordSev[y.sev] || x.nome.localeCompare(y.nome, 'pt-BR') || x.t - y.t);
  }
  // Planilha das marcações suspeitas filtradas (gerada no navegador, nada é enviado para fora)
  function exportarSuspeitas() {
    if (!analise || !window.Xlsx || !window.Xlsx.criar) return;
    const L = alertasFiltrados();
    if (!L.length) return;
    const cab = ['Gravidade', 'Colaborador', 'Cargo', 'Área', 'Dia', 'Dia da semana', 'Regra', 'Detalhe'];
    const linhas = L.map(x => [SEV[x.sev][0], x.nome, x.cargo, x.area, dataBrAno(x.t), DOW[x.w], x.rn, x.det]);
    const url = URL.createObjectURL(window.Xlsx.criar([cab, ...linhas], { aba: 'Marcações suspeitas', largura: 22 }));
    const link = document.createElement('a');
    link.href = url; link.download = `marcacoes_suspeitas_${dataBr(analise.ini).replace('/', '')}-${dataBr(analise.fim).replace('/', '')}.xlsx`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function montarAlertaTabela() {
    const L = alertasFiltrados();
    $('bhAlertaExportar').disabled = !L.length;
    const MAX = 300;
    $('bhAlertRows').innerHTML = L.length ? L.slice(0, MAX).map(x =>
      `<tr data-colab="${esc(x.n)}"><td><span class="bh-chip ${SEV[x.sev][1]}">${SEV[x.sev][0]}</span></td><td>${esc(x.nome)}</td><td>${esc(x.area)}</td><td>${dataBr(x.t)} <small>${DOW[x.w]}</small></td><td>${esc(x.rn)}</td><td>${esc(x.det)}</td></tr>`).join('')
      : '<tr><td class="empty" colspan="6">Nenhuma ocorrência com esses filtros.</td></tr>';
    $('bhAlertaCont').textContent = L.length > MAX ? `mostrando ${MAX} de ${L.length} (filtre para ver o resto)` : `${L.length} ocorrências`;
  }

  // ---------- tabela de colaboradores ----------
  const SIT = { critico: ['Crítico', 'is-crit'], negativo: ['Negativo', 'is-neg'], ok: ['Equilibrado', 'is-ok'], credito: ['Crédito alto', 'is-cred'], sem: ['Sem banco', 'is-sem'] };
  const COLS = [
    ['nome', 'Colaborador', c => esc(c.nome), 'l'], ['cargo', 'Cargo', c => esc(c.cargo), 'l'], ['area', 'Área', c => esc(c.area), 'l'],
    ['saldoIni', 'Saldo início', c => hm(c.saldoIni), 'r'], ['cred', 'Extras (+)', c => hm(c.cred), 'r'], ['folgasMin', 'Folgas banco (−)', c => hm(c.folgasMin), 'r'],
    ['faltasMin', 'Faltas (−)', c => hm(c.faltasMin), 'r'], ['saldo', 'Saldo atual', c => `<b class="${cls(c.saldo)}">${hm(c.saldo)}</b>`, 'r'],
    ['var', 'Variação', c => `<span class="${cls(c.var)}">${hm(c.var)}</span>`, 'r'], ['dia10', 'Dias >10 h', c => c.dia10 || '', 'r'],
    ['ij', 'Interj. <11 h', c => c.ij || '', 'r'], ['suspeitas', 'Marc. suspeitas', c => c.suspeitas ? `<b class="bh-neg">${c.suspeitas}</b>` : '', 'r'], ['pctManual', 'Marc. M/I', c => c.marcas ? Math.round(c.pctManual * 100) + '%' : '–', 'r'],
    ['situacao', 'Situação', c => `<span class="bh-chip ${SIT[c.situacao][1]}">${SIT[c.situacao][0]}</span>`, 'l']
  ];
  function filtrados() {
    const b = norm(est.busca);
    return analise.colabs.filter(c => (!est.area || c.area === est.area) && (!est.situacao || c.situacao === est.situacao) &&
      (!b || norm(c.nome + c.cargo + c.area).includes(b)));
  }
  function ordenados() {                              // linhas da tabela: filtros e ordem atuais
    const { key, dir } = est.ordem;
    return filtrados().sort((x, y) => {
      const a = x[key], b = y[key];
      if (a == null && b == null) return 0; if (a == null) return 1; if (b == null) return -1;
      return (typeof a === 'string' ? a.localeCompare(b, 'pt-BR') : a - b) * dir;
    });
  }
  // Planilha da tabela de colaboradores como está na tela (gerada no navegador, nada é enviado para fora)
  function exportarColabs() {
    if (!analise || !window.Xlsx || !window.Xlsx.criar) return;
    const L = ordenados();
    if (!L.length) return;
    const cab = COLS.map(c => c[1]);
    const linhas = L.map(c => [c.nome, c.cargo, c.area, hm(c.saldoIni), hm(c.cred), hm(c.folgasMin), hm(c.faltasMin), hm(c.saldo), hm(c.var),
      c.dia10 || '', c.ij || '', c.suspeitas || '', c.marcas ? Math.round(c.pctManual * 100) + '%' : '–', SIT[c.situacao][0]]);
    const url = URL.createObjectURL(window.Xlsx.criar([cab, ...linhas], { aba: 'Colaboradores', largura: 18 }));
    const link = document.createElement('a');
    link.href = url; link.download = `banco_horas_colaboradores_${dataBr(analise.ini).replace('/', '')}-${dataBr(analise.fim).replace('/', '')}.xlsx`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function montarTabela() {
    if (!analise) return;
    const { key, dir } = est.ordem;
    const lista = ordenados();
    $('bhColabExportar').disabled = !lista.length;
    $('bhHead').innerHTML = COLS.map(([k, t, , al]) =>
      `<th class="${al === 'r' ? 'r' : ''}" data-k="${k}" aria-sort="${k === key ? (dir > 0 ? 'ascending' : 'descending') : 'none'}">${t}<span class="sort"></span></th>`).join('');
    $('bhRows').innerHTML = lista.length ? lista.map(c =>
      `<tr data-colab="${esc(c.n)}">${COLS.map(([, , f, al]) => `<td class="${al === 'r' ? 'r' : ''}">${f(c)}</td>`).join('')}</tr>`).join('')
      : `<tr><td class="empty" colspan="${COLS.length}">Nenhum colaborador com esses filtros.</td></tr>`;
    $('bhContagem').textContent = `${lista.length} de ${analise.colabs.length} colaboradores`;
  }

  // Pessoas do ponto que não estão no Cadastro de Colaboradores (C3.3, cad-ponto.js)
  function montarSemCad(a) {
    if (!window.CadPonto) return;
    let el = $('bhSemCad');
    if (!el) { el = document.createElement('div'); el.id = 'bhSemCad'; el.hidden = true; $('bhRows').closest('.table-wrap').after(el); }
    CadPonto.painel(el, a.colabs, renderTudo);
  }
  // cad-dados.js carrega depois desta página: refaz uma vez quando tudo estiver pronto
  window.addEventListener('load', () => { if (analise && window.CadPonto) renderTudo(); });

  // ---------- detalhe do colaborador ----------
  const TIPO = { trab: 'Trabalhado', domingo: 'Domingo', folga: 'Folga', feriado: 'Feriado', falta: 'Falta', banco: 'Folga pelo banco', atestado: 'Atestado', abono: 'Ausência abonada', ferias: 'Férias', licenca: 'Licença', curso: 'Curso', eleicao: 'Folga eleição', outra: 'Justificado', semreg: 'Sem registro' };
  function abrirDetalhe(nome) {
    const c = analise && analise.colabs.find(x => x.n === nome); if (!c) return;
    $('bhDlgTit').textContent = c.nome;
    $('bhDlgSub').textContent = `${c.cargo} · ${c.area}` + (c.adm ? ` · admissão ${c.adm}` : '');
    $('bhDlgResumo').innerHTML =
      `<span>Saldo início <b>${hm(c.saldoIni)}</b></span><span>Extras <b class="bh-pos">${hm(c.cred)}</b></span><span>Folgas banco <b class="bh-neg">${hm(c.folgasMin)}</b></span>` +
      `<span>Faltas <b class="bh-neg">${hm(c.faltasMin)}</b></span><span>Saldo atual <b class="${cls(c.saldo)}">${hm(c.saldo)}</b></span>`;
    $('bhDlgRows').innerHTML = c.rows.map(r => {
      const alertas = [r.f10 ? '>10 h' : '', r.fInt ? 'intervalo <1 h' : '', r.fSemInt ? 'sem intervalo' : '', r.fIj ? '<11 h entre jornadas' + (r.fIjErro ? ' (conferir saída da véspera)' : r.fIjImpar ? ' (véspera com batida faltando)' : '') : '', r.semSaldo ? 'sem saldo' : ''].filter(Boolean);
      const susp = (r.al || []).filter(x => x.sev !== 'baixa').map(x => `<span class="bh-chip ${SEV[x.sev][1]}" title="Possível marcação errada">⚠ ${x.nome}</span>`).join(' ');
      return `<tr><td>${dataBr(r.t)} <small>${DOW[r.w]}</small></td><td>${TIPO[r.k]}${r.k === 'falta' && analise.diasMassa.includes(r.t) ? ' <small>(lote)</small>' : ''}</td>
        <td>${r.p.map((x, i) => hh(x) + (r.m[i] && r.m[i] !== 'C' ? '<sup>' + r.m[i] + '</sup>' : '')).join(' · ')}</td><td class="r">${r.trab != null ? hm(r.trab) : ''}</td>
        <td class="r ${cls(r.b)}">${r.b != null ? hm(r.b) : ''}</td><td class="r">${r.s != null ? hm(r.s) : ''}</td><td>${susp} ${alertas.map(x => `<span class="bh-chip is-sem">${x}</span>`).join(' ')}</td></tr>`;
    }).join('');
    $('bhDlg').showModal();
  }

  // ---------- fluxo ----------
  function renderTudo() {
    const vazio = !dados || !dados.linhas || !dados.linhas.length;
    $('bhVazio').hidden = !vazio; $('bhConteudo').hidden = vazio;
    $('btnBhLimpar').hidden = vazio;
    if (vazio) { $('bhInfo').textContent = ''; analise = null; avisar(); return; }
    analise = analisar(dados.linhas);
    avisar();
    const a = analise;
    $('bhInfo').innerHTML = `Arquivo <b>${esc(dados.arquivo)}</b> · período <b>${dataBrAno(a.ini)}</b> a <b>${dataBrAno(a.fim)}</b> · ${a.quadro} colaboradores · lido em ${new Date(dados.lidoEm).toLocaleString('pt-BR')}` +
      (a.ultimoAberto && !est.incluirUltimo ? ` · <span class="bh-warn">${dataBr(a.ultima)} fora da análise (dia em andamento)</span>` : '');
    $('bhUltimoWrap').hidden = !a.ultimoAberto && !est.incluirUltimo;
    $('bhUltimoTxt').textContent = `Considerar ${dataBr(a.ultima)} (dia em andamento)`;
    const areas = [...new Set(a.colabs.map(c => c.area))].sort((x, y) => x.localeCompare(y, 'pt-BR'));
    $('bhArea').innerHTML = '<option value="">Todas as áreas</option>' + areas.map(x => `<option${x === est.area ? ' selected' : ''}>${esc(x)}</option>`).join('');
    montarAlerta(); montarKpis(a); montarInsights(a); montarAreas(a); montarFaixas(a); montarSemanas(a); montarConformidade(a); montarRecomendacoes(a); montarTabela(); montarSemCad(a);
  }

  function carregar(file) {
    $('bhStatus').textContent = 'Lendo o arquivo…';
    // devolve true/false: a leitura da nuvem só dá o cartão como aplicado se ele entrou
    return Util.lerTexto(file).then(txt => {
      const linhas = lerCartao(txt);
      dados = { lidoEm: new Date().toISOString(), arquivo: file.name, linhas };
      const ok = Util.salvar(KEY, dados);
      $('bhStatus').textContent = ok ? '' : 'Arquivo lido, mas o espaço do navegador está cheio: os dados valem só até fechar a página.';
      est.area = ''; est.situacao = ''; est.busca = ''; $('bhBusca').value = '';
      renderTudo();
      return true;
    }).catch(err => { $('bhStatus').textContent = err.message || 'Não foi possível ler o arquivo.'; return false; });
  }

  $('bhArquivo').addEventListener('change', e => { if (e.target.files[0]) carregar(e.target.files[0]); e.target.value = ''; });
  $('bhArea').addEventListener('change', e => { est.area = e.target.value; montarTabela(); });
  $('bhSituacao').addEventListener('change', e => { est.situacao = e.target.value; montarTabela(); });
  $('bhBusca').addEventListener('input', e => { est.busca = e.target.value; montarTabela(); });
  $('bhAlertaToggle').addEventListener('click', () => {
    const painel = $('bhAlertaPainel'); painel.hidden = !painel.hidden;
    $('bhAlertaToggle').textContent = painel.hidden ? 'Revisar marcações' : 'Ocultar lista';
  });
  $('bhAlertaRegras').addEventListener('click', e => {
    const b = e.target.closest('[data-regra]'); if (!b) return;
    est.regra = est.regra === b.dataset.regra ? '' : b.dataset.regra;
    if (REGRAS[est.regra] && REGRAS[est.regra].sev === 'baixa' && est.sevAl !== 'todas') est.sevAl = 'todas';
    $('bhAlertaPainel').hidden = false; $('bhAlertaToggle').textContent = 'Ocultar lista';
    $('bhAlertaRegraSel').value = est.regra; $('bhAlertaSevSel').value = est.sevAl; montarAlertaTabela();
  });
  $('bhAlertaRegraSel').addEventListener('change', e => { est.regra = e.target.value; montarAlertaTabela(); });
  $('bhAlertaSevSel').addEventListener('change', e => { est.sevAl = e.target.value; montarAlertaTabela(); });
  $('bhAlertaExportar').addEventListener('click', exportarSuspeitas);
  $('bhColabExportar').addEventListener('click', exportarColabs);
  $('bhUltimo').addEventListener('change', e => { est.incluirUltimo = e.target.checked; renderTudo(); });
  $('btnBhLimpar').addEventListener('click', () => {
    dados = null; try { localStorage.removeItem(KEY); } catch (e) { window.Util.falha('apagar o banco de horas salvo', e); }
    renderTudo();
  });
  $('bhHead').addEventListener('click', e => {
    const th = e.target.closest('th[data-k]'); if (!th) return;
    const k = th.dataset.k;
    est.ordem = { key: k, dir: est.ordem.key === k ? -est.ordem.dir : (['nome', 'cargo', 'area', 'situacao'].includes(k) ? 1 : (k === 'saldo' || k === 'saldoIni' || k === 'folgasMin' || k === 'faltasMin' || k === 'var' ? 1 : -1)) };
    montarTabela();
  });
  document.addEventListener('click', e => {
    if (e.target.closest('[data-bh-exportar-ij]')) { exportarInterjornada(); return; }
    const lk = e.target.closest('a[data-colab]');
    if (lk) { e.preventDefault(); abrirDetalhe(lk.dataset.colab); return; }
    const tr = e.target.closest('#bhRows tr[data-colab], #bhAlertRows tr[data-colab]');
    if (tr) abrirDetalhe(tr.dataset.colab);
  });
  $('bhDlgFechar').addEventListener('click', () => $('bhDlg').close());
  $('bhDlg').addEventListener('click', e => { if (e.target === $('bhDlg')) $('bhDlg').close(); });

  renderTudo();
  // Resumo para a página Início
  window.BancoHoras = {
    ler: lerCartao,
    aoMudar: f => { ouvinte = f; },
    carregar,
    resumo: () => !analise ? null : {
      arquivo: dados.arquivo, fim: analise.fim,
      criticos: analise.colabs.filter(c => c.situacao === 'critico').length,
      negativos: analise.neg.length, quadro: analise.quadro,
      suspeitas: analise.alertas.filter(x => x.sev !== 'baixa').length,
      colabSuspeitas: analise.colabs.filter(c => c.suspeitas > 0).length,
      semCadastro: window.CadPonto ? analise.colabs.filter(c => !c.cadastrado).length : null
    }
  };
})();
