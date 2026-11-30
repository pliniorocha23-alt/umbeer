// Cadastro · camada de dados (C4.1). window.Cadastro, conforme claude/cadastro-spec.md. Dados só no navegador.
// Tabelas: produtos (base de produtos.js, só leitura, + edições), veiculos, colaboradores, pontos (chave da Escala).
// Chave "umbeer_cad_<tabela>" = {v:1, itens:[...], atualizado}; log em "umbeer_cad_log" (últimas 200). Sem CPF, PIS, CTPS nem salário.
(function (root) {
  const CHAVE_LOG = 'umbeer_cad_log', CHAVE_PONTOS = 'escala_apoio_v1', MAX_LOG = 200;
  const U = () => root.Util;
  const txt = v => String(v == null ? '' : v).trim();
  const placa = s => txt(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const num = v => txt(v).replace(',', '.');
  const igual = (a, b, campos) => campos.every(c => String(a[c] == null ? '' : a[c]) === String(b[c] == null ? '' : b[c]));
  const lerLog = () => U().lerSalvo(CHAVE_LOG, [], Array.isArray).filter(x => x && typeof x === 'object');
  const log = (tabela, id, campo, de, para) => {
    const l = lerLog(); l.push({ quando: new Date().toISOString(), tabela, id: String(id), campo, de: de == null ? '' : de, para: para == null ? '' : para });
    U().salvar(CHAVE_LOG, l.slice(-MAX_LOG));
  };

  const TIPOS = ['Vuc', 'Toco', 'Truck'];
  // Perfis de acesso e áreas (usados por cad-acesso.js; só organizam o que cada colaborador vê no portal)
  const PERFIS_ACESSO = { admin: 'Administrador', gestor: 'Gestor', operador: 'Operador', consulta: 'Consulta' };
  const AREAS_ACESSO = { armazem: 'Armazém', puxada: 'Puxada', entrega: 'Entrega', frota: 'Frota', gente: 'Gente' };
  const semAcento = s => txt(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // aceita a chave (admin) ou o rótulo (Administrador, Armazém) e devolve a chave; '' se não reconhecer
  const chaveDe2 = (mapa, v) => Object.keys(mapa).find(k => semAcento(k) === semAcento(v) || semAcento(mapa[k]) === semAcento(v)) || '';
  const DEFS = {
    produtos: {
      campos: ['codigo', 'codigoDV', 'nome', 'fornecedor', 'unidade', 'retornavel', 'grupoAtivo', 'cxPorPalete', 'objetivoDias', 'ativo', 'obs'],
      id: r => txt(r.codigo),
      limpar(r) { ['codigo', 'codigoDV', 'nome', 'fornecedor', 'unidade', 'retornavel', 'grupoAtivo', 'obs'].forEach(c => { r[c] = txt(r[c]); }); r.cxPorPalete = num(r.cxPorPalete); r.objetivoDias = num(r.objetivoDias); r.ativo = r.ativo !== false; return r; },
      validar(r) {
        const e = [];
        if (!/^\d{2,5}$/.test(r.codigo || '')) e.push('Código sem dígito: 2 a 5 números.');
        if (r.codigoDV && !/^\d{4,6}$/.test(r.codigoDV)) e.push('Código com dígito: 4 a 6 números.');
        if (!txt(r.nome)) e.push('Informe o nome.');
        if (r.cxPorPalete !== '' && !(Number(r.cxPorPalete) > 0)) e.push('Caixas por palete: número maior que zero (ou deixe vazio).');
        if (r.objetivoDias !== '' && !(Number(r.objetivoDias) >= 1 && Number(r.objetivoDias) <= 60)) e.push('Objetivo em dias: de 1 a 60 (ou deixe vazio).');
        if (r.retornavel && !['RET', 'DES'].includes(r.retornavel)) e.push('Retornável: RET ou DES.');
        return e;
      }
    },
    veiculos: {
      campos: ['placa', 'tipo', 'capacidadePaletes', 'capacidadeCaixas', 'capacidadePeso', 'pontoPartida', 'ativo', 'obs'],
      id: r => placa(r.placa),
      limpar(r) { r.placa = placa(r.placa); ['tipo', 'pontoPartida', 'obs'].forEach(c => { r[c] = txt(r[c]); }); ['capacidadePaletes', 'capacidadeCaixas', 'capacidadePeso'].forEach(c => { r[c] = num(r[c]); }); r.ativo = r.ativo !== false; return r; },
      validar(r) {
        const e = [];
        if (!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(placa(r.placa))) e.push('Placa: 3 letras, 1 número, 1 letra ou número e 2 números (ex.: ABC1D23).');
        if (!TIPOS.includes(r.tipo)) e.push('Tipo: Vuc, Toco ou Truck.');
        if (r.capacidadePaletes !== '' && !(Number(r.capacidadePaletes) > 0 && Number(r.capacidadePaletes) <= 40)) e.push('Capacidade: paletes de 1 a 40 (ou deixe vazio).');
        if (r.capacidadeCaixas !== '' && !(Number(r.capacidadeCaixas) > 0 && Number(r.capacidadeCaixas) <= 3000)) e.push('Capacidade em caixas: de 1 a 3000 (ou deixe vazio).');
        if (r.capacidadePeso !== '' && !(Number(r.capacidadePeso) > 0 && Number(r.capacidadePeso) <= 60000)) e.push('Capacidade em peso: de 1 a 60.000 kg (ou deixe vazio).');
        return e;
      }
    },
    colaboradores: {
      campos: ['id', 'nome', 'funcao', 'area', 'pontoBase', 'horarioEscala', 'perfil', 'areaAcesso', 'ativo', 'obs'],
      id: r => txt(r.id),
      limpar(r) { ['id', 'nome', 'funcao', 'area', 'pontoBase', 'horarioEscala', 'obs'].forEach(c => { r[c] = txt(r[c]); }); r.nome = r.nome.replace(/\s+/g, ' '); r.ativo = r.ativo !== false;
        r.perfil = chaveDe2(PERFIS_ACESSO, r.perfil) || (txt(r.perfil) ? txt(r.perfil) : 'consulta'); r.areaAcesso = chaveDe2(AREAS_ACESSO, r.areaAcesso) || txt(r.areaAcesso);
        if (!r.id) r.id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); return r; },
      validar(r) {
        const e = [];
        if (!txt(r.nome)) e.push('Informe o nome.');
        if (!txt(r.funcao)) e.push('Informe a função.');
        if (r.horarioEscala && !/^\d{1,2}:\d{2}\s*(-|às|as|a)\s*\d{1,2}:\d{2}$/i.test(r.horarioEscala)) e.push('Horário no formato 07:00 - 16:00 (ou deixe vazio).');
        if (!Object.keys(PERFIS_ACESSO).includes(r.perfil)) e.push('Perfil: Administrador, Gestor, Operador ou Consulta.');
        if (r.areaAcesso && !Object.keys(AREAS_ACESSO).includes(r.areaAcesso)) e.push('Área de acesso: Armazém, Puxada, Entrega, Frota ou Gente (ou deixe vazio).');
        if (r.perfil === 'operador' && !r.areaAcesso) e.push('Operador precisa de uma área de acesso.');
        return e;
      }
    },
    pontos: {   // formato da Escala: [{n:"Ponto", c:["CIDADE",...]}]
      campos: ['n', 'c'],
      id: r => txt(r.n),
      limpar(r) { r.n = txt(r.n); r.c = (Array.isArray(r.c) ? r.c : String(r.c || '').split(/[;,]/)).map(txt).filter(Boolean); return r; },
      validar(r) {
        const e = [];
        if (!txt(r.n)) e.push('Informe o nome do ponto.');
        if (!Array.isArray(r.c)) e.push('Cidades: lista de nomes.');
        return e;
      }
    }
  };

  const base = () => root.PRODUTOS || {};
  const deBase = (cod, p) => ({ codigo: String(cod), codigoDV: p.dv || '', nome: p.nome || '', fornecedor: p.fornecedor || '', unidade: '',
    retornavel: p.ret || '', grupoAtivo: '', cxPorPalete: p.paletes > 0 ? String(p.paletes) : '', objetivoDias: '', ativo: true, obs: '' });

  const chaveDe = nome => nome === 'pontos' ? CHAVE_PONTOS : 'umbeer_cad_' + nome;
  const itemOk = (d, i) => i && typeof i === 'object' && !Array.isArray(i) && d.id(i);
  // Itens gravados; dado ilegível ou fora do formato volta ao padrão (vazio), sem quebrar a tela
  function lerItens(nome) {
    const d = DEFS[nome];
    if (nome === 'pontos') return U().lerSalvo(CHAVE_PONTOS, [], Array.isArray).filter(i => itemOk(d, i) && Array.isArray(i.c));
    return U().lerSalvo(chaveDe(nome), { v: 1, itens: [] }, v => U().objeto(v) && Array.isArray(v.itens)).itens.filter(i => itemOk(d, i));
  }
  const gravarItens = (nome, itens) => nome === 'pontos' ? U().salvar(CHAVE_PONTOS, itens) : U().salvar(chaveDe(nome), { v: 1, itens, atualizado: new Date().toISOString() });

  const cache = {};
  function tabela(nome) {
    const d = DEFS[nome]; if (!d) throw new Error('Tabela desconhecida: ' + nome);
    if (cache[nome]) return cache[nome];
    const prod = nome === 'produtos';
    const editados = () => lerItens(nome);
    const listar = () => {
      if (!prod) return editados();
      const ed = {}; editados().forEach(i => { ed[d.id(i)] = i; });
      const todos = Object.entries(base()).map(([c, p]) => ed[c] || deBase(c, p));
      editados().forEach(i => { if (!base()[d.id(i)]) todos.push(i); });
      return todos;
    };
    const t = {
      nome, campos: d.campos, ultimoErro: '',
      listar, obter: id => listar().find(r => d.id(r) === txt(id)) || null,
      validar: r => d.validar(d.limpar(Object.assign({}, r))),
      // true se gravou; false se não passou na validação (t.ultimoErro) ou o armazenamento está cheio
      salvar(reg) {
        const r = d.limpar(Object.assign({}, reg)), id = d.id(r), erros = d.validar(r);
        if (erros.length) { t.ultimoErro = erros.join(' '); return false; }
        if (nome === 'pontos' && !editados().length && !t.obter(id)) { t.ultimoErro = 'A lista de pontos da Escala ainda não foi carregada aqui (use semear).'; return false; }
        const ant = t.obter(id) || {};
        const itens = editados().filter(i => d.id(i) !== id);
        if (!(prod && base()[id] && igual(r, deBase(id, base()[id]), d.campos))) itens.push(r);
        if (!gravarItens(nome, itens)) { t.ultimoErro = 'Armazenamento do navegador cheio.'; return false; }
        t.ultimoErro = '';
        d.campos.forEach(c => { const a = ant[c] == null ? '' : ant[c], b = r[c] == null ? '' : r[c]; if (String(a) !== String(b)) log(nome, id, c, a, b); });
        return true;
      },
      // produtos da base: volta ao valor original; produto novo e demais tabelas: apaga o registro
      remover(id) {
        id = txt(id);
        const alvo = editados().find(i => d.id(i) === id);
        if (!alvo) return false;
        if (!gravarItens(nome, editados().filter(i => d.id(i) !== id))) { t.ultimoErro = 'Armazenamento do navegador cheio.'; return false; }
        log(nome, id, '(registro)', prod && base()[id] ? 'editado' : 'cadastrado', prod && base()[id] ? 'voltou à base' : 'removido');
        return true;
      },
      // linhas: lista de objetos com os nomes dos campos. modo: 'mesclar' (padrão: inclui e atualiza) | 'novos' (só os que não existem) | 'substituir' (troca tudo; em produtos, descarta as edições)
      importar(linhas, modo) {
        modo = modo || 'mesclar';
        const rel = { modo, recebidas: Array.isArray(linhas) ? linhas.length : 0, novos: 0, atualizados: 0, ignorados: 0, rejeitadas: [] };
        if (!Array.isArray(linhas)) { rel.rejeitadas.push({ linha: 0, motivo: 'Nada para importar.' }); return rel; }
        const existentes = {}; listar().forEach(r => { existentes[d.id(r)] = r; });
        let itens = modo === 'substituir' ? [] : editados();
        const vistos = {};
        linhas.forEach((lin, k) => {
          const n = k + 2;   // linha na planilha (1 = cabeçalho)
          if (!lin || typeof lin !== 'object') { rel.rejeitadas.push({ linha: n, motivo: 'Linha vazia ou ilegível.' }); return; }
          const r = d.limpar(Object.assign({}, lin)), id = d.id(r), erros = d.validar(r);
          if (erros.length) { rel.rejeitadas.push({ linha: n, motivo: erros.join(' ') }); return; }
          if (vistos[id]) { rel.rejeitadas.push({ linha: n, motivo: 'Repetido (já aparece na linha ' + vistos[id] + ').' }); return; }
          vistos[id] = n;
          const existe = modo !== 'substituir' && !!existentes[id];
          if (existe && modo === 'novos') { rel.ignorados++; return; }
          itens = itens.filter(i => d.id(i) !== id);
          if (!(prod && base()[id] && igual(r, deBase(id, base()[id]), d.campos))) itens.push(r);
          if (existe) rel.atualizados++; else rel.novos++;
        });
        if (rel.novos + rel.atualizados === 0 && modo !== 'substituir') return rel;
        if (!gravarItens(nome, itens)) { rel.rejeitadas.push({ linha: 0, motivo: 'Armazenamento do navegador cheio: nada foi gravado.' }); rel.novos = rel.atualizados = 0; return rel; }
        log(nome, '(importação)', modo, '', rel.novos + ' novos, ' + rel.atualizados + ' atualizados, ' + rel.rejeitadas.length + ' rejeitadas');
        return rel;
      },
      exportar: () => listar().map(r => { const o = {}; d.campos.forEach(c => { o[c] = r[c] == null ? '' : r[c]; }); return o; })
    };
    if (nome === 'pontos') {   // a Escala tem lista própria quando a chave está vazia; quem editar pontos carrega essa lista antes
      t.semear = lista => (editados().length || !Array.isArray(lista) || !lista.length) ? false : gravarItens('pontos', lista.map(p => d.limpar(Object.assign({}, p))).filter(p => d.id(p)));
    }
    cache[nome] = t;
    return t;
  }

  const NOMES = Object.keys(DEFS);
  const stamp = () => { const z = new Date(), p = n => String(n).padStart(2, '0'); return z.getFullYear() + p(z.getMonth() + 1) + p(z.getDate()) + '-' + p(z.getHours()) + p(z.getMinutes()); };
  // Backup: só o que o usuário gravou (em produtos, só as edições; a base vem do produtos.js)
  function backup() { const tabelas = {}; NOMES.forEach(n => { tabelas[n] = lerItens(n); }); return { app: 'umbeer-cadastro', v: 1, geradoEm: new Date().toISOString(), tabelas, log: lerLog() }; }
  function baixarBackup() {
    const blob = new Blob([JSON.stringify(backup(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'umbeer-cadastro-' + stamp() + '.json';
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  // arquivo: File, texto JSON ou objeto. Tudo ou nada: se algum item não passar na validação, nada é gravado.
  async function restaurar(arquivo) {
    let o = arquivo;
    try { if (arquivo && typeof arquivo.text === 'function') o = await arquivo.text(); if (typeof o === 'string') o = JSON.parse(o); }
    catch (e) { return { ok: false, erro: 'Arquivo ilegível: não é um backup .json do Cadastro.' }; }
    if (!o || o.app !== 'umbeer-cadastro' || !o.tabelas || typeof o.tabelas !== 'object') return { ok: false, erro: 'Este arquivo não é um backup do Cadastro UMBEER.' };
    const novas = {};
    for (const n of NOMES) {
      const itens = o.tabelas[n]; if (itens === undefined) continue;
      if (!Array.isArray(itens)) return { ok: false, erro: 'Backup inválido: a tabela "' + n + '" não é uma lista.' };
      for (let k = 0; k < itens.length; k++) {
        const it = itens[k];
        if (!it || typeof it !== 'object' || Array.isArray(it)) return { ok: false, erro: 'Backup inválido: item ' + (k + 1) + ' de "' + n + '" ilegível.' };
        const e = DEFS[n].validar(DEFS[n].limpar(Object.assign({}, it)));
        if (e.length) return { ok: false, erro: 'Backup inválido: item ' + (k + 1) + ' de "' + n + '": ' + e.join(' ') };
      }
      novas[n] = itens.map(it => DEFS[n].limpar(Object.assign({}, it)));
    }
    const antes = {}; NOMES.forEach(n => { antes[n] = lerItens(n); });
    const feitas = [];
    for (const n of Object.keys(novas)) {
      if (!gravarItens(n, novas[n])) { feitas.forEach(m => gravarItens(m, antes[m])); return { ok: false, erro: 'Armazenamento do navegador cheio: nada foi restaurado.' }; }
      feitas.push(n);
    }
    if (Array.isArray(o.log)) U().salvar(CHAVE_LOG, o.log.filter(x => x && typeof x === 'object').slice(-MAX_LOG));
    log('(todas)', '(restauração)', '', '', feitas.join(', '));
    return { ok: true, tabelas: feitas };
  }
  const contar = () => { const c = {}; NOMES.forEach(n => { c[n] = tabela(n).listar().length; }); return c; };

  const api = { tabela, backup, baixarBackup, restaurar, contar, log: lerLog, TABELAS: NOMES, TIPOS, PERFIS_ACESSO, AREAS_ACESSO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Cadastro = api;
})(typeof window !== 'undefined' ? window : globalThis);
