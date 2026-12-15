// Leitura dos relatórios guardados (Vercel Blob privado). Só com sessão válida; a verificação é feita aqui, na própria rota.
//   GET /api/dados            -> índice: { tipo: { nome, tamanho, mtime, enviadoEm } }
//   GET /api/dados?tipo=grade -> o arquivo do relatório (corpo em streaming)
//   GET /api/dados?status=1   -> situação do programa do computador: { execucao, reconhecidos, enviados, aguardando, erros }
import { get, put } from '@vercel/blob';
import { sessaoDe, renovacao, json } from './_sessao.js';

const TIPOS = ['pedidos', 'grade', 'malha', 'custo', 'compras', 'tri', 'atlas', 'corte', 'inv', 'ponto'];

export default {
  async fetch(req) {
    const sessao = await sessaoDe(req);
    if (!sessao) return json({ erro: 'sem-sessao' }, 401);
    if (req.method === 'POST') return receberPonto(req);
    // a conferência da nuvem (ao abrir e a cada 10 min) estica a sessão de quem está com o portal aberto
    const novo = !new URL(req.url).searchParams.toString() ? await renovacao(sessao) : null;
    const busca = new URL(req.url).searchParams, tipo = busca.get('tipo');
    if (busca.has('status')) {   // situação do programa do computador: último contato, o que reconheceu e erros
      const r = await get('relatorios/_status.json', { access: 'private' });
      if (!r || r.statusCode !== 200) return json({});
      return new Response(r.stream, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' } });
    }
    if (!tipo) {
      const extra = novo ? { 'Set-Cookie': novo } : {};
      const r = await get('relatorios/_indice.json', { access: 'private' });
      if (!r || r.statusCode !== 200) return json({}, 200, extra);
      return new Response(r.stream, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', ...extra } });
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

// POST /api/dados?tipo=ponto: o cartão de ponto enviado à mão no portal (computador) vai para a nuvem, para o celular abrir
// sem reenviar. O navegador já tira CPF, PIS, CTPS, CNPJ e salário (bh-nuvem.js); aqui recusa se ainda vier alguma dessas colunas.
// Nunca troca um ponto mais novo da nuvem por um mais velho (mesma regra do tools/sincronizar.js).
const SENSIVEIS = new Set(['cpf', 'pis', 'pasep', 'nis', 'ctps', 'cnpj', 'salario', 'rg']);
const sensivel = h => String(h).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).some(w => SENSIVEIS.has(w));
async function receberPonto(req) {
  if (new URL(req.url).searchParams.get('tipo') !== 'ponto') return json({ erro: 'tipo' }, 400);
  const txt = await req.text();
  if (!txt || txt.length > 4 * 1048576) return json({ erro: 'tamanho' }, 413);
  const cab = (txt.split(/\r?\n/).find(l => l.trim()) || '').split(/[;\t,]/);
  const n = cab.map(h => String(h).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  if (!n.includes('nomedofuncionario') || !n.includes('bancototal')) return json({ erro: 'formato' }, 400);
  if (cab.some(sensivel)) return json({ erro: 'sensivel' }, 400);
  const nome = decodeURIComponent(req.headers.get('x-nome') || 'relatorio_cartaoponto.csv').slice(0, 120);
  const mtime = Number(req.headers.get('x-mtime')) || Date.now();
  const ind = await get('relatorios/_indice.json', { access: 'private' }).catch(() => null);
  const indice = ind && ind.statusCode === 200 ? await new Response(ind.stream).json() : {};
  if (indice.ponto && indice.ponto.mtime > mtime) return json({ erro: 'mais-novo', atual: indice.ponto }, 409);
  const corpo = new TextEncoder().encode(txt);
  await put('relatorios/ponto/dados.csv', corpo, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'text/csv' });
  indice.ponto = { arquivo: 'dados.csv', nome, tamanho: corpo.length, mtime, enviadoEm: new Date().toISOString(), origem: 'portal' };
  await put('relatorios/_indice.json', JSON.stringify(indice), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' });
  return json({ ok: true, ponto: indice.ponto });
}
