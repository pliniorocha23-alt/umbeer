# Login UMBEER (Firebase) — como ligar

## 1. Firebase (uma vez, ~10 min)
1. console.firebase.google.com > Criar projeto (ex.: umbeer-portal).
2. Build > **Authentication** > Primeiros passos > ativar **E-mail/senha**. Em Configurações > Domínios autorizados, adicionar `umbeer.vercel.app` (e o domínio próprio, quando houver).
3. Authentication > Configurações > Ações do usuário: se aparecer, **desmarque "Ativar criação (cadastro)"** (exige migrar para o Identity Platform, sem custo no uso pequeno). Sem isso, quem tiver a chave pública ainda consegue criar conta no Firebase, mas **não entra no portal** (falta o documento liberado), então é reforço, não obrigatório.
4. Build > **Firestore Database** > Criar (modo produção) > aba Regras > colar `firestore.rules` > Publicar.
5. Configurações do projeto > Seus apps > Web (`</>`) > copiar a configuração e colar em **`firebase-config.js`** (único arquivo a editar).

## 2. Usuário master (no seu computador, Node 18+)
1. Configurações do projeto > Contas de serviço > "Gerar nova chave privada". Guarde o JSON fora da pasta do site e **nunca suba para o GitHub**.
2. `cd tools && npm i firebase-admin`
3. PowerShell: `$env:GOOGLE_APPLICATION_CREDENTIALS="C:\chaves\umbeer-admin.json"; node criar-master.js seu@email.com "Plínio"` (pede a senha no terminal).
4. Entre em `/login.html`. O botão **Usuários** aparece no topo do portal: lá você cadastra colaboradores (eles recebem e-mail para criar a senha), muda perfil/área e ativa/desativa.

## 3. Publicar
Copiar os arquivos novos para a raiz do repositório e aplicar `index.html.diff`, `sw.js.diff` e `cad-acesso.js.diff` (a VERSAO do `sw.js` sobe no deploy). Enquanto `firebase-config.js` tiver "COLE_AQUI", o portal abre como hoje e o login mostra um aviso: dá para subir antes de configurar sem trancar ninguém.

## Perfis
Master (tudo, só ele gerencia usuários) · Administrador · Gestor · Operador · Consulta: mesmas regras da tela Cadastro > Perfis e acessos (`cad-acesso.js`), agora vindas da conta e não do "quem sou eu" do navegador.

## Limite importante
É login de **tela**: o `auth-guard.js` esconde o portal e manda para o login, e o Firestore só entrega perfis a quem tem permissão. Os arquivos do site (JS, catálogo) continuam públicos na Vercel, e os dados que você importa ficam só no navegador de cada pessoa. Para bloquear também os arquivos, é preciso proteção no servidor (middleware da Vercel), plano à parte em `claude/propostas/portal-login-vercel-2026-11-25.md`.
