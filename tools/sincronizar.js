#!/usr/bin/env node
// Envia os relatórios da pasta do OneDrive para a nuvem do portal (Vercel Blob privado). Node 18+.
//   cd tools && npm i @vercel/blob
//   $env:BLOB_READ_WRITE_TOKEN="..."   (Vercel > projeto umbeer > Storage > umbeer-relatorios; o token fica só neste computador)
//   node sincronizar.js "C:\Users\puxad\OneDrive\Claude+\dados"          (envia o que mudou)
//   node sincronizar.js "C:\...\dados" --teste                           (só mostra o que enviaria)
// Cada relatório é reconhecido pelo cabeçalho (mesma regra do portal, pasta.js); havendo mais de um do mesmo tipo, vale o mais recente.
const fs = require('fs'), path = require('path'), vm = require('vm');

const args = process.argv.slice(2), TESTE = args.includes('--teste');
const pasta = args.find(a => !a.startsWith('--')) || process.env.UMBEER_PASTA;
if (!pasta || !fs.existsSync(pasta)) { console.error('Informe a pasta dos relatórios: node sincronizar.js "C:\\caminho\\dados"'); process.exit(1); }
if (!TESTE && !process.env.BLOB_READ_WRITE_TOKEN) { console.error('Defina BLOB_READ_WRITE_TOKEN (veja o topo deste arquivo).'); process.exit(1); }

const norm = h => String(h == null ? '' : h).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ASSINATURAS = [   // igual ao pasta.js do portal
  ['pedidos', ['dataentregaoriginal', 'quantvenda']], ['grade', ['codigoproduto', 'gradecadastrada']], ['malha', ['malhadisponivelsku']],
  ['tri', ['codmercadoria', 'qtdejaneiro']], ['atlas', ['qtdepalletsitem', 'codigoproduto']], ['inv', ['saldoatual', 'inventario']],
  ['ponto', ['nomedofuncionario', 'bancototal']], ['corte', ['idpedidoo9']], ['compras', ['dtoperacao', 'qtde', 'total']], ['custo', ['customediogeral']]
];
const classificar = cab => { const s = new Set(cab.map(norm)); const a = ASSINATURAS.find(([, c]) => c.every(x => s.has(x))); return a ? a[0] : null; };

// leitor de .xlsx do próprio portal (xlsx.js), carregado aqui sem navegador
let Xlsx = null;
function carregarXlsx() {
  if (Xlsx) return Xlsx;
  const alvo = [path.join(__dirname, '..', 'xlsx.js'), path.join(__dirname, 'xlsx.js')].find(fs.existsSync);
  if (!alvo) throw new Error('xlsx.js não encontrado (esperado na pasta acima de tools).');
  const win = {}; vm.runInNewContext(fs.readFileSync(alvo, 'utf8'), { window: win, self: win, globalThis: win, Blob, DecompressionStream, CompressionStream, TextDecoder, TextEncoder, Uint8Array, ArrayBuffer, DataView, Promise, console, Response });
  Xlsx = win.Xlsx; if (!Xlsx) throw new Error('Falha ao carregar xlsx.js'); return Xlsx;
}
const textoCsv = buf => { const u = buf.toString('utf8'); return u.includes('\ufffd') ? buf.toString('latin1') : u; };

async function tipoDe(arq) {
  const ext = path.extname(arq).slice(1).toLowerCase();
  try {
    if (ext === 'csv' || ext === 'txt') {
      const fd = fs.openSync(arq, 'r'), b = Buffer.alloc(16384), n = fs.readSync(fd, b, 0, 16384, 0); fs.closeSync(fd);
      const linha = textoCsv(b.subarray(0, n)).replace(/^\ufeff/, '').split(/\r?\n/).find(l => l.trim()) || '';
      return classificar(linha.split(/[;\t,]/));
    }
    if (ext === 'xlsx' || ext === 'xlsm') {
      const buf = fs.readFileSync(arq), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const m = await carregarXlsx().primeiraAba(ab); return classificar((m && m[0]) || []);
    }
  } catch (e) { console.warn('  não consegui ler o cabeçalho de', path.basename(arq), '-', e.message); }
  return null;
}
function* varrer(dir, nivel = 0) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('~$') || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isFile()) yield p; else if (e.isDirectory() && nivel < 2) yield* varrer(p, nivel + 1);
  }
}

(async () => {
  const escolhidos = {};
  for (const arq of varrer(pasta)) {
    if (!/\.(csv|txt|xlsx|xlsm)$/i.test(arq)) continue;
    const st = fs.statSync(arq), tipo = await tipoDe(arq);
    if (!tipo) continue;
    if (!escolhidos[tipo] || st.mtimeMs > escolhidos[tipo].mtime) escolhidos[tipo] = { arq, nome: path.basename(arq), tamanho: st.size, mtime: Math.round(st.mtimeMs) };
  }
  const tipos = Object.keys(escolhidos);
  console.log(`${new Date().toLocaleString('pt-BR')} · reconhecidos: ${tipos.length ? tipos.map(t => `${t} (${escolhidos[t].nome})`).join(', ') : 'nenhum'}`);
  if (!tipos.length) process.exit(0);

  const { put, get, del } = TESTE ? {} : require('@vercel/blob');
  let indice = {};
  if (!TESTE) {
    const r = await get('relatorios/_indice.json', { access: 'private' }).catch(() => null);
    if (r && r.statusCode === 200) indice = await new Response(r.stream).json();
  }
  let enviados = 0;
  for (const t of tipos) {
    const e = escolhidos[t], atual = indice[t];
    if (atual && atual.nome === e.nome && atual.tamanho === e.tamanho && atual.mtime === e.mtime) { console.log(`= ${t}: sem mudança`); continue; }
    if (TESTE) { console.log(`> ${t}: enviaria ${e.nome} (${(e.tamanho / 1048576).toFixed(2)} MB)`); continue; }
    const ext = path.extname(e.arq).slice(1).toLowerCase(), arquivo = 'dados.' + ext;
    const mime = { csv: 'text/csv', txt: 'text/plain', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12' }[ext];
    await put(`relatorios/${t}/${arquivo}`, fs.readFileSync(e.arq), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: mime, multipart: e.tamanho > 8 * 1048576 });
    if (atual && atual.arquivo !== arquivo) await del(`relatorios/${t}/${atual.arquivo}`).catch(() => {});
    indice[t] = { arquivo, nome: e.nome, tamanho: e.tamanho, mtime: e.mtime, enviadoEm: new Date().toISOString() };
    // grava o índice a cada relatório: se cair no meio, o que já subiu fica valendo
    await put('relatorios/_indice.json', JSON.stringify(indice), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' });
    console.log(`↑ ${t}: ${e.nome} enviado`); enviados++;
  }
  console.log(TESTE ? 'Teste concluído (nada foi enviado).' : `Concluído: ${enviados} enviado(s).`);
})().catch(e => { console.error('Falhou:', e.message); process.exit(1); });
