// Página Início: painel do dia com o que o portal já calcula (bases enviadas, puxada, Atlas, Gente).
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const n1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const hora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const diaChave = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

  // Bases: [chave do upload, nome, precisa ser do dia]
  const BASES = [['grade', 'Grade Cora', true], ['atlas', 'Listagem de pedidos Atlas', true], ['corte', 'Corte O9', true],
                 ['malha', 'Relatório de Malha', true], ['pedidos', 'Consulta pedidos CORA', false], ['tri', '05.12 (vendas)', false]];

  const kpi = (rotulo, valor, sub, cls) => `<div class="kpi ${cls || ''}"><span class="kpi__label">${esc(rotulo)}</span><span class="kpi__value">${valor}</span><span class="kpi__sub">${sub || ''}</span></div>`;

  function proximaPuxada() {
    const s = window.PedidosTransito && window.PedidosTransito.dataPuxada();
    return s || '';
  }

  // Frota: checklists de hoje no relatório guardado (leitura da análise de frota-relatorio.js; nada é recalculado aqui)
  function avisoFrota() {
    const FR = window.FrotaRelatorio;
    if (!FR || !window.Util || !Util.lerSalvo) return '';
    let dado;
    try { dado = Util.lerSalvo(FR.CHAVE, { v: 1, checklists: [] }, v => Util.objeto(v) && Array.isArray(v.checklists)); } catch (e) { return ''; }
    const todos = dado.checklists || [];
    if (!todos.length) return '';
    const d = new Date(), p2 = n => String(n).padStart(2, '0');
    const hojeIso = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    const doDia = todos.filter(c => String(c.dexec).slice(0, 10) === hojeIso);
    const link = ' <a href="#frota-checklist">abrir</a>';
    if (!doDia.length) {
      const ult = todos.map(c => String(c.dexec).slice(0, 10)).filter(Boolean).sort().pop() || '';
      const br = ult ? `${ult.slice(8, 10)}/${ult.slice(5, 7)}` : '';
      return `<div class="ini-aviso"><b>Frota:</b> nenhum checklist de hoje no relatório${br ? ` (o último é de ${esc(br)})` : ''}.${link}</div>`;
    }
    const an = FR.analisar(doDia).an, nl = an.filter(a => a.resultado === 'Não liberar');
    const placas = [...new Set(nl.map(a => a.c.placa))].join(', ');
    return `<div class="ini-aviso${nl.length ? ' ini-aviso--neg' : ''}"><b>Frota:</b> ${doDia.length} checklist${doDia.length === 1 ? '' : 's'} de hoje${nl.length ? ` · <b class="ini-neg">não liberar: ${esc(placas)}</b>` : ' · nenhum veículo para não liberar'}.${link}</div>`;
  }

  // Cadastro: pessoas do relatório do ponto que não estão no Cadastro de Colaboradores (só leitura do resumo do Banco de Horas)
  function avisoCadastro(bh) {
    if (!bh || bh.semCadastro == null || !bh.semCadastro) return '';
    const n = bh.semCadastro;
    return `<div class="ini-aviso"><b>Cadastro:</b> ${n} ${n === 1 ? 'pessoa do ponto sem cadastro' : 'pessoas do ponto sem cadastro'} de ${bh.quadro}. <a href="#banco-horas">cadastrar</a></div>`;
  }

  function render(ctx) {
    const box = $('inicioConteudo');
    if (!box) return;
    const hoje = diaChave(new Date());
    const ult = ctx.ultimos || {};

    // Bases do dia
    const pend = [];
    const linhasBases = BASES.map(([k, nome, doDia]) => {
      const u = ult[k];
      let tag, txt;
      if (!u) { tag = 'is-pend'; txt = 'nunca enviado'; if (doDia) pend.push([k, `${nome} não enviado`]); }
      else {
        const d = new Date(u.at), ok = diaChave(d) === hoje;
        txt = hora.format(d);
        if (!doDia) tag = 'is-neutro';
        else if (ok) tag = 'is-ok';
        else { tag = 'is-pend'; pend.push([k, `${nome} é de ${hora.format(d).slice(0, 5)}`]); }
      }
      return `<li class="${tag}"><span>${esc(nome)}</span><b>${esc(txt)}</b></li>`;
    }).join('');
    // Malha enviada hoje, mas de uma puxada que já passou
    const md = String(ctx.malhaData || '').split('/').map(Number);
    if (md[2] && !pend.some(p => p[0] === 'malha') && new Date(md[2], md[1] - 1, md[0]) < new Date().setHours(0, 0, 0, 0))
      pend.push(['malha', `Relatório de Malha é da puxada de ${String(ctx.malhaData).slice(0, 5)}, que já passou`]);

    // Puxada
    const rows = ctx.rows || [];
    const prev = ctx.modo === 'previsao';
    const vistos = new Set();
    const baixos = prev ? rows.filter(r => r.status === 'baixo' && !vistos.has(r.cod) && vistos.add(r.cod)).length : null;
    const co = window.Cotas && window.Cotas.resumo ? window.Cotas.resumo() : null;
    const fabs = co && co.fabricas.length
      ? co.fabricas.map(f => `<li><span>${esc(f.cod ? f.cod + ' · ' : '')}${esc(f.nome)}</span><b>${n0.format(f.pl)} PL <small>(${n1.format(f.pl / co.cap)} carro)</small></b></li>`).join('')
      : '<li class="is-neutro"><span>Sem linhas na cota</span><b>-</b></li>';

    // Atlas
    const dias = window.PedidosTransito && window.PedidosTransito.porDia ? window.PedidosTransito.porDia() : [];
    const atlas = dias.length
      ? dias.map(d => `<li><span>${esc(d.data.slice(0, 5))} <small>${esc(d.rel)}</small></span><b>${n1.format(d.pl)} PL</b></li>`).join('')
      : '<li class="is-neutro"><span>Sem listagem do Atlas</span><b>-</b></li>';

    // Gente
    const bh = window.BancoHoras && window.BancoHoras.resumo ? window.BancoHoras.resumo() : null;

    box.innerHTML = `
      <div class="ini-hero"><img class="ini-selo" src="assets/selo-dpo-2026.jpg" alt="Qualificada DPO 2026 · Operação DPO UMBEER 2026"></div>
      ${dashVolume(ctx.tri, ctx.ultimos)}
      ${dashMarcas(ctx.tri)}
      <div class="ini-topo">
        <div><span class="ini-rot">Próxima puxada</span><b class="ini-data">${esc(proximaPuxada() || '-')}</b></div>
        <div><span class="ini-rot">Cota no Teams</span><b class="ini-data">até 09h30</b></div>
      </div>
      ${pend.length ? `<div class="ini-aviso"><b>Pendências:</b> ${pend.map(([k, t]) => `${esc(t)} <a href="#puxada" data-aba="estoque" data-upload="${k}">enviar</a>`).join(' · ')}</div>` : ''}
      ${avisoFrota()}
      ${avisoCadastro(bh)}
      ${window.CadPainel ? window.CadPainel.html(ctx) : ''}
      <div class="ini-grade">
        <section class="ini-bloco"><h3>Bases do dia</h3><ul class="ini-lista">${linhasBases}</ul></section>
        <section class="ini-bloco"><h3>Cota por fábrica</h3><ul class="ini-lista">${fabs}</ul>
          ${co ? `<p class="ini-nota">${co.itens} linha${co.itens === 1 ? '' : 's'}, ${n0.format(co.pl)} PL no total${co.acimaMalha ? ` · <b class="ini-neg">${co.acimaMalha} acima da malha</b>` : ''}</p>` : ''}
          <a class="ini-link" href="#puxada" data-aba="cotas">Abrir cotas</a></section>
        <section class="ini-bloco"><h3>Pedidos no Atlas</h3><ul class="ini-lista">${atlas}</ul>
          <a class="ini-link" href="#puxada" data-aba="transito">Ver pedidos em trânsito</a></section>
      </div>
      <div class="kpis ini-kpis">
        ${kpi('Estoque baixo', baixos == null ? '-' : n0.format(baixos), prev ? 'produtos com menos de 3 dias' : 'envie a Grade e o CORA', baixos ? 'kpi--neg' : '')}
        ${kpi('Itens com corte no O9', co && co.corte != null ? n0.format(co.corte) : '-', co && co.corte != null ? 'no último Corte O9' : 'sem Corte O9')}
        ${kpi('Banco de horas crítico', bh ? n0.format(bh.criticos) : '-', bh ? `de ${bh.quadro} colaboradores · ${bh.negativos} negativos` : 'sem relatório do ponto', bh && bh.criticos ? 'kpi--neg' : '')}
        ${kpi('Marcações de ponto suspeitas', bh ? n0.format(bh.suspeitas) : '-', bh ? `${bh.colabSuspeitas} colaboradores` : 'sem relatório do ponto', bh && bh.suspeitas ? 'kpi--neg' : '')}
      </div>
      <nav class="ini-atalhos" aria-label="Atalhos">
        <a class="btn btn--outline btn--small" href="#puxada">Gestão de Puxada</a>
        <a class="btn btn--outline btn--small" href="#roteirizacao">Roteirização</a>
        <a class="btn btn--outline btn--small" href="#banco-horas">Banco de Horas</a>
      </nav>`;
  }


  // Volume entregue no ano (05.12): uma imagem só, em SVG. Valores do 05.12 já estão em HL.
  const MESES_ATUAL = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  function dashVolume(tri, ultimos) {
    if (!tri || !tri.meses || !tri.meses.length) return '<div class="ini-vol ini-vol--vazio">Envie o 05.12 para ver o volume entregue no ano.</div>';
    const prod = window.PRODUTOS || {};
    const ano = ultimos && ultimos.tri ? new Date(ultimos.tri.at).getFullYear() : new Date().getFullYear();
    const mesAtual = MESES_ATUAL[new Date().getMonth()];
    const meses = tri.meses;
    const porMes = meses.map((_, k) => Object.values(tri.porCodigo).reduce((t, v) => t + (v[k] || 0), 0));
    const total = porMes.reduce((a, b) => a + b, 0);
    const media = total / meses.length;
    const nFech = porMes.length - (meses[meses.length - 1] === MESES_ATUAL[new Date().getMonth()] ? 1 : 0);
    const iMax = porMes.slice(0, nFech || 1).reduce((m, v, k, a) => v > a[m] ? k : m, 0);
    const ult = porMes[porMes.length - 1], ant = porMes.length > 1 ? porMes[porMes.length - 2] : null;
    const emCurso = meses[meses.length - 1] === mesAtual;
    // fechados (sem o mês em curso) para a variação
    const fech = emCurso ? porMes.slice(0, -1) : porMes;
    const vUlt = fech[fech.length - 1], vAnt = fech.length > 1 ? fech[fech.length - 2] : null;
    const varp = vAnt ? (vUlt / vAnt - 1) : null;
    const prods = Object.entries(tri.porCodigo).map(([c, v]) => ({ nome: (prod[c] || {}).nome || c, v: v.reduce((a, b) => a + b, 0) }))
      .sort((a, b) => b.v - a.v).slice(0, 7);
    const W = 1000, H = 470, ouro = '#b08240', ouroEsc = '#7a5424', claro = '#e6d3b0';
    const f = n => n0.format(Math.round(n));
    let g = `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="#fff" stroke="#ebe4d8"/>
      <text x="32" y="46" font-size="22" font-weight="600" fill="#221c15">Volume entregue em ${ano}</text>
      <text x="32" y="68" font-size="13" fill="#9a8f80">05.12 · ${esc(meses[0].slice(0, 3))} a ${esc(meses[meses.length - 1].slice(0, 3))}${emCurso ? ' (último mês parcial)' : ''} · hl</text>`;
    const kp = [['Total no ano', f(total) + ' hl'], ['Média mensal', f(media) + ' hl'], ['Melhor mês', meses[iMax].slice(0, 3) + ' · ' + f(porMes[iMax])],
      [varp == null ? 'Variação' : meses[nFech - 1].slice(0, 3) + ' vs ' + meses[nFech - 2].slice(0, 3), varp == null ? '-' : (varp >= 0 ? '+' : '') + n1.format(varp * 100) + '%']];
    kp.forEach(([t, v], i) => { const x = 400 + i * 150;
      g += `<text x="${x}" y="38" font-size="11" fill="#9a8f80" letter-spacing=".6">${esc(t.toUpperCase())}</text><text x="${x}" y="62" font-size="${i === 0 ? 20 : 17}" font-weight="600" fill="${i === 3 && varp < 0 ? '#b3261e' : ouroEsc}">${esc(v)}</text>`; });
    g += `<line x1="32" y1="90" x2="${W - 32}" y2="90" stroke="#ebe4d8"/>`;
    // barras mensais
    const bx = 32, by = 130, bw = 540, bh = 270, max = Math.max(...porMes) || 1, n = porMes.length, gap = 10, w = (bw - gap * (n - 1)) / n;
    g += `<text x="${bx}" y="116" font-size="13" font-weight="600" fill="#221c15">Por mês</text>`;
    porMes.forEach((v, k) => {
      const h = Math.max(2, v / max * bh), x = bx + k * (w + gap), y = by + bh - h, parcial = emCurso && k === n - 1;
      g += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${parcial ? claro : ouro}"${k === iMax ? ` stroke="${ouroEsc}" stroke-width="2"` : ''}/>
        <text x="${x + w / 2}" y="${y - 7}" font-size="12" text-anchor="middle" fill="#5f5446">${f(v)}</text>
        <text x="${x + w / 2}" y="${by + bh + 20}" font-size="12" text-anchor="middle" fill="#9a8f80">${esc(meses[k].slice(0, 3))}</text>`;
    });
    g += `<line x1="${bx}" y1="${by + bh}" x2="${bx + bw}" y2="${by + bh}" stroke="#ebe4d8"/>`;
    // top produtos
    const px = 620, pw = 230, pm = prods[0] ? prods[0].v : 1;
    g += `<text x="${px}" y="116" font-size="13" font-weight="600" fill="#221c15">Maiores produtos do ano</text>`;
    prods.forEach((p, i) => {
      const y = 138 + i * 40, l = Math.max(3, p.v / pm * pw);
      g += `<text x="${px}" y="${y + 10}" font-size="12" fill="#5f5446">${esc(p.nome.length > 34 ? p.nome.slice(0, 33) + '…' : p.nome)}</text>
        <rect x="${px}" y="${y + 16}" width="${l}" height="10" rx="3" fill="${ouro}"/>
        <text x="${px + l + 6}" y="${y + 26}" font-size="11" fill="#9a8f80">${f(p.v)} hl · ${n1.format(p.v / total * 100)}%</text>`;
    });
    g += `<text x="${W - 32}" y="${H - 14}" font-size="11" text-anchor="end" fill="#b9ae9d">UMBEER · 05.12</text>`;
    return `<div class="ini-vol"><svg id="iniVolSvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Volume entregue em ${ano}: ${f(total)} hl" font-family="Roboto, Arial, sans-serif">${g}</svg>
      <button class="btn btn--outline btn--small ini-vol__baixar" type="button" data-baixar-vol>Baixar imagem</button></div>`;
  }


  // Principais marcas do ano (05.12), agrupadas pela primeira palavra do nome do produto
  function dashMarcas(tri) {
    if (!tri || !tri.porCodigo) return '';
    const prod = window.PRODUTOS || {};
    const M = {};
    let total = 0;
    Object.entries(tri.porCodigo).forEach(([c, v]) => {
      const q = v.reduce((a, b) => a + b, 0); if (q <= 0) return;
      const nome = (prod[c] || {}).nome || '';
      const marca = (nome.split(/\s+/)[0] || 'Outros').toUpperCase();
      const m = M[marca] || (M[marca] = { marca, v: 0, skus: 0, top: { nome: '', v: 0 } });
      m.v += q; m.skus++; total += q;
      if (q > m.top.v) m.top = { nome, v: q };
    });
    const lista = Object.values(M).sort((a, b) => b.v - a.v).slice(0, 8);
    if (!lista.length) return '';
    const max = lista[0].v;
    const tit = s => s.charAt(0) + s.slice(1).toLowerCase();
    return `<section class="ini-marcas"><h3>Principais marcas do ano</h3><div class="ini-marcas__grade">${lista.map((m, i) => `
      <div class="ini-marca"><span class="ini-marca__pos">${i + 1}</span>
        <div><b>${esc(tit(m.marca))}</b><span class="ini-marca__sub">${n0.format(m.skus)} produto${m.skus === 1 ? '' : 's'} · ${esc(m.top.nome.length > 30 ? m.top.nome.slice(0, 29) + '…' : m.top.nome)}</span>
        <i class="ini-marca__barra"><u style="width:${Math.max(3, m.v / max * 100)}%"></u></i></div>
        <span class="ini-marca__vol">${n0.format(Math.round(m.v))} hl<small>${n1.format(m.v / total * 100)}%</small></span></div>`).join('')}</div></section>`;
  }

  let ultimo = { rows: [], modo: 'amostra', ultimos: {} };
  function atualizar(ctx) { ultimo = ctx || ultimo; render(ultimo); }

  document.addEventListener('click', e => {
    if (e.target.closest('[data-baixar-vol]')) {
      const svg = document.getElementById('iniVolSvg'); if (!svg) return;
      const xml = new XMLSerializer().serializeToString(svg).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = 2000; c.height = 940;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        const a = document.createElement('a'); a.download = 'volume-entregue.png'; a.href = c.toDataURL('image/png'); a.click();
      };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
      return;
    }
    const a = e.target.closest('[data-aba]');
    if (!a) return;
    setTimeout(() => { const t = document.getElementById('tab-' + a.dataset.aba); if (t) t.click(); }, 0);
  });
  window.addEventListener('hashchange', () => { if (location.hash === '#inicio' || !location.hash) render(ultimo); });

  window.Inicio = { atualizar };
  render(ultimo);
})();
