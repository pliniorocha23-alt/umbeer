import { sessaoDe, renovacao, json } from './_sessao.js';
export default {
  async fetch(req) {
    if (!process.env.MASTER_SENHA_HASH || !process.env.SESSAO_SEGREDO) return json({ erro: 'nao-configurado' }, 404);   // portal aberto (login não configurado)
    const s = await sessaoDe(req);
    if (!s) return json({ erro: 'sem-sessao' }, 401);
    const novo = await renovacao(s);   // portal em uso: estica a sessão
    return json({ email: s.email, nome: s.nome, perfil: s.perfil }, 200, novo ? { 'Set-Cookie': novo } : {});
  }
};
