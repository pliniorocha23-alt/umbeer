// Cadastro · aba Produtos (C1.1). Base = window.PRODUTOS (somente leitura); edições do usuário ficam por cima em
// "umbeer_cad_produtos" ({v:1, itens:[...], atualizado}). Nunca apaga a base: "voltar à base" só remove a edição.
// Se o cad-dados.js (window.Cadastro) existir, usa a API dele; senão usa a camada mínima daqui, no mesmo contrato.
(function (root) {
  const CHAVE = 'umbeer_cad_produtos', CHAVE_LOG = 'umbeer_cad_log';
  const CAMPOS = ['codigo', 'codigoDV', 'nome', 'fornecedor', 'unidade', 'retornavel', 'grupoAtivo', 'cxPorPalete', 'objetivoDias', 'ativo', 'obs'];
  const base = () => root.PRODUTOS || {};
  const deBase = (cod, p) => ({ codigo: String(cod), codigoDV: p.dv || '', nome: p.nome || '', fornecedor: p.fornecedor || '', unidade: '',
    retornavel: p.ret || '', grupoAtivo: '', cxPorPalete: p.paletes > 0 ? p.paletes : '', objetivoDias: '', ativo: true, obs: '' });
  const igual = (a, b) => CAMPOS.every(c => String(a[c] == null ? '' : a[c]) === String(b[c] == null ? '' : b[c]));

  function validar(r, existentes) {
    const e = [];
    if (!/^\d{3,5}$/.test(r.codigo || '')) e.push('Código sem dígito: 3 a 5 números.');
    if (r.codigoDV && !(/^\d{4,6}$/.test(r.codigoDV) && r.codigoDV.startsWith(r.codigo))) e.push('Código com dígito: 4 a 6 números, começando pelo código.');
    if (!String(r.nome || '').trim()) e.push('Informe o nome.');
    if (r.cxPorPalete !== '' && !(Number(r.cxPorPalete) > 0)) e.push('Caixas por palete: número maior que zero (ou deixe vazio).');
    if (r.objetivoDias !== '' && !(Number(r.objetivoDias) >= 1 && Number(r.objetivoDias) <= 60)) e.push('Objetivo em dias: de 1 a 60 (ou deixe vazio).');
    if (r.retornavel && !['RET', 'DES'].includes(r.retornavel)) e.push('Retornável: RET ou DES.');
    if (existentes && existentes.includes(r.codigo)) e.push('Já existe produto com esse código.');
    return e;
  }

  // Camada mínima (contrato do spec); só entra se o cad-dados.js ainda não foi publicado
  function camadaMinima() {
    const ler = () => Util.lerSalvo(CHAVE, { v: 1, itens: [] }, v => Util.objeto(v) && Array.isArray(v.itens));
    const gravar = itens => Util.salvar(CHAVE, { v: 1, itens, atualizado: new Date().toISOString() });
    const log = (id, campo, de, para) => {
      const l = Util.lerSalvo(CHAVE_LOG, [], Array.isArray);
      l.push({ quando: new Date().toISOString(), tabela: 'produtos', id, campo, de, para });
      Util.salvar(CHAVE_LOG, l.slice(-200));
    };
    const editados = () => ler().itens.filter(i => i && i.codigo);
    const listar = () => {
      const ed = {}; editados().forEach(i => { ed[i.codigo] = i; });
      const todos = Object.entries(base()).map(([c, p]) => ed[c] || deBase(c, p));
      editados().forEach(i => { if (!base()[i.codigo]) todos.push(i); });
      return todos;
    };
    const t = {
      listar, obter: id => listar().find(r => r.codigo === String(id)) || null,
      validar: r => validar(r),
      salvar(r) {
        const ant = t.obter(r.codigo) || {};
        const novoNaBase = !!base()[r.codigo];
        const itens = editados().filter(i => i.codigo !== r.codigo);
        if (!(novoNaBase && igual(r, deBase(r.codigo, base()[r.codigo])))) itens.push(r);
        CAMPOS.forEach(c => { if (String(ant[c] == null ? '' : ant[c]) !== String(r[c] == null ? '' : r[c])) log(r.codigo, c, ant[c] == null ? '' : ant[c], r[c]); });
        return gravar(itens);
      },
      remover(id) {   // base: volta ao valor original; produto novo: apaga
        log(String(id), '(registro)', 'editado', base()[id] ? 'voltou à base' : 'removido');
        return gravar(editados().filter(i => i.codigo !== String(id)));
      }
    };
    return t;
  }
  const tabela = () => (root.Cadastro && root.Cadastro.tabela) ? root.Cadastro.tabela('produtos') : (camadaMinima._t = camadaMinima._t || camadaMinima());

  const CSS = `.cadp{font-family:Roboto,Arial,sans-serif;color:#221c15}.cadp h2{font-family:Jost,Roboto,sans-serif;font-size:18px;margin:0 0 10px}
.cadp-barra{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}.cadp input,.cadp select,.cadp textarea{font:inherit;padding:7px 9px;border:1px solid #ebe4d8;border-radius:6px;background:#fff;min-width:0}
.cadp-barra input[type=search]{flex:1 1 200px}.cadp button{font:inherit;padding:7px 12px;border-radius:6px;border:1px solid #b08240;background:#fff;color:#7a5424;cursor:pointer}
.cadp button.prim{background:#b08240;color:#fff}.cadp-info{font-size:13px;color:#5f5446;margin:6px 0}
.cadp-rolar{overflow-x:auto;border:1px solid #ebe4d8;border-radius:8px;background:#fff}.cadp table{border-collapse:collapse;width:100%;font-size:14px}
.cadp th{background:#faf6ee;text-align:left;padding:8px;font-weight:600;white-space:nowrap}.cadp td{padding:7px 8px;border-top:1px solid #f1ebe0}
.cadp tbody tr{cursor:pointer}.cadp tbody tr:hover{background:#fbf8f1}.cadp .inativo{color:#9a8f80}
.cadp-sel{display:inline-block;padding:1px 8px;border-radius:10px;font-size:12px;background:#f3e7d0;color:#7a5424}
.cadp-ficha{position:fixed;inset:0;background:rgba(34,28,21,.35);display:flex;justify-content:flex-end;z-index:50}
.cadp-ficha form{background:#faf6ee;width:min(420px,100%);height:100%;overflow:auto;padding:16px;box-sizing:border-box}
.cadp-ficha label{display:block;font-size:13px;margin:8px 0 2px;color:#5f5446}.cadp-ficha input,.cadp-ficha select,.cadp-ficha textarea{width:100%;box-sizing:border-box}
.cadp-erro{color:#b3261e;font-size:13px;margin-top:8px}.cadp-acoes{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}`;

  function montar(el) {
    if (!document.getElementById('cadp-css')) { const s = document.createElement('style'); s.id = 'cadp-css'; s.textContent = CSS; document.head.appendChild(s); }
    el.classList.add('cadp');
    const f = { q: '', forn: '', ret: '', so: '', pag: 1 };
    const POR_PAG = 100;
    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const situacao = r => { const b = base()[r.codigo]; return !b ? 'novo' : igual(r, deBase(r.codigo, b)) ? '' : 'alterado'; };

    function desenhar() {
      const tab = tabela(), todos = tab.listar();
      const forns = [...new Set(todos.map(r => r.fornecedor).filter(Boolean))].sort();
      const q = norm(f.q).trim();
      let l = todos.filter(r => (!q || norm(r.codigo + ' ' + r.codigoDV + ' ' + r.nome).includes(q)) && (!f.forn || r.fornecedor === f.forn) && (!f.ret || r.retornavel === f.ret) &&
        (!f.so || (f.so === 'inativo' ? !r.ativo : situacao(r) === f.so)));
      l.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      const pags = Math.max(1, Math.ceil(l.length / POR_PAG)); f.pag = Math.min(f.pag, pags);
      const lin = l.slice((f.pag - 1) * POR_PAG, f.pag * POR_PAG);
      const sel = (v, op) => op.map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
      el.innerHTML = `<h2>Produtos</h2><div class="cadp-barra">
        <input type="search" id="cadp-q" placeholder="Buscar código ou nome" value="${esc(f.q)}">
        <select id="cadp-forn">${sel(f.forn, [['', 'Todos os fornecedores'], ...forns.map(x => [x, x])])}</select>
        <select id="cadp-ret">${sel(f.ret, [['', 'Retornável ou não'], ['RET', 'Retornável'], ['DES', 'Descartável']])}</select>
        <select id="cadp-so">${sel(f.so, [['', 'Todos'], ['alterado', 'Alterados'], ['novo', 'Novos'], ['inativo', 'Inativos']])}</select>
        <button class="prim" id="cadp-novo">Novo produto</button></div>
        <div class="cadp-info">${l.length} de ${todos.length} produtos${pags > 1 ? ` · página ${f.pag}/${pags} <button id="cadp-ant">‹</button> <button id="cadp-prox">›</button>` : ''}</div>
        <div class="cadp-rolar"><table><thead><tr><th>Código</th><th>Com dígito</th><th>Nome</th><th>Fornecedor</th><th>Cx/palete</th><th>Objetivo (dias)</th><th>Situação</th></tr></thead><tbody>${
          lin.map(r => `<tr data-c="${esc(r.codigo)}" class="${r.ativo ? '' : 'inativo'}"><td>${esc(r.codigo)}</td><td>${esc(r.codigoDV)}</td><td>${esc(r.nome)}</td><td>${esc(r.fornecedor)}</td><td>${esc(r.cxPorPalete)}</td><td>${esc(r.objetivoDias)}</td>
          <td>${situacao(r) === 'alterado' ? '<span class="cadp-sel">Alterado</span>' : situacao(r) === 'novo' ? '<span class="cadp-sel">Novo</span>' : ''}${r.ativo ? '' : ' inativo'}</td></tr>`).join('') ||
          '<tr><td colspan="7">Nenhum produto com esses filtros.</td></tr>'}</tbody></table></div>`;
      const q$ = id => el.querySelector(id);
      q$('#cadp-q').oninput = e => { f.q = e.target.value; f.pag = 1; const p = e.target.selectionStart; desenhar(); const n = q$('#cadp-q'); n.focus(); n.setSelectionRange(p, p); };
      [['#cadp-forn', 'forn'], ['#cadp-ret', 'ret'], ['#cadp-so', 'so']].forEach(([id, k]) => { q$(id).onchange = e => { f[k] = e.target.value; f.pag = 1; desenhar(); }; });
      q$('#cadp-novo').onclick = () => ficha(null);
      if (q$('#cadp-ant')) { q$('#cadp-ant').onclick = () => { f.pag = Math.max(1, f.pag - 1); desenhar(); }; q$('#cadp-prox').onclick = () => { f.pag = Math.min(pags, f.pag + 1); desenhar(); }; }
      el.querySelectorAll('tbody tr[data-c]').forEach(tr => { tr.onclick = () => ficha(tr.dataset.c); });
    }

    function ficha(cod) {
      const tab = tabela(), novo = cod == null, r = novo ? deBase('', {}) : tab.obter(cod);
      if (!r) return;
      const b = base()[cod], alterado = !novo && situacao(r) === 'alterado';
      const campo = (c, rot, extra = '') => `<label>${rot}<input name="${c}" value="${esc(r[c])}" ${extra}></label>`;
      const w = document.createElement('div'); w.className = 'cadp-ficha cadp';
      w.innerHTML = `<form><h2>${novo ? 'Novo produto' : esc(r.nome)}</h2>
        ${b ? `<div class="cadp-info">Valores da base: ${esc(b.nome)}${alterado ? ' · esta ficha difere da base' : ''}</div>` : ''}
        ${campo('codigo', 'Código (sem dígito)', novo ? 'inputmode="numeric"' : 'readonly')}${campo('codigoDV', 'Código com dígito', 'inputmode="numeric"')}${campo('nome', 'Nome')}${campo('fornecedor', 'Fornecedor')}
        ${campo('unidade', 'Unidade (cx, Dz, L, un, Kg)')}
        <label>Retornável<select name="retornavel"><option value=""></option><option value="RET">Retornável</option><option value="DES">Descartável</option></select></label>
        ${campo('grupoAtivo', 'Grupo de ativo')}${campo('cxPorPalete', 'Caixas por palete', 'inputmode="decimal"')}${campo('objetivoDias', 'Objetivo (dias de estoque)', 'inputmode="numeric"')}
        <label><input type="checkbox" name="ativo" style="width:auto" ${r.ativo ? 'checked' : ''}> Ativo</label>
        <label>Observação<textarea name="obs" rows="3">${esc(r.obs)}</textarea></label>
        <div class="cadp-erro" id="cadp-erro"></div>
        <div class="cadp-acoes"><button class="prim" type="submit">Salvar</button><button type="button" id="cadp-cancelar">Cancelar</button>
        ${!novo ? `<button type="button" id="cadp-reverter">${b ? 'Voltar à base' : 'Remover produto'}</button>` : ''}</div></form>`;
      document.body.appendChild(w);
      const form = w.querySelector('form'); form.retornavel.value = r.retornavel || '';
      const fechar = () => { w.remove(); desenhar(); };
      w.onclick = e => { if (e.target === w) w.remove(); };
      form.querySelector('#cadp-cancelar').onclick = () => w.remove();
      const rv = form.querySelector('#cadp-reverter');
      if (rv) rv.onclick = () => { if (confirm(b ? 'Descartar as edições e voltar aos valores da base?' : 'Remover este produto do cadastro?')) { tab.remover(cod); fechar(); } };
      form.onsubmit = e => {
        e.preventDefault();
        const n = {}; CAMPOS.forEach(c => { n[c] = c === 'ativo' ? form.ativo.checked : (c === 'cxPorPalete' ? String(form[c].value).trim().replace(',', '.') : String(form[c].value).trim()); });
        const erros = validar(n, novo && tab.obter(n.codigo) ? [n.codigo] : null);
        if (erros.length) { w.querySelector('#cadp-erro').textContent = erros.join(' '); return; }
        if (!tab.salvar(n)) { w.querySelector('#cadp-erro').textContent = 'Não foi possível gravar: armazenamento do navegador cheio.'; return; }
        fechar();
      };
    }
    desenhar();
  }
  const api = { montar, validar, CAMPOS, deBase };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CadProdutos = api;
})(typeof window !== 'undefined' ? window : globalThis);
