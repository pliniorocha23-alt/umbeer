// Cadastro · ligação com o Banco de Horas (C3.3, 26/11/2026). window.CadPonto.
// Quando o relatório do ponto vem sem cargo/área, usa a função/área do Cadastro de Colaboradores (casando pelo nome, sem acento nem caixa).
// Quem está no ponto e não está no Cadastro vira lista "Sem cadastro" com botão Cadastrar (sem CPF, PIS, CTPS ou salário). Dados só no navegador.
(function (root) {
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const tab = () => { try { return root.Cadastro ? root.Cadastro.tabela('colaboradores') : null; } catch (e) { return null; } };
  // nome normalizado -> registro do Cadastro (se houver repetido, vale o ativo)
  function indice() {
    const m = new Map(), t = tab(); if (!t) return m;
    t.listar().forEach(c => { const k = norm(c.nome); if (k && (!m.has(k) || (m.get(k).ativo === false && c.ativo !== false))) m.set(k, c); });
    return m;
  }
  // O ponto manda; o Cadastro só preenche o que o ponto não trouxe.
  function completar(ind, nome, cargo, area) {
    const cad = ind.get(norm(nome)) || null, v = s => String(s == null ? '' : s).trim();
    return { cargo: v(cargo) || (cad ? v(cad.funcao) : ''), area: v(area) || (cad ? v(cad.area) : ''), cad };
  }
  function cadastrar(p) {
    const t = tab(); if (!t) return { ok: false, erro: 'Cadastro indisponível.' };
    const nome = String(p.nome || '').replace(/\s+/g, ' ').trim(), funcao = String(p.cargo || '').trim();
    if (!nome) return { ok: false, erro: 'Sem nome.' };
    if (!funcao) return { ok: false, erro: nome + ': o ponto não trouxe o cargo; cadastre pela aba Colaboradores.' };
    if (indice().has(norm(nome))) return { ok: true, jaExistia: true };
    const ok = t.salvar({ nome, funcao, area: String(p.area || '').trim(), ativo: true });
    return ok ? { ok: true } : { ok: false, erro: nome + ': ' + t.ultimoErro };
  }
  const podeEditar = () => !root.CadAcesso || root.CadAcesso.pode('cadastro') === 'editar';

  const CSS = `.cpon{margin:12px 0;border:1px solid #ebe4d8;border-radius:8px;background:#fff;font-family:Roboto,Arial,sans-serif;color:#221c15}
.cpon summary{cursor:pointer;padding:10px 12px;font-size:14px;font-weight:600;color:#7a5424}.cpon .corpo{padding:0 12px 12px;font-size:14px}
.cpon p{margin:6px 0 10px;color:#5f5446;line-height:1.45}.cpon .rolar{overflow-x:auto;max-height:320px;overflow-y:auto}.cpon table{border-collapse:collapse;width:100%}
.cpon th{background:#faf6ee;text-align:left;padding:7px 8px;white-space:nowrap}.cpon td{padding:6px 8px;border-top:1px solid #f1ebe0}
.cpon button{font:inherit;font-size:13px;padding:6px 10px;border:1px solid #b08240;border-radius:6px;background:#fff;color:#7a5424;cursor:pointer;min-height:32px}
.cpon button.pri{background:#b08240;color:#fff}.cpon .msg{color:#b3261e;margin-top:8px}`;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // el: contêiner; pessoas: [{nome, cargo, area, cadastrado}] do ponto; aoMudar: refaz a tela depois de cadastrar
  function painel(el, pessoas, aoMudar) {
    if (!tab()) { el.hidden = true; return; }
    const falta = pessoas.filter(p => !p.cadastrado);
    el.hidden = !falta.length; if (!falta.length) { el.innerHTML = ''; return; }
    if (!document.getElementById('cpon-css')) { const s = document.createElement('style'); s.id = 'cpon-css'; s.textContent = CSS; document.head.appendChild(s); }
    el.className = 'cpon'; const pode = podeEditar(), aberto = el.dataset.aberto === '1';
    el.innerHTML = `<details${aberto ? ' open' : ''}><summary>${falta.length} ${falta.length === 1 ? 'pessoa do ponto sem cadastro' : 'pessoas do ponto sem cadastro'}</summary><div class="corpo">
      <p>Estão no relatório do ponto, mas não no Cadastro de Colaboradores. ${pode ? 'Cadastrar leva nome, cargo e área do ponto (perfil Consulta); ajuste depois em Cadastro › Colaboradores. Nada de CPF, PIS, CTPS ou salário.' : 'Só o Administrador cadastra.'}</p>
      ${pode ? '<button type="button" class="pri" data-todos>Cadastrar todos</button>' : ''}
      <div class="rolar"><table><thead><tr><th>Colaborador</th><th>Cargo</th><th>Área</th><th></th></tr></thead><tbody>${falta.map((p, i) =>
        `<tr><td>${esc(p.nome)}</td><td>${esc(p.cargo)}</td><td>${esc(p.area)}</td><td>${pode ? `<button type="button" data-i="${i}">Cadastrar</button>` : ''}</td></tr>`).join('')}</tbody></table></div><div class="msg" role="alert"></div></div></details>`;
    el.querySelector('details').addEventListener('toggle', e => { el.dataset.aberto = e.target.open ? '1' : '0'; });
    const fazer = lista => {
      const erros = []; lista.forEach(p => { const r = cadastrar(p); if (!r.ok) erros.push(r.erro); });
      if (aoMudar) aoMudar();
      const m = el.querySelector('.msg'); if (m && erros.length) m.textContent = erros.slice(0, 5).join(' ') + (erros.length > 5 ? ' (+' + (erros.length - 5) + ')' : '');
    };
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-todos')) { if (confirm('Cadastrar ' + falta.length + ' pessoas como colaboradores (perfil Consulta)?')) fazer(falta); }
      else if (b.dataset.i != null) fazer([falta[+b.dataset.i]]);
    };
  }
  const api = { norm, indice, completar, cadastrar, painel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CadPonto = api;
})(typeof window !== 'undefined' ? window : globalThis);
