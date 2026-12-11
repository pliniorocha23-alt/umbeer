// Leitura dos relatórios guardados (Vercel Blob privado). Só com sessão válida; a verificação é feita aqui, na própria rota.
//   GET /api/dados            -> índice: { tipo: { nome, tamanho, mtime, enviadoEm } }
//   GET /api/dados?tipo=grade -> o arquivo do relatório (corpo em streaming)
//   GET /api/dados?status=1   -> situação do programa do computador: { execucao, reconhecidos, enviados, aguardando, erros }
import { get } from '@vercel/blob';
import { sessaoDe, json } from './_sessao.js';

const TIPOS = ['pedidos', 'grade', 'malha', 'custo', 'compras', 'tri', 'atlas', 'corte', 'inv', 'ponto'];

export default {
  async fetch(req) {
    if (!(await sessaoDe(req))) return json({ erro: 'sem-sessao' }, 401);
    const busca = new URL(req.url).searchParams, tipo = busca.get('tipo');
    if (busca.has('status')) {   // situação do programa do computador: último contato, o que reconheceu e erros
      const r = await get('relatorios/_status.json', { access: 'private' });
      if (!r || r.statusCode !== 200) return json({});
      return new Response(r.stream, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' } });
    }
    if (!tipo) {
      const r = await get('relatorios/_indice.json', { access: 'private' });
      if (!r || r.statusCode !== 200) return json({});
      return new Response(r.stream, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' } });
    }
    if (!TIPOS.includes(tipo)) return json({ erro: 'tipo' }, 400);
    const ind = await get('relatorios/_indice.json', { access: 'private' });
    const indice = ind && ind.statusCode === 200 ? await new Response(ind.stream).json() : {};
    const item = indice[tipo];
    if (!item) return json({ erro: 'nao-encontrado' }, 404);
    const r = await get('relatorios/' + tipo + '/' + item.arquivo, { access: 'private' });
    if (!r || r.statusCode !== 200) return json({ erro: 'nao-encontrado' }, 404);
    return new Response(r.stream, { headers: {
      'Content-Type': r.blob.contentType || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store', 'X-Nome': encodeURIComponent(item.nome), 'X-Mtime': String(item.mtime)
    } });
  }
};
