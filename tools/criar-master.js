#!/usr/bin/env node
// Cria (ou promove) o usuário MASTER. Rode no seu computador, uma vez. Node 18+.
//   cd tools && npm i firebase-admin
//   Firebase Console > Configurações do projeto > Contas de serviço > "Gerar nova chave privada" (JSON).
//   Guarde o JSON FORA do repositório (nunca suba para o GitHub).
//   GOOGLE_APPLICATION_CREDENTIALS=C:\chaves\umbeer-admin.json node criar-master.js seu@email.com "Plínio"
// A senha é pedida no terminal (não fica no histórico). Se o e-mail já existir, só promove a Master e mantém a senha.
const readline = require('readline');
const admin = require('firebase-admin');

const [email, nome = 'Master'] = process.argv.slice(2);
if (!email) { console.error('Uso: node criar-master.js email@dominio.com "Nome"'); process.exit(1); }
if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) { console.error('Defina GOOGLE_APPLICATION_CREDENTIALS com o caminho do JSON da conta de serviço.'); process.exit(1); }
admin.initializeApp({ credential: admin.credential.applicationDefault() });

const pedirSenha = () => new Promise(res => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl._writeToOutput = s => { if (s.includes('Senha')) rl.output.write(s); };   // não mostra o que é digitado
  rl.question('Senha do master (mín. 8 caracteres): ', s => { rl.close(); console.log(); res(s); });
});

(async () => {
  let user;
  try { user = await admin.auth().getUserByEmail(email); console.log('E-mail já existe: promovendo a Master (senha mantida).'); }
  catch (e) {
    if (e.code !== 'auth/user-not-found') throw e;
    const senha = await pedirSenha();
    if (senha.length < 8) { console.error('Senha curta demais.'); process.exit(1); }
    user = await admin.auth().createUser({ email, password: senha, displayName: nome, emailVerified: true });
  }
  await admin.auth().setCustomUserClaims(user.uid, { perfil: 'master' });
  await admin.firestore().collection('usuarios').doc(user.uid).set({ nome, email, perfil: 'master', ativo: true, atualizadoEm: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
  console.log('Pronto. Master:', email, '· uid', user.uid, '\nEntre no portal; se já estava logado, saia e entre de novo para a permissão valer.');
})().catch(e => { console.error('Falhou:', e.message); process.exit(1); });
