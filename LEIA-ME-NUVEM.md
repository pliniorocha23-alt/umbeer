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
4. Grave o token uma vez, só neste computador (o repositório é público, então o token **não** vai no `.cmd`): `setx BLOB_READ_WRITE_TOKEN "cole_o_token"`. Confira o caminho da pasta em `tools/sincronizar.cmd` e agende: `schtasks /Create /SC MINUTE /MO 30 /TN "UMBEER sincronizar" /TR "C:\caminho\tools\sincronizar.cmd"`. O resultado fica em `tools/sincronizar.log`.

## O que o portal mostra
- Abaixo do botão **Atualizar da nuvem**, o quadro **Relatórios na nuvem** traz a data de cada relatório (a do arquivo, não a do envio), marca o que está **antigo** ou **não está na nuvem**, e o **último contato do programa do computador** (alerta se passar de 2 h sem contato ou se a última rodada teve erro). As validades ficam em `VALIDADE_H`, no `pasta.js`.
- Um relatório que baixa mas não entra (formato mudou) fica marcado em vermelho e não é tentado de novo sozinho; depois de corrigir o arquivo, ele sobe de novo e entra, ou clique em **Atualizar da nuvem**.
- O programa espera 2 min depois da última alteração de um arquivo antes de enviar (evita mandar arquivo pela metade) e nunca troca um relatório da nuvem por um mais velho.
- Os relatórios não ficam guardados no cache do aparelho (o service worker não guarda nada de `/api/`).

## Banco de Horas pela nuvem
- O programa do computador tira as colunas de CPF, PIS, CTPS, CNPJ e salário do cartão de ponto antes de enviar (`limparPonto` em `tools/sincronizar.js`). Para valer, atualize o `tools/sincronizar.js` no computador que roda o envio.
- `bh-nuvem.js`: ao abrir o Banco de Horas sem dados no aparelho (ex.: celular), a página busca o cartão de ponto da nuvem sozinha; o botão **Buscar da nuvem** faz o mesmo a qualquer hora. Se o ponto não estiver na nuvem, a página avisa.

## Limites
- O computador precisa estar ligado e com a pasta sincronizada; desligado, o site mostra o último envio.
- Vale o relatório mais recente de cada tipo. Os dados do site continuam sendo processados no navegador de cada pessoa (nada é calculado no servidor).
- Só o Master por enquanto; colaboradores e perfis entram numa próxima etapa.
