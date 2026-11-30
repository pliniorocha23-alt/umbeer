// ÚNICO arquivo que você precisa preencher.
// Firebase Console > Configurações do projeto > Seus apps > App da Web > "Configuração do SDK".
// Esses valores NÃO são secretos (identificam o projeto); quem protege os dados são as regras do Firestore (firestore.rules).
export const firebaseConfig = {
  apiKey: 'COLE_AQUI',
  authDomain: 'COLE_AQUI.firebaseapp.com',
  projectId: 'COLE_AQUI',
  storageBucket: 'COLE_AQUI.appspot.com',
  messagingSenderId: 'COLE_AQUI',
  appId: 'COLE_AQUI'
};

// Enquanto houver "COLE_AQUI" acima, o portal abre como antes (sem login) e o login mostra um aviso.
export const configurado = !Object.values(firebaseConfig).some(v => !v || String(v).includes('COLE_AQUI'));
