// Busca do topo: acha telas do portal e produtos do cadastro (código ou nome).
// Tela: abre a página (e a aba). Produto: abre Gestão de Puxada > Estoque já pesquisando pelo código
// (com dígito, quando o cadastro tem, para não trazer outros códigos parecidos).
(function () {
  const campo = document.getElementById('buscaGeral'), lista = document.getElementById('buscaGeralLista');
  if (!campo || !lista) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // Telas: [nome, caminho, página, aba (opcional), outras palavras]
  const TELAS = [
    ['Início', 'Painel do dia', 'inicio', '', 'home volume pendencias bases'],
    ['Gestão de Puxada', 'Logística / Armazém / Puxada', 'puxada', '', 'marcacao pedido'],
    ['Estoque', 'Gestão de Puxada', 'puxada', 'estoque', 'listagem previsao grade dias'],
    ['Sugestão Cotas', 'Gestão de Puxada', 'puxada', 'cotas', 'cota fabrica malha teams'],
    ['Pedidos em Trânsito', 'Gestão de Puxada', 'puxada', 'transito', 'atlas'],
    ['Valor Estoque', 'Gestão de Puxada', 'puxada', 'valor', 'custo medio'],
    ['Controle de Estoque', 'Logística / Armazém', 'controle-estoque', '', 'pavg garrafeira barril palete inventario ativos 02.05.02'],
    ['Roteirização', 'Logística / Entrega', 'roteirizacao', '', 'rotas entrega mapa'],
    ['Frota · Veículos', 'Logística / Frota', 'frota-veiculos', '', 'frota carros caminhao placa'],
    ['Frota · Checklist', 'Logística / Frota', 'frota-checklist', '', 'frota vistoria saida veiculo carro'],
    ['Workstation Logística', 'Logística', 'workstation', '', 'escalas metas remuneracao'],
    ['Banco de Horas', 'Gente', 'banco-horas', '', 'ponto interjornada colaborador'],
    ['Metas e Incentivos', 'Logística', 'metas', '', 'meta incentivo produtividade bonus ranking apuracao motorista ajudante']
  ].map(t => ({ nome: t[0], sub: t[1], pagina: t[2], aba: t[3], chave: norm(t[0] + ' ' + t[1] + ' ' + t[4]) }));

  let prods = null;   // montado na primeira busca
  const produtos = () => prods || (prods = Object.entries(window.PRODUTOS || {}).map(([cod, p]) => ({ cod, dv: p.dv || '', nome: p.nome || '', chave: norm(cod + ' ' + (p.dv || '') + ' ' + (p.nome || '')) })));

  let itens = [], pos = 0;
  function buscar() {
    const termos = norm(campo.value).split(/\s+/).filter(Boolean);
    if (!termos.length) return fechar();
    const bate = x => termos.every(t => x.chave.includes(t));
    const telas = TELAS.filter(bate).slice(0, 5);
    const q = termos.join(' ');
    // produto: código igual ao texto (com ou sem dígito) vem primeiro, depois o que começa com ele
    const peso = p => (p.cod === q || p.dv === q) ? 2 : p.cod.startsWith(q) ? 1 : 0;
    const ps = produtos().filter(bate).sort((a, b) => (peso(b) - peso(a)) || a.nome.localeCompare(b.nome, 'pt-BR')).slice(0, 8);
    itens = telas.map(t => ({ tela: t })).concat(ps.map(p => ({ prod: p })));
    pos = 0;
    const linha = (x, i) => x.tela
      ? `<li role="option" data-i="${i}"><b>${esc(x.tela.nome)}</b><small>${esc(x.tela.sub)}</small></li>`
      : `<li role="option" data-i="${i}"><b>${esc(x.prod.cod)} · ${esc(x.prod.nome)}</b><small>ver no Estoque</small></li>`;
    lista.innerHTML = !itens.length ? '<li class="busca-geral__vazio">Nada encontrado.</li>'
      : (telas.length ? '<li class="busca-geral__grupo">Telas</li>' + itens.slice(0, telas.length).map(linha).join('') : '') +
        (ps.length ? '<li class="busca-geral__grupo">Produtos</li>' + ps.map((p, k) => linha({ prod: p }, telas.length + k)).join('') : '');
    lista.hidden = false; campo.setAttribute('aria-expanded', 'true');
    marcar();
  }
  function marcar() {
    lista.querySelectorAll('[data-i]').forEach(li => {
      const on = Number(li.dataset.i) === pos;
      li.classList.toggle('is-on', on); li.setAttribute('aria-selected', String(on));
      if (on) li.scrollIntoView({ block: 'nearest' });
    });
  }
  function fechar() { lista.hidden = true; lista.innerHTML = ''; itens = []; campo.setAttribute('aria-expanded', 'false'); }

  function abrir(x) {
    if (!x) return;
    const pagina = x.tela ? x.tela.pagina : 'puxada', aba = x.tela ? x.tela.aba : 'estoque';
    campo.value = ''; fechar(); campo.blur();
    location.hash = '#' + pagina;
    // espera a página trocar antes de abrir a aba e preencher a pesquisa do Estoque
    setTimeout(() => {
      const t = aba && document.getElementById('tab-' + aba);
      if (t) t.click();
      const s = x.prod && document.getElementById('search');
      if (s) { s.value = x.prod.dv || x.prod.cod; s.dispatchEvent(new Event('input', { bubbles: true })); }
    }, 0);
  }

  campo.addEventListener('input', buscar);
  campo.addEventListener('focus', () => { if (campo.value.trim()) buscar(); });
  campo.addEventListener('keydown', e => {
    if (e.key === 'Escape') { campo.value = ''; fechar(); campo.blur(); return; }
    if (!itens.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); pos = (pos + (e.key === 'ArrowDown' ? 1 : itens.length - 1)) % itens.length; marcar(); }
    else if (e.key === 'Enter') { e.preventDefault(); abrir(itens[pos]); }
  });
  // mousedown: escolhe antes de o campo perder o foco
  lista.addEventListener('mousedown', e => { const li = e.target.closest('[data-i]'); if (li) { e.preventDefault(); abrir(itens[Number(li.dataset.i)]); } });
  campo.addEventListener('blur', () => setTimeout(fechar, 120));
  // atalho: "/" fora de um campo de texto leva à busca
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = document.activeElement;
    if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
    e.preventDefault(); campo.focus();
  });
})();
