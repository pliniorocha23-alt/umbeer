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

// Cartão de ponto: tira CPF, PIS, CTPS, CNPJ e salário antes de enviar (regra da área Gente: esses dados não saem do computador).
// O portal não usa essas colunas; ele lê nome, cargo, área, admissão e as marcações do dia.
const SENSIVEIS = new Set(['cpf', 'pis', 'pasep', 'nis', 'ctps', 'cnpj', 'salario', 'rg']);
const sensivel = h => String(h).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).some(w => SENSIVEIS.has(w));
function dividirCsv(linha, sep) {   // campos de uma linha, respeitando aspas
  const out = []; let cur = '', q = false;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (q) { if (ch === '"') { if (linha[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === sep) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out;
}
const juntarCsv = (campos, sep) => campos.map(c => /["\r\n]/.test(c) || c.includes(sep) ? '"' + c.replace(/"/g, '""') + '"' : c).join(sep);
function limparPonto(buf) {
  const txt = textoCsv(buf).replace(/^\ufeff/, ''), linhas = txt.split(/\r?\n/);
  const i0 = linhas.findIndex(l => l.trim()); if (i0 < 0) return { corpo: buf, tiradas: [] };
  const sep = [';', '\t', ','].map(s => [s, linhas[i0].split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const cab = dividirCsv(linhas[i0], sep), manter = cab.map(h => !sensivel(h)), tiradas = cab.filter((h, i) => !manter[i]);
  if (!tiradas.length) return { corpo: buf, tiradas };
  const novas = linhas.map((l, i) => i < i0 || !l.trim() ? l : juntarCsv(dividirCsv(l, sep).filter((c, j) => manter[j] !== false), sep));
  return { corpo: Buffer.from(novas.join('\r\n'), 'utf8'), tiradas };
}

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

// Arquivo mexido há menos que isto pode estar sendo gravado (exportação do sistema ou OneDrive baixando): espera a próxima rodada.
const ESPERA_MS = 2 * 60 * 1000;
const status = { execucao: new Date().toISOString(), versao: 2, reconhecidos: {}, enviados: [], aguardando: [], erros: [] };
// Grava a situação desta rodada (o portal mostra o "último contato" e os erros). Nunca derruba o programa.
async function gravarStatus() {
  if (TESTE) return;
  try {
    const { put } = require('@vercel/blob');
    await put('relatorios/_status.json', JSON.stringify(status), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' });
  } catch (e) { console.error('Não consegui gravar a situação na nuvem:', e.message); }
}

(async () => {
  const escolhidos = {}, recentes = {};
  for (const arq of varrer(pasta)) {
    if (!/\.(csv|txt|xlsx|xlsm)$/i.test(arq)) continue;
    const st = fs.statSync(arq);
    if (Date.now() - st.mtimeMs < ESPERA_MS) { recentes[path.basename(arq)] = true; continue; }
    const tipo = await tipoDe(arq);
    if (!tipo) continue;
    if (!escolhidos[tipo] || st.mtimeMs > escolhidos[tipo].mtime) escolhidos[tipo] = { arq, nome: path.basename(arq), tamanho: st.size, mtime: Math.round(st.mtimeMs) };
  }
  status.aguardando = Object.keys(recentes);
  if (status.aguardando.length) console.log(`… aguardando terminar de gravar: ${status.aguardando.join(', ')}`);
  const tipos = Object.keys(escolhidos);
  tipos.forEach(t => { status.reconhecidos[t] = escolhidos[t].nome; });
  console.log(`${new Date().toLocaleString('pt-BR')} · reconhecidos: ${tipos.length ? tipos.map(t => `${t} (${escolhidos[t].nome})`).join(', ') : 'nenhum'}`);
  if (!tipos.length) { await gravarStatus(); process.exit(0); }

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
    if (atual && atual.mtime > e.mtime) { console.log(`= ${t}: a nuvem já tem um relatório mais novo (${atual.nome})`); continue; }   // nunca troca por um mais velho
    if (TESTE) { console.log(`> ${t}: enviaria ${e.nome} (${(e.tamanho / 1048576).toFixed(2)} MB)`); continue; }
    // um relatório com erro não impede os outros
    try {
      const ext = path.extname(e.arq).slice(1).toLowerCase(), arquivo = 'dados.' + ext;
      const mime = { csv: 'text/csv', txt: 'text/plain', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12' }[ext];
      const corpo = fs.readFileSync(e.arq);
      if (corpo.length !== e.tamanho) throw new Error('o arquivo mudou durante a leitura; vai na próxima rodada');
      let envio = corpo;
      if (t === 'ponto' && (ext === 'csv' || ext === 'txt')) {
        const l = limparPonto(corpo); envio = l.corpo;
        if (l.tiradas.length) console.log(`  ponto: colunas retiradas antes do envio: ${l.tiradas.join(', ')}`);
      }
      await put(`relatorios/${t}/${arquivo}`, envio, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: mime, multipart: envio.length > 8 * 1048576 });
      if (atual && atual.arquivo !== arquivo) await del(`relatorios/${t}/${atual.arquivo}`).catch(() => {});
      indice[t] = { arquivo, nome: e.nome, tamanho: e.tamanho, mtime: e.mtime, enviadoEm: new Date().toISOString() };
      // grava o índice a cada relatório: se cair no meio, o que já subiu fica valendo
      await put('relatorios/_indice.json', JSON.stringify(indice), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' });
      console.log(`↑ ${t}: ${e.nome} enviado`); enviados++; status.enviados.push(t);
    } catch (err) {
      console.error(`! ${t}: ${e.nome} não foi enviado - ${err.message}`);
      status.erros.push(`${t}: ${err.message}`);
    }
  }
  await gravarStatus();
  console.log(TESTE ? 'Teste concluído (nada foi enviado).' : `Concluído: ${enviados} enviado(s)${status.erros.length ? `, ${status.erros.length} com erro` : ''}.`);
  if (status.erros.length) process.exitCode = 1;
})().catch(async e => { console.error('Falhou:', e.message); status.erros.push(e.message); await gravarStatus(); process.exit(1); });
