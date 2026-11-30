// Logística › Frota › Checklist: vistoria do veículo antes da saída. Dados só no navegador ("umbeer_frota_checklist").
// Veículos vêm do Cadastro (cad-dados.js); motoristas, do Cadastro de Colaboradores (função Motorista), se houver.
(function () {
  const painel = document.getElementById('checklistPainel');
  if (!painel) return;
  const CHAVE = 'umbeer_frota_checklist';
  // [grupo, [[id, texto, crítico]]]: item crítico com problema = "Não liberar"
  const GRUPOS = [
    ['Documentos', [['crlv', 'CRLV e licenciamento em dia', 0], ['cnh', 'CNH do motorista válida e na categoria', 1]]],
    ['Pneus e rodas', [['pneus', 'Pneus: estado e calibragem', 1], ['estepe', 'Estepe, macaco e chave de roda', 0]]],
    ['Freios e direção', [['freio', 'Freios: pedal firme, sem ruído', 1], ['direcao', 'Direção sem folga', 1]]],
    ['Luzes e sinais', [['farois', 'Faróis e luz de freio', 1], ['setas', 'Setas, ré e lanternas', 0], ['buzina', 'Buzina e limpador de para-brisa', 0]]],
    ['Fluidos', [['oleo', 'Nível de óleo do motor', 0], ['agua', 'Água do radiador', 0], ['comb', 'Combustível suficiente para a rota', 0]]],
    ['Carroceria e carga', [['bau', 'Baú ou carroceria: portas, travas e piso', 0], ['amarra', 'Cintas, cordas ou travas de carga', 0], ['limpeza', 'Limpeza do baú', 0]]],
    ['Segurança', [['extintor', 'Extintor dentro da validade', 1], ['triangulo', 'Triângulo de sinalização', 0], ['cinto', 'Cintos de segurança', 1]]]
  ];
  const ITENS = GRUPOS.flatMap(g => g[1].map(i => ({ id: i[0], txt: i[1], crit: !!i[2], grupo: g[0] })));
  const POR_ID = Object.fromEntries(ITENS.map(i => [i.id, i]));
  const RESP = { ok: 'OK', nok: 'Problema', na: 'N/A' };

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const p2 = n => String(n).padStart(2, '0');
  const hojeStr = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const dataBr = iso => { const d = new Date(iso); return isNaN(d) ? '' : p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const diaLocal = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };

  function lerRegs() {
    const dado = Util.lerSalvo(CHAVE, { v: 1, itens: [] }, v => Util.objeto(v) && Array.isArray(v.itens));
    return dado.itens.filter(r => r && r.id && r.placa && r.resp && typeof r.resp === 'object');
  }
  const gravar = itens => Util.salvar(CHAVE, { v: 1, itens, atualizado: new Date().toISOString() });
  function veiculosAtivos() {
    try { return window.Cadastro ? Cadastro.tabela('veiculos').listar().filter(v => v.ativo) : []; } catch (e) { return []; }
  }
  function motoristas() {
    try { return window.Cadastro ? Cadastro.tabela('colaboradores').listar().filter(c => c.ativo && /motorista/i.test(c.funcao || '')).map(c => c.nome) : []; } catch (e) { return []; }
  }

  function avaliar(resp) {
    const nok = ITENS.filter(i => resp[i.id] === 'nok');
    const crit = nok.filter(i => i.crit);
    return { nok: nok.map(i => i.id), status: crit.length ? 'Não liberar' : nok.length ? 'Liberar com ressalva' : 'Liberado' };
  }
  const corStatus = s => s === 'Não liberar' ? '#b3261e' : s === 'Liberar com ressalva' ? '#a86b00' : '#2e7d32';
  const emAberto = r => r.nok && r.nok.length > 0 && !r.resolvido;

  const CSS = `.fck{font-family:Roboto,Arial,sans-serif;color:#221c15}
.fck-barra{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}.fck input,.fck select,.fck textarea{font:inherit;padding:7px 9px;border:1px solid #ebe4d8;border-radius:6px;background:#fff;min-width:0}
.fck-barra input[type=search]{flex:1 1 200px}.fck button{font:inherit;padding:7px 12px;border-radius:6px;border:1px solid #b08240;background:#fff;color:#7a5424;cursor:pointer}
.fck button.prim{background:#b08240;color:#fff}.fck-info{font-size:13px;color:#5f5446;margin:6px 0}
.fck-rolar{overflow-x:auto;border:1px solid #ebe4d8;border-radius:8px;background:#fff}.fck table{border-collapse:collapse;width:100%;font-size:14px}
.fck th{background:#faf6ee;text-align:left;padding:8px;font-weight:600;white-space:nowrap}.fck td{padding:7px 8px;border-top:1px solid #f1ebe0;white-space:nowrap}
.fck tbody tr{cursor:pointer}.fck tbody tr:hover{background:#fbf8f1}.fck-vazio{padding:18px;text-align:center;color:#5f5446;font-size:14px}
.fck-tag{font-weight:600}
.fck-modal{position:fixed;inset:0;background:rgba(34,28,21,.35);display:flex;justify-content:flex-end;z-index:50}
.fck-modal form,.fck-modal .fck-ficha{background:#faf6ee;width:min(480px,100%);height:100%;overflow:auto;padding:16px;box-sizing:border-box;font-family:Roboto,Arial,sans-serif;color:#221c15}
.fck-modal h2{font-family:Jost,Roboto,sans-serif;font-size:18px;margin:0 0 10px}.fck-modal h3{font-family:Jost,Roboto,sans-serif;font-size:14px;margin:14px 0 4px;color:#7a5424}
.fck-modal label.l{display:block;font-size:13px;margin:8px 0 2px;color:#5f5446}.fck-modal input[type=text],.fck-modal input[type=number],.fck-modal select,.fck-modal textarea{width:100%;box-sizing:border-box;font:inherit;padding:7px 9px;border:1px solid #ebe4d8;border-radius:6px;background:#fff}
.fck-modal button{font:inherit;padding:7px 12px;border-radius:6px;border:1px solid #b08240;background:#fff;color:#7a5424;cursor:pointer}.fck-modal button.prim{background:#b08240;color:#fff}
.fck-it{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:6px 0;border-top:1px solid #f1ebe0;font-size:14px}
.fck-it .op{display:flex;gap:10px;font-size:13px}.fck-it .op label{display:flex;gap:3px;align-items:center;cursor:pointer}
.fck-it.nok{color:#b3261e}.fck-erro{color:#b3261e;font-size:13px;margin-top:8px}.fck-acoes{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}`;

  function resumo(el) {
    const regs = lerRegs(), hoje = hojeStr(), feitosHoje = new Set(regs.filter(r => diaLocal(r.quando) === hoje).map(r => r.placa));
    const ativos = veiculosAtivos(), sem = ativos.filter(v => !feitosHoje.has(v.placa));
    const abertos = regs.filter(emAberto), nl = abertos.filter(r => r.status === 'Não liberar');
    const kpi = (t, v, s) => `<div class="kpi"><span class="kpi__label">${esc(t)}</span><strong class="kpi__value">${esc(v)}</strong><span class="kpi__sub">${esc(s)}</span></div>`;
    const semTxt = !ativos.length ? 'nenhum veículo ativo no cadastro' : !sem.length ? 'todos feitos' : sem.slice(0, 4).map(v => v.placa).join(', ') + (sem.length > 4 ? ' e mais ' + (sem.length - 4) : '');
    el.innerHTML = [
      kpi('Checklists hoje', feitosHoje.size ? regs.filter(r => diaLocal(r.quando) === hoje).length : 0, feitosHoje.size + ' veículo(s) vistoriado(s)'),
      kpi('Sem checklist hoje', ativos.length ? sem.length : '-', semTxt),
      kpi('Problemas em aberto', abertos.length, abertos.length ? 'marcar como resolvido na ficha' : 'nenhum'),
      kpi('Não liberar em aberto', nl.length, nl.length ? nl.slice(0, 4).map(r => r.placa).join(', ') : 'nenhum')
    ].join('');
  }

  function csv(regs) {
    const cel = v => { let s = String(v == null ? '' : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const linhas = [['Data e hora', 'Placa', 'Motorista', 'Km', 'Resultado', 'Itens com problema', 'Situação', 'Observação']];
    regs.forEach(r => linhas.push([dataBr(r.quando), r.placa, r.motorista, r.km, r.status, (r.nok || []).map(id => POR_ID[id] ? POR_ID[id].txt : id).join(' | '), emAberto(r) ? 'Em aberto' : (r.nok && r.nok.length ? 'Resolvido' : ''), r.obs]));
    const blob = new Blob(['﻿' + linhas.map(l => l.map(cel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'checklist-frota-' + hojeStr() + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function montar() {
    if (!document.getElementById('fck-css')) { const s = document.createElement('style'); s.id = 'fck-css'; s.textContent = CSS; document.head.appendChild(s); }
    painel.classList.add('fck');
    painel.innerHTML = '<div class="kpis" id="fckKpis"></div><div id="fckLista"></div>';
    const k = painel.querySelector('#fckKpis'), el = painel.querySelector('#fckLista');
    const f = { q: '', st: '' };

    function desenhar() {
      resumo(k);
      const todos = lerRegs().sort((a, b) => String(b.quando).localeCompare(String(a.quando))), q = norm(f.q).trim();
      const l = todos.filter(r => (!q || norm(r.placa + ' ' + r.motorista).includes(q)) && (!f.st || (f.st === 'aberto' ? emAberto(r) : r.status === f.st)));
      const op = (v, t) => `<option value="${v}"${f.st === v ? ' selected' : ''}>${t}</option>`;
      el.innerHTML = `<div class="fck-barra"><input type="search" id="fq" placeholder="Buscar placa ou motorista" value="${esc(f.q)}">
        <select id="fst"><option value="">Todos os resultados</option>${op('aberto', 'Problemas em aberto')}${op('Liberado', 'Liberado')}${op('Liberar com ressalva', 'Liberar com ressalva')}${op('Não liberar', 'Não liberar')}</select>
        <button class="prim" id="fnovo">Novo checklist</button><button id="fexp"${todos.length ? '' : ' disabled'}>Exportar .csv</button></div>
        <div class="fck-info">${l.length} de ${todos.length}</div>
        ${todos.length ? `<div class="fck-rolar"><table><thead><tr><th>Data e hora</th><th>Placa</th><th>Motorista</th><th>Km</th><th>Resultado</th><th>Situação</th></tr></thead><tbody>${
          l.map(r => `<tr data-i="${esc(r.id)}"><td>${esc(dataBr(r.quando))}</td><td>${esc(r.placa)}</td><td>${esc(r.motorista)}</td><td>${esc(r.km)}</td><td class="fck-tag" style="color:${corStatus(r.status)}">${esc(r.status)}</td><td>${emAberto(r) ? 'Em aberto' : (r.nok && r.nok.length ? 'Resolvido' : '-')}</td></tr>`).join('') ||
          '<tr><td colspan="6">Nada com esses filtros.</td></tr>'}</tbody></table></div>` : '<div class="fck-vazio">Nenhum checklist feito ainda. Use “Novo checklist” antes da saída do veículo.</div>'}`;
      el.querySelector('#fq').oninput = e => { f.q = e.target.value; const p = e.target.selectionStart; desenhar(); const n = el.querySelector('#fq'); n.focus(); n.setSelectionRange(p, p); };
      el.querySelector('#fst').onchange = e => { f.st = e.target.value; desenhar(); };
      el.querySelector('#fnovo').onclick = novo;
      el.querySelector('#fexp').onclick = () => csv(l);
      el.querySelectorAll('tbody tr[data-i]').forEach(tr => { tr.onclick = () => ver(tr.dataset.i); });
    }

    function janela(html) {
      const w = document.createElement('div'); w.className = 'fck-modal'; w.innerHTML = html; document.body.appendChild(w);
      w.onclick = e => { if (e.target === w) w.remove(); };
      return w;
    }

    function novo() {
      const vs = veiculosAtivos(), ms = motoristas();
      const grupos = GRUPOS.map(g => `<h3>${esc(g[0])}</h3>` + g[1].map(i => `<div class="fck-it"><span>${esc(i[1])}${i[2] ? ' <small title="Item crítico">●</small>' : ''}</span><span class="op">${
        ['ok', 'nok', 'na'].map(v => `<label><input type="radio" name="r_${i[0]}" value="${v}"> ${RESP[v]}</label>`).join('')}</span></div>`).join('')).join('');
      const w = janela(`<form><h2>Novo checklist</h2>
        <label class="l">Veículo<input type="text" name="placa" list="fck-vs" placeholder="Placa" autocomplete="off" style="text-transform:uppercase"></label>
        <datalist id="fck-vs">${vs.map(v => `<option value="${esc(v.placa)}">${esc(v.tipo)}</option>`).join('')}</datalist>
        ${vs.length ? '' : '<div class="fck-info">Nenhum veículo ativo no cadastro: digite a placa ou cadastre em Frota › Veículos.</div>'}
        <label class="l">Motorista<input type="text" name="motorista" list="fck-ms" autocomplete="off"></label>
        <datalist id="fck-ms">${ms.map(m => `<option value="${esc(m)}">`).join('')}</datalist>
        <label class="l">Quilometragem<input type="number" name="km" min="0" step="1" inputmode="numeric"></label>
        <div class="fck-acoes"><button type="button" id="fck-tudo">Marcar tudo como OK</button></div>
        ${grupos}
        <label class="l">Observação<textarea name="obs" rows="3"></textarea></label>
        <div class="fck-erro" id="fck-erro"></div>
        <div class="fck-acoes"><button class="prim" type="submit">Salvar</button><button type="button" id="fck-cancel">Cancelar</button></div></form>`);
      const form = w.querySelector('form');
      form.querySelector('#fck-cancel').onclick = () => w.remove();
      form.querySelector('#fck-tudo').onclick = () => ITENS.forEach(i => { const r = form.querySelector(`input[name="r_${i.id}"][value="ok"]`); if (r) r.checked = true; });
      form.onsubmit = e => {
        e.preventDefault();
        const placa = form.placa.value.toUpperCase().replace(/[^A-Z0-9]/g, ''), erro = w.querySelector('#fck-erro');
        if (!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(placa)) { erro.textContent = 'Informe a placa (ex.: ABC1D23).'; return; }
        if (!form.motorista.value.trim()) { erro.textContent = 'Informe o motorista.'; return; }
        const resp = {}; let falta = 0;
        ITENS.forEach(i => { const c = form.querySelector(`input[name="r_${i.id}"]:checked`); if (c) resp[i.id] = c.value; else falta++; });
        if (falta) { erro.textContent = 'Falta responder ' + falta + ' item(ns). Use “Marcar tudo como OK” e troque só o que tiver problema.'; return; }
        const av = avaliar(resp), agora = new Date();
        const reg = { id: 'k' + agora.getTime().toString(36) + Math.random().toString(36).slice(2, 5), quando: agora.toISOString(), placa, motorista: form.motorista.value.trim().replace(/\s+/g, ' '), km: form.km.value.trim(), resp, nok: av.nok, status: av.status, obs: form.obs.value.trim(), resolvido: false };
        const regs = lerRegs(); regs.push(reg);
        if (!gravar(regs)) { erro.textContent = 'Não foi possível gravar: armazenamento do navegador cheio.'; return; }
        w.remove(); desenhar();
      };
    }

    function ver(id) {
      const r = lerRegs().find(x => x.id === id); if (!r) return;
      const grupos = GRUPOS.map(g => `<h3>${esc(g[0])}</h3>` + g[1].map(i => { const v = r.resp[i[0]]; return `<div class="fck-it${v === 'nok' ? ' nok' : ''}"><span>${esc(i[1])}${i[2] ? ' ●' : ''}</span><b>${esc(RESP[v] || '-')}</b></div>`; }).join('')).join('');
      const w = janela(`<div class="fck-ficha"><h2>${esc(r.placa)} · ${esc(dataBr(r.quando))}</h2>
        <div class="fck-info">Motorista: ${esc(r.motorista)}${r.km ? ' · Km: ' + esc(r.km) : ''}</div>
        <div class="fck-tag" style="color:${corStatus(r.status)}">${esc(r.status)}${r.nok && r.nok.length ? (r.resolvido ? ' · problema resolvido' : ' · problema em aberto') : ''}</div>
        ${grupos}${r.obs ? `<h3>Observação</h3><div>${esc(r.obs)}</div>` : ''}
        <div class="fck-acoes">${emAberto(r) ? '<button class="prim" id="fck-res">Marcar problema como resolvido</button>' : ''}<button id="fck-rem">Remover</button><button id="fck-fechar">Fechar</button></div></div>`);
      w.querySelector('#fck-fechar').onclick = () => w.remove();
      const res = w.querySelector('#fck-res');
      if (res) res.onclick = () => { gravar(lerRegs().map(x => x.id === id ? Object.assign({}, x, { resolvido: true }) : x)); w.remove(); desenhar(); };
      w.querySelector('#fck-rem').onclick = () => { if (confirm('Remover este checklist?')) { gravar(lerRegs().filter(x => x.id !== id)); w.remove(); desenhar(); } };
    }
    desenhar();
  }

  const abrirSeVisivel = () => {
    if (location.hash !== '#frota-checklist') return;
    try { montar(); } catch (e) { window.Util && Util.falha('abrir o Checklist da Frota', e); painel.innerHTML = '<p class="data-info">Não foi possível abrir o Checklist. Atualize a página (Ctrl+F5). Seus dados salvos não foram alterados.</p>'; }
  };
  window.addEventListener('hashchange', abrirSeVisivel);
  abrirSeVisivel();
})();
