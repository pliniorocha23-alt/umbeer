// Frota › Checklist: tela do relatório (envio do .xlsx, alertas e quadros). A leitura e as regras ficam em frota-relatorio.js.
(function () {
  const FR = window.FrotaRelatorio, area = document.getElementById('checklistRel');
  if (!FR || !area) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const p2 = n => String(n).padStart(2, '0');
  const pct = x => x == null ? '-' : (x * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %';
  const dur = s => s == null ? '-' : s >= 60 ? Math.floor(s / 60) + ' min ' + p2(Math.round(s % 60)) + ' s' : Math.round(s) + ' s';
  const brData = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/); return m ? m[3] + '/' + m[2] + '/' + m[1] + (m[4] ? ' ' + m[4] + ':' + m[5] : '') : ''; };
  const MODELO = s => String(s || '').toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
  const COR = { 'Não liberar': '#b3261e', 'Liberar com ressalva': '#a86b00', 'Liberado': '#2e7d32' };
  const ORDEM = { 'Não liberar': 0, 'Liberar com ressalva': 1, 'Liberado': 2 };

  const CSS = `.frl{font-family:Roboto,Arial,sans-serif;color:#221c15}.frl h3{font-family:Jost,Roboto,sans-serif;font-size:16px;margin:18px 0 8px}
.frl-topo{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 12px}.frl button,.frl .frl-btn{font:inherit;padding:7px 12px;border-radius:6px;border:1px solid #b08240;background:#fff;color:#7a5424;cursor:pointer;display:inline-block}
.frl .prim{background:#b08240;color:#fff}.frl select{font:inherit;padding:7px 9px;border:1px solid #ebe4d8;border-radius:6px;background:#fff}.frl-info{font-size:13px;color:#5f5446}
.frl-msg{padding:9px 12px;border-radius:6px;font-size:14px;margin:0 0 10px;background:#faf6ee;border:1px solid #ebe4d8}.frl-msg.erro{background:#fdecea;border-color:#f3c3be;color:#8c1d18}
.frl-alerta{display:flex;gap:8px;padding:7px 10px;border-left:4px solid #b08240;background:#fff;border-bottom:1px solid #f1ebe0;font-size:14px}.frl-alerta.crit{border-left-color:#b3261e}.frl-alerta.aviso{border-left-color:#d4a017}.frl-alerta.info{border-left-color:#9a8f80}
.frl-alertas{border:1px solid #ebe4d8;border-radius:8px;overflow:hidden;max-height:340px;overflow-y:auto}
.frl-rolar{overflow-x:auto;border:1px solid #ebe4d8;border-radius:8px;background:#fff}.frl table{border-collapse:collapse;width:100%;font-size:14px}
.frl th{background:#faf6ee;text-align:left;padding:8px;font-weight:600;white-space:nowrap}.frl td{padding:7px 8px;border-top:1px solid #f1ebe0}.frl td.n,.frl th.n{text-align:right;white-space:nowrap}
.frl tbody tr.cl{cursor:pointer}.frl tbody tr.cl:hover{background:#fbf8f1}.frl .tag{font-weight:600;white-space:nowrap}
.frl-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px}
.frl-modal{position:fixed;inset:0;background:rgba(34,28,21,.35);display:flex;justify-content:flex-end;z-index:50}.frl-ficha{background:#faf6ee;width:min(520px,100%);height:100%;overflow:auto;padding:16px;box-sizing:border-box;font-family:Roboto,Arial,sans-serif;color:#221c15}
.frl-ficha h2{font-family:Jost,Roboto,sans-serif;font-size:18px;margin:0 0 6px}.frl-ficha h4{margin:14px 0 4px;color:#7a5424;font-family:Jost,Roboto,sans-serif}.frl-ficha .it{padding:6px 0;border-top:1px solid #f1ebe0;font-size:14px}
.frl-ficha .hist{display:flex;gap:6px;justify-content:space-between;cursor:pointer}.frl-ficha .hist.atual{background:#f3ead9}.frl-ficha button{font:inherit;padding:7px 12px;border-radius:6px;border:1px solid #b08240;background:#fff;color:#7a5424;cursor:pointer;margin-top:14px}`;

  function carregar() { return Util.lerSalvo(FR.CHAVE, { v: 1, checklists: [] }, v => Util.objeto(v) && Array.isArray(v.checklists)); }
  function juntar(velhos, novos) { const m = new Map(velhos.map(c => [c.k, c])); novos.forEach(c => m.set(c.k, c)); return [...m.values()]; }
  function cadastroPlacas() { try { return window.Cadastro ? Cadastro.tabela('veiculos').listar() : []; } catch (e) { return []; } }

  function baixar(blob, nome) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

  let estado = { dia: '', placa: '' }, guardados = [];

  function montar() {
    if (!document.getElementById('frl-css')) { const s = document.createElement('style'); s.id = 'frl-css'; s.textContent = CSS; document.head.appendChild(s); }
    area.classList.add('frl');
    const dado = carregar(), todos = dado.checklists; guardados = todos;
    const dias = [...new Set(todos.map(c => String(c.dexec).slice(0, 10)).filter(Boolean))].sort().reverse();
    if (estado.dia !== 'todas' && !dias.includes(estado.dia)) estado.dia = dias[0] || '';
    const doDia = estado.dia === 'todas' ? todos : todos.filter(c => String(c.dexec).slice(0, 10) === estado.dia);
    const placas = [...new Set(doDia.map(c => c.placa))].sort();
    if (estado.placa && !placas.includes(estado.placa)) estado.placa = '';
    const sel = estado.placa ? doDia.filter(c => c.placa === estado.placa) : doDia;
    const A = FR.analisar(sel);
    area.innerHTML = `<div class="frl-topo">
      <label class="frl-btn prim">Enviar relatório (.xlsx)<input type="file" id="frlArq" accept=".xlsx" hidden></label>
      ${dias.length ? `<select id="frlDia" aria-label="Data do checklist">${dias.map(d => `<option value="${d}"${d === estado.dia ? ' selected' : ''}>${brData(d)}</option>`).join('')}<option value="todas"${estado.dia === 'todas' ? ' selected' : ''}>Todas as datas</option></select>
      <select id="frlPlaca" aria-label="Veículo"><option value="">Todos os veículos</option>${placas.map(p => `<option value="${esc(p)}"${p === estado.placa ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select>
      <button id="frlExp">Exportar problemas (.xlsx)</button><button id="frlExpV">Exportar por veículo (.xlsx)</button><button id="frlLimpa">Apagar dados</button>` : ''}
      <span class="frl-info">${dado.arquivo ? 'Último envio: ' + esc(dado.arquivo) + ' · ' + esc(brData(dado.atualizado)) : ''}</span></div><div id="frlMsg"></div>
      ${!todos.length ? '<div class="frl-msg">Envie o relatório de checklist (colunas: Número, Modelo Checklist, Placa, Item, Situação Item CheckList, Data Execução…). Cada envio soma ao que já está guardado; o mesmo checklist não duplica. Os dados ficam só neste navegador.</div>' : corpo(A, sel)}`;
    const msg = t => { area.querySelector('#frlMsg').innerHTML = `<div class="frl-msg${/^Não|Falt|erro/i.test(t) ? ' erro' : ''}">${esc(t)}</div>`; };
    area.querySelector('#frlArq').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        msg('Lendo ' + f.name + '…');
        const r = FR.ler(await window.Xlsx.primeiraAba(await f.arrayBuffer()));
        if (r.erro) return msg(r.erro);
        const res = FR.resumoEnvio(todos, r);
        const novo = { v: 1, checklists: juntar(todos, r.checklists), atualizado: new Date().toISOString(), arquivo: f.name };
        if (!Util.salvar(FR.CHAVE, novo)) return msg('Não foi possível gravar: armazenamento do navegador cheio. Use “Apagar dados” e envie de novo.');
        estado.dia = String(r.checklists.map(c => c.dexec).sort().pop()).slice(0, 10);
        montar();
        area.querySelector('#frlMsg').innerHTML = `<div class="frl-msg">Relatório lido: ${res.novos} novo(s), ${res.atualizados} já guardado(s) e atualizado(s), ${r.linhas} linhas.${res.aviso.length ? ' Atenção: ' + esc(res.aviso.join('; ')) + '.' : ''}</div>`;
      } catch (err) { Util.falha('ler o relatório de checklist', err); msg('Não foi possível ler o arquivo. Confirme que é o .xlsx do relatório de checklist, sem alterar as colunas.'); }
    };
    const pl = area.querySelector('#frlPlaca'); if (pl) pl.onchange = e => { estado.placa = e.target.value; montar(); };
    const d = area.querySelector('#frlDia'); if (d) d.onchange = e => { estado.dia = e.target.value; montar(); };
    const x = area.querySelector('#frlExp'); if (x) x.onclick = () => exportar(A);
    const xv = area.querySelector('#frlExpV'); if (xv) xv.onclick = () => { const M = FR.tabelaVeiculos(A.an); if (M.length > 1) baixar(window.Xlsx.criar(M, { aba: 'Por veículo', largura: 16 }), 'checklist-frota-veiculos-' + (estadoUmDia() ? estado.dia : 'todas') + (estado.placa ? '-' + estado.placa : '') + '.xlsx'); };
    const l = area.querySelector('#frlLimpa'); if (l) l.onclick = () => { if (confirm('Apagar todos os checklists guardados neste navegador?')) { Util.salvar(FR.CHAVE, { v: 1, checklists: [] }); estado.dia = ''; montar(); } };
    area.querySelectorAll('tr.cl').forEach(tr => { tr.onclick = () => ficha(A.an.find(a => a.c.k === tr.dataset.k)); });
  }

  function corpo(A, sel) {
    const an = [...A.an].sort((a, b) => ORDEM[a.resultado] - ORDEM[b.resultado] || a.c.placa.localeCompare(b.c.placa));
    const kpi = (t, v, s) => `<div class="kpi"><span class="kpi__label">${esc(t)}</span><strong class="kpi__value">${esc(v)}</strong><span class="kpi__sub">${esc(s)}</span></div>`;
    const cont = m => an.filter(a => /saida|saída/i.test(a.c.modelo) && m === 's' || /retorno/i.test(a.c.modelo) && m === 'r').length;
    const nl = an.filter(a => a.resultado === 'Não liberar'), apr = an.filter(a => a.aprovadoComProblema);
    const outros = an.length - cont('s') - cont('r');
    const alertas = montarAlertas(A, an, sel);
    return `<div class="kpis">
      ${kpi('Checklists', an.length, cont('s') + ' saída · ' + cont('r') + ' retorno' + (outros ? ' · ' + outros + ' outro(s)' : ''))}
      ${kpi('Conformidade', pct(A.conformidade), A.problemas + ' problema(s) em ' + an.reduce((s, a) => s + a.c.n - a.c.nNA, 0) + ' itens')}
      ${kpi('Não liberar', nl.length, nl.length ? nl.map(a => a.c.placa).join(', ') : 'nenhum')}
      ${kpi('Aprovados com problema', apr.length, 'no relatório consta Aprovado')}
      ${kpi('Problemas sem OS', A.semOS, A.os.length + ' OS aberta(s)')}</div>
    <h3>Pontos de atenção (${alertas.length})</h3>
    ${alertas.length ? `<div class="frl-alertas">${alertas.map(a => `<div class="frl-alerta ${a[0]}">${esc(a[1])}</div>`).join('')}</div>` : '<div class="frl-msg">Nada a destacar.</div>'}
    ${estado.dia === 'todas' ? evolucao(sel) : ''}
    <h3>Por veículo</h3>
    <div class="frl-rolar"><table><thead><tr><th>Placa</th><th>Veículo</th><th>Checklist</th><th>Executor</th><th class="n">Duração</th><th class="n">Problemas</th><th class="n">Conformidade</th><th>Relatório</th><th>Análise do portal</th><th>OS</th></tr></thead><tbody>${
      an.map(a => `<tr class="cl" data-k="${esc(a.c.k)}"><td>${esc(a.c.placa)}</td><td>${esc((a.c.fab ? a.c.fab + ' ' : '') + a.c.modv)}</td><td>${esc(MODELO(a.c.modelo))}</td><td>${esc(a.c.exec)}</td><td class="n">${dur(a.c.seg)}</td><td class="n">${a.problemas.length}</td><td class="n">${pct(a.conf)}</td><td>${esc(a.c.status)}</td><td class="tag" style="color:${COR[a.resultado]}">${a.resultado}</td><td>${esc([...new Set(a.c.itens.filter(i => i.os).map(i => i.os))].join(', ') || '-')}</td></tr>`).join('')}</tbody></table></div>
    <div class="frl-2"><div><h3>Itens que mais falham</h3>${A.itens.length ? `<div class="frl-rolar"><table><thead><tr><th>Item</th><th class="n">Ocorrências</th><th class="n">Veículos</th></tr></thead><tbody>${A.itens.slice(0, 12).map(x => `<tr><td>${esc(x.k)}</td><td class="n">${x.n}</td><td class="n">${x.placas.size}</td></tr>`).join('')}</tbody></table></div>` : '<div class="frl-info">Nenhum.</div>'}</div>
    <div><h3>Executores</h3><div class="frl-rolar"><table><thead><tr><th>Nome</th><th class="n">Checklists</th><th class="n">Duração média</th><th class="n">Seg./item</th><th class="n">Problemas</th></tr></thead><tbody>${A.exec.map(x => `<tr><td>${esc(x.nome)}</td><td class="n">${x.n}</td><td class="n">${dur(x.seg)}</td><td class="n">${x.segItem == null ? '-' : x.segItem.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</td><td class="n">${x.problemas}</td></tr>`).join('')}</tbody></table></div></div></div>
    ${A.grupos.length ? `<h3>Problemas por grupo</h3><div class="frl-rolar"><table><thead><tr><th>Grupo</th><th class="n">Problemas</th></tr></thead><tbody>${A.grupos.map(g => `<tr><td>${esc(g.k)}</td><td class="n">${g.n}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${A.os.length ? `<h3>Ordens de serviço</h3><div class="frl-rolar"><table><thead><tr><th>OS</th><th>Placa</th><th>Aberta em</th><th>Situação</th><th>Serviços</th></tr></thead><tbody>${A.os.map(o => `<tr><td>${esc(o.os)}</td><td>${esc(o.placa)}</td><td>${esc(brData(o.aberta))}</td><td>${esc(o.status)}</td><td>${esc(o.servicos.join(' | '))}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  }

  function evolucao(sel) {
    const L = FR.porDia(sel); if (L.length < 2) return '';
    return `<h3>Evolução por dia${estado.placa ? ' · ' + esc(estado.placa) : ''}</h3><div class="frl-rolar"><table><thead><tr><th>Data</th><th class="n">Checklists</th><th class="n">Problemas</th><th class="n">Conformidade</th><th class="n">Não liberar</th></tr></thead><tbody>${L.map(x => `<tr><td>${brData(x.dia)}</td><td class="n">${x.n}</td><td class="n">${x.problemas}</td><td class="n">${pct(x.conformidade)}</td><td class="n">${x.naoLiberar}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function montarAlertas(A, an, sel) {
    const L = [], plac = a => a.c.placa + ' (' + a.c.modv + ')';
    an.forEach(a => {
      if (a.criticos.length) L.push(['crit', plac(a) + ': Não liberar. Item crítico com problema: ' + a.criticos.map(p => p.i.item + (p.i.obs ? ' (' + p.i.obs + ')' : '')).join(', ') + '.']);
    });
    an.filter(a => a.aprovadoComProblema).forEach(a => L.push(['crit', plac(a) + ': consta como “' + a.c.status + '” no relatório, mas tem ' + a.problemas.length + ' problema(s). Confira quem aprovou.']));
    an.forEach(a => a.contra.forEach(i => L.push(['aviso', plac(a) + ' · ' + i.item + ': marcado Conforme, mas a observação diz “' + i.obs + '”. Provável erro de marcação.'])));
    an.forEach(a => { if (a.semOS.length) L.push(['aviso', plac(a) + ': ' + a.semOS.length + ' item(ns) não conforme(s) sem ordem de serviço: ' + a.semOS.map(p => p.i.item).join(', ') + '.']); });
    an.filter(a => a.rapido).forEach(a => L.push(['aviso', plac(a) + ': checklist de ' + a.c.n + ' itens feito em ' + dur(a.c.seg) + ' (' + a.segItem.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s por item). Dá para vistoriar nesse tempo?']));
    an.forEach(a => a.inv.forEach(i => L.push(['info', plac(a) + ' · ' + i.item + ': marcado Não conforme com a observação “' + i.obs + '”. Se quer dizer que não há avaria, a marcação está invertida; esse item não entrou na contagem de problemas.'])));
    if (estado.dia === 'todas') FR.reincidencias(sel).forEach(r => L.push([r.crit ? 'crit' : 'aviso', r.placa + ' · ' + r.item + ': problema em ' + r.dias.length + ' dias (' + r.dias.map(d => brData(d).slice(0, 5)).join(', ') + '). Foi corrigido?']));
    A.os.forEach(o => L.push(['info', 'OS ' + o.os + ' (' + o.placa + '): ' + o.status + ', ' + o.servicos.length + ' serviço(s)' + (o.aberta ? ', aberta em ' + brData(o.aberta) : '') + '.']));
    // cadastro
    const cad = cadastroPlacas(), ativos = cad.filter(v => v.ativo).map(v => v.placa);
    const fora = [...new Set(an.map(a => a.c.placa))].filter(p => !cad.some(v => v.placa === p));
    if (fora.length && window.Cadastro) L.push(['info', 'Placas do relatório que não estão em Frota › Veículos: ' + fora.join(', ') + '.']);
    if (estado.dia === 'todas' && !estado.placa && ativos.length) { const sc = FR.semChecklist(sel, ativos); if (sc.length) L.push(['aviso', 'Veículos ativos sem checklist recente: ' + sc.map(x => x.placa + (x.ultimo ? ' (último ' + brData(x.ultimo).slice(0, 5) + ', ' + x.dias + ' dias antes do mais novo)' : ' (nenhum guardado)')).join('; ') + '.']); }
    if (estadoUmDia() && !estado.placa && ativos.length) { const semCk = ativos.filter(p => !an.some(a => a.c.placa === p)); if (semCk.length) L.push(['aviso', 'Veículos ativos no cadastro sem checklist nesta data: ' + semCk.join(', ') + '.']); }
    return L;
  }
  const estadoUmDia = () => estado.dia && estado.dia !== 'todas';

  function ficha(a) {
    if (!a) return;
    const c = a.c, w = document.createElement('div'), hist = FR.historico(guardados, c.placa); w.className = 'frl-modal';
    const item = (p) => `<div class="it"><b>${esc(p.i.item)}</b>${p.crit ? ' ●' : ''} <span class="frl-info">· ${esc(p.i.grupo)}</span><br>${esc(p.tipo)}${p.i.obs ? ': “' + esc(p.i.obs) + '”' : ''}${p.i.os ? '<br>OS ' + esc(p.i.os) + ' · ' + esc([p.i.serv, p.i.stserv].filter(Boolean).join(' · ')) : (p.i.sit === 'nc' ? '<br><span style="color:#a86b00">Sem ordem de serviço</span>' : '')}</div>`;
    w.innerHTML = `<div class="frl-ficha"><h2>${esc(c.placa)} · ${esc(c.modv)}</h2>
      <div class="frl-info">${esc(MODELO(c.modelo))} nº ${esc(c.num)} · executor ${esc(c.exec)}<br>Feito em ${esc(brData(c.dexec))} (início ${esc(brData(c.ini).slice(11))}, fim ${esc(brData(c.fim).slice(11))}, ${dur(c.seg)})${c.emissao ? '<br>Emitido em ' + esc(brData(c.emissao)) : ''}<br>Relatório: ${esc(c.status)}</div>
      <div class="tag" style="color:${COR[a.resultado]};margin-top:8px">${a.resultado} · conformidade ${pct(a.conf)}</div>
      ${a.problemas.length ? '<h4>Problemas</h4>' + a.problemas.map(item).join('') : '<div class="frl-info" style="margin-top:8px">Nenhum problema.</div>'}
      ${a.inv.length ? '<h4>Confirmar marcação</h4>' + a.inv.map(i => `<div class="it"><b>${esc(i.item)}</b>: Não conforme com “${esc(i.obs)}”</div>`).join('') : ''}
      ${c.itens.filter(i => i.aval).length ? '<h4>Avaliações</h4>' + c.itens.filter(i => i.aval).map(i => `<div class="it">${esc(i.item)}: ${esc(i.aval)}</div>`).join('') : ''}
      ${hist.length > 1 ? `<h4>Histórico da placa (${hist.length})</h4>` + hist.slice(0, 15).map(h => `<div class="it hist${h.k === c.k ? ' atual' : ''}" data-k="${esc(h.k)}"><span>${esc(brData(h.dexec).slice(0, 10))} · ${esc(MODELO(h.modelo).replace(/^Checklist /, ''))}</span><span>${h.problemas} probl. · <b style="color:${COR[h.resultado]}">${h.resultado}</b></span></div>`).join('') + (hist.length > 15 ? '<div class="frl-info">Mostrando os 15 mais recentes.</div>' : '') : ''}
      <button id="frlFecha">Fechar</button></div>`;
    document.body.appendChild(w);
    w.onclick = e => { if (e.target === w) w.remove(); }; w.querySelector('#frlFecha').onclick = () => w.remove();
    w.querySelectorAll('.hist').forEach(d => { d.onclick = () => { const o = guardados.find(x => x.k === d.dataset.k); if (o && o.k !== c.k) { w.remove(); ficha(FR.analisarUm(o)); } }; });
  }

  function exportar(A) {
    const M = [['Data', 'Checklist nº', 'Modelo', 'Placa', 'Executor', 'Grupo', 'Item', 'Situação', 'Observação', 'Crítico', 'Leitura do portal', 'OS', 'Resultado do veículo']];
    A.an.forEach(a => a.problemas.forEach(p => M.push([brData(a.c.dexec), a.c.num, a.c.modelo, a.c.placa, a.c.exec, p.i.grupo, p.i.item, p.i.sit === 'nc' ? 'Não conforme' : 'Conforme', p.i.obs, p.crit ? 'Sim' : '', p.tipo + (p.i.sit === 'nc' && !p.i.os ? ' · sem OS' : ''), p.i.os, a.resultado])));
    if (M.length === 1) return;
    baixar(window.Xlsx.criar(M, { aba: 'Problemas', largura: 22 }), 'checklist-frota-problemas-' + (estadoUmDia() ? estado.dia : 'todas') + (estado.placa ? '-' + estado.placa : '') + '.xlsx');
  }

  // abas: Relatório | Registro manual
  const abas = [...document.querySelectorAll('#ckSteps [data-ck]')], manual = document.getElementById('checklistPainel');
  abas.forEach(b => { b.onclick = () => { abas.forEach(x => { const on = x === b; x.classList.toggle('steps__item--active', on); x.setAttribute('aria-selected', String(on)); }); area.hidden = b.dataset.ck !== 'rel'; if (manual) manual.hidden = b.dataset.ck !== 'man'; }; });

  const abrir = () => { if (location.hash !== '#frota-checklist') return; try { montar(); } catch (e) { Util.falha('abrir o relatório de checklist', e); area.innerHTML = '<p class="data-info">Não foi possível abrir esta tela. Atualize a página (Ctrl+F5). Seus dados salvos não foram alterados.</p>'; } };
  window.addEventListener('hashchange', abrir); abrir();
})();
