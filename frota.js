// Logística › Entrega › Frota: resumo da frota + lista/ficha de veículos (mesmos dados do Cadastro › Veículos).
// Dados só no navegador ("umbeer_cad_veiculos"). Reaproveita CadGente.montar (cad-gente.js) e Cadastro (cad-dados.js).
(function () {
  const painel = document.getElementById('frotaPainel');
  if (!painel) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => (Math.round(n * 10) / 10).toLocaleString('pt-BR');

  function veiculos() {
    try { return window.Cadastro && Cadastro.tabela ? Cadastro.tabela('veiculos').listar() : []; }
    catch (e) { window.Util && Util.falha('ler a frota', e); return []; }
  }

  function resumo(el) {
    const todos = veiculos(), at = todos.filter(v => v.ativo);
    const pal = at.reduce((s, v) => s + (Number(v.capacidadePaletes) || 0), 0);
    const cx = at.reduce((s, v) => s + (Number(v.capacidadeCaixas) || 0), 0), kg = at.reduce((s, v) => s + (Number(v.capacidadePeso) || 0), 0);
    const tipos = ['Vuc', 'Toco', 'Truck'].map(t => [t, at.filter(v => v.tipo === t).length]);
    const semPonto = at.filter(v => !String(v.pontoPartida || '').trim()).length;
    const semCap = at.filter(v => !(Number(v.capacidadePaletes) > 0)).length;
    const kpi = (t, v, s) => `<div class="kpi"><span class="kpi__label">${esc(t)}</span><strong class="kpi__value">${esc(v)}</strong><span class="kpi__sub">${esc(s)}</span></div>`;
    el.innerHTML = [
      kpi('Veículos ativos', at.length, 'de ' + todos.length + ' cadastrados'),
      kpi('Capacidade total', fmt(cx) + ' caixas', fmt(kg / 1000) + ' t · ' + fmt(pal) + ' paletes' + (semCap ? ' · ' + semCap + ' sem paletes' : '')),
      kpi('Por tipo', tipos.map(([t, n]) => n + ' ' + t).join(' · '), 'ativos'),
      kpi('Sem ponto de partida', semPonto, semPonto ? 'completar no cadastro' : 'tudo preenchido')
    ].join('');
  }

  function montar() {
    painel.innerHTML = '<div class="kpis" id="frotaKpis"></div><div id="frotaLista"></div><div id="frotaPCD"></div>';
    const k = painel.querySelector('#frotaKpis'), lista = painel.querySelector('#frotaLista');
    try {
      if (!window.CadGente) throw new Error('cad-gente.js não carregado');
      window.CadGente.montar(lista, 'veiculos');
      resumo(k);
      // a lista se redesenha ao salvar/remover: atualiza o resumo junto
      let t; new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => resumo(k), 50); }).observe(lista, { childList: true });
      // Relatório PCD (03.11.49.02): capacidade em caixas e peso do sistema e ocupação de cada placa
      if (window.FrotaPCD && window.FrotaPCD.montar) window.FrotaPCD.montar(painel.querySelector('#frotaPCD'), () => { window.CadGente.montar(lista, 'veiculos'); resumo(k); });
    } catch (e) {
      window.Util && Util.falha('abrir a Frota', e);
      painel.innerHTML = '<p class="data-info">Não foi possível abrir a Frota. Atualize a página (Ctrl+F5). Seus dados salvos não foram alterados.</p>';
    }
  }

  const abrirSeVisivel = () => { if (location.hash === '#frota-veiculos') montar(); };
  window.addEventListener('hashchange', abrirSeVisivel);
  abrirSeVisivel();
})();
