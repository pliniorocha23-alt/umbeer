import { criarToken, cookieSessao, conferirSenha, json } from './_sessao.js';

export default {
  async fetch(req) {
    if (req.method !== 'POST') return json({ erro: 'metodo' }, 405);
    const { MASTER_EMAIL, MASTER_SENHA_HASH, MASTER_NOME, SESSAO_SEGREDO } = process.env;
    if (!MASTER_EMAIL || !MASTER_SENHA_HASH || !SESSAO_SEGREDO) return json({ erro: 'nao-configurado' }, 503);
    let corpo; try { corpo = await req.json(); } catch (e) { return json({ erro: 'invalido' }, 400); }
    const email = String(corpo.email || '').trim().toLowerCase(), senha = String(corpo.senha || '');
    if (!email || !senha) return json({ erro: 'invalido' }, 400);
    // confere sempre a senha (mesmo com e-mail errado) para o tempo de resposta não revelar se o e-mail existe
    const okSenha = await conferirSenha(senha, MASTER_SENHA_HASH);
    if (!okSenha || email !== MASTER_EMAIL.trim().toLowerCase()) {
      await new Promise(r => setTimeout(r, 800));   // freia tentativa em série
      return json({ erro: 'credencial' }, 401);
    }
    const dias = corpo.manter ? 30 : 0, segundos = dias ? dias * 86400 : 12 * 3600;
    const token = await criarToken({ email, nome: MASTER_NOME || 'Master', perfil: 'master', dur: segundos }, segundos);
    // sem "manter conectado": cookie de sessão (some ao fechar o navegador); a validade do token continua 12 h
    const cookie = cookieSessao(token, segundos).replace(/; Max-Age=\d+/, dias ? `; Max-Age=${segundos}` : '');
    return json({ ok: true }, 200, { 'Set-Cookie': cookie });
  }
};
