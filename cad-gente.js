// Cadastro · abas Veículos e Colaboradores (C3.1). Dados só no navegador: "umbeer_cad_veiculos" e "umbeer_cad_colaboradores"
// ({v:1, itens:[...], atualizado}), log em "umbeer_cad_log" (últimas 200). Colaboradores: sem CPF, PIS, CTPS nem salário.
// Se o cad-dados.js (window.Cadastro) existir, usa a API dele; senão usa a camada mínima daqui, no mesmo contrato.
(function (root) {
  const CHAVE_LOG = 'umbeer_cad_log';
  const TIPOS = ['Vuc', 'Toco', 'Truck'];
  const PERFIS = { admin: 'Administrador', gestor: 'Gestor', operador: 'Operador', consulta: 'Consulta' };
  const AREAS = { armazem: 'Armazém', puxada: 'Puxada', entrega: 'Entrega', frota: 'Frota', gente: 'Gente' };
  const FUNCOES = ['Motorista', 'Ajudante', 'Conferente', 'Operador de empilhadeira', 'Auxiliar de depósito', 'Outra'];
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const placa = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  // Pontos de apoio: lê a mesma chave da Escala (somente leitura aqui; a edição é o item C3.2)
  const pontos = () => Util.lerSalvo('escala_apoio_v1', [], v => Array.isArray(v)).map(p => p && p.n).filter(Boolean);

  // C2.2: ordenar por coluna e ligar cada mensagem de erro ao seu campo
  const ordenar = (lista, col, dir, d) => lista.slice().sort((a, b) => dir * String(col ? col(a) : d.nome(a)).localeCompare(String(col ? col(b) : d.nome(b)), 'pt-BR', { numeric: true }));
  // C2.2 (2ª fatia): exportar a lista como está na tela (busca, filtro e ordem); só as colunas visíveis + Situação
  const matrizLista = (d, lista) => [d.colunas.map(c => c[0]).concat('Situação')].concat(lista.map(r => d.colunas.map(c => c[1](r)).concat(r.ativo ? 'Ativo' : 'Inativo')));
  const csvLista = m => '﻿' + m.map(l => l.map(v => { v = String(v == null ? '' : v); return /[;"\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';')).join('\r\n');
  function baixarLista(d, lista, formato) {
    const m = matrizLista(d, lista), z = new Date(), p = n => String(n).padStart(2, '0'), xl = formato === 'xlsx' && root.Xlsx;
    const blob = xl ? root.Xlsx.criar(m, { aba: d.titulo, largura: 20 }) : new Blob([csvLista(m)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'umbeer-lista-' + norm(d.titulo) + '-' + z.getFullYear() + p(z.getMonth() + 1) + p(z.getDate()) + (xl ? '.xlsx' : '.csv');
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  // C2.2 (3ª fatia): escolher colunas. Devolve o índice das colunas visíveis (sempre ao menos a 1ª); ocultas = índices escondidos
  const visiveis = (d, ocultas) => { const v = d.colunas.map((c, i) => i).filter(i => !(ocultas || []).includes(i)); return v.length ? v : [0]; };
  const comColunas = (d, ocultas) => Object.assign({}, d, { colunas: visiveis(d, ocultas).map(i => d.colunas[i]) });
  // C2.2 (4ª fatia): filtro por coluna ("contém", sem acento/maiúscula). fc = {índiceDaColuna: texto}; só vale para colunas visíveis
  const filtrarColunas = (d, lista, fc, vis) => { const ativos = (vis || d.colunas.map((c, i) => i)).filter(i => fc && norm(fc[i]).trim()); return ativos.length ? lista.filter(r => ativos.every(i => norm(d.colunas[i][1](r)).includes(norm(fc[i]).trim()))) : lista; };
  const CAMPO_ERRO = [[/^Placa/, 'placa'], [/^Tipo/, 'tipo'], [/^Capacidade em caixas/, 'capacidadeCaixas'], [/^Capacidade em peso/, 'capacidadePeso'], [/^Capacidade/, 'capacidadePaletes'], [/^Informe o nome/, 'nome'], [/^Informe a fun/, 'funcao'],
    [/^Hor[aá]rio/, 'horarioEscala'], [/^Perfil/, 'perfil'], [/^Operador precisa/, 'areaAcesso']];
  const campoDoErro = msg => (CAMPO_ERRO.find(x => x[0].test(msg)) || [])[1] || '';

  const DEF = {
    veiculos: {
      titulo: 'Veículos', um: 'veículo', novo: 'Novo veículo', chave: 'placa',
      campos: ['placa', 'tipo', 'capacidadePaletes', 'capacidadeCaixas', 'capacidadePeso', 'pontoPartida', 'ativo', 'obs'],
      vazio: () => ({ placa: '', tipo: 'Toco', capacidadePaletes: '', capacidadeCaixas: '', capacidadePeso: '', pontoPartida: '', ativo: true, obs: '' }),
      id: r => placa(r.placa),
      nome: r => r.placa,
      colunas: [['Placa', r => r.placa], ['Tipo', r => r.tipo], ['Paletes', r => r.capacidadePaletes], ['Caixas', r => r.capacidadeCaixas], ['Peso (kg)', r => r.capacidadePeso], ['Ponto de partida', r => r.pontoPartida]],
      validar(r) {
        const e = [];
        if (!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(placa(r.placa))) e.push('Placa: 3 letras, 1 número, 1 letra ou número e 2 números (ex.: ABC1D23).');
        if (!TIPOS.includes(r.tipo)) e.push('Tipo: Vuc, Toco ou Truck.');
        if (r.capacidadePaletes !== '' && !(Number(r.capacidadePaletes) > 0 && Number(r.capacidadePaletes) <= 40)) e.push('Capacidade: paletes de 1 a 40 (ou deixe vazio).');
        if (r.capacidadeCaixas && !(Number(r.capacidadeCaixas) > 0 && Number(r.capacidadeCaixas) <= 3000)) e.push('Capacidade em caixas: de 1 a 3000 (ou deixe vazio).');
        if (r.capacidadePeso && !(Number(r.capacidadePeso) > 0 && Number(r.capacidadePeso) <= 60000)) e.push('Capacidade em peso: de 1 a 60.000 kg (ou deixe vazio).');
        return e;
      },
      limpar: r => Object.assign(r, { placa: placa(r.placa) })
    },
    colaboradores: {
      titulo: 'Colaboradores', um: 'colaborador', novo: 'Novo colaborador', chave: 'id',
      campos: ['id', 'nome', 'funcao', 'area', 'pontoBase', 'horarioEscala', 'perfil', 'areaAcesso', 'ativo', 'obs'],
      vazio: () => ({ id: '', nome: '', funcao: 'Motorista', area: '', pontoBase: '', horarioEscala: '', perfil: 'consulta', areaAcesso: '', ativo: true, obs: '' }),
      id: r => r.id,
      nome: r => r.nome,
      colunas: [['Nome', r => r.nome], ['Função', r => r.funcao], ['Área', r => r.area], ['Perfil de acesso', r => PERFIS[r.perfil || 'consulta'] + (r.areaAcesso && r.perfil !== 'admin' && r.perfil !== 'consulta' ? ' · ' + AREAS[r.areaAcesso] : '')], ['Ponto base', r => r.pontoBase], ['Horário', r => r.horarioEscala]],
      validar(r) {
        const e = [];
        if (!String(r.nome || '').trim()) e.push('Informe o nome.');
        if (!String(r.funcao || '').trim()) e.push('Informe a função.');
        if (r.horarioEscala && !/^\d{1,2}:\d{2}\s*(-|às|as|a)\s*\d{1,2}:\d{2}$/i.test(r.horarioEscala.trim())) e.push('Horário no formato 07:00 - 16:00 (ou deixe vazio).');
        if (!PERFIS[r.perfil]) e.push('Escolha o perfil de acesso.');
        if (r.perfil === 'operador' && !r.areaAcesso) e.push('Operador precisa de uma área de acesso.');
        return e;
      },
      limpar: r => { if (!r.id) r.id = 'c' + Date.now().toString(36); r.nome = r.nome.replace(/\s+/g, ' '); return r; }
    }
  };

  // Camada mínima (contrato do spec); só entra se o cad-dados.js ainda não foi publicado
  function camadaMinima(nome) {
    const chave = 'umbeer_cad_' + nome, d = DEF[nome];
    const ler = () => Util.lerSalvo(chave, { v: 1, itens: [] }, v => Util.objeto(v) && Array.isArray(v.itens)).itens.filter(i => i && d.id(i));
    const log = (id, campo, de, para) => {
      const l = Util.lerSalvo(CHAVE_LOG, [], Array.isArray);
      l.push({ quando: new Date().toISOString(), tabela: nome, id, campo, de, para });
      Util.salvar(CHAVE_LOG, l.slice(-200));
    };
    const t = {
      listar: ler, obter: id => ler().find(r => d.id(r) === String(id)) || null,
      validar: r => d.validar(r),
      salvar(r) {
        const id = d.id(r), ant = t.obter(id) || {};
        const itens = ler().filter(i => d.id(i) !== id); itens.push(r);
        d.campos.forEach(c => { if (String(ant[c] == null ? '' : ant[c]) !== String(r[c] == null ? '' : r[c])) log(id, c, ant[c] == null ? '' : ant[c], r[c]); });
        return Util.salvar(chave, { v: 1, itens, atualizado: new Date().toISOString() });
      },
      remover(id) {
        log(String(id), '(registro)', 'cadastrado', 'removido');
        return Util.salvar(chave, { v: 1, itens: ler().filter(i => d.id(i) !== String(id)), atualizado: new Date().toISOString() });
      }
    };
    return t;
  }
  const cache = {};
  const tabela = nome => (root.Cadastro && root.Cadastro.tabela) ? root.Cadastro.tabela(nome) : (cache[nome] = cache[nome] || camadaMinima(nome));

  const CSS = `.cadg{font-family:Roboto,Arial,sans-serif;color:#221c15}.cadg h2{font-family:Jost,Roboto,sans-serif;font-size:18px;margin:0 0 10px}
.cadg-barra{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}.cadg input,.cadg select,.cadg textarea{font:inherit;padding:7px 9px;border:1px solid #ebe4d8;border-radius:6px;background:#fff;min-width:0}
.cadg-barra input[type=search]{flex:1 1 200px}.cadg button{font:inherit;padding:7px 12px;border-radius:6px;border:1px solid #b08240;background:#fff;color:#7a5424;cursor:pointer}
.cadg button.prim{background:#b08240;color:#fff}.cadg-info{font-size:13px;color:#5f5446;margin:6px 0}
.cadg-rolar{overflow-x:auto;border:1px solid #ebe4d8;border-radius:8px;background:#fff}.cadg table{border-collapse:collapse;width:100%;font-size:14px}
.cadg th{background:#faf6ee;text-align:left;padding:0;font-weight:600;white-space:nowrap}.cadg th .cadg-ord{border:0;background:none;color:inherit;font-weight:600;padding:8px;width:100%;text-align:left;border-radius:0}.cadg td{padding:7px 8px;border-top:1px solid #f1ebe0}
.cadg tbody tr{cursor:pointer}.cadg tbody tr:hover{background:#fbf8f1}.cadg .inativo{color:#9a8f80}
.cadg-vazio{padding:18px;text-align:center;color:#5f5446;font-size:14px}
.cadg-ficha{position:fixed;inset:0;background:rgba(34,28,21,.35);display:flex;justify-content:flex-end;z-index:50}
.cadg-ficha form{background:#faf6ee;width:min(420px,100%);height:100%;overflow:auto;padding:16px;box-sizing:border-box;font-family:Roboto,Arial,sans-serif;color:#221c15}
.cadg-ficha h2{font-family:Jost,Roboto,sans-serif;font-size:18px;margin:0 0 10px}
.cadg-ficha label{display:block;font-size:13px;margin:8px 0 2px;color:#5f5446}.cadg-ficha input,.cadg-ficha select,.cadg-ficha textarea{width:100%;box-sizing:border-box;font:inherit;padding:7px 9px;border:1px solid #ebe4d8;border-radius:6px;background:#fff}
.cadg-ficha button{font:inherit;padding:7px 12px;border-radius:6px;border:1px solid #b08240;background:#fff;color:#7a5424;cursor:pointer}.cadg-ficha button.prim{background:#b08240;color:#fff}
.cadg-erro{color:#b3261e;font-size:13px;margin-top:8px}.cadg-acoes{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}`;

  // nome: 'veiculos' | 'colaboradores'
  function montar(el, nome) {
    const d = DEF[nome]; if (!d) return;
    if (!document.getElementById('cadg-css')) { const s = document.createElement('style'); s.id = 'cadg-css'; s.textContent = CSS; document.head.appendChild(s); }
    el.classList.add('cadg');
    const CH_COL = 'umbeer_cad_colunas_' + nome;
    const f = { q: '', so: '', ord: -1, dir: 1, ocultas: Util.lerSalvo(CH_COL, [], v => Array.isArray(v)).filter(i => Number.isInteger(i) && i > 0 && i < d.colunas.length), abrirCols: false, fc: {}, abrirFil: false };
    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

    const edita = () => nome !== 'colaboradores' || !root.CadAcesso || root.CadAcesso.pode('cadastro') === 'editar';
    function desenhar() {
      const todos = tabela(nome).listar(), q = norm(f.q).trim();
      const l = todos.filter(r => (!q || norm(d.colunas.map(c => c[1](r)).join(' ')).includes(q)) && (!f.so || (f.so === 'inativo' ? !r.ativo : r.ativo)))
      if (f.ocultas.includes(f.ord)) f.ord = -1;
      const vis = visiveis(d, f.ocultas), nFil = vis.filter(i => norm(f.fc[i]).trim()).length, lf = filtrarColunas(d, l, f.fc, vis), lo = ordenar(lf, f.ord >= 0 ? d.colunas[f.ord][1] : null, f.dir, d);
      el.innerHTML = `<h2>${d.titulo}</h2><div class="cadg-barra">
        <input type="search" id="cadg-q" placeholder="Buscar" value="${esc(f.q)}">
        <select id="cadg-so"><option value="">Todos</option><option value="ativo"${f.so === 'ativo' ? ' selected' : ''}>Ativos</option><option value="inativo"${f.so === 'inativo' ? ' selected' : ''}>Inativos</option></select>
        ${edita() ? `<button class="prim" id="cadg-novo">${d.novo}</button>` : ''}
        ${todos.length ? '<button type="button" id="cadg-cols" aria-expanded="' + f.abrirCols + '">Colunas</button>' : ''}
        ${todos.length ? '<button type="button" id="cadg-fil" aria-expanded="' + f.abrirFil + '">Filtros' + (nFil ? ' (' + nFil + ')' : '') + '</button>' : ''}
        ${lf.length ? '<button type="button" id="cadg-xlsx" title="Baixa a lista como está na tela">Exportar lista .xlsx</button><button type="button" id="cadg-csv" title="Baixa a lista como está na tela">.csv</button>' : ''}</div>
        ${f.abrirCols && todos.length ? '<div class="cadg-info" id="cadg-colsbox">' + d.colunas.map((c, i) => '<label style="margin-right:12px;white-space:nowrap"><input type="checkbox" data-c="' + i + '"' + (f.ocultas.includes(i) ? '' : ' checked') + (i === 0 ? ' disabled' : '') + '> ' + esc(c[0]) + '</label>').join('') + '</div>' : ''}
        ${f.abrirFil && todos.length ? '<div class="cadg-info" id="cadg-filbox">' + vis.map(i => '<label style="margin-right:10px;display:inline-block">' + esc(d.colunas[i][0]) + '<br><input type="search" data-f="' + i + '" value="' + esc(f.fc[i] || '') + '" style="width:130px"></label>').join('') + '<br><button type="button" id="cadg-limpar">Limpar filtros</button></div>' : ''}
        ${edita() ? '' : '<div class="cadg-info">Somente leitura: só o perfil Administrador altera colaboradores.</div>'}
        <div class="cadg-info">${lf.length} de ${todos.length}</div>
        ${todos.length ? `<div class="cadg-rolar"><table><thead><tr>${vis.map(i => [i, d.colunas[i]]).map(([i, c]) => `<th aria-sort="${f.ord === i ? (f.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" class="cadg-ord" data-o="${i}" title="Ordenar por ${esc(c[0])}">${c[0]}${f.ord === i ? (f.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('')}<th>Situação</th></tr></thead><tbody>${
          lo.map(r => `<tr data-i="${esc(d.id(r))}" class="${r.ativo ? '' : 'inativo'}">${vis.map(i => `<td>${esc(d.colunas[i][1](r))}</td>`).join('')}<td>${r.ativo ? 'Ativo' : 'Inativo'}</td></tr>`).join('') ||
          `<tr><td colspan="${vis.length + 1}">Nada com esses filtros.</td></tr>`}</tbody></table></div>`
          : `<div class="cadg-vazio">Nenhum ${d.um} cadastrado ainda.</div>`}`;
      const q$ = id => el.querySelector(id);
      q$('#cadg-q').oninput = e => { f.q = e.target.value; const p = e.target.selectionStart; desenhar(); const n = q$('#cadg-q'); n.focus(); n.setSelectionRange(p, p); };
      q$('#cadg-so').onchange = e => { f.so = e.target.value; desenhar(); };
      el.querySelectorAll('.cadg-ord').forEach(b => { b.onclick = e => { e.stopPropagation(); const i = Number(b.dataset.o); if (f.ord === i) f.dir = -f.dir; else { f.ord = i; f.dir = 1; } desenhar(); const n = el.querySelector('.cadg-ord[data-o="' + i + '"]'); if (n) n.focus(); }; });
      if (q$('#cadg-xlsx')) { q$('#cadg-xlsx').onclick = () => baixarLista(comColunas(d, f.ocultas), lo, 'xlsx'); q$('#cadg-csv').onclick = () => baixarLista(comColunas(d, f.ocultas), lo, 'csv'); }
      if (q$('#cadg-fil')) q$('#cadg-fil').onclick = () => { f.abrirFil = !f.abrirFil; desenhar(); };
      if (q$('#cadg-limpar')) q$('#cadg-limpar').onclick = () => { f.fc = {}; desenhar(); };
      el.querySelectorAll('#cadg-filbox input[data-f]').forEach(x => { x.oninput = () => { const i = x.dataset.f, p = x.selectionStart; f.fc[i] = x.value; desenhar(); const n = el.querySelector('#cadg-filbox input[data-f="' + i + '"]'); if (n) { n.focus(); n.setSelectionRange(p, p); } }; });
      if (q$('#cadg-cols')) q$('#cadg-cols').onclick = () => { f.abrirCols = !f.abrirCols; desenhar(); };
      el.querySelectorAll('#cadg-colsbox input[data-c]').forEach(x => { x.onchange = () => {
        const i = Number(x.dataset.c); f.ocultas = x.checked ? f.ocultas.filter(k => k !== i) : f.ocultas.concat(i);
        Util.salvar(CH_COL, f.ocultas); desenhar(); const n = el.querySelector('#cadg-colsbox input[data-c="' + i + '"]'); if (n) n.focus(); }; });
      if (q$('#cadg-novo')) q$('#cadg-novo').onclick = () => ficha(null);
      el.querySelectorAll('tbody tr[data-i]').forEach(tr => { tr.onclick = () => ficha(tr.dataset.i); });
    }

    function ficha(id) {
      const tab = tabela(nome), novo = id == null, r = novo ? d.vazio() : tab.obter(id);
      if (!r || !edita()) return;
      const pts = pontos(), input = (c, rot, extra = '') => `<label>${rot}<input name="${c}" value="${esc(r[c])}" ${extra}></label>`;
      const lista = (c, rot, ops) => `<label>${rot}<input name="${c}" value="${esc(r[c])}" list="cadg-l-${c}"></label><datalist id="cadg-l-${c}">${ops.map(o => `<option value="${esc(o)}">`).join('')}</datalist>`;
      const corpo = nome === 'veiculos'
        ? `${input('placa', 'Placa', novo ? 'maxlength="8" style="text-transform:uppercase"' : 'readonly')}
           <label>Tipo<select name="tipo">${TIPOS.map(t => `<option>${t}</option>`).join('')}</select></label>
           ${input('capacidadePaletes', 'Capacidade (paletes)', 'inputmode="decimal"')}${input('capacidadeCaixas', 'Capacidade (caixas)', 'inputmode="decimal"')}
           ${input('capacidadePeso', 'Capacidade (peso, kg)', 'inputmode="decimal"')}<div class="cadg-info">Caixas e peso: os mesmos do sistema (Relatório PCD 03.11.49.02). Em Frota › Veículos, "Enviar relatório PCD" preenche sozinho.</div>
           ${lista('pontoPartida', 'Ponto de partida', pts)}`
        : `${input('nome', 'Nome')}${lista('funcao', 'Função', FUNCOES)}${input('area', 'Área (ex.: Entrega, Depósito)')}
           ${lista('pontoBase', 'Ponto base', pts)}${input('horarioEscala', 'Horário de escala (07:00 - 16:00)')}
           <label>Perfil de acesso<select name="perfil">${Object.keys(PERFIS).map(k => `<option value="${k}"${r.perfil === k ? ' selected' : ''}>${PERFIS[k]}</option>`).join('')}</select></label>
           <label>Área de acesso (gestor e operador)<select name="areaAcesso"><option value="">Nenhuma</option>${Object.keys(AREAS).map(k => `<option value="${k}"${r.areaAcesso === k ? ' selected' : ''}>${AREAS[k]}</option>`).join('')}</select></label>
           <div class="cadg-info">Define o que o portal mostra para esta pessoa. Veja a aba Perfis e acessos.</div>`;
      const w = document.createElement('div'); w.className = 'cadg-ficha';
      w.innerHTML = `<form><h2>${novo ? d.novo : esc(d.nome(r))}</h2>${corpo}
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="ativo" style="width:auto" ${r.ativo ? 'checked' : ''}> Ativo</label>
        <label>Observação<textarea name="obs" rows="3">${esc(r.obs)}</textarea></label>
        <div class="cadg-erro" id="cadg-erro"></div>
        <div class="cadg-acoes"><button class="prim" type="submit">Salvar</button><button type="button" id="cadg-cancelar">Cancelar</button>${!novo ? '<button type="button" id="cadg-remover">Remover</button>' : ''}</div></form>`;
      document.body.appendChild(w);
      const form = w.querySelector('form'); if (form.tipo) form.tipo.value = r.tipo || 'Toco';
      const avisar = erros => {
        form.querySelectorAll('[aria-invalid]').forEach(x => { x.removeAttribute('aria-invalid'); x.style.borderColor = ''; });
        w.querySelector('#cadg-erro').textContent = erros.join(' ');
        let primeiro = null;
        erros.forEach(m => { const c = campoDoErro(m), x = c && form[c]; if (x) { x.setAttribute('aria-invalid', 'true'); x.style.borderColor = '#b3261e'; primeiro = primeiro || x; } });
        if (primeiro) primeiro.focus();
      };
      const fechar = () => { w.remove(); desenhar(); };
      w.onclick = e => { if (e.target === w) w.remove(); };
      form.querySelector('#cadg-cancelar').onclick = () => w.remove();
      const rm = form.querySelector('#cadg-remover');
      if (rm) rm.onclick = () => { if (confirm('Remover "' + d.nome(r) + '" do cadastro? Esta ação fica registrada no log.')) { tab.remover(id); fechar(); } };
      form.onsubmit = e => {
        e.preventDefault();
        const n = Object.assign({}, r);
        d.campos.forEach(c => { if (form[c]) n[c] = c === 'ativo' ? form.ativo.checked : String(form[c].value).trim(); });
        n.ativo = form.ativo.checked; n.obs = form.obs.value.trim();
        if (n.perfil === 'admin' || n.perfil === 'consulta') n.areaAcesso = n.areaAcesso || '';
        ['capacidadePaletes', 'capacidadeCaixas', 'capacidadePeso'].forEach(c => { if (n[c] != null) n[c] = String(n[c]).replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); });
        const erros = d.validar(n);
        d.limpar(n);
        if (!erros.length && novo && tab.obter(d.id(n))) erros.push('Já existe ' + d.um + ' com essa placa.');
        if (erros.length) { avisar(erros); return; }
        if (!tab.salvar(n)) { w.querySelector('#cadg-erro').textContent = 'Não foi possível gravar: armazenamento do navegador cheio.'; return; }
        fechar();
      };
    }
    // C2.3: a busca do topo pediu um registro (CadBusca.pedirFicha): a lista abre filtrada nele e, para quem edita, com a ficha aberta
    const pend = api.pendente;
    if (pend && pend.nome === nome) {
      api.pendente = null;
      const r = tabela(nome).obter(pend.id);
      if (r) { f.q = String(d.nome(r) || ''); desenhar(); if (edita()) ficha(d.id(r)); return; }
    }
    desenhar();
  }
  const api = { montar, DEF, TIPOS, ordenar, campoDoErro, matrizLista, csvLista, visiveis, comColunas, filtrarColunas };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CadGente = api;
})(typeof window !== 'undefined' ? window : globalThis);
