// Leitor mínimo de .xlsx no navegador, sem biblioteca externa: abre o zip com DecompressionStream
// e devolve a primeira aba como matriz de valores (texto ou número).
(function (root) {
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

  async function inflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // Lê o diretório central do zip e devolve { nomeDoArquivo: () => Promise<texto> }
  function abrirZip(buf) {
    const b = new Uint8Array(buf);
    let eocd = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
      if (u32(b, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('O arquivo não é um .xlsx válido.');
    const total = u16(b, eocd + 10);
    let p = u32(b, eocd + 16);
    const files = {};
    for (let n = 0; n < total; n++) {
      const metodo = u16(b, p + 10), tam = u32(b, p + 20), nomeLen = u16(b, p + 28);
      const extra = u16(b, p + 30), coment = u16(b, p + 32), local = u32(b, p + 42);
      const nome = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nomeLen));
      files[nome] = async () => {
        const ini = local + 30 + u16(b, local + 26) + u16(b, local + 28);
        const dados = b.subarray(ini, ini + tam);
        const bytes = metodo === 0 ? dados : await inflate(dados);
        return new TextDecoder().decode(bytes);
      };
      p += 46 + nomeLen + extra + coment;
    }
    return files;
  }

  const dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const colIdx = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

  async function primeiraAba(buf) {
    const z = abrirZip(buf);
    const strings = z['xl/sharedStrings.xml']
      ? [...(await z['xl/sharedStrings.xml']()).replace(/<(\/?)[A-Za-z0-9_]+:(?=[A-Za-z])/g, '<$1').matchAll(/<si>([\s\S]*?)<\/si>/g)]
          .map(m => dec([...m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(t => t[1]).join('')))
      : [];
    const nomeAba = Object.keys(z).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
    if (!nomeAba) throw new Error('Nenhuma aba encontrada no .xlsx.');
    // Remove prefixo de namespace (<x:row> -> <row>) e BOM; células podem vir sem r="A1"
    const xml = (await z[nomeAba]()).replace(/^\uFEFF/, '').replace(/<(\/?)[A-Za-z0-9_]+:(?=[A-Za-z])/g, '<$1');
    const textos = s => [...s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(t => t[1]).join('');
    const linhas = [];
    for (const m of xml.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)) {
      const r = [];
      let pos = 0;
      for (const c of m[1].matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1] || '', inner = c[2] || '';
        const ref = (attrs.match(/\sr="([A-Z]+)\d+"/) || [])[1];
        const col = ref ? colIdx(ref) : pos;
        pos = col + 1;
        const v = (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        const is = /<is>/.test(inner) ? textos(inner) : null;
        r[col] = /t="s"/.test(attrs) ? strings[+v] : is != null ? dec(is) : v != null ? (/t="(str|e)"/.test(attrs) ? dec(v) : Number(v)) : '';
      }
      linhas.push(r);
    }
    return linhas;
  }

  // ---------- Geração de .xlsx simples (zip sem compressão) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const xmlEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const colNome = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  function zip(arquivos) {
    const enc = new TextEncoder(), partes = [], central = [];
    let off = 0;
    arquivos.forEach(([nome, txt]) => {
      const n = enc.encode(nome), d = enc.encode(txt), crc = crc32(d);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, d.length, true); lh.setUint32(22, d.length, true); lh.setUint16(26, n.length, true);
      partes.push(new Uint8Array(lh.buffer), n, d);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, n.length, true); ch.setUint32(42, off, true);
      central.push(new Uint8Array(ch.buffer), n);
      off += 30 + n.length + d.length;
    });
    const tam = central.reduce((t, p) => t + p.length, 0);
    const fim = new DataView(new ArrayBuffer(22));
    fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true);
    fim.setUint32(12, tam, true); fim.setUint32(16, off, true);
    return new Blob([...partes, ...central, new Uint8Array(fim.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  // matriz: linha 0 = cabeçalho; vazias = células sem valor. cinza: índices de colunas pintadas de cinza (colunas com fórmula no modelo).
  // larguras: opcional. Devolve um Blob .xlsx.
  function criar(matriz, { cinza = [], aba = 'Base Cotas', largura = 16 } = {}) {
    const g = new Set(cinza);
    const nCol = Math.max(...matriz.map(r => r.length));
    const linhas = matriz.map((r, i) => {
      const cs = [];
      for (let c = 0; c < nCol; c++) {
        const v = r[c], ref = colNome(c) + (i + 1), st = i === 0 ? (g.has(c) ? 3 : 1) : g.has(c) ? 2 : 0;
        const s = st ? ` s="${st}"` : '';
        if (v == null || v === '') { if (st) cs.push(`<c r="${ref}"${s}/>`); }
        else if (typeof v === 'number') cs.push(`<c r="${ref}"${s}><v>${v}</v></c>`);
        else cs.push(`<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`);
      }
      return `<row r="${i + 1}"${i === 0 ? ' ht="45" customHeight="1"' : ''}>${cs.join('')}</row>`;
    }).join('');
    const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    return zip([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="${NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEsc(aba)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="${NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFBFBFBF"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf><xf fillId="2" applyFill="1"/><xf fontId="1" fillId="3" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf></cellXfs></styleSheet>`],
      ['xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${nCol}" width="${largura}" customWidth="1"/></cols><sheetData>${linhas}</sheetData></worksheet>`]
    ]);
  }

  root.Xlsx = { primeiraAba, criar };
})(typeof window !== 'undefined' ? window : globalThis);
