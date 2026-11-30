// Inicialização do Firebase (SDK v10 modular). Não coloque credenciais aqui: edite firebase-config.js.
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig, configurado } from './firebase-config.js';

if (!configurado) throw new Error('Firebase não configurado: preencha firebase-config.js');

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// App secundário: usado só pela tela de usuários (master) para criar um colaborador
// sem derrubar a sessão do master (createUserWithEmailAndPassword loga o novo usuário).
export function appSecundario() {
  const nome = 'secundario';
  return getApps().some(a => a.name === nome) ? getApp(nome) : initializeApp(firebaseConfig, nome);
}
