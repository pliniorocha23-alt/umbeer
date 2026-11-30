// Regras de acesso compartilhadas (login, guarda do portal e tela de usuários).
import { auth, db } from './firebase.js';
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export const PERFIS = { master: 'Master', admin: 'Administrador', gestor: 'Gestor', operador: 'Operador', consulta: 'Consulta' };
export const AREAS = { armazem: 'Armazém', puxada: 'Puxada', entrega: 'Entrega', frota: 'Frota', gente: 'Gente' };

// Mensagens de erro do Firebase em português
export function mensagemErro(err) {
  const c = (err && err.code) || '';
  const mapa = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/invalid-email': 'Digite um e-mail válido.',
    'auth/missing-password': 'Digite a senha.',
    'auth/too-many-requests': 'Muitas tentativas seguidas. Aguarde alguns minutos ou redefina sua senha.',
    'auth/user-disabled': 'Este acesso foi desativado. Fale com o administrador.',
    'auth/network-request-failed': 'Sem conexão com a internet. Verifique e tente de novo.',
    'auth/email-already-in-use': 'Já existe um acesso com este e-mail.',
    'auth/weak-password': 'Senha muito fraca (mínimo 6 caracteres).',
    'permission-denied': 'Sem permissão para esta ação.',
    'unavailable': 'Sem conexão com o servidor. Tente de novo.'
  };
  return mapa[c] || 'Não foi possível concluir. Tente novamente.';
}

// Lê a sessão atual e diz se o usuário está autorizado.
// Master = claim "perfil: master" (definida só pelo script tools/criar-master.js). Demais = documento usuarios/{uid} com ativo != false.
// Criar conta no Firebase não basta para entrar: sem documento liberado, o acesso é negado.
export async function carregarPerfil(user) {
  const token = await user.getIdTokenResult();
  const master = token.claims.perfil === 'master';
  let dados = null;
  try { const s = await getDoc(doc(db, 'usuarios', user.uid)); dados = s.exists() ? s.data() : null; }
  catch (e) { if (!master) throw e; }
  const nome = (dados && dados.nome) || user.displayName || user.email;
  if (master) return { uid: user.uid, email: user.email, nome, perfil: 'master', area: '', master: true, autorizado: true };
  const perfil = dados && PERFIS[dados.perfil] && dados.perfil !== 'master' ? dados.perfil : 'consulta';
  const autorizado = !!dados && dados.ativo !== false;
  return { uid: user.uid, email: user.email, nome, perfil, area: (dados && dados.area) || '', master: false, autorizado };
}

export const NEGADO = 'Seu acesso não está liberado. Fale com o administrador do portal.';
export const sair = () => auth.signOut();
