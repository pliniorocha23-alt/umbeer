// Cadastro · perfis e acessos (25/11/2026). window.CadAcesso: o que cada perfil de colaborador vê e edita no portal.
// ATENÇÃO: o portal é um site estático; isto organiza as telas (esconde menus e bloqueia a navegação), não é segurança.
// Proteção de verdade depende do login no servidor (proposta portal-login-vercel). Dados só no navegador.
// "Quem sou eu" fica em "umbeer_cad_eu" (id do colaborador, só neste navegador). Sem administrador cadastrado, ou sem ninguém escolhido, tudo fica aberto como antes.
(function (root) {
  const CHAVE_EU = 'umbeer_cad_eu';
  const PERFIS = { admin: 'Administrador', gestor: 'Gestor', operador: 'Operador', consulta: 'Consulta' };
  const AREAS = { armazem: 'Armazém', puxada: 'Puxada', entrega: 'Entrega', frota: 'Frota', gente: 'Gente' };
  // tela (data-pagina do menu) -> área; null = comum a todos; 'cadastro' = Cadastro (colaboradores e perfis)
  const TELAS = {
    inicio: { nome: 'Início', area: null }, workstation: { nome: 'Workstation', area: null },
    'controle-estoque': { nome: 'Controle de estoque', area: 'armazem' }, puxada: { nome: 'Puxada', area: 'puxada' },
    escala: { nome: 'Escala', area: 'entrega' }, roteirizacao: { nome: 'Roteirização', area: 'entrega' },
    'frota-veiculos': { nome: 'Frota · Veículos', area: 'frota' }, 'frota-checklist': { nome: 'Frota · Checklist', area: 'frota' },
    'banco-horas': { nome: 'Banco de horas', area: 'gente' }, metas: { nome: 'Metas e incentivos', area: 'gente' }, cadastro: { nome: 'Cadastro', area: 'cadastro' }
  };
  const C = () => root.Cadastro;

  // Regra única: 'editar' | 'ver' | null (sem acesso)
  //  admin: edita tudo · gestor: edita a sua área, vê as outras, vê o Cadastro · operador: só a sua área (e o Início/Workstation)
  //  consulta: vê tudo, menos o Cadastro, e não edita
  function nivel(perfil, areaAcesso, tela) {
    const t = TELAS[tela]; if (!t) return null;
    if (perfil === 'admin') return 'editar';
    if (t.area === null) return 'ver';
    if (t.area === 'cadastro') return perfil === 'gestor' ? 'ver' : null;
    if (perfil === 'gestor') return areaAcesso === t.area ? 'editar' : 'ver';
    if (perfil === 'operador') return areaAcesso === t.area ? 'editar' : null;
    if (perfil === 'consulta') return 'ver';
    return null;
  }

  const colaboradores = () => { try { return C().tabela('colaboradores').listar(); } catch (e) { return []; } };
  const lerEu = () => { try { return localStorage.getItem(CHAVE_EU) || ''; } catch (e) { return ''; } };
  function eu() {
    const id = lerEu(); if (!id) return null;
    const c = colaboradores().find(x => x.id === id && x.ativo !== false);
    return c ? { id: c.id, nome: c.nome, perfil: c.perfil || 'consulta', areaAcesso: c.areaAcesso || '' } : null;
  }
  // aberto = sem controle: nenhum administrador ativo cadastrado, ou ninguém escolhido neste navegador
  const aberto = () => !colaboradores().some(c => c.perfil === 'admin' && c.ativo !== false) || !eu();
  // Com login (Firebase), o perfil vem da conta: master = tudo; demais = perfil e área definidos pelo Master. Sem login, vale o "quem sou eu" do navegador.
  const login = () => root.UmbeerAuth && root.UmbeerAuth.perfil ? root.UmbeerAuth : null;
  const pode = tela => { const l = login(); if (l) return l.perfil === 'master' ? 'editar' : nivel(l.perfil, l.area, tela); return aberto() ? 'editar' : nivel(eu().perfil, eu().areaAcesso, tela); };
  function escolher(id) {
    try { if (id) localStorage.setItem(CHAVE_EU, id); else localStorage.removeItem(CHAVE_EU); } catch (e) { root.Util && root.Util.falha('guardar quem é você', e); }
    aplicar();
  }

  // ---------- aplicação no menu ----------
  const hashTela = () => (location.hash || '#inicio').slice(1).split(/[/?]/)[0] || 'inicio';
  function aplicar() {
    const links = [...document.querySelectorAll('a[data-pagina]')];
    links.forEach(a => { const ok = !!pode(a.dataset.pagina); a.hidden = !ok; });
    // esconde grupos e títulos de grupo que ficaram sem nenhum link visível (de dentro para fora)
    [...document.querySelectorAll('.nav-group')].reverse().forEach(g => {
      const vazio = !!g.querySelector('a[data-pagina]') && !g.querySelector('a[data-pagina]:not([hidden])');
      const titulo = g.previousElementSibling && g.previousElementSibling.matches('.menu__toggle') ? g.previousElementSibling : null;
      g.hidden = vazio; if (titulo) titulo.hidden = vazio;
    });
    guardar();
    const sel = document.getElementById('cadAcessoEu'); if (sel && sel.value !== lerEu()) sel.value = lerEu();
  }
  function guardar() {
    const t = hashTela();
    if (TELAS[t] && !pode(t) && location.hash !== '#inicio') location.hash = '#inicio';
  }

  // ---------- aba "Perfis e acessos" ----------
  const CSS = `.cada{font-family:Roboto,Arial,sans-serif;color:#221c15}.cada h2{font-family:Jost,Roboto,sans-serif;font-size:18px;margin:0 0 8px}
.cada p{font-size:14px;color:#5f5446;margin:6px 0 10px;line-height:1.45}.cada label{display:block;font-size:13px;color:#5f5446;margin:10px 0 3px}
.cada select{font:inherit;padding:7px 9px;border:1px solid #ebe4d8;border-radius:6px;background:#fff;max-width:100%}
.cada .rolar{overflow-x:auto;border:1px solid #ebe4d8;border-radius:8px;background:#fff;margin:8px 0}.cada table{border-collapse:collapse;width:100%;font-size:14px}
.cada th{background:#faf6ee;text-align:left;padding:8px;font-weight:600;white-space:nowrap}.cada td{padding:7px 8px;border-top:1px solid #f1ebe0}
.cada .ed{color:#2e7d32;font-weight:600}.cada .ve{color:#7a5424}.cada .no{color:#9a8f80}
.cada .aviso{background:#faf6ee;border:1px solid #ebe4d8;border-radius:8px;padding:10px 12px;font-size:13px;color:#5f5446;line-height:1.45}`;
  const rot = n => n === 'editar' ? '<span class="ed">Edita</span>' : n === 'ver' ? '<span class="ve">Só vê</span>' : '<span class="no">Sem acesso</span>';
  function montarPerfis(el) {
    if (!document.getElementById('cada-css')) { const s = document.createElement('style'); s.id = 'cada-css'; s.textContent = CSS; document.head.appendChild(s); }
    el.classList.add('cada');
    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const cols = colaboradores().filter(c => c.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const nAdmin = cols.filter(c => c.perfil === 'admin').length, atual = lerEu();
    const contagem = p => cols.filter(c => (c.perfil || 'consulta') === p).length;
    const linhas = Object.keys(PERFIS).map(p => {
      const propria = nivel(p, 'puxada', 'puxada'), outra = nivel(p, 'puxada', 'frota-veiculos'), cad = nivel(p, 'puxada', 'cadastro');
      return `<tr><td><b>${PERFIS[p]}</b></td><td>${rot(propria)}</td><td>${rot(outra)}</td><td>${rot(cad)}</td><td>${contagem(p)}</td></tr>`;
    }).join('');
    el.innerHTML = `<h2>Perfis e acessos</h2>
      <p>Cada colaborador tem um perfil (e, para gestor e operador, uma área). O portal mostra só o que o perfil pode ver. A área é Armazém, Puxada, Entrega, Frota ou Gente.</p>
      <div class="rolar"><table><thead><tr><th>Perfil</th><th>Na sua área</th><th>Nas outras áreas</th><th>Cadastro</th><th>Pessoas</th></tr></thead><tbody>${linhas}</tbody></table></div>
      <p>Início e Workstation aparecem para todos. O Cadastro de colaboradores só é alterado por Administrador; o Gestor só consulta.</p>
      <label for="cadAcessoEu">Quem é você neste navegador</label>
      <select id="cadAcessoEu"><option value="">Ninguém (sem restrição)</option>${cols.map(c => `<option value="${esc(c.id)}"${c.id === atual ? ' selected' : ''}>${esc(c.nome)} · ${PERFIS[c.perfil || 'consulta']}${c.areaAcesso && (c.perfil === 'gestor' || c.perfil === 'operador') ? ' · ' + AREAS[c.areaAcesso] : ''}</option>`).join('')}</select>
      <div class="aviso" style="margin-top:12px">${nAdmin ? (eu() ? 'Controle ligado neste navegador.' : 'Há administrador cadastrado, mas ninguém escolhido aqui: o portal está sem restrição neste navegador.') : 'Sem restrição: cadastre pelo menos um Administrador e escolha quem é você para ligar o controle.'}
      Atenção: isto organiza as telas por perfil, mas não é senha. Quem abrir o portal em outro navegador, ou souber escolher "Ninguém", vê tudo. Proteção de verdade só com o login no servidor.</div>`;
    el.querySelector('#cadAcessoEu').onchange = e => {
      const id = e.target.value, c = cols.find(x => x.id === id);
      if (id && c && c.perfil !== 'admin' && !confirm('Escolher ' + c.nome + ' (' + PERFIS[c.perfil || 'consulta'] + ') limita as telas neste navegador. Para voltar, só um Administrador (ou limpar os dados do site). Continuar?')) { e.target.value = lerEu(); return; }
      escolher(id); montarPerfis(el);
    };
  }

  const api = { PERFIS, AREAS, TELAS, nivel, eu, aberto, pode, escolher, aplicar, montarPerfis };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CadAcesso = api;
  if (typeof document !== 'undefined' && root === window) {
    const ini = () => { aplicar(); window.addEventListener('hashchange', guardar); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ini); else ini();
  }
})(typeof window !== 'undefined' ? window : globalThis);
