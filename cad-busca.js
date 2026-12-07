// Cadastro · busca global (C2.3). window.CadBusca: o que a busca do topo acha no Cadastro (produtos, veículos, colaboradores).
// Só leitura. Respeita o perfil de "você neste navegador" (cad-acesso.js): colaboradores só para quem vê o Cadastro; veículos só para quem vê a Frota.
// Sem Cadastro carregado, produtos voltam à base (produtos.js) e o resto fica vazio. Nada de CPF.
(function (root) {
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const pode = tela => !root.CadAcesso || !!root.CadAcesso.pode(tela);
  const listar = nome => { try { return root.Cadastro && root.Cadastro.tabela ? root.Cadastro.tabela(nome).listar() : null; } catch (e) { root.Util && root.Util.falha('ler o Cadastro na busca', e); return null; } };

  // listas prontas para buscar: {chave} já sem acento; refeitas a cada busca (o Cadastro pode ter mudado)
  function fontes() {
    const ps = listar('produtos');
    const produtos = (ps || Object.entries(root.PRODUTOS || {}).map(([codigo, p]) => ({ codigo, codigoDV: p.dv || '', nome: p.nome || '', ativo: true })))
      .map(p => ({ cod: String(p.codigo), dv: p.codigoDV || '', nome: p.nome || '', ativo: p.ativo !== false, chave: norm(p.codigo + ' ' + (p.codigoDV || '') + ' ' + (p.nome || '')) }));
    const veiculos = pode('frota-veiculos') ? (listar('veiculos') || []).map(v => ({ id: v.placa, placa: v.placa, tipo: v.tipo || '', ativo: v.ativo !== false, chave: norm(v.placa + ' ' + (v.tipo || '') + ' ' + (v.pontoPartida || '')) })) : [];
    const colaboradores = pode('cadastro') ? (listar('colaboradores') || []).map(c => ({ id: c.id, nome: c.nome || '', funcao: c.funcao || '', ativo: c.ativo !== false, chave: norm((c.nome || '') + ' ' + (c.funcao || '') + ' ' + (c.area || '')) })) : [];
    return { produtos, veiculos, colaboradores };
  }

  // termos: palavras já sem acento; devolve até "max" de cada grupo, ativos primeiro
  function buscar(termos, max) {
    max = max || 8;
    termos = (termos || []).map(norm).filter(Boolean);
    const vazio = { produtos: [], veiculos: [], colaboradores: [] };
    if (!termos.length) return vazio;
    const f = fontes(), bate = x => termos.every(t => x.chave.includes(t)), q = termos.join(' ');
    // produto: código igual (com ou sem dígito) primeiro, depois o que começa com ele
    const peso = p => (p.cod === q || p.dv === q) ? 2 : p.cod.startsWith(q) ? 1 : 0;
    const ativos = (a, b) => (b.ativo - a.ativo);
    return {
      produtos: f.produtos.filter(bate).sort((a, b) => (peso(b) - peso(a)) || ativos(a, b) || a.nome.localeCompare(b.nome, 'pt-BR')).slice(0, max),
      veiculos: f.veiculos.filter(bate).sort((a, b) => ativos(a, b) || a.placa.localeCompare(b.placa)).slice(0, 5),
      colaboradores: f.colaboradores.filter(bate).sort((a, b) => ativos(a, b) || a.nome.localeCompare(b.nome, 'pt-BR')).slice(0, 5)
    };
  }

  // Abrir a ficha: guarda o pedido; quem monta a lista (CadGente.montar) já abre filtrada nele e com a ficha aberta
  function pedirFicha(tabela, id) { if (root.CadGente) root.CadGente.pendente = { nome: tabela, id: String(id) }; }

  const api = { buscar, pedirFicha };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CadBusca = api;
})(typeof window !== 'undefined' ? window : globalThis);
