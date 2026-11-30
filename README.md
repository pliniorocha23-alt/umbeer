# UMBEER · Marcação de Pedido

Ferramenta da UMBEER (revenda Ambev de São José da Tapera/AL) para a puxada na fábrica:

- **Estoque**: previsão de demanda (CORA), cobertura e sugestão de paletes por fábrica (Grade Cora + malha).
- **Sugestão Cotas**: linhas da planilha de cotas a partir do corte do O9, prontas para colar na "Base Cotas".
- **Pedidos em Trânsito**: pedidos do Atlas (D-1 a D+2), o que já saiu da fábrica e o que está marcado.
- **Valor Estoque**: estoque valorizado pelo custo médio das fábricas (Ambev) e pelo custo de compra (outros fornecedores).

Em **Logística › Entrega › Roteirização** fica o Gestão Cora 2.5 (`roteirizacao.html`): pré-roteirização por município
com mapa e a análise da grade 02.05.02. Ele roda como página própria dentro do portal e guarda os dados dele (`gc25_*`).

Funciona no computador e no celular (app instalável). Os arquivos enviados pelo botão de upload ficam salvos
apenas no navegador de quem enviou; nada é enviado para servidor.

## Instalar no celular

- **Android (Chrome)**: abra o endereço do app, toque no menu ⋮ e em **Instalar app** (ou "Adicionar à tela inicial").
- **iPhone (Safari)**: abra o endereço, toque em **Compartilhar** e em **Adicionar à Tela de Início**.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `index.html`, `styles.css` | Página e visual (computador e celular) |
| `util.js` | Leitura de arquivo (UTF-8 ou Latin-1) e gravação no navegador com aviso de espaço cheio |
| `app.js` | Aba Estoque, upload e filtros |
| `cora.js` | Demanda diária a partir do consulta-pedidos do CORA |
| `previsao.js` | Leitura da Grade Cora e da malha; previsão |
| `cotas.js` | Aba Sugestão Cotas (lê o Corte O9) |
| `transito.js` | Aba Pedidos em Trânsito (lê o listagem_pedidos_atlas.csv) |
| `cadastro-csc.js` | B_ProdutosCSC inteira (código, descrição completa e código com dígito), usada pela Roteirização |
| `roteirizacao.html` | Roteirização (Gestão Cora 2.5), aberta dentro do portal |
| `valor.js` | Aba Valor Estoque (Custo Médio Pontual e 03.02.37) |
| `xlsx.js` | Leitor de Excel (.xlsx/.xlsm) sem biblioteca externa |
| `mobile.js` | Cartões e filtro por coluna no celular |
| `resize.js` | Ajuste da largura das colunas (arrastar a borda do cabeçalho) |
| `produtos.js` | Cadastro de produtos (gerado da B_ProdutosCSC) |
| `data.js` | Linhas de amostra exibidas antes do primeiro upload |
| `manifest.webmanifest`, `sw.js`, `assets/` | App instalável: nome, ícones e modo offline |

Ao publicar uma versão nova, troque `VERSAO` em `sw.js` para os celulares baixarem os arquivos atualizados.

## Atualizar os cadastros (B_ProdutosCSC)

Quando a `dados/B_ProdutosCSC.xlsx` mudar, rode na pasta `Claude+` (precisa do Node 18 ou mais novo):

```
node tools/atualizar-cadastros.js
```

Ele regera o `cadastro-csc.js` (planilha inteira) e atualiza o `produtos.js` (portfólio da revenda). Para incluir
produtos novos no portfólio: `node tools/atualizar-cadastros.js --incluir 123,456` (códigos Promax). O script fica
em `Claude+/tools`, fora desta pasta, para não ir ao Netlify. Depois suba a `VERSAO` do `sw.js` e publique.
