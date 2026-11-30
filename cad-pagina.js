// Cadastro · casca da página: abas Colaboradores e Perfis e acessos (Produtos, Veículos e Pontos saíram do menu em 25/11).
// Colaboradores com cad-gente.js; Perfis e acessos com cad-acesso.js.
(function () {
  const painel = document.getElementById('cadPainel'), abas = [...document.querySelectorAll('#cadSteps [role="tab"]')];
  if (!painel || !abas.length) return;
  function abrir(nome, foco) {
    abas.forEach(t => {
      const on = t.dataset.cad === nome;
      t.classList.toggle('steps__item--active', on); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      if (on && foco) t.focus();
    });
    painel.setAttribute('aria-labelledby', 'cadtab-' + nome);
    painel.innerHTML = '';
    const caixa = document.createElement('div'); painel.appendChild(caixa);
    try {
      if (nome === 'colaboradores' && window.CadGente) window.CadGente.montar(caixa, nome);
      else if (nome === 'acessos' && window.CadAcesso) window.CadAcesso.montarPerfis(caixa);
      else caixa.innerHTML = '<div class="cad-vazio"><b>Nada para mostrar</b>Atualize a página (Ctrl+F5).</div>';
    } catch (e) {
      window.Util && Util.falha('abrir a aba ' + nome + ' do Cadastro', e);
      caixa.innerHTML = '<div class="cad-vazio"><b>Não foi possível abrir esta aba</b>Atualize a página (Ctrl+F5). Seus dados salvos não foram alterados.</div>';
    }
  }
  abas.forEach((t, i) => {
    t.addEventListener('click', () => abrir(t.dataset.cad));
    t.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) { e.preventDefault(); abrir(abas[(i + d + abas.length) % abas.length].dataset.cad, true); }
    });
  });
  // monta ao abrir a página (o painel só existe visível em #cadastro); remonta ao voltar para pegar dados novos
  const montarSeVisivel = () => { if (location.hash === '#cadastro') abrir((abas.find(t => t.getAttribute('aria-selected') === 'true') || abas[0]).dataset.cad); };
  window.addEventListener('hashchange', montarSeVisivel);
  montarSeVisivel();
})();
