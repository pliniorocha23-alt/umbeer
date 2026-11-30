// Cadastro · importar/exportar (C4.2). window.CadastroIO, em cima de window.Cadastro (cad-dados.js). Não muda cad-dados.js.
// Lê .xlsx (Xlsx.primeiraAba) e .csv (; , ou tab); exporta .xlsx e .csv (;). Dados só no navegador. CPF/PIS/CTPS/salário nunca são importados.
(function (root) {
  const ROT = {   // rótulos dos cabeçalhos exportados (ordem = campos do contrato)
    produtos: { codigo: 'Código', codigoDV: 'Código com DV', nome: 'Nome', fornecedor: 'Fornecedor', unidade: 'Unidade', retornavel: 'Retornável', grupoAtivo: 'Grupo ativo', cxPorPalete: 'Caixas por palete', objetivoDias: 'Objetivo em dias', ativo: 'Ativo', obs: 'Observação' },
    veiculos: { placa: 'Placa', tipo: 'Tipo', capacidadePaletes: 'Capacidade em paletes', capacidadeCaixas: 'Capacidade em caixas', capacidadePeso: 'Capacidade em peso (kg)', pontoPartida: 'Ponto de partida', ativo: 'Ativo', obs: 'Observação' },
    colaboradores: { id: 'Id', nome: 'Nome', funcao: 'Função', area: 'Área', pontoBase: 'Ponto base', horarioEscala: 'Horário de escala', perfil: 'Perfil', areaAcesso: 'Área de acesso', ativo: 'Ativo', obs: 'Observação' },
    pontos: { n: 'Ponto', c: 'Cidades' }
  };
  const ALIAS = {   // nomes aceitos no cabeçalho do arquivo (sem acento, minúsculo, só letras e números); o rótulo e o campo também valem
    produtos: { codigo: ['cod', 'codprod', 'codigosemdv', 'codigopromax'], codigoDV: ['codigodv', 'coddv', 'codprodv'], nome: ['descricao', 'produto'], fornecedor: ['fabrica'], unidade: ['un'], retornavel: ['ret', 'retdes'], grupoAtivo: ['grupo'], cxPorPalete: ['cxpalete', 'cxpp', 'caixaspalete'], objetivoDias: ['objetivodias', 'objetivo'], ativo: ['situacao'], obs: ['observacoes'] },
    veiculos: { capacidadePaletes: ['capacidade', 'paletes', 'capacidadepaletes'], capacidadeCaixas: ['caixas', 'capacidadecaixas'], capacidadePeso: ['peso', 'pesokg', 'capacidadepeso'], pontoPartida: ['partida', 'pontopartida'], ativo: ['situacao'], obs: ['observacoes'] },
    colaboradores: { funcao: ['cargo'], area: ['setor'], pontoBase: ['ponto'], horarioEscala: ['horario', 'escala'], nome: ['colaborador'], ativo: ['situacao'], obs: ['observacoes'] },
    pontos: { n: ['nome', 'pontodeapoio'], c: ['cidade'] }
  };
  const OBRIG = { produtos: ['codigo'], veiculos: ['placa'], colaboradores: ['nome'], pontos: ['n'] };   // só a coluna-chave; as demais valem para registro novo (a validação rejeita a linha que ficar sem elas)
  const SENSIVEL = ['cpf', 'pis', 'pispasep', 'ctps', 'salario', 'salariobase', 'remuneracao', 'rg'];
  const U = () => root.Util, C = () => root.Cadastro;
  const txt = v => String(v == null ? '' : v).trim();
  const norm = s => txt(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const vazia = r => !r || r.every(c => txt(c) === '');
  const placa = s => txt(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  let ultimo = null;   // snapshot da tabela antes da última importação (para desfazer; vale até fechar a página)

  const mapaDe = nome => {
    const m = {};
    Object.keys(ROT[nome]).forEach(c => { [c, ROT[nome][c]].concat(ALIAS[nome][c] || []).forEach(a => { m[norm(a)] = c; }); });
    return m;
  };

  // ---------- leitura ----------
  function lerCsv(texto) {
    texto = texto.replace(/^﻿/, '');
    const l1 = texto.split(/\r?\n/, 1)[0] || '';
    const sep = [';', '\t', ','].map(s => [s, l1.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const out = []; let r = [], c = '', asp = false;
    for (let i = 0; i < texto.length; i++) {
      const ch = texto[i];
      if (asp) { if (ch === '"') { if (texto[i + 1] === '"') { c += '"'; i++; } else asp = false; } else c += ch; }
      else if (ch === '"' && c === '') asp = true;
      else if (ch === sep) { r.push(c); c = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && texto[i + 1] === '\n') i++; r.push(c); out.push(r); r = []; c = ''; }
      else c += ch;
    }
    if (c !== '' || r.length) { r.push(c); out.push(r); }
    return out;
  }
  async function lerArquivo(file) {
    const nome = (file && file.name) || '';
    if (/\.xlsx$/i.test(nome)) {
      try { return { formato: 'xlsx', matriz: await root.Xlsx.primeiraAba(await file.arrayBuffer()) }; }
      catch (e) { throw new Error('Não consegui abrir o .xlsx (' + (e.message || 'arquivo inválido') + '). Salve de novo como .xlsx ou use .csv.'); }
    }
    if (/\.(csv|txt)$/i.test(nome)) return { formato: 'csv', matriz: lerCsv(await U().lerTexto(file)) };
    throw new Error('Formato não aceito: envie um arquivo .xlsx ou .csv.');
  }

  // ---------- exportação ----------
  const matrizDe = (nome, linhas) => {
    const cs = Object.keys(ROT[nome]), CA = C();
    return [cs.map(c => ROT[nome][c])].concat(linhas.map(r => cs.map(c => c === 'ativo' ? (r.ativo === false ? 'Não' : 'Sim') : c === 'c' ? (r.c || []).join('; ') : c === 'perfil' ? (CA.PERFIS_ACESSO[r.perfil] || r.perfil || '') : c === 'areaAcesso' ? (CA.AREAS_ACESSO[r.areaAcesso] || r.areaAcesso || '') : (r[c] == null ? '' : r[c]))));
  };
  const csvDe = m => '﻿' + m.map(r => r.map(v => { v = String(v == null ? '' : v); return /[;"\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';')).join('\r\n');
  const blobDe = (m, formato, aba) => formato === 'csv' ? new Blob([csvDe(m)], { type: 'text/csv;charset=utf-8' }) : root.Xlsx.criar(m, { aba: aba || 'Cadastro', largura: 20 });
  const stamp = () => { const z = new Date(), p = n => String(n).padStart(2, '0'); return z.getFullYear() + p(z.getMonth() + 1) + p(z.getDate()); };
  function baixar(blob, arquivo) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = arquivo;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const exportar = (nome, formato) => blobDe(matrizDe(nome, C().tabela(nome).listar()), formato || 'xlsx', nome);
  const modelo = (nome, formato) => blobDe(matrizDe(nome, []), formato || 'xlsx', nome);
  const baixarTabela = (nome, formato) => baixar(exportar(nome, formato), 'umbeer-cad-' + nome + '-' + stamp() + '.' + (formato || 'xlsx'));
  const baixarModelo = (nome, formato) => baixar(modelo(nome, formato), 'umbeer-cad-' + nome + '-modelo.' + (formato || 'xlsx'));
  const rejeitadasBlob = (rel, formato) => blobDe([['Linha', 'Motivo'].concat(rel.cabecalhos || [])].concat(rel.rejeitadas.map(x => [x.linha || '', x.motivo].concat(x.dados || []))), formato || 'xlsx', 'Rejeitadas');
  const baixarRejeitadas = (rel, formato) => baixar(rejeitadasBlob(rel, formato), 'umbeer-cad-' + rel.tabela + '-rejeitadas-' + stamp() + '.' + (formato || 'xlsx'));

  // ---------- importação ----------
  const ATIVO_SIM = ['sim', 's', '1', 'true', 'ativo', 'x'], ATIVO_NAO = ['nao', 'n', '0', 'false', 'inativo'];
  const lerAtivo = v => { const n = norm(v); return n === '' || ATIVO_SIM.includes(n) ? true : ATIVO_NAO.includes(n) ? false : null; };

  // modo: 'mesclar' (padrão) | 'novos' | 'substituir'. Devolve o relatório (rel.ok=false e rel.erro quando nada foi lido/gravado).
  async function importarArquivo(nome, file, modo) {
    const falha = erro => ({ ok: false, tabela: nome, arquivo: (file && file.name) || '', erro, mensagem: erro, rejeitadas: [] });
    if (!ROT[nome]) return falha('Tabela desconhecida: ' + nome);
    let lido; try { lido = await lerArquivo(file); } catch (e) { return falha(e.message); }
    const matriz = lido.matriz.filter(r => !vazia(r)), cab = matriz[0];
    if (!cab) return falha('O arquivo está vazio.');
    const mapa = mapaDe(nome), col = {}, ignoradas = [], sensiveis = [];
    cab.forEach((h, i) => {
      const n = norm(h); if (!n) return;
      if (SENSIVEL.includes(n)) { sensiveis.push(txt(h)); return; }
      const c = mapa[n];
      if (c && col[c] === undefined) col[c] = i; else ignoradas.push(txt(h));
    });
    const falta = OBRIG[nome].filter(c => col[c] === undefined);
    if (falta.length) return falha('Faltou a coluna ' + falta.map(c => '"' + ROT[nome][c] + '"').join(' e ') + '. Colunas aceitas: ' + Object.values(ROT[nome]).join(', ') + '. Baixe o modelo para ver o formato.');
    const t = C().tabela(nome);
    if (nome === 'pontos' && !t.listar().length) return falha('A lista de pontos da Escala ainda não foi carregada no Cadastro. Abra a aba Pontos de apoio antes de importar.');
    const campos = Object.keys(col);
    const idDe = r => nome === 'produtos' ? txt(r.codigo) : nome === 'veiculos' ? placa(r.placa) : nome === 'pontos' ? txt(r.n) : txt(r.id);
    const atuais = {}; t.listar().forEach(r => { atuais[idDe(r)] = r; });
    const porNome = {}; if (nome === 'colaboradores') t.listar().forEach(r => { porNome[norm(r.nome)] = r; });
    const rel = { ok: true, tabela: nome, arquivo: file.name || '', formato: lido.formato, cabecalhos: cab.map(txt), colunasLidas: campos.map(c => ROT[nome][c]), colunasIgnoradas: ignoradas, colunasSensiveis: sensiveis, rejeitadas: [] };
    const linhas = [], orig = [];
    matriz.slice(1).forEach((lin, k) => {
      const n = k + 2, o = {}, dados = cab.map((_, i) => txt(lin[i]));
      campos.forEach(c => { o[c] = lin[col[c]] == null ? '' : lin[col[c]]; });
      if (o.codigo !== undefined && typeof o.codigo === 'number') o.codigo = String(o.codigo);
      if (col.ativo !== undefined) { const a = lerAtivo(o.ativo); if (a === null) { rel.rejeitadas.push({ linha: n, motivo: 'Ativo: use Sim ou Não.', dados }); return; } o.ativo = a; }
      if (o.tipo !== undefined) { const t2 = C().TIPOS.find(x => norm(x) === norm(o.tipo)); if (t2) o.tipo = t2; }
      if (o.retornavel !== undefined) o.retornavel = txt(o.retornavel).toUpperCase();
      let base = null;   // coluna ausente no arquivo mantém o valor atual do registro
      if (modo !== 'substituir') {
        base = atuais[idDe(o)] || null;
        if (!base && nome === 'colaboradores' && !txt(o.id)) { base = porNome[norm(o.nome)] || null; if (base) o.id = base.id; }
      }
      linhas.push(base ? Object.assign({}, base, o) : o); orig.push({ n, dados });
    });
    const antes = C().backup().tabelas[nome];
    const r = t.importar(linhas, modo);
    ['modo', 'recebidas', 'novos', 'atualizados', 'ignorados'].forEach(k => { rel[k] = r[k]; });
    rel.recebidas += rel.rejeitadas.length;
    r.rejeitadas.forEach(x => {
      const o = x.linha >= 2 ? orig[x.linha - 2] : null;
      rel.rejeitadas.push({ linha: o ? o.n : 0, motivo: x.motivo.replace(/linha (\d+)/, (_, d) => 'linha ' + ((orig[d - 2] || {}).n || d)), dados: o ? o.dados : [] });
    });
    rel.rejeitadas.sort((a, b) => a.linha - b.linha);
    if (rel.novos + rel.atualizados > 0 || modo === 'substituir') ultimo = { tabela: nome, antes };
    const p = [rel.novos + ' novos', rel.atualizados + ' atualizados'];
    if (rel.ignorados) p.push(rel.ignorados + ' já existiam (ignorados)');
    p.push(rel.rejeitadas.length + ' rejeitadas');
    rel.mensagem = p.join(', ') + '.' + (sensiveis.length ? ' Colunas não importadas por não fazerem parte do Cadastro: ' + sensiveis.join(', ') + '.' : '') + (ignoradas.length ? ' Colunas não reconhecidas: ' + ignoradas.join(', ') + '.' : '');
    return rel;
  }
  const podeDesfazer = () => !!ultimo;
  async function desfazer() {
    if (!ultimo) return { ok: false, erro: 'Nada para desfazer.' };
    const u = ultimo, r = await C().restaurar({ app: 'umbeer-cadastro', tabelas: { [u.tabela]: u.antes } });
    if (r.ok) ultimo = null;
    return r;
  }

  // ---------- barra pronta para as telas ----------
  // CadastroIO.barra(elemento, 'veiculos', aoMudar): botões Exportar .xlsx/.csv, Modelo, Importar (+modo) e resultado com rejeitadas e Desfazer.
  const CSS = '.cadio{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0;font:14px Roboto,Arial,sans-serif;color:#221c15}.cadio button,.cadio select,.cadio label.b{font:inherit;padding:6px 12px;border:1px solid #b08240;border-radius:6px;background:#fff;color:#7a5424;cursor:pointer}.cadio button:hover,.cadio label.b:hover{background:#faf6ee}.cadio input[type=file]{display:none}.cadio .res{flex-basis:100%;background:#faf6ee;border:1px solid #ebe4d8;border-radius:8px;padding:8px 12px;line-height:1.4}.cadio .res.erro{border-color:#b3261e;color:#b3261e}.cadio .res ul{margin:6px 0 0;padding-left:18px;max-height:140px;overflow:auto}';
  function barra(el, nome, aoMudar) {
    if (!document.getElementById('cadio-css')) { const s = document.createElement('style'); s.id = 'cadio-css'; s.textContent = CSS; document.head.appendChild(s); }
    el.classList.add('cadio');
    el.innerHTML = '<button data-a="x">Exportar .xlsx</button><button data-a="c">Exportar .csv</button><button data-a="m">Modelo</button>' +
      '<select title="Como importar"><option value="mesclar">Incluir e atualizar</option><option value="novos">Só incluir novos</option><option value="substituir">Substituir tudo</option></select>' +
      '<label class="b">Importar<input type="file" accept=".xlsx,.csv,.txt"></label><div class="res" hidden></div>';
    const res = el.querySelector('.res'), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const msg = (html, erro) => { res.hidden = false; res.className = 'res' + (erro ? ' erro' : ''); res.innerHTML = html; };
    el.addEventListener('click', async e => {
      const a = e.target.dataset && e.target.dataset.a;
      if (a === 'x' || a === 'c') baixarTabela(nome, a === 'x' ? 'xlsx' : 'csv');
      else if (a === 'm') baixarModelo(nome, 'xlsx');
      else if (a === 'r') baixarRejeitadas(barra.rel, 'xlsx');
      else if (a === 'd') { const r = await desfazer(); msg(r.ok ? 'Importação desfeita.' : esc(r.erro), !r.ok); if (r.ok && aoMudar) aoMudar(); }
    });
    el.querySelector('input').addEventListener('change', async e => {
      const f = e.target.files[0], modo = el.querySelector('select').value; e.target.value = '';
      if (!f) return;
      if (modo === 'substituir' && !confirm('Substituir tudo apaga os registros atuais desta tabela' + (nome === 'produtos' ? ' (as edições de produtos voltam à base)' : '') + '. Continuar?')) return;
      const rel = await importarArquivo(nome, f, modo); barra.rel = rel;
      if (!rel.ok) { msg(esc(rel.erro), true); return; }
      const lista = rel.rejeitadas.slice(0, 20).map(x => '<li>Linha ' + x.linha + ': ' + esc(x.motivo) + '</li>').join('');
      msg(esc(rel.mensagem) + (rel.rejeitadas.length ? ' <button data-a="r">Baixar rejeitadas</button><ul>' + lista + (rel.rejeitadas.length > 20 ? '<li>… e mais ' + (rel.rejeitadas.length - 20) + ' no arquivo.</li>' : '') + '</ul>' : '') + (podeDesfazer() ? ' <button data-a="d">Desfazer</button>' : ''));
      if (aoMudar && (rel.novos || rel.atualizados || modo === 'substituir')) aoMudar();
    });
  }

  const api = { ROTULOS: ROT, lerArquivo, lerCsv, exportar, modelo, baixarTabela, baixarModelo, importarArquivo, baixarRejeitadas, rejeitadasBlob, desfazer, podeDesfazer, barra };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CadastroIO = api;
})(typeof window !== 'undefined' ? window : globalThis);
