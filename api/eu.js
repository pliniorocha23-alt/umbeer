import { sessaoDe, json } from './_sessao.js';
export default {
  async fetch(req) {
    if (!process.env.MASTER_SENHA_HASH || !process.env.SESSAO_SEGREDO) return json({ erro: 'nao-configurado' }, 404);   // portal aberto (login não configurado)
    const s = await sessaoDe(req);
    return s ? json({ email: s.email, nome: s.nome, perfil: s.perfil }) : json({ erro: 'sem-sessao' }, 401);
  }
};
