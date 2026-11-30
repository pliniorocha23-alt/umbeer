// Logística › Frota › Documentos: as abas da planilha "1.1 - Gestão de Documentos" dentro do portal.
// Menu, Painel, Vencimentos, Entrega, Cavalo, Carreta, Empilhadeira, Paleteira, Questão 1.1, Parâmetros e Base Docs.
// Os cálculos ficam em frota-docs.js (FrotaDocs). Dados só neste navegador ("umbeer_frota_docs").
(function () {
  const FD = window.FrotaDocs, area = document.getElementById('frotaDocs');
  if (!FD) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const br = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
  const num = (n, d) => n == null || n === '' || isNaN(n) ? '–' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: d == null ? 1 : d });
  const brl = n => n == null || isNaN(n) ? '–' : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  const pct = (x, d) => x == null ? '–' : (x * 100).toLocaleString('pt-BR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }) + '%';
  const hoje = () => FD.iso(new Date());
  const CL_SIT = { Vencido: 'venc', 'Crítico': 'crit', Alerta: 'alerta', OK: 'ok', 'N/A': 'na' };
  const COR = { Vencido: '#8c1d18', 'Crítico': '#d93025', Alerta: '#d4a017', OK: '#2e7d32', 'N/A': '#b9ae9f' };
  const sit = s => `<span class="fd-s fd-s--${CL_SIT[s] || 'na'}">${esc(s)}</span>`;
  const MESES = ['', 'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const ABAS = [['menu', 'Menu'], ['painel', 'Painel'], ['venc', 'Vencimentos'], ['Entrega', 'Entrega'], ['Cavalo', 'Cavalo'], ['Carreta', 'Carreta'],
    ['Empilhadeira', 'Empilhadeira'], ['Paleteira', 'Paleteira'], ['dpo', 'Questão 1.1'], ['par', 'Parâmetros'], ['base', 'Base Docs']];
  const DESC = {
    menu: 'Esta página: navegação, atalhos e como manter o cadastro.',
    painel: 'Frota por área, situação do CRLV e do cronotacógrafo, indicadores-chave, alertas e gráficos.',
    venc: 'Os 40 documentos mais urgentes de toda a frota, com a ação sugerida para cada um.',
    Entrega: 'Cadastro dos caminhões de entrega, com CRLV e cronotacógrafo.',
    Cavalo: 'Cadastro dos cavalos mecânicos (puxada), com CRLV e cronotacógrafo.',
    Carreta: 'Cadastro das carretas (semi-reboques) da puxada, com CRLV. Carreta não tem cronotacógrafo.',
    Empilhadeira: 'Cadastro das empilhadeiras.',
    Paleteira: 'Cadastro das paleteiras (nº de patrimônio, setor, horímetro e última manutenção).',
    dpo: 'As 5 verificações do DPO, situação de cada uma e a nota projetada.',
    par: 'Ano de referência, prazos de alerta, faixas de idade, calendário de licenciamento e listas.',
    base: 'Lista única de CRLV e cronotacógrafo (automática). Use os filtros para consultar.'
  };
  // colunas da lista resumida de cada aba de frota ("Todas as colunas" mostra as da planilha)
  const RESUMO = {
    Entrega: ['placa', 'nFrota', 'marca', 'modelo', 'anoFab', 'idade', 'capPaletes', 'status', 'crlvExercicio', 'crlvVenc', 'crlvDias', 'crlvSit', 'cronoVencimento', 'cronoDias', 'cronoSit'],
    Cavalo: ['placa', 'nFrota', 'marca', 'modelo', 'anoFab', 'idade', 'status', 'crlvExercicio', 'crlvVenc', 'crlvDias', 'crlvSit', 'cronoVencimento', 'cronoDias', 'cronoSit'],
    Carreta: ['placa', 'nFrota', 'marca', 'modelo', 'anoFab', 'idade', 'status', 'crlvExercicio', 'crlvVenc', 'crlvDias', 'crlvSit'],
    Empilhadeira: ['placa', 'gestran', 'marca', 'modelo', 'serie', 'anoFab', 'idade', 'capElevacao', 'status'],
    Paleteira: ['placa', 'tipoEquip', 'marca', 'modelo', 'serie', 'local', 'anoFab', 'idade', 'horimetro', 'ultimaManut', 'status']
  };

  const CSS = `.fd{font-family:Roboto,Arial,sans-serif;color:#221c15}.fd h3{font-family:Jost,Roboto,sans-serif;font-size:16px;font-weight:600;margin:20px 0 8px;color:#221c15}
.fd h3 small{font:400 13px Roboto,Arial,sans-serif;color:#7d705f;margin-left:6px}.fd-cab{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 6px}
.fd-cab .fd-tit{font-family:Jost,Roboto,sans-serif;font-size:18px;font-weight:600;margin-right:auto}.fd-trilha{font-size:13px;color:#7d705f;margin:0 0 10px}
.fd button,.fd .fd-btn{font:inherit;font-size:14px;padding:7px 12px;border-radius:6px;border:1px solid #b08240;background:#fff;color:#7a5424;cursor:pointer;display:inline-block;line-height:1.2}
.fd .prim{background:#b08240;color:#fff}.fd button:disabled{opacity:.5;cursor:default}.fd input,.fd select,.fd textarea{font:inherit;font-size:14px;padding:6px 8px;border:1px solid #e0d6c4;border-radius:6px;background:#fffdf7;color:#221c15;box-sizing:border-box}
.fd-info{font-size:13px;color:#5f5446}.fd-msg{padding:9px 12px;border-radius:6px;font-size:14px;margin:8px 0;background:#faf6ee;border:1px solid #ebe4d8}.fd-msg.erro{background:#fdecea;border-color:#f3c3be;color:#8c1d18}
.fd .steps{margin:4px 0 12px}.fd .steps__item{font-size:15px;padding:6px 10px 12px;margin-right:6px}
.fd-rolar{overflow-x:auto;border:1px solid #ebe4d8;border-radius:8px;background:#fff}.fd table{border-collapse:collapse;width:100%;font-size:14px}
.fd th{background:#faf6ee;text-align:left;padding:8px;font-weight:600;white-space:nowrap;border-bottom:1px solid #ebe4d8}.fd td{padding:7px 8px;border-top:1px solid #f1ebe0;white-space:nowrap}
.fd td.n,.fd th.n{text-align:right}.fd tr.tot td{font-weight:600;background:#fbf8f1}.fd td.calc{background:#f6f3ee;color:#4a4136}.fd tbody tr.cl{cursor:pointer}.fd tbody tr.cl:hover td{background:#fbf8f1}
.fd td.dup{background:#fdecea;color:#8c1d18;font-weight:600}.fd td.wrap{white-space:normal;min-width:240px}
.fd-s{display:inline-block;padding:1px 8px;border-radius:10px;font-size:12px;font-weight:600;color:#fff}.fd-s--venc{background:#8c1d18}.fd-s--crit{background:#d93025}.fd-s--alerta{background:#d4a017;color:#221c15}.fd-s--ok{background:#2e7d32}.fd-s--na{background:#e8e2d8;color:#5f5446}
.fd-i--verde{color:#2e7d32;font-weight:600}.fd-i--amarelo{color:#a86b00;font-weight:600}.fd-i--vermelho{color:#b3261e;font-weight:600}
.fd-d--venc,.fd-d--crit{color:#b3261e;font-weight:600}.fd-d--alerta{color:#a86b00;font-weight:600}.fd-d--ok{color:#2e7d32}
.fd-menu{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px}.fd-menu button{text-align:left;padding:10px 12px;border-color:#ebe4d8;color:#221c15}.fd-menu button b{display:block;color:#7a5424;font-family:Jost,Roboto,sans-serif;font-size:15px;margin-bottom:2px}
.fd-lista{margin:0;padding:0;list-style:none}.fd-lista li{padding:8px 0;border-top:1px solid #f1ebe0;font-size:14px}.fd-lista li b{display:inline-block;min-width:190px;color:#7a5424}
.fd-barra{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}.fd-barra input[type=search]{min-width:200px}
.fd-graf{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}.fd-graf>div{border:1px solid #ebe4d8;border-radius:8px;padding:12px;background:#fff}
.fd-gl{display:grid;grid-template-columns:130px 1fr 34px;gap:8px;align-items:center;font-size:13px;margin:6px 0}.fd-gb{display:flex;height:16px;border-radius:4px;overflow:hidden;background:#f1ebe0}.fd-gb span{display:block;height:100%}
.fd-leg{display:flex;flex-wrap:wrap;gap:10px;font-size:12px;color:#5f5446;margin-top:8px}.fd-leg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}
.fd-nota{display:flex;gap:14px;align-items:center;border:1px solid #ebe4d8;border-radius:8px;padding:12px;background:#fff;margin-top:8px}.fd-nota strong{font-family:Jost,Roboto,sans-serif;font-size:34px;color:#7a5424;min-width:44px;text-align:center}
.fd-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}.fd-form label{display:flex;flex-direction:column;gap:3px;font-size:13px;color:#5f5446}
.fd-cal{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}.fd-cal label{display:flex;gap:6px;align-items:center;font-size:13px}
.fd-modal{position:fixed;inset:0;background:rgba(34,28,21,.35);display:flex;justify-content:flex-end;z-index:60}.fd-ficha{background:#faf6ee;width:min(640px,100%);height:100%;display:flex;flex-direction:column;box-sizing:border-box}.fd-fcorpo{flex:1;overflow:auto;padding:16px}
.fd-ficha h2{font-family:Jost,Roboto,sans-serif;font-size:18px;margin:0 0 4px}.fd-ficha h4{font-family:Jost,Roboto,sans-serif;color:#7a5424;margin:16px 0 8px;font-size:15px}
.fd-ficha .fd-form label.calc input{background:#f1ede6;color:#4a4136}.fd-acoes{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}.fd-ficha>.fd-acoes{margin:0;padding:10px 16px;border-top:1px solid #ebe4d8;background:#faf6ee}
@media (max-width:560px){.fd-lista li b{display:block;min-width:0}.fd-gl{grid-template-columns:96px 1fr 28px}.fd-barra input[type=search]{min-width:0;flex:1}}`;

  // ---------- dados ----------
  const PREF = 'umbeer_frota_docs_aba';
  const novoId = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function carregar() {
    const d = Util.lerSalvo(FD.CHAVE, null, v => Util.objeto(v) && Array.isArray(v.itens)) || { v: 1, itens: [] };
    d.itens = d.itens.filter(i => Util.objeto(i)); d.itens.forEach(i => { if (!i._id) i._id = novoId(); });
    d.par = Util.objeto(d.par) ? d.par : {}; d.dpo = Util.objeto(d.dpo) ? d.dpo : {};
    return d;
  }
  function gravar(d) { d.v = 1; d.atualizado = new Date().toISOString(); return Util.salvar(FD.CHAVE, d); }
  let estado = { aba: (() => { try { return localStorage.getItem(PREF) || 'menu'; } catch (e) { return 'menu'; } })(), busca: {}, todas: {}, filtro: { frota: '', doc: '', sit: '' }, msg: null };
  if (!ABAS.some(([k]) => k === estado.aba)) estado.aba = 'menu';

  // ---------- leitura do .xlsx com várias abas (o xlsx.js do portal lê só a primeira) ----------
  const u16 = (b, o) => b[o] | (b[o + 1] << 8), u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  async function inflar(bytes) { const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return new Uint8Array(await new Response(s).arrayBuffer()); }
  function zip(buf) {
    const b = new Uint8Array(buf); let e = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('O arquivo não é um .xlsx válido.');
    const z = {}; let p = u32(b, e + 16);
    for (let n = 0, t = u16(b, e + 10); n < t; n++) {
      const met = u16(b, p + 10), tam = u32(b, p + 20), nl = u16(b, p + 28), ex = u16(b, p + 30), co = u16(b, p + 32), loc = u32(b, p + 42);
      const nome = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
      z[nome] = async () => { const ini = loc + 30 + u16(b, loc + 26) + u16(b, loc + 28), d = b.subarray(ini, ini + tam); return new TextDecoder().decode(met === 0 ? d : await inflar(d)); };
      p += 46 + nl + ex + co;
    }
    return z;
  }
  const dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const semNs = s => s.replace(/^﻿/, '').replace(/<(\/?)[A-Za-z0-9_]+:(?=[A-Za-z])/g, '<$1');
  const colIdx = ref => { let n = 0; for (const ch of ref) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  async function lerAbas(buf) {
    const z = zip(buf), txt = async n => z[n] ? semNs(await z[n]()) : '';
    const strings = [...(await txt('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => dec([...m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(t => t[1]).join('')));
    const rels = {}; for (const m of (await txt('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\b[^>]*>/g)) {
      const id = (m[0].match(/\sId="([^"]+)"/) || [])[1], alvo = (m[0].match(/\sTarget="([^"]+)"/) || [])[1]; if (id && alvo) rels[id] = alvo.replace(/^\/?(xl\/)?/, 'xl/');
    }
    const abas = {};
    for (const m of (await txt('xl/workbook.xml')).matchAll(/<sheet\b[^>]*>/g)) {
      const nome = dec((m[0].match(/\sname="([^"]*)"/) || [])[1] || ''), rid = (m[0].match(/\sr?:?id="([^"]+)"/i) || [])[1];
      const arq = rels[rid]; if (!arq || !z[arq]) continue;
      const xml = await txt(arq), linhas = [];
      for (const r of xml.matchAll(/<row(\s[^>]*)?>([\s\S]*?)<\/row>/g)) {
        const nr = Number(((r[1] || '').match(/\sr="(\d+)"/) || [])[1]) || linhas.length + 1, L = [];
        let pos = 0;
        for (const c of r[2].matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const at = c[1] || '', inn = c[2] || '', ref = (at.match(/\sr="([A-Z]+)\d+"/) || [])[1], col = ref ? colIdx(ref) : pos; pos = col + 1;
          const v = (inn.match(/<v>([\s\S]*?)<\/v>/) || [])[1], is = /<is>/.test(inn) ? [...inn.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(t => t[1]).join('') : null;
          L[col] = /t="s"/.test(at) ? strings[+v] : is != null ? dec(is) : v != null ? (/t="(str|e|inlineStr)"/.test(at) ? dec(v) : Number(v)) : '';
        }
        linhas[nr - 1] = L;
      }
      for (let i = 0; i < linhas.length; i++) if (!linhas[i]) linhas[i] = [];
      abas[nome] = linhas;
    }
    if (!Object.keys(abas).length) throw new Error('Nenhuma aba encontrada no .xlsx.');
    return abas;
  }
  function baixar(blob, nome) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }

  // ---------- valores das colunas ----------
  function valor(a, f, html) {
    const v = a.v, k = f.k;
    if (f.t === 'calc') {
      if (k === 'idade') return a.idade == null ? '' : html ? `<span class="fd-i--${a.faixaIdade}">${a.idade}</span>` : a.idade;
      if (k === 'tara') return a.tara == null ? '' : html ? num(a.tara, 0) : a.tara;
      const d = k.startsWith('crlv') ? a.crlv : a.crono; if (!d) return '';
      if (/Venc$/.test(k)) return html ? br(d.venc) || 'N/A' : br(d.venc) || 'N/A';
      if (/Dias$/.test(k)) return d.dias == null ? 'N/A' : html ? `<span class="fd-d--${CL_SIT[d.sit]}">${d.dias}</span>` : d.dias;
      if (/Sit$/.test(k)) return html ? sit(d.sit) : d.sit;
    }
    const x = v[k] == null ? '' : v[k];
    if (f.t === 'data') return br(x);
    if (f.t === 'url') return x ? (html ? `<a href="${esc(x)}" target="_blank" rel="noopener">abrir</a>` : x) : '';
    if (f.t === 'num') return x === '' ? '' : html ? (/fipe|valor/i.test(k) ? brl(FD.numero(x)) : num(FD.numero(x), 2)) : FD.numero(x);
    return html ? esc(x) : x;
  }

  // ---------- telas ----------
  function montar() {
    if (!document.getElementById('fd-css')) { const s = document.createElement('style'); s.id = 'fd-css'; s.textContent = CSS; document.head.appendChild(s); }
    area.classList.add('fd');
    const d = carregar(), P = FD.par(d.par), pn = FD.painel(d.itens, hoje(), P);
    const qtd = cl => d.itens.filter(i => (i.classe || 'Entrega') === cl).length;
    area.innerHTML = `<div class="fd-cab"><span class="fd-tit">Gestão de Documentos</span>
      <label class="fd-btn prim" title="Lê a planilha 1.1 Gestão de Documentos (.xlsx) e carrega todas as abas">Importar planilha<input type="file" id="fdArq" accept=".xlsx" hidden></label>
      <button id="fdExp" title="Baixa a aba aberta em .xlsx">Exportar aba</button>${d.itens.length ? '<button id="fdLimpa">Apagar dados</button>' : ''}</div>
      <p class="fd-trilha">Pilar Frota › 1.0 - Conformidade › 1.1 - Documentos/Autorizações · ano de referência ${FD.anoRef(hoje(), P)}${d.arquivo ? ' · última importação: ' + esc(d.arquivo) + ' em ' + esc(br(d.atualizado)) : ''}</p>
      <div class="steps" role="tablist" aria-label="Abas da Gestão de Documentos">${ABAS.map(([k, t]) => `<button type="button" role="tab" class="steps__item${k === estado.aba ? ' steps__item--active' : ''}" aria-selected="${k === estado.aba}" data-aba="${k}">${esc(t)}${FD.CLASSES.includes(k) ? ' <span class="fd-info">(' + qtd(k) + ')</span>' : ''}</button>`).join('')}</div>
      <div id="fdMsg">${estado.msg ? `<div class="fd-msg${estado.msg.erro ? ' erro' : ''}">${estado.msg.html}</div>` : ''}</div><div id="fdCorpo"></div>`;
    estado.msg = null;
    const corpo = area.querySelector('#fdCorpo'), a = estado.aba;
    corpo.innerHTML = a === 'menu' ? telaMenu(d) : a === 'painel' ? telaPainel(pn) : a === 'venc' ? telaVenc(pn) : a === 'dpo' ? telaDpo(d, pn)
      : a === 'par' ? telaPar(P) : a === 'base' ? telaBase(pn) : telaClasse(a, pn);
    ligar(d, P, pn);
  }
  const ir = aba => { estado.aba = aba; try { localStorage.setItem(PREF, aba); } catch (e) { /* preferência opcional */ } montar(); area.scrollIntoView({ block: 'start' }); };

  function telaMenu(d) {
    return `${d.itens.length ? '' : '<div class="fd-msg">Ainda não há veículos aqui. Use <b>Importar planilha</b> para carregar a "1.1 - Gestão de Documentos" de uma vez, ou cadastre pelas abas da frota (botão <b>Novo</b>).</div>'}
    <h3>Abas</h3><div class="fd-menu">${ABAS.filter(([k]) => k !== 'menu').map(([k, t]) => `<button type="button" data-ir="${k}"><b>${esc(t)} →</b>${esc(DESC[k])}</button>`).join('')}</div>
    <h3>Como manter</h3><ul class="fd-lista">
      <li><b>Novo veículo</b> Botão Novo na aba da frota. Idade, tara, vencimento do CRLV, dias e situação aparecem sozinhos.</li>
      <li><b>Renovou o CRLV</b> Troque o Exercício pelo ano novo. O vencimento é recalculado pelo final da placa e pelo calendário de Parâmetros.</li>
      <li><b>Renovou o cronotacógrafo</b> Digite o número do certificado, a emissão e o novo vencimento. Os dias e a situação se atualizam.</li>
      <li><b>Campos</b> Na ficha, os campos em cinza são calculados; os demais você edita.</li>
      <li><b>Veículo vendido ou parado</b> Mude o Status para Inativa (sai das prioridades e do bloqueio) ou Reserva. Não precisa apagar.</li>
      <li><b>Planilha</b> Importar planilha troca o cadastro daqui pelo da planilha (pede confirmação). Exportar aba baixa a aba aberta em .xlsx.</li>
      <li><b>Onde ficam os dados</b> Só neste navegador. Para usar em outro computador, exporte e importe de novo.</li></ul>
    <h3>Sobre</h3><ul class="fd-lista"><li><b>Referência</b> DPO 2026 · Pilar Frota › 1.0 - Conformidade › 1.1 - Documentos/Autorizações</li>
      <li><b>Base</b> Planilha "1.1 - Gestão de Documentos Oficial - Umbeer" (Barros Soluções Empresariais), com os mesmos cálculos. Diferença: as paleteiras entram no Painel.</li>
      <li><b>Aviso</b> Ferramenta de apoio à gestão: não substitui a auditoria nem altera o checklist oficial do DPO. CPF de proprietário pessoa física não é guardado.</li></ul>`;
  }

  function telaPainel(pn) {
    const k = (t, v, s) => `<div class="kpi"><span class="kpi__label">${esc(t)}</span><strong class="kpi__value">${v}</strong>${s ? `<span class="kpi__sub">${esc(s)}</span>` : ''}</div>`;
    const sitCols = ['Vencido', 'Crítico', 'Alerta', 'OK'];
    const tabSit = (ls, tot, na) => `<div class="fd-rolar"><table><thead><tr><th>Área</th><th class="n">Vencido</th><th class="n">Crítico (&lt;30 d)</th><th class="n">Alerta (30–60 d)</th><th class="n">OK (&gt;60 d)</th>${na ? '<th class="n">Sem certificado (N/A)</th>' : ''}<th class="n">Documentos avaliados</th><th class="n">% regular (não vencido)</th></tr></thead><tbody>${
      ls.concat([tot]).map(l => `<tr${l === tot ? ' class="tot"' : ''}><td>${esc(l.area)}</td>${sitCols.map(s => `<td class="n">${l[s]}</td>`).join('')}${na ? `<td class="n">${l['N/A']}</td>` : ''}<td class="n">${l.avaliados}</td><td class="n">${pct(l.regular)}</td></tr>`).join('')}</tbody></table></div>`;
    const graf = (tit, ls) => `<div><b style="font-family:Jost,Roboto,sans-serif">${esc(tit)}</b>${ls.map(l => { const t = sitCols.reduce((s, x) => s + l[x], 0);
      return `<div class="fd-gl"><span>${esc(l.area)}</span><div class="fd-gb" title="${sitCols.map(x => x + ': ' + l[x]).join(' · ')}">${t ? sitCols.map(x => l[x] ? `<span style="width:${l[x] / t * 100}%;background:${COR[x]}"></span>` : '').join('') : ''}</div><span class="n">${t}</span></div>`; }).join('')}
      <div class="fd-leg">${sitCols.map(x => `<span><i style="background:${COR[x]}"></i>${x}</span>`).join('')}</div></div>`;
    const K = pn.kpi;
    return `<h3>1. Frota por área <small>veículos cadastrados, idade média, valor de tabela FIPE e qualidade do cadastro</small></h3>
    <div class="fd-rolar"><table><thead><tr><th>Área</th><th class="n">Veículos</th><th class="n">Ativos</th><th class="n">Idade média (anos)</th><th class="n">Valor tabela FIPE</th><th class="n">Com telemetria</th><th class="n">% telemetria</th><th class="n">Cadastros incompletos</th></tr></thead><tbody>${
      pn.frota.concat([pn.totFrota]).map(f => `<tr${f === pn.totFrota ? ' class="tot"' : ''}><td>${esc(f.area)}</td><td class="n">${f.veiculos}</td><td class="n">${f.ativos}</td><td class="n">${num(f.idadeMedia)}</td><td class="n">${brl(f.valor)}</td><td class="n">${f.telemetria}</td><td class="n">${pct(f.pctTelemetria)}</td><td class="n">${f.incompletos}</td></tr>`).join('')}</tbody></table></div>
    <p class="fd-info">Valor: tabela FIPE atual (caminhões e cavalos) e valor de mercado (empilhadeiras e paleteiras); carreta sem valor, como na planilha.</p>
    <h3>2. CRLV (licenciamento) por situação <small>vencimento calculado pelo final da placa e pelo Exercício</small></h3>${tabSit(pn.crlv, pn.crlvT)}
    <h3>3. Cronotacógrafo por situação <small>certificado de aferição · carreta não tem cronotacógrafo, por isso aparece como N/A</small></h3>${tabSit(pn.crono, pn.cronoT, true)}
    <h3>Indicadores-chave</h3><div class="kpis">${k('Veículos ativos', K.ativos)}${k('CRLV regular (não vencido)', pct(K.crlvRegular))}${k('CRLV vencidos', K.crlvVencidos)}${k('Cronotacógrafo vencidos', K.cronoVencidos)}
      ${k('Vencem em até 60 dias', K.vencem60)}${k('Não conformidade (docs vencidos)', pct(K.naoConformidade, 1))}${k('Valor tabela FIPE da frota', brl(K.valor))}</div>
    <h3>4. Alertas de integridade do cadastro <small>o que o auditor pode questionar · zero = em ordem</small></h3>
    <div class="fd-rolar"><table><thead><tr><th>Verificação</th><th class="n">Quantidade</th><th>Situação</th><th>Placas</th></tr></thead><tbody>${
      pn.alertas.map(x => `<tr><td class="wrap">${esc(x.rot)}</td><td class="n">${x.qtd}</td><td>${x.qtd ? '<span class="fd-s fd-s--crit">Atenção</span>' : '<span class="fd-s fd-s--ok">Em ordem</span>'}</td><td class="wrap">${esc([...new Set(x.placas)].join(', '))}</td></tr>`).join('')}</tbody></table></div>
    <h3>5. Gráficos <small>atualizam sozinhos com o cadastro</small></h3><div class="fd-graf">${graf('CRLV por situação e área', pn.crlv)}${graf('Cronotacógrafo por situação e área', pn.crono)}</div>`;
  }

  function telaVenc(pn) {
    if (!pn.prioridades.length) return '<div class="fd-msg">Nenhum documento com vencimento para listar.</div>';
    return `<h3>Prioridades de renovação <small>vencido = dias negativos · crítico = menos de ${FD.par(carregar().par).critico} dias · alerta = até ${FD.par(carregar().par).alerta} dias · inativos ficam de fora</small></h3>
    <div class="fd-rolar"><table><thead><tr><th class="n">#</th><th>Frota</th><th>Placa</th><th>Documento</th><th>Vencimento</th><th class="n">Dias pra vencer</th><th>Situação</th><th>Status do veículo</th><th>Ação sugerida</th></tr></thead><tbody>${
      pn.prioridades.map(p => `<tr class="cl" data-placa="${esc(p.placa)}" data-classe="${esc(p.classe)}"><td class="n">${p.n}</td><td>${esc(p.frota)}</td><td>${esc(p.placa)}</td><td>${esc(p.doc)}</td><td>${br(p.venc)}</td><td class="n"><span class="fd-d--${CL_SIT[p.sit]}">${p.dias}</span></td><td>${sit(p.sit)}</td><td>${esc(p.status)}</td><td>${esc(p.acao)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function telaClasse(cl, pn) {
    const busca = (estado.busca[cl] || '').trim(), todas = !!estado.todas[cl];
    const campos = todas ? FD.CAMPOS[cl] : RESUMO[cl].map(k => FD.CAMPOS[cl].find(f => f.k === k)).filter(Boolean);
    const q = FD.norm(busca);
    const l = pn.an.filter(a => a.classe === cl).filter(a => !q || FD.CAMPOS[cl].some(f => FD.norm(a.v[f.k]).includes(q)));
    const pend = a => [a.faltam.length ? a.faltam.length + ' em branco' : '', a.repetida ? 'placa repetida' : '', a.bloquear ? 'bloquear' : '', a.exercicioAnterior ? 'CRLV atrasado' : ''].filter(Boolean).join(' · ');
    return `<p class="fd-info">${esc(DESC[cl])}</p><div class="fd-barra"><button class="prim" id="fdNovo">Novo</button>
      <input type="search" id="fdBusca" placeholder="Pesquisar nesta aba" value="${esc(busca)}" aria-label="Pesquisar">
      <label class="fd-info"><input type="checkbox" id="fdTodas"${todas ? ' checked' : ''}> Todas as colunas</label><span class="fd-info">${l.length} de ${pn.an.filter(a => a.classe === cl).length}</span></div>
    ${l.length ? `<div class="fd-rolar"><table><thead><tr><th class="n">#</th>${campos.map(f => `<th${f.t === 'calc' || f.t === 'num' || f.t === 'ano' ? ' class="n"' : ''}>${esc(f.rot)}</th>`).join('')}<th>Pendências</th></tr></thead><tbody>${
      l.map((a, i) => `<tr class="cl" data-id="${esc(a.v._id)}"><td class="n">${i + 1}</td>${campos.map(f => `<td class="${[f.t === 'calc' ? 'calc' : '', f.t === 'num' || f.t === 'ano' || /Dias$|idade|tara/.test(f.k) ? 'n' : '', f.k === 'placa' && a.repetida ? 'dup' : ''].filter(Boolean).join(' ')}">${valor(a, f, true)}</td>`).join('')}<td>${esc(pend(a)) || '<span class="fd-info">–</span>'}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="fd-msg">${busca ? 'Nada encontrado para essa pesquisa.' : 'Nenhum item nesta aba. Use Novo ou Importar planilha.'}</div>`}`;
  }

  function telaDpo(d, pn) {
    const r = FD.dpo(d.dpo, pn);
    return `<h3>Como o auditor pontua</h3><ul class="fd-lista"><li><b>NOTA 3</b> Todas as verificações são atendidas.</li><li><b>NOTA 1</b> V.1, V.2 e V.3 são atendidas, MAS V.4 ou V.5 não são atendidas.</li><li><b>NOTA 0</b> V.1, V.2 ou V.3 não são atendidas.</li></ul>
    <h3>As 5 verificações da questão <small>marque a situação de cada uma; a nota segue a regra oficial</small></h3>
    <div class="fd-rolar"><table><thead><tr><th>Verificação</th><th>O que o DPO verifica</th><th>Indicador da ferramenta</th><th>Situação</th><th>Observações e evidências</th></tr></thead><tbody>${
      FD.VERIF.map(([k, rot, txt]) => `<tr><td><b>${rot}</b></td><td class="wrap">${esc(txt)}</td><td class="wrap">${esc(r.ind[k])}</td>
        <td><select data-dpo="${k}" aria-label="Situação ${rot}">${FD.DPO_SIT.map(s => `<option${s === r.sit(k) ? ' selected' : ''}>${s}</option>`).join('')}</select></td>
        <td><textarea data-obs="${k}" rows="2" style="min-width:200px" aria-label="Observações ${rot}">${esc((d.dpo[k] && d.dpo[k].obs) || '')}</textarea></td></tr>`).join('')}</tbody></table></div>
    <h3>Nota projetada</h3><div class="fd-nota"><strong>${r.nota == null ? '–' : r.nota}</strong><span>${esc(r.msg)}</span></div>
    <h3>Objetivo da questão</h3><p class="fd-info">Garantir que a frota tenha o acompanhamento e os processos fundamentais para que veículos e equipamentos permaneçam em conformidade com as diretrizes locais, nacionais e da ABI. Consideram-se todos os equipamentos: paleteira, empilhadeira, cavalo mecânico, carretas e demais. Ferramenta de apoio: não substitui a auditoria.</p>`;
  }

  function telaPar(P) {
    const n = (id, rot, v, dica) => `<label>${rot}<input type="number" id="${id}" value="${esc(v)}" min="0" step="1">${dica ? `<span class="fd-info">${dica}</span>` : ''}</label>`;
    return `<p class="fd-info">Estes parâmetros alimentam todas as abas: ao mudar, os vencimentos, situações e idades são recalculados.</p>
    <h3>1. Ano de referência</h3><div class="fd-form"><label>Ano de referência (calculado)<input value="${FD.anoRef(hoje(), P)}" disabled></label>
      ${n('fpAno', 'Forçar outro ano (opcional, deixe vazio)', P.anoForcado, 'Use só para simular outro ano.')}</div>
    <h3>2. Prazos de alerta e faixas de idade</h3><div class="fd-form">${n('fpCrit', 'Crítico: faltam menos de (dias)', P.critico, 'Abaixo disso fica em vermelho. Vencido = dias negativos.')}
      ${n('fpAlerta', 'Alerta: faltam até (dias)', P.alerta, 'Entre o crítico e este prazo fica em amarelo; acima, verde.')}
      ${n('fpVerde', 'Idade da frota: verde até (anos)', P.idadeVerde)}${n('fpAmarelo', 'Idade da frota: amarelo até (anos)', P.idadeAmarelo, 'Acima disso, vermelho.')}</div>
    <h3>3. Calendário de licenciamento (CRLV) <small>final da placa → mês do vencimento (último dia do mês)</small></h3>
    <div class="fd-cal">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(f => `<label>Final ${f}<select data-fim="${f}">${MESES.slice(1).map((m, i) => `<option value="${i + 1}"${Number(P.mesCRLV[f]) === i + 1 ? ' selected' : ''}>${m}</option>`).join('')}</select></label>`).join('')}</div>
    <p class="fd-info">Calendário de Alagoas conforme a planilha original. Se o Exercício já é o ano de referência, o próximo vencimento cai no mesmo mês do ano seguinte; se o Exercício é anterior, vence neste ano (CRLV atrasado).</p>
    <h3>4. Listas</h3><p class="fd-info">Status do veículo: ${FD.STATUS.join(', ')}. Telemetria: 1 (tem), 0 (não tem) ou N/A.</p>
    <div class="fd-acoes"><button class="prim" id="fpSalvar">Salvar parâmetros</button><button id="fpPadrao">Voltar ao padrão da planilha</button></div>`;
  }

  function telaBase(pn) {
    const F = estado.filtro, opc = (id, rot, vals, sel) => `<select id="${id}" aria-label="${rot}"><option value="">${rot}: todos</option>${vals.map(v => `<option${v === sel ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    const uniq = k => [...new Set(pn.base.map(b => b[k]))];
    const l = pn.base.filter(b => (!F.frota || b.frota === F.frota) && (!F.doc || b.doc === F.doc) && (!F.sit || b.sit === F.sit));
    return `<p class="fd-info">Lista única de CRLV e cronotacógrafo de todos os veículos, alimentada sozinha pelas abas de frota. Base para o Painel e para os Vencimentos.</p>
    <div class="fd-barra">${opc('fbFrota', 'Frota', uniq('frota'), F.frota)}${opc('fbDoc', 'Documento', uniq('doc'), F.doc)}${opc('fbSit', 'Situação', FD.SIT, F.sit)}<span class="fd-info">${l.length} de ${pn.base.length}</span></div>
    ${l.length ? `<div class="fd-rolar"><table><thead><tr><th>Frota</th><th>Placa</th><th>Documento</th><th>Vencimento</th><th class="n">Dias pra vencer</th><th>Situação</th><th>Status do veículo</th></tr></thead><tbody>${
      l.map(b => `<tr class="cl" data-placa="${esc(b.placa)}" data-classe="${esc(b.classe)}"><td>${esc(b.frota)}</td><td>${esc(b.placa)}</td><td>${esc(b.doc)}</td><td>${br(b.venc) || 'N/A'}</td><td class="n">${b.dias == null ? 'N/A' : `<span class="fd-d--${CL_SIT[b.sit]}">${b.dias}</span>`}</td><td>${sit(b.sit)}</td><td>${esc(b.status)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="fd-msg">Nenhum documento.</div>'}`;
  }

  // ---------- ficha (novo / editar) ----------
  function ficha(cl, id) {
    const d = carregar(), P = FD.par(d.par), atual = d.itens.find(i => i._id === id), v = Object.assign({ classe: cl, status: 'Ativa' }, atual || {});
    const w = document.createElement('div'); w.className = 'fd-modal fd';
    const grupo = f => /^crlv/.test(f.k) ? 'CRLV (licenciamento)' : /^crono/.test(f.k) ? 'Cronotacógrafo' : cl === 'Paleteira' ? 'Dados do equipamento' : 'Dados do veículo';
    const campo = f => {
      const x = v[f.k] == null ? '' : v[f.k], nm = `name="${f.k}"`;
      if (f.t === 'calc') return `<label class="calc">${esc(f.rot)}<input data-calc="${f.k}" disabled></label>`;
      if (f.t === 'status') return `<label>${esc(f.rot)}<select ${nm}>${FD.STATUS.map(s => `<option${s === x ? ' selected' : ''}>${s}</option>`).join('')}</select></label>`;
      if (f.t === 'tel') return `<label>${esc(f.rot)}<select ${nm}><option value=""></option>${['1', '0', 'N/A'].map(s => `<option${s === String(x) ? ' selected' : ''}>${s}</option>`).join('')}</select></label>`;
      if (f.k === 'tipoEquip') return `<label>${esc(f.rot)}<select ${nm}><option value=""></option>${['Manual', 'Elétrica', 'Patolada'].map(s => `<option${s === x ? ' selected' : ''}>${s}</option>`).join('')}</select></label>`;
      const tipo = f.t === 'data' ? 'date' : f.t === 'ano' || f.t === 'num' ? 'number' : f.t === 'url' ? 'url' : 'text';
      return `<label>${esc(f.rot)}${FD.OBRIG[cl].includes(f.k) ? ' *' : ''}<input type="${tipo}" ${nm} value="${esc(x)}"${f.t === 'num' ? ' step="any"' : ''}${f.t === 'ano' ? ' min="1950" max="2100"' : ''}></label>`;
    };
    const grupos = []; FD.CAMPOS[cl].forEach(f => { const g = grupo(f); let G = grupos.find(x => x[0] === g); if (!G) grupos.push(G = [g, []]); G[1].push(f); });
    w.innerHTML = `<div class="fd-ficha" role="dialog" aria-label="Ficha"><div class="fd-fcorpo"><h2>${atual ? esc(v.placa) : 'Novo · ' + esc(FD.ROTULO[cl])}</h2><p class="fd-info">${esc(FD.ROTULO[cl])} · * campo obrigatório · cinza = calculado</p>
      <form id="fdForm">${grupos.map(([g, fs]) => `<h4>${g}</h4><div class="fd-form">${fs.map(campo).join('')}</div>`).join('')}</form><div id="fdErro"></div></div>
      <div class="fd-acoes"><button class="prim" id="fdSalvar">Salvar</button>${atual ? '<button id="fdRemover">Remover</button>' : ''}<button id="fdFechar">Cancelar</button></div></div>`;
    document.body.appendChild(w);
    const form = w.querySelector('#fdForm');
    const ler = () => { const o = Object.assign({}, v); form.querySelectorAll('[name]').forEach(el => { const f = FD.CAMPOS[cl].find(x => x.k === el.name); let x = el.value.trim();
      if (f && (f.t === 'num' || f.t === 'ano') && x !== '') x = Number(x); if (el.name === 'placa') x = String(x).toUpperCase(); o[el.name] = x; }); return o; };
    const calc = () => { const a = FD.analisar(ler(), hoje(), P); form.querySelectorAll('[data-calc]').forEach(el => { const f = FD.CAMPOS[cl].find(x => x.k === el.dataset.calc); el.value = String(valor(a, f, false)); }); };
    form.addEventListener('input', calc); calc();
    const fechar = () => w.remove();
    w.onclick = e => { if (e.target === w) fechar(); };
    w.querySelector('#fdFechar').onclick = fechar;
    w.querySelector('#fdSalvar').onclick = () => {
      const o = ler(), erros = [], pl = FD.placaLimpa(o.placa);
      if (!pl) erros.push((cl === 'Paleteira' ? 'Nº de patrimônio' : 'Placa') + ': obrigatório.');
      const outro = d.itens.find(i => i._id !== v._id && FD.placaLimpa(i.placa) === pl);
      if (pl && outro) erros.push('Já existe ' + o.placa + ' na aba ' + FD.ROTULO[outro.classe || 'Entrega'] + '.');
      ['anoFab', 'anoMod', 'crlvExercicio'].forEach(k => { if (o[k] !== '' && o[k] != null && !(o[k] >= 1950 && o[k] <= 2100)) erros.push(FD.CAMPOS[cl].find(f => f.k === k).rot + ': ano com 4 dígitos.'); });
      if (o.cnpj && String(o.cnpj).replace(/\D/g, '').length === 11) erros.push('CNPJ Proprietário: CPF de pessoa física não é guardado. Deixe vazio.');
      if (erros.length) { w.querySelector('#fdErro').innerHTML = `<div class="fd-msg erro">${erros.map(esc).join('<br>')}</div>`; return; }
      o.classe = cl; if (!o._id) o._id = novoId();
      d.itens = d.itens.filter(i => i._id !== o._id).concat([o]);
      if (!gravar(d)) { w.querySelector('#fdErro').innerHTML = '<div class="fd-msg erro">Não foi possível gravar: armazenamento do navegador cheio.</div>'; return; }
      fechar(); estado.msg = { html: esc(o.placa) + ' salvo.' }; montar();
    };
    const rem = w.querySelector('#fdRemover');
    if (rem) rem.onclick = () => { if (!confirm('Remover ' + v.placa + ' desta aba? Para veículo vendido ou parado, prefira o Status Inativa.')) return;
      d.itens = d.itens.filter(i => i._id !== v._id); gravar(d); fechar(); estado.msg = { html: esc(v.placa) + ' removido.' }; montar(); };
    const primeiro = form.querySelector('input:not([disabled]),select'); if (primeiro) primeiro.focus();
  }

  // ---------- exportar ----------
  function exportar(d, P, pn) {
    const a = estado.aba, dia = hoje();
    let M, nome;
    if (FD.CLASSES.includes(a)) { M = [['#'].concat(FD.CAMPOS[a].map(f => f.rot))]; pn.an.filter(x => x.classe === a).forEach((x, i) => M.push([i + 1].concat(FD.CAMPOS[a].map(f => valor(x, f, false))))); nome = a; }
    else if (a === 'venc') { M = [['#', 'Frota', 'Placa', 'Documento', 'Vencimento', 'Dias pra Vencer', 'Situação', 'Status do veículo', 'Ação sugerida']]; pn.prioridades.forEach(p => M.push([p.n, p.frota, p.placa, p.doc, br(p.venc), p.dias, p.sit, p.status, p.acao])); nome = 'Vencimentos'; }
    else if (a === 'base') { M = [['Frota', 'Placa', 'Documento', 'Vencimento', 'Dias pra Vencer', 'Situação', 'Status do veículo']]; pn.base.forEach(b => M.push([b.frota, b.placa, b.doc, br(b.venc) || 'N/A', b.dias == null ? 'N/A' : b.dias, b.sit, b.status])); nome = 'Base Documentos'; }
    else if (a === 'dpo') { const r = FD.dpo(d.dpo, pn); M = [['Verificação', 'O que o DPO verifica', 'Indicador da ferramenta', 'Situação', 'Observações']]; FD.VERIF.forEach(([k, rot, t]) => M.push([rot, t, r.ind[k], r.sit(k), (d.dpo[k] && d.dpo[k].obs) || ''])); M.push(['Nota projetada', r.nota == null ? '–' : r.nota, r.msg]); nome = 'Questão 1.1'; }
    else { M = [['Área', 'Veículos', 'Ativos', 'Idade média', 'Valor tabela FIPE', 'Com telemetria', 'Cadastros incompletos']]; pn.frota.concat([pn.totFrota]).forEach(f => M.push([f.area, f.veiculos, f.ativos, f.idadeMedia == null ? '' : +f.idadeMedia.toFixed(2), f.valor, f.telemetria, f.incompletos]));
      M.push([]); M.push(['CRLV', 'Vencido', 'Crítico', 'Alerta', 'OK', 'Avaliados']); pn.crlv.concat([pn.crlvT]).forEach(l => M.push([l.area, l.Vencido, l['Crítico'], l.Alerta, l.OK, l.avaliados]));
      M.push([]); M.push(['Cronotacógrafo', 'Vencido', 'Crítico', 'Alerta', 'OK', 'N/A', 'Avaliados']); pn.crono.concat([pn.cronoT]).forEach(l => M.push([l.area, l.Vencido, l['Crítico'], l.Alerta, l.OK, l['N/A'], l.avaliados]));
      M.push([]); M.push(['Alerta', 'Quantidade', 'Placas']); pn.alertas.forEach(x => M.push([x.rot, x.qtd, [...new Set(x.placas)].join(', ')])); nome = 'Painel'; }
    if (M.length < 2) { estado.msg = { html: 'Nada para exportar nesta aba.' }; return montar(); }
    baixar(window.Xlsx.criar(M, { aba: nome.slice(0, 31), largura: 18 }), 'frota-documentos-' + FD.norm(nome) + '-' + dia + '.xlsx');
  }

  // ---------- eventos ----------
  function ligar(d, P, pn) {
    area.querySelectorAll('[data-aba]').forEach(b => { b.onclick = () => ir(b.dataset.aba); });
    area.querySelectorAll('[data-ir]').forEach(b => { b.onclick = () => ir(b.dataset.ir); });
    area.querySelector('#fdExp').onclick = () => exportar(d, P, pn);
    const lim = area.querySelector('#fdLimpa');
    if (lim) lim.onclick = () => { if (confirm('Apagar todo o cadastro da Gestão de Documentos deste navegador? Exporte antes se quiser guardar.')) { gravar({ v: 1, itens: [], par: d.par, dpo: {} }); estado.msg = { html: 'Dados apagados.' }; montar(); } };
    area.querySelector('#fdArq').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        const r = FD.deAbas(await lerAbas(await f.arrayBuffer()));
        if (r.erro) { estado.msg = { erro: true, html: esc(r.erro) }; return montar(); }
        if (d.itens.length && !confirm('Trocar os ' + d.itens.length + ' itens daqui pelos ' + r.itens.length + ' da planilha? Parâmetros e Questão 1.1 também vêm da planilha.')) return;
        const temDpo = Object.values(r.dpo).some(x => x.sit !== 'Não avaliado' || x.obs);
        const novo = { v: 1, itens: r.itens.map(i => Object.assign({ _id: novoId() }, i)), par: Object.assign({}, d.par, r.par), dpo: temDpo || !Object.keys(d.dpo).length ? r.dpo : d.dpo, arquivo: f.name };
        if (!gravar(novo)) { estado.msg = { erro: true, html: 'Não foi possível gravar: armazenamento do navegador cheio.' }; return montar(); }
        const por = FD.CLASSES.map(c => r.itens.filter(i => i.classe === c).length + ' ' + c.toLowerCase()).join(', ');
        estado.msg = { html: 'Planilha importada: ' + r.itens.length + ' itens (' + esc(por) + ').' + (r.avisos.length ? '<br>' + r.avisos.map(esc).join('<br>') : '') + (temDpo ? '' : '<br>Questão 1.1: ' + (Object.keys(d.dpo).length ? 'mantidas as situações já marcadas aqui.' : 'situações ainda não avaliadas.')) };
        estado.aba = 'painel'; montar();
      } catch (err) { Util.falha('ler a planilha de Gestão de Documentos', err); estado.msg = { erro: true, html: 'Não foi possível ler o arquivo. Confirme que é o .xlsx da planilha "1.1 - Gestão de Documentos".' }; montar(); }
    };
    const a = estado.aba;
    if (FD.CLASSES.includes(a)) {
      area.querySelector('#fdNovo').onclick = () => ficha(a);
      const b = area.querySelector('#fdBusca'); let t;
      b.oninput = () => { clearTimeout(t); t = setTimeout(() => { estado.busca[a] = b.value; montar(); const nb = area.querySelector('#fdBusca'); nb.focus(); nb.setSelectionRange(nb.value.length, nb.value.length); }, 250); };
      area.querySelector('#fdTodas').onchange = e => { estado.todas[a] = e.target.checked; montar(); };
      area.querySelectorAll('tr[data-id]').forEach(tr => { tr.onclick = e => { if (e.target.closest('a')) return; ficha(a, tr.dataset.id); }; });
    }
    area.querySelectorAll('tr[data-placa]').forEach(tr => { tr.onclick = () => { const i = d.itens.find(x => (x.classe || 'Entrega') === tr.dataset.classe && String(x.placa).trim() === tr.dataset.placa); if (i) ficha(tr.dataset.classe, i._id); }; });
    if (a === 'base') [['fbFrota', 'frota'], ['fbDoc', 'doc'], ['fbSit', 'sit']].forEach(([id, k]) => { area.querySelector('#' + id).onchange = e => { estado.filtro[k] = e.target.value; montar(); }; });
    if (a === 'dpo') {
      const salvarDpo = () => { const n = carregar(); FD.VERIF.forEach(([k]) => { n.dpo[k] = { sit: area.querySelector(`[data-dpo="${k}"]`).value, obs: area.querySelector(`[data-obs="${k}"]`).value.trim() }; }); gravar(n); };
      area.querySelectorAll('[data-dpo]').forEach(s => { s.onchange = () => { salvarDpo(); montar(); }; });
      area.querySelectorAll('[data-obs]').forEach(t => { t.onchange = salvarDpo; });
    }
    if (a === 'par') {
      area.querySelector('#fpSalvar').onclick = () => {
        const n = carregar(), v = id => area.querySelector('#' + id).value.trim(), mes = {};
        area.querySelectorAll('[data-fim]').forEach(s => { mes[s.dataset.fim] = Number(s.value); });
        const p = { anoForcado: v('fpAno') === '' ? '' : Number(v('fpAno')), critico: Number(v('fpCrit')), alerta: Number(v('fpAlerta')), idadeVerde: Number(v('fpVerde')), idadeAmarelo: Number(v('fpAmarelo')), mesCRLV: mes };
        const e = [];
        if (p.anoForcado !== '' && !(p.anoForcado >= 2000 && p.anoForcado <= 2100)) e.push('Ano forçado: de 2000 a 2100, ou vazio.');
        if (!(p.critico >= 0) || !(p.alerta > p.critico)) e.push('Prazos: o alerta precisa ser maior que o crítico.');
        if (!(p.idadeVerde >= 0) || !(p.idadeAmarelo >= p.idadeVerde)) e.push('Idade: amarelo precisa ser maior ou igual ao verde.');
        if (e.length) { estado.msg = { erro: true, html: e.map(esc).join('<br>') }; return montar(); }
        n.par = p; gravar(n); estado.msg = { html: 'Parâmetros salvos. Todas as abas foram recalculadas.' }; montar();
      };
      area.querySelector('#fpPadrao').onclick = () => { const n = carregar(); n.par = {}; gravar(n); estado.msg = { html: 'Parâmetros de volta ao padrão da planilha.' }; montar(); };
    }
  }

  window.FrotaDocsUI = { lerAbas };   // leitura de .xlsx com várias abas (também usada nos testes)
  if (!area) return;
  const abrir = () => { if (location.hash !== '#frota-docs') return; try { montar(); } catch (e) { Util.falha('abrir a Gestão de Documentos', e); area.innerHTML = '<p class="data-info">Não foi possível abrir esta tela. Atualize a página (Ctrl+F5). Seus dados salvos não foram alterados.</p>'; } };
  window.addEventListener('hashchange', abrir); abrir();
})();
