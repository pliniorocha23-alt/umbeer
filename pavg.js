// Armazém > Controle de Estoque > PAVG: parque de ativos de giro (garrafeiras, barris, paletes, cilindros).
// Cheios = produtos retornáveis (RET na B_ProdutosCSC) com saldo na Grade Cora, convertidos em garrafeiras/barris.
// Inventário = relatório 02.05.02 (saldo do sistema x contagem física, por depósito). Quantidade "CX/UN" = CX + UN/fator.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const n0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const KEY = 'marcacao_inv_020502';
  const KEY_ANT = 'marcacao_inv_020502_ant';   // inventário anterior: só o total por ativo, para comparar

  // Grupos de ativo. ativo = nome do ativo no 02.05.02; cheio = nome do produto retornável; por = ativos por unidade da Grade
  const GRUPOS = [
    { id: 'g600', nome: 'Garrafeira 600 ml (24)', ativo: /GARRAFEIRA PLAST.*600ML/, cheio: /600 ?ML/, por: { Dz: 0.5, cx: 1 } },
    { id: 'g1l', nome: 'Garrafeira 1 L (12)', ativo: /GARRAFEIRA PLAST.*\b1L\b/, cheio: /\b1L\b/, por: { Dz: 1, cx: 1 } },
    { id: 'g300', nome: 'Garrafeira 300 ml (23)', ativo: /GARRAFEIRA PLAST.*30[0O]ML/, cheio: /300 ?ML/, por: { cx: 1 } },
    { id: 'b50', nome: 'Barril 50 L', ativo: /BARRIL.*50L/, cheio: /(BARRIL|KEG).*50L/, por: { L: 1 / 50, un: 1 } },
    { id: 'b30', nome: 'Barril 30 L', ativo: /BARRIL.*30L/, cheio: /(BARRIL|KEG).*30L/, por: { L: 1 / 30, un: 1 } },
    { id: 'pal', nome: 'Paletes de madeira', ativo: /PALETE/ },
    { id: 'co2', nome: 'Cilindro CO₂ 6 kg', ativo: /CILINDRO CO2/ }
  ];
  // o barril entra antes da garrafeira para o "50L" não cair em outro grupo
  const ORDEM_CHEIO = ['b50', 'b30', 'g300', 'g1l', 'g600'];
  const grupoAtivo = nome => GRUPOS.find(g => g.ativo && g.ativo.test(nome.toUpperCase()));
  const grupoCheio = nome => ORDEM_CHEIO.map(id => GRUPOS.find(g => g.id === id)).find(g => g.cheio.test(nome.toUpperCase()));

  let inv = null;      // { lidoEm, itens: [{ dep, cod, nome, un, saldo, inv }] }
  try { inv = JSON.parse(localStorage.getItem(KEY)); } catch (e) { window.Util.falha('ler o inventário 02.05.02 salvo', e); }
  let ant = null;      // { lidoEm, grupos: { idDoGrupo: inventário } }
  try { ant = JSON.parse(localStorage.getItem(KEY_ANT)); } catch (e) { window.Util.falha('ler o inventário 02.05.02 anterior', e); }
  if (ant && (!ant.grupos || typeof ant.grupos !== 'object')) ant = null;
  let grade = null;
  const dep = '01';   // revenda
  // contagem por ativo de giro (depósito 01), usada para guardar o inventário anterior
  const porGrupo = itens => {
    const t = {};
    itens.filter(i => i.dep === dep && !i.ret).forEach(i => { const g = grupoAtivo(i.nome); if (g) t[g.id] = (t[g.id] || 0) + i.inv; });
    return t;
  };
  let ult = null;      // última tabela montada (para exportar)
  let soDiv = false;   // filtro "só divergências"
  const TOL = 0.05;    // abaixo disso a diferença é arredondamento
  const diverge = d => d != null && Math.abs(d) > TOL;

  const qtd = (txt, fator) => {
    const m = /^\s*([\d.]+)\/(\d+)\s*(-?)/.exec(String(txt || ''));
    if (!m) return 0;
    const v = Number(m[1].replace(/\./g, '')) + (fator > 1 ? Number(m[2]) / fator : 0);
    return m[3] ? -v : v;
  };

  function ler(text) {
    const linhas = text.replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim()).map(l => l.split(';'));
    const head = (linhas.shift() || []).map(norm);
    const col = n => head.indexOf(n);
    const C = { dep: col('deposito'), cod: col('produto'), nome: col('descricao'), un: col('unidade'), saldo: col('saldoatual'), inv: col('inventario'), fator: col('fator') };
    if (Object.values(C).some(i => i < 0)) throw new Error('Este arquivo não parece o relatório 02.05.02 (faltam as colunas Deposito, Produto, Saldo Atual, Inventario ou Fator).');
    const produtos = window.PRODUTOS || {};
    const itens = [];
    linhas.forEach(r => {
      const cod = String(parseInt(r[C.cod], 10));
      if (cod === 'NaN') return;
      const nome = String(r[C.nome] || '').trim();
      const ret = (produtos[cod] || {}).ret === 'RET';
      if (!ret && !grupoAtivo(nome)) return;
      const fator = Number(String(r[C.fator] || '').trim()) || 1;
      itens.push({ dep: String(r[C.dep]).trim(), cod, nome, un: String(r[C.un] || '').trim(), saldo: qtd(r[C.saldo], fator), inv: qtd(r[C.inv], fator), ret });
    });
    if (!itens.length) throw new Error('Nenhum ativo de giro nem produto retornável no 02.05.02.');
    return itens;
  }

  async function carregar(file) {
    const itens = ler(await window.Util.lerTexto(file));
    // o inventário que estava na tela vira o "anterior"; reenviar o mesmo arquivo não troca o anterior
    if (inv && Array.isArray(inv.itens) && JSON.stringify(inv.itens) !== JSON.stringify(itens)) {
      ant = { lidoEm: inv.lidoEm, grupos: porGrupo(inv.itens) };
      window.Util.salvar(KEY_ANT, ant);
    }
    inv = { lidoEm: new Date().toISOString(), itens };
    window.Util.salvar(KEY, inv);
    render();
    return { itens: itens.length };
  }

  function render() {
    const kp = $('pavgKpis'), tb = $('pavgGrupos'), dt = $('pavgItens'), fonte = $('pavgFonte');
    if (!kp) return;
    const produtos = window.PRODUTOS || {};
    if (!grade || !inv) {
      const falta = [!grade && 'Grade Cora', !inv && '02.05.02'].filter(Boolean).join(' e ');
      kp.innerHTML = ''; tb.innerHTML = ''; dt.innerHTML = '';
      ult = null; barra(0, 0);
      fonte.classList.remove('data-info--warn');
      fonte.innerHTML = `<b>Faltam dados</b> · envie ${esc(falta)} pelo botão de upload.`;
      return;
    }
    const noDep = i => i.dep === dep;

    // ativos (02.05.02) e cheios (Grade Cora) por grupo
    const G = {};
    GRUPOS.forEach(g => { G[g.id] = { g, cheios: 0, saldo: 0, inv: 0, ant: ant && ant.grupos[g.id] != null ? Number(ant.grupos[g.id]) : null }; });
    inv.itens.filter(i => noDep(i) && !i.ret).forEach(i => { const g = grupoAtivo(i.nome); if (g) { G[g.id].saldo += i.saldo; G[g.id].inv += i.inv; } });
    const cheios = [];
    Object.keys(grade).forEach(cod => {
      const p = grade[cod], cad = produtos[cod] || {};
      if (cad.ret !== 'RET' || !(p.saldo > 0)) return;
      const g = grupoCheio(p.nome || cad.nome || '');
      const eq = g && g.por && g.por[p.unidade] != null ? p.saldo * g.por[p.unidade] : null;
      if (g && eq != null) G[g.id].cheios += eq;
      // motivo = por que o produto retornável não entrou na soma das cheias
      const motivo = eq != null ? '' : !g ? 'grupo não reconhecido pelo nome' : `unidade ${p.unidade || 'em branco'} sem conversão`;
      cheios.push({ cod, nome: p.nome || cad.nome || cod, un: p.unidade, saldo: p.saldo, g, eq, motivo });
    });
    const fora = cheios.filter(c => c.motivo).sort((a, b) => b.saldo - a.saldo);

    // diferença inventário − cheias em texto curto (vazias e fora do giro)
    const mais = d => Math.abs(d) <= TOL ? 'igual às cheias' : `${d > 0 ? '+' : ''}${n0.format(d)} vs cheias`;
    const L = GRUPOS.map(g => G[g.id]);
    const tot = id => (G[id].inv);
    kp.innerHTML = [
      ['Garrafeiras (inventário)', n0.format(tot('g600') + tot('g1l') + tot('g300')), `contagem 02.05.02 · ${mais(tot('g600') + tot('g1l') + tot('g300') - (G.g600.cheios + G.g1l.cheios + G.g300.cheios))}`],
      ['Garrafeiras cheias', n0.format(G.g600.cheios + G.g1l.cheios + G.g300.cheios), 'produto retornável na Grade Cora'],
      ['Barris (inventário)', n0.format(tot('b50') + tot('b30')), `${n0.format(G.b50.cheios + G.b30.cheios)} cheios na Grade · ${mais(tot('b50') + tot('b30') - (G.b50.cheios + G.b30.cheios))}`],
      ['Paletes (inventário)', n0.format(tot('pal')), G.pal.saldo || G.pal.inv ? (diverge(G.pal.inv - G.pal.saldo) ? `sistema ${n0.format(G.pal.saldo)} · diferença ${n1.format(G.pal.inv - G.pal.saldo)}` : 'madeira · igual ao sistema') : 'madeira'],
      // cilindro de CO₂: só aparece quando o 02.05.02 traz o ativo (saldo ou contagem)
      ...(G.co2.inv || G.co2.saldo ? [['Cilindros CO₂ (inventário)', n0.format(tot('co2')), diverge(G.co2.inv - G.co2.saldo) ? `sistema ${n0.format(G.co2.saldo)} · diferença ${n1.format(G.co2.inv - G.co2.saldo)}` : '6 kg · igual ao sistema']] : [])
    ].map(([t, v, s]) => `<div class="kpi"><span class="kpi__label">${esc(t)}</span><strong class="kpi__value">${esc(v)}</strong><span class="kpi__sub">${esc(s)}</span></div>`).join('');

    const dif = (a, b) => { const d = a - b; return `<span class="${d < -0.05 ? 'cut' : ''}">${d > 0.05 ? '+' : ''}${n1.format(d)}</span>`; };
    tb.innerHTML = L.filter(x => x.saldo || x.inv || x.cheios || x.ant).map(x => `<tr${diverge(x.inv - x.saldo) ? ' class="pavg-div"' : ''}>
      <td><b>${esc(x.g.nome)}</b></td>
      <td class="num">${x.g.cheio ? n1.format(x.cheios) : '<span class="muted">-</span>'}</td>
      <td class="num"><b>${n1.format(x.inv)}</b></td>
      <td class="num">${x.g.cheio ? dif(x.inv, x.cheios) : '<span class="muted">-</span>'}</td>
      <td class="num">${n1.format(x.saldo)}</td>
      <td class="num">${dif(x.inv, x.saldo)}</td>
      <td class="num">${x.ant != null ? n1.format(x.ant) : '<span class="muted">-</span>'}</td>
      <td class="num">${x.ant != null ? dif(x.inv, x.ant) : '<span class="muted">-</span>'}</td></tr>`).join('');

    // detalhe: ativos do 02.05.02 e produtos retornáveis (Grade x inventário do próprio produto)
    const invDe = cod => inv.itens.filter(i => i.cod === cod && noDep(i)).reduce((t, i) => t + i.inv, 0);
    const saldoDe = cod => { const l = inv.itens.filter(i => i.cod === cod && noDep(i)); return l.length ? l.reduce((t, i) => t + i.saldo, 0) : null; };
    const linhas = [];
    inv.itens.filter(i => noDep(i) && !i.ret && grupoAtivo(i.nome) && (i.saldo || i.inv)).forEach(i => linhas.push(
      { cod: i.cod, nome: i.nome, tipo: 'Ativo', g: grupoAtivo(i.nome).nome, un: i.un, grade: grade[i.cod] ? grade[i.cod].saldo : null, saldo: i.saldo, inv: i.inv, dep: i.dep }));
    cheios.forEach(c => linhas.push({ cod: c.cod, nome: c.nome, tipo: 'Cheio', g: c.motivo ? 'Fora das cheias: ' + c.motivo : c.g.nome, motivo: c.motivo, un: c.un, grade: c.saldo, saldo: saldoDe(c.cod), inv: invDe(c.cod), dep: '' }));
    linhas.sort((a, b) => a.tipo.localeCompare(b.tipo) || a.g.localeCompare(b.g, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR'));
    // divergência = contagem (inventário) diferente do saldo do sistema, os dois do 02.05.02 (mesma unidade);
    // produto cheio que não está no 02.05.02 fica sem marcação (não houve contagem)
    linhas.forEach(r => { r.dif = r.inv - (r.tipo === 'Cheio' ? r.grade : r.saldo); r.difSis = r.saldo != null ? r.inv - r.saldo : null; r.div = diverge(r.difSis); });
    L.forEach(x => { x.div = diverge(x.inv - x.saldo); });
    ult = { L: L.filter(x => x.saldo || x.inv || x.cheios || x.ant), linhas };
    const nDiv = linhas.filter(r => r.div).length;
    // maior divergência (em módulo), citada na barra acima do detalhe
    const maior = linhas.filter(r => r.div).reduce((m, r) => !m || Math.abs(r.difSis) > Math.abs(m.difSis) ? r : m, null);
    barra(linhas.length, nDiv, maior);
    // só divergências: maior diferença (inventário − sistema, em módulo) primeiro
    const vis = soDiv && nDiv ? linhas.filter(r => r.div).sort((a, b) => Math.abs(b.difSis) - Math.abs(a.difSis)) : linhas;
    dt.innerHTML = vis.map(r => `<tr${r.div ? ' class="pavg-div"' : ''}>
      <td title="${esc(r.nome)}">${esc(r.cod)} - ${esc(r.nome)}</td>
      <td>${r.tipo}</td>
      <td${r.motivo ? ' title="' + esc(r.g) + '"' : ''}>${r.motivo ? '<span><span class="cut">Fora das cheias</span> ' + esc(r.motivo) + '</span>' : esc(r.g)}</td>
      <td class="num">${r.grade != null ? n1.format(r.grade) + ' <span class="muted">' + esc(r.un) + '</span>' : '<span class="muted">-</span>'}</td>
      <td class="num">${r.saldo != null ? n1.format(r.saldo) : '<span class="muted">-</span>'}</td>
      <td class="num">${n1.format(r.inv)}</td>
      <td class="num">${r.tipo === 'Cheio' ? dif(r.inv, r.grade) : dif(r.inv, r.saldo)}</td></tr>`).join('');

    const dataInv = new Date(inv.lidoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    // aviso: retornável com saldo na Grade que não entrou nas cheias (antes sumia do total sem aviso)
    const aviso = !fora.length ? '' : `<b>${fora.length} ${fora.length > 1 ? 'produtos retornáveis com saldo na Grade ficaram' : 'produto retornável com saldo na Grade ficou'} fora das cheias</b> (o total de cheias está menor): ` +
      fora.slice(0, 5).map(c => `${esc(c.cod)} - ${esc(c.nome)}, ${n1.format(c.saldo)} ${esc(c.un || '')} (${esc(c.motivo)})`).join('; ') +
      (fora.length > 5 ? `; e mais ${fora.length - 5} no detalhe` : '') + '.<br>';
    // aviso: 02.05.02 enviado há 7 dias ou mais (a contagem pode não valer mais)
    const dias = Math.floor((Date.now() - new Date(inv.lidoEm).getTime()) / 864e5);
    const velho = dias >= 7 ? `<b>O 02.05.02 foi enviado há ${dias} dias</b>: a contagem pode estar desatualizada.<br>` : '';
    fonte.classList.toggle('data-info--warn', fora.length > 0 || !!velho);
    fonte.innerHTML = velho + aviso + `Cheias = saldo da <b>Grade Cora</b> dos produtos retornáveis (RET), convertido em garrafeiras (600 ml: 2 dz = 1 garrafeira) e barris. Inventário = contagem do <b>02.05.02</b> (enviado em ${dataInv}), depósito 01. Diferença = inventário − cheias (garrafeiras vazias e fora do giro) ou − saldo do sistema.` +
      (ant ? ` Anterior = 02.05.02 enviado em ${new Date(ant.lidoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}; variação = inventário − anterior.` : ' O inventário anterior aparece a partir do próximo 02.05.02 enviado.') +
      (!inv.itens.some(i => noDep(i)) ? ` <b>Este 02.05.02 não traz o depósito 01</b> (só ${esc([...new Set(inv.itens.map(i => i.dep))].sort().join(', ') || 'nenhum')}): os números acima ficam zerados. Gere o relatório incluindo o depósito 01.` :
        inv.itens.some(i => !i.ret && noDep(i)) ? '' : ' <b>Este 02.05.02 não traz garrafeiras, barris vazios nem paletes no depósito 01</b>: gere o relatório incluindo os ativos de giro.');
  }

  // barra acima do detalhe: contagem de divergências, filtro e exportação
  function barra(total, nDiv, maior) {
    const txt = $('pavgDivTxt'), chk = $('pavgSoDiv'), btn = $('btnPavgExportar');
    if (!txt) return;
    txt.innerHTML = !total ? '' : nDiv ? (total === 1 ? 'O único item tem contagem diferente do saldo do 02.05.02.' : `<b>${nDiv}</b> de ${total} itens com contagem diferente do saldo do 02.05.02.`) + (maior ? ` Maior: ${esc(maior.cod)} - ${esc(maior.nome)} (<span class="${maior.difSis < 0 ? 'cut' : ''}">${maior.difSis > 0 ? '+' : ''}${n1.format(maior.difSis)}</span>).` : '') : (total === 1 ? 'Contagem igual ao saldo do 02.05.02 no único item.' : `Contagem igual ao saldo do 02.05.02 nos ${total} itens.`);
    chk.disabled = !nDiv; if (!nDiv) { soDiv = false; chk.checked = false; }
    btn.disabled = !total;
  }

  // Exporta o resumo por ativo e o detalhe em .xlsx (tudo gerado no navegador)
  function exportar() {
    if (!ult || !window.Xlsx || !window.Xlsx.criar) return;
    const r1 = v => v == null ? '' : Math.round(v * 10) / 10;
    const linhas = [['Ativo de giro', 'Cheios na Grade Cora', 'Inventário 02.05.02', 'Inventário − cheios', 'Saldo do sistema', 'Inventário − sistema', 'Divergência', 'Inventário anterior', 'Variação']];
    ult.L.forEach(x => linhas.push([x.g.nome, x.g.cheio ? r1(x.cheios) : '', r1(x.inv), x.g.cheio ? r1(x.inv - x.cheios) : '', r1(x.saldo), r1(x.inv - x.saldo), x.div ? 'Sim' : '', r1(x.ant), x.ant != null ? r1(x.inv - x.ant) : '']));
    linhas.push([], ['Código', 'Produto', 'Tipo', 'Grupo', 'Unidade', 'Grade Cora', 'Saldo 02.05.02', 'Inventário', 'Diferença', 'Inventário − sistema', 'Divergência']);
    ult.linhas.forEach(r => linhas.push([/^\d+$/.test(r.cod) ? Number(r.cod) : r.cod, r.nome, r.tipo, r.g, r.un, r1(r.grade), r1(r.saldo), r1(r.inv), r1(r.dif), r1(r.difSis), r.div ? 'Sim' : '']));
    const d = new Date(inv.lidoEm), p = n => String(n).padStart(2, '0');
    const url = URL.createObjectURL(window.Xlsx.criar(linhas, { aba: 'PAVG', largura: 20 }));
    const link = document.createElement('a');
    link.href = url; link.download = `PAVG ${p(d.getDate())}.${p(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}.xlsx`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function iniciar() {
    if (!$('pavgGrupos')) return;
    if ($('btnPavgExportar')) {
      $('btnPavgExportar').addEventListener('click', exportar);
      $('pavgSoDiv').addEventListener('change', e => { soDiv = e.target.checked; render(); });
    }
    render();
  }
  function atualizar(g) { grade = g; render(); }

  window.Pavg = { carregar, atualizar, iniciar, ler };
})();
