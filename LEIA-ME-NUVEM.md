# Login (Vercel) + relatórios na nuvem

## Como funciona
1. **Programa no computador** (`tools/sincronizar.js`): lê a pasta do OneDrive, reconhece cada relatório pelo cabeçalho (pedidos/CORA, grade, malha, 05.12, Atlas, 02.05.02, ponto, corte O9, compras, custo) e envia só o que mudou para um **Vercel Blob privado** (`umbeer-relatorios`).
2. **Site** (`/api/dados`): só entrega os arquivos a quem tem sessão. O botão **Atualizar da nuvem** (balão de envio da Puxada) baixa o que é novo e roda o mesmo envio do balão. Ao abrir o portal e a cada 10 min, ele confere sozinho se há relatório novo.
3. **Login**: `/login.html` + `middleware.js` (barra páginas e arquivos sem sessão) + cookie assinado (HttpOnly, 12 h; 30 dias com "Manter conectado"). Por enquanto só o **Master**. Sem as variáveis abaixo, o portal fica aberto como antes.

## Ligar o login (uma vez)
Vercel > projeto `umbeer` > Settings > Environment Variables (Production e Preview):
- `MASTER_EMAIL`: seu e-mail de acesso.
- `MASTER_SENHA_HASH`: rode `node tools/gerar-hash.js` (pede a senha no terminal) e cole a linha `pbkdf2$...`.
- `MASTER_NOME` (opcional): nome no topo do portal.
- `SESSAO_SEGREDO` e `BLOB_READ_WRITE_TOKEN` já estão criados.
Depois, um novo deploy (ou "Redeploy") para valer.

## Programa no computador (Node 18+)
1. `cd tools && npm i`
2. Vercel > Storage > `umbeer-relatorios` > copie o token de leitura e escrita (ou `vercel env pull`). Guarde só neste computador.
3. Teste: `node sincronizar.js "C:\Users\puxad\OneDrive\Claude+\dados" --teste`
4. Edite `tools/sincronizar.cmd` (token e pasta) e agende: `schtasks /Create /SC MINUTE /MO 30 /TN "UMBEER sincronizar" /TR "C:\caminho\tools\sincronizar.cmd"`. O resultado fica em `tools/sincronizar.log`.

## Limites
- O computador precisa estar ligado e com a pasta sincronizada; desligado, o site mostra o último envio.
- Vale o relatório mais recente de cada tipo. Os dados do site continuam sendo processados no navegador de cada pessoa (nada é calculado no servidor).
- Só o Master por enquanto; colaboradores e perfis entram numa próxima etapa.
