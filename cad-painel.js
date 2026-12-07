// Cadastro · painel do Início (C2.4). window.CadPainel: quantos cadastros por tabela e pendências. Só leitura.
// Produtos sem cadastro = códigos da Grade/CORA na previsão do dia que não estão na base (produtos.js) nem no Cadastro.
// Pontos de apoio só aparecem depois de editados (antes disso a Escala usa a lista própria dela).
// Respeita o perfil (cad-acesso.js): os números do Cadastro só para quem vê o Cadastro; o aviso de produtos, para quem vê a Puxada.
(function (root) {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pode = tela => !root.CadAcesso || !!root.CadAcesso.pode(tela);
  const listar = nome => { try { return root.Cadastro ? root.Cadastro.tabela(nome).listar() : []; } catch (e) { root.Util && root.Util.falha('ler o Cadastro no Início', e); return []; } };

  // ctx: o mesmo do Início ({ rows, modo }). Linhas de exemplo (modo diferente de 'previsao') não contam como produto sem cadastro.
  function resumo(ctx) {
    const conta = nome => { const l = listar(nome); return { total: l.length, ativos: l.filter(r => r.ativo !== false).length }; };
    const prods = listar('produtos'), base = root.PRODUTOS || {};
    const cadastrados = new Set(prods.map(p => String(p.codigo)));
    Object.keys(base).forEach(c => cadastrados.add(c));
    const semCadastro = [];
    if (ctx && ctx.modo === 'previsao') {
      const vistos = new Set();
      (ctx.rows || []).forEach(r => { const c = String(r.cod || ''); if (c && !vistos.has(c) && !cadastrados.has(c)) { vistos.add(c); semCadastro.push({ cod: c, nome: r.name || c }); } });
      semCadastro.sort((a, b) => Number(a.cod) - Number(b.cod));
    }
    let editados = 0;
    try { editados = root.Util.lerSalvo('umbeer_cad_produtos', { itens: [] }, v => root.Util.objeto(v) && Array.isArray(v.itens)).itens.length; } catch (e) { editados = 0; }
    return {
      colaboradores: conta('colaboradores'), veiculos: conta('veiculos'), pontos: listar('pontos').length,
      produtos: { total: prods.length, editados }, semCadastro
    };
  }

  // HTML do aviso para o Início ('' quando não há nada a mostrar)
  function html(ctx) {
    const r = resumo(ctx), partes = [];
    if (pode('cadastro')) {
      const n = (x, um, varios) => x + ' ' + (x === 1 ? um : varios);
      partes.push(`<b>Cadastro:</b> ${n(r.colaboradores.ativos, 'colaborador ativo', 'colaboradores ativos')} · ${n(r.veiculos.ativos, 'veículo ativo', 'veículos ativos')} · ${n(r.produtos.total, 'produto', 'produtos')}${r.produtos.editados ? ' (' + r.produtos.editados + ' editados)' : ''}${r.pontos ? ' · ' + n(r.pontos, 'ponto de apoio', 'pontos de apoio') : ''}. <a href="#cadastro">abrir</a>`);
    }
    if (r.semCadastro.length && pode('puxada')) {
      const k = r.semCadastro.length, lista = r.semCadastro.slice(0, 5).map(p => esc(p.cod) + ' ' + esc(p.nome)).join('; ');
      partes.push(`<b>${k} ${k === 1 ? 'produto da Grade/CORA sem cadastro' : 'produtos da Grade/CORA sem cadastro'}:</b> ${lista}${k > 5 ? '; e mais ' + (k - 5) : ''}. <a href="#puxada" data-aba="estoque">ver no Estoque</a>`);
    }
    return partes.length ? `<div class="ini-aviso">${partes.join('<br>')}</div>` : '';
  }

  const api = { resumo, html };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CadPainel = api;
})(typeof window !== 'undefined' ? window : globalThis);
