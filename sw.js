// Service worker do app: guarda os arquivos da página para abrir sem internet.
// Rede primeiro (pega a versão nova quando houver internet), cache quando estiver offline.
// Ao publicar uma versão nova, troque VERSAO para limpar o cache antigo.
const VERSAO = 'umbeer-puxada-v405';
// Arquivos pesados da Roteirização (cerca de 550 KB): não são baixados a cada versão nova, só quando a página é aberta.
// Ficam em um cache próprio, que não é apagado na troca de versão, para a Roteirização continuar abrindo sem internet.
const PESADOS = 'umbeer-pesados';
const SOB_DEMANDA = ['roteirizacao.html', 'cadastro-csc.js', 'escala.html', 'metas.html'];
const cacheDe = url => SOB_DEMANDA.some(f => url.pathname.endsWith('/' + f)) ? PESADOS : VERSAO;
const ARQUIVOS = [
  './', './index.html', './util.js', './styles.css', './app.js', './data.js', './produtos.js', './cora.js', './previsao.js',
  './xlsx.js', './cotas.js', './valor.js', './pavg.js', './pasta.js', './transito.js', './banco-horas.js', './bh-nuvem.js', './inicio.js', './busca.js', './cad-dados.js', './cad-ligacao.js', './cad-produtos.js', './cad-gente.js', './cad-pontos.js', './cad-pagina.js', './cad-acesso.js', './cad-ponto.js', './cad-io.js', './cad-busca.js', './cad-painel.js', './frota.js', './frota-checklist.js', './frota-relatorio.js', './frota-relatorio-ui.js', './frota-docs.js', './frota-docs-ui.js', './frota-pcd.js', './mobile.js', './resize.js', './manifest.webmanifest',
  './login.html', './login.js', './auth-guard.js',
  './assets/logo-umbeer.png', './assets/selo-dpo-2026.jpg', './assets/icon-192.png', './assets/icon-512.png', './assets/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

// Antes de apagar o cache da versão anterior, aproveita a cópia da Roteirização que já estava guardada (sem baixar de novo)
async function guardarPesados() {
  try {
    const pesados = await caches.open(PESADOS);
    for (const f of SOB_DEMANDA) {
      if (await pesados.match('./' + f)) continue;
      const antiga = await caches.match('./' + f);
      if (antiga) await pesados.put('./' + f, antiga);
    }
  } catch (err) { console.warn('Portal UMBEER: falha ao guardar a Roteirização para uso sem internet.', err); }
}

self.addEventListener('activate', e => {
  e.waitUntil(guardarPesados()
    .then(() => caches.keys())
    .then(keys => Promise.all(keys.filter(k => k !== VERSAO && k !== PESADOS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Fontes do Google e CSS da Roteirização (CDN): guardados no primeiro uso para a página abrir com estilo offline
const CDN = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // /api/ (login e relatórios da nuvem) nunca passa pelo cache: os relatórios não ficam guardados no aparelho
  // depois de sair, e offline não há risco de devolver um relatório no lugar de outro.
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;
  if (url.origin !== self.location.origin) {
    if (!CDN.includes(url.hostname)) return;
    // arquivos de CDN com versão fixa: cache primeiro, rede só se faltar
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copia = res.clone(); caches.open(VERSAO).then(c => c.put(req, copia)); }
      return res;
    })));
    return;
  }
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) { const copia = res.clone(); caches.open(cacheDe(url)).then(c => c.put(req, copia)); }
        return res;
      })
      // offline: o arquivo guardado; a página inicial só para navegação (JS/CSS que faltam dão erro claro, não HTML)
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
