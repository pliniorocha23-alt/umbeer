// Largura das colunas: arraste a borda direita do cabeçalho para alargar ou estreitar a coluna,
// como no Excel. Duplo clique na borda volta à largura padrão. As larguras ficam salvas neste navegador.
// Vale para todas as tabelas (Estoque, Sugestão Cotas, Pedidos em Trânsito e Valor Estoque); no celular as tabelas viram cartões e não há alça.
(function () {
  const KEY = 'marcacao_larguras';
  const MIN = 40;
  let salvas = {};
  try { salvas = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { window.Util.falha('ler as larguras de coluna salvas', e); }
  const guardar = () => { try { localStorage.setItem(KEY, JSON.stringify(salvas)); } catch (e) { window.Util.falha('salvar as larguras de coluna', e); } };

  const nomeTabela = t => ['cotas', 'valor', 'transito'].find(n => t.classList.contains('grid--' + n)) || 'estoque';
  // identidade da coluna: data-key (Estoque, que muda de ordem), classe c-… ou a posição
  const idColuna = (th, i) => th.dataset.key || ((th.className.match(/\bc-[\w-]+/) || [])[0]) || 'i' + i;

  let arrastando = null;   // { table, col, startX, startW, nome, id }

  function preparar(table) {
    const cols = [...table.querySelectorAll('colgroup col')];
    const ths = [...table.querySelectorAll('thead th')];
    const nome = nomeTabela(table);
    const larg = salvas[nome] || {};
    ths.forEach((th, i) => {
      const col = cols[i];
      if (!col) return;
      if (!col.dataset.padrao) col.dataset.padrao = parseInt(col.style.width, 10) || th.offsetWidth;
      const id = idColuna(th, i);
      if (larg[id]) col.style.width = larg[id] + 'px';
      if (th.querySelector('.th__resize')) return;
      const h = document.createElement('span');
      h.className = 'th__resize';
      h.title = 'Arraste para ajustar a largura · duplo clique volta ao padrão';
      h.setAttribute('aria-hidden', 'true');
      th.appendChild(h);
    });
    ajustarTabela(table);
  }

  // Com larguras salvas, a tabela passa a ter a largura da soma das colunas (sem esticar as outras)
  function ajustarTabela(table) {
    if (!salvas[nomeTabela(table)] || !Object.keys(salvas[nomeTabela(table)]).length) {
      table.style.width = ''; table.style.minWidth = '';
      return;
    }
    const soma = [...table.querySelectorAll('colgroup col')].reduce((t, c) => t + (parseInt(c.style.width, 10) || 0), 0);
    table.style.width = soma + 'px';
    table.style.minWidth = '0';
  }

  function colDe(handle) {
    const th = handle.closest('th');
    const table = th.closest('table');
    const ths = [...th.parentElement.children];
    const i = ths.indexOf(th);
    return { table, th, i, col: table.querySelectorAll('colgroup col')[i] };
  }

  document.addEventListener('pointerdown', e => {
    const h = e.target.closest('.th__resize');
    if (!h) return;
    e.preventDefault();
    e.stopPropagation();
    const { table, th, i, col } = colDe(h);
    if (!col) return;
    arrastando = { table, col, startX: e.clientX, startW: col.getBoundingClientRect().width || th.offsetWidth, nome: nomeTabela(table), id: idColuna(th, i) };
    document.body.classList.add('is-resizing');
    h.setPointerCapture && h.setPointerCapture(e.pointerId);
  }, true);

  document.addEventListener('pointermove', e => {
    if (!arrastando) return;
    const w = Math.max(MIN, Math.round(arrastando.startW + e.clientX - arrastando.startX));
    arrastando.col.style.width = w + 'px';
    (salvas[arrastando.nome] = salvas[arrastando.nome] || {})[arrastando.id] = w;
    ajustarTabela(arrastando.table);
  });

  const soltar = () => {
    if (!arrastando) return;
    arrastando = null;
    document.body.classList.remove('is-resizing');
    guardar();
  };
  document.addEventListener('pointerup', soltar);
  document.addEventListener('pointercancel', soltar);

  // a alça não pode iniciar o arraste de mover coluna nem ordenar
  document.addEventListener('dragstart', e => { if (arrastando || e.target.closest && e.target.closest('.th__resize')) e.preventDefault(); }, true);
  document.addEventListener('click', e => { if (e.target.closest('.th__resize')) { e.preventDefault(); e.stopPropagation(); } }, true);

  document.addEventListener('dblclick', e => {
    const h = e.target.closest('.th__resize');
    if (!h) return;
    const { table, th, i, col } = colDe(h);
    const nome = nomeTabela(table);
    if (salvas[nome]) delete salvas[nome][idColuna(th, i)];
    col.style.width = col.dataset.padrao + 'px';
    ajustarTabela(table);
    guardar();
  });

  window.addEventListener('load', () => {
    document.querySelectorAll('table.grid').forEach(table => {
      preparar(table);
      // a tabela de Estoque redesenha o cabeçalho (filtros, ordem, colunas escondidas)
      new MutationObserver(() => { if (!arrastando) preparar(table); })
        .observe(table.querySelector('thead'), { childList: true, subtree: true });
    });
  });
})();
