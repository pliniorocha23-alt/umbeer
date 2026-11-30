// Cadastro → Puxada e Cotas (C1.2). Só leitura: devolve o que o usuário preencheu no Cadastro de Produtos
// (objetivoDias e cxPorPalete). Campo vazio = nada muda; sem Cadastro ou dado ilegível = devolve a base sem alterar.
(function (root) {
  const base = () => root.PRODUTOS || {};
  // { cod: {...produto} } com paletes trocado pelo valor do Cadastro quando preenchido e diferente da base (origem 'cadastro-umbeer')
  // { cod: dias } com o objetivo em dias preenchido no Cadastro (1 a 60)
  function ler() {
    const res = { produtos: base(), objetivos: {}, nPalete: 0, nObjetivo: 0 };
    if (!root.Cadastro) return res;
    let lista;
    try { lista = root.Cadastro.tabela('produtos').listar(); }
    catch (e) { if (root.Util) root.Util.falha('ler o Cadastro de produtos (a Puxada segue com a base)', e); return res; }
    const prod = Object.assign({}, base());
    lista.forEach(r => {
      const cod = String(r.codigo || '').trim(), b = prod[cod];
      const dias = Number(r.objetivoDias), cx = Number(r.cxPorPalete);
      if (dias >= 1 && dias <= 60) { res.objetivos[cod] = dias; res.nObjetivo++; }
      if (b && cx > 0 && cx !== b.paletes) { prod[cod] = Object.assign({}, b, { paletes: cx, origem: 'cadastro-umbeer' }); res.nPalete++; }
    });
    res.produtos = prod;
    return res;
  }
  const api = { ler, produtos: () => ler().produtos, objetivos: () => ler().objetivos };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CadLigacao = api;
})(typeof window !== 'undefined' ? window : globalThis);
