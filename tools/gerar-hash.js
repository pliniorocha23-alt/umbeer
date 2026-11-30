#!/usr/bin/env node
// Gera o MASTER_SENHA_HASH (a senha nunca vai para a Vercel em texto). Node 18+.   node gerar-hash.js
// Copie a linha "pbkdf2$..." e cole na variável MASTER_SENHA_HASH do projeto na Vercel (Settings > Environment Variables).
const readline = require('readline'), { webcrypto: c } = require('crypto');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl._writeToOutput = s => { if (s.includes('Senha')) rl.output.write(s); };
rl.question('Senha do master (mín. 10 caracteres): ', async senha => {
  rl.close(); console.log();
  if (senha.length < 10) { console.error('Senha curta demais.'); process.exit(1); }
  const b64u = b => Buffer.from(b).toString('base64url'), enc = new TextEncoder(), it = 210000, salt = c.getRandomValues(new Uint8Array(16));
  const base = await c.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await c.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, base, 256);
  console.log(`pbkdf2$${it}$${b64u(salt)}$${b64u(bits)}`);
});
