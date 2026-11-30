// Barreira do site: sem sessão válida, vai para /login.html. Roda antes dos arquivos estáticos.
// As rotas /api/* (dados) conferem a sessão por conta própria; aqui é só a proteção das páginas e arquivos.
import { next } from '@vercel/functions';
import { sessaoDe } from './api/_sessao.js';

const LIVRES = ['/login.html', '/login.js', '/manifest.webmanifest', '/assets/logo-umbeer.png', '/assets/selo-dpo-2026.jpg',
  '/assets/icon-192.png', '/assets/icon-512.png', '/assets/icon-maskable-512.png', '/assets/apple-touch-icon.png'];

export default async function middleware(request) {
  // Login ainda não configurado na Vercel (MASTER_SENHA_HASH / SESSAO_SEGREDO): o site segue aberto como antes, sem trancar ninguém.
  if (!process.env.MASTER_SENHA_HASH || !process.env.SESSAO_SEGREDO) return next();
  const { pathname } = new URL(request.url);
  if (pathname.startsWith('/api/') || LIVRES.includes(pathname)) return next();
  if (await sessaoDe(request)) return next();
  if (request.headers.get('sec-fetch-dest') === 'document' || request.headers.get('accept')?.includes('text/html'))
    return Response.redirect(new URL('/login.html', request.url), 302);
  return new Response('Acesso negado', { status: 401 });
}
