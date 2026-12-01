// Versão celular: no celular as tabelas viram cartões (CSS em styles.css, "Celular").
// Aqui: 1) cada célula recebe o nome da coluna (data-label), lido do cabeçalho da tabela;
//       2) como o cabeçalho fica escondido, um seletor "Filtrar coluna" abre o mesmo filtro estilo Excel.
(function () {
  const $ = id => document.getElementById(id);
  // texto do cabeçalho com <br> virando espaço ("Demanda CORA<br>(por dia)")
  const textoTh = th => {
    const label = th.querySelector('.th__label') || th;
    const tmp = document.createElement('div');
    tmp.innerHTML = label.innerHTML.replace(/<br\s*\/?>/gi, ' ');
    return tmp.textContent.replace(/\s+/g, ' ').trim();
  };

  function rotular(tbody) {
    const table = tbody.closest('table');
    const ths = [...table.querySelectorAll('thead th')];
    const nomes = ths.map(textoTh);
    tbody.querySelectorAll('tr').forEach(tr => {
      if (tr.classList.contains('group-row')) return;
      [...tr.children].forEach((td, i) => {
        if (td.classList.contains('empty')) return;
        const nome = nomes[i] || '';
        if (nome) td.setAttribute('data-label', nome); else td.removeAttribute('data-label');
        // primeira coluna com texto (produto) vira o título do cartão
        td.classList.toggle('card-title', /c[oó]d/i.test(nome) && /prod/i.test(nome));
      });
    });
  }

  function observar(id) {
    const tbody = $(id);
    if (!tbody) return;
    rotular(tbody);
    new MutationObserver(() => rotular(tbody)).observe(tbody, { childList: true });
    // o cabeçalho da aba Estoque muda quando colunas são arrastadas
    const thead = tbody.closest('table').querySelector('thead');
    new MutationObserver(() => rotular(tbody)).observe(thead, { childList: true, subtree: true });
  }

  // Seletor de filtro por coluna (só aparece no celular)
  function seletor(selectId, fonte) {
    const sel = $(selectId);
    if (!sel || !fonte) return;
    const montar = () => {
      sel.innerHTML = '<option value="">Filtrar por coluna…</option>' +
        fonte.colunas().map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
    };
    sel.addEventListener('focus', montar);
    sel.addEventListener('change', () => {
      const k = sel.value;
      if (k) fonte.abrir(k, sel);
      sel.value = '';
    });
    montar();
  }

  window.addEventListener('load', () => {
    ['rows', 'cotaRows', 'valorRows', 'transitoRows', 'pavgGrupos', 'pavgItens'].forEach(observar);
    seletor('estoqueFiltroColuna', window.EstoqueFiltro);
    seletor('valorFiltroColuna', window.ValorEstoque && window.ValorEstoque.filtro);
    seletor('transitoFiltroColuna', window.PedidosTransito && window.PedidosTransito.filtro);
  });
})();
