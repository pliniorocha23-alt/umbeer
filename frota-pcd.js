// Logística › Frota › Veículos: Relatório PCD (rotina 03.11.49.02, o mesmo arquivo de mapas que a Escala importa).
// Lê o .csv (separado por ;), mostra a ocupação de cada placa e tira a capacidade que o sistema usa para ela:
// capacidade em caixas = Total de caixas ÷ % Ocupação Caixas; em peso = Total peso ÷ % Ocupação Peso.
// Compara com Cadastro › Veículos (capacidadeCaixas, capacidadePeso) e preenche o cadastro quando o usuário pedir.
(function (root) {
  const CHAVE = 'umbeer_frota_pcd';   // último relatório lido: {v:1, arquivo, lidoEm, data, mapas:[...]}
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9%]/g, '');
  const placaLimpa = s => String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  // pt-BR: "247,27", "73,59 ", "1.234,5"; sem vírgula, "7185" é inteiro
  const num = s => { const t = String(s == null ? '' : s).trim(); if (!t) return null; const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return isNaN(n) ? null : n; };
  const TIPO = { vuc: 'Vuc', toco: 'Toco', truck: 'Truck' };
  const COL = { mapa: 'Nro do Mapa', data: 'Data Entrega', veiculo: 'Veículo', placa: 'Placa', motorista: 'Motorista', carga: 'Carga',
    entregas: 'Entregas', cx: 'Total de caixas', pcx: '% Ocupação Caixas', peso: 'Total peso', ppeso: '% Ocupação Peso', cidades: 'Cidades +Entregas' };
  const OBRIG = ['mapa', 'placa', 'cx', 'pcx', 'peso', 'ppeso'];

  // texto do .csv → { mapas: [...] } ou { erro }
  function ler(texto) {
    const linhas = String(texto || '').replace(/^﻿/, '').split(/\r?\n/).filter(l => l.trim());
    if (!linhas.length) return { erro: 'Arquivo vazio.' };
    const cab = linhas[0].split(';').map(norm), idx = {};
    Object.keys(COL).forEach(k => { const i = cab.indexOf(norm(COL[k])); if (i >= 0) idx[k] = i; });
    const falta = OBRIG.filter(k => idx[k] == null).map(k => COL[k]);
    if (falta.length) return { erro: 'Não parece o Relatório PCD (03.11.49.02). Faltam as colunas: ' + falta.join(', ') + '.' };
    const mapas = [];
    linhas.slice(1).forEach(l => {
      const c = l.split(';'), v = k => idx[k] == null ? '' : String(c[idx[k]] == null ? '' : c[idx[k]]).trim();
      if (!v('mapa') || !v('placa')) return;
      const cx = num(v('cx')), pcx = num(v('pcx')), peso = num(v('peso')), ppeso = num(v('ppeso'));
      mapas.push({ mapa: v('mapa'), data: v('data'), placa: placaLimpa(v('placa')), tipo: TIPO[norm(v('veiculo'))] || v('veiculo'), carga: v('carga'),
        motorista: v('motorista').replace(/^0+/, ''), entregas: num(v('entregas')), cx, pcx, peso, ppeso, cidades: v('cidades'),
        capCx: cx != null && pcx > 0 ? Math.round(cx / (pcx / 100)) : null, capPeso: peso != null && ppeso > 0 ? Math.round(peso / (ppeso / 100)) : null });
    });
    if (!mapas.length) return { erro: 'O relatório não tem nenhum mapa.' };
    return { mapas, data: mapas[0].data };
  }

  const moda = l => { const c = {}; l.forEach(x => { if (x != null) c[x] = (c[x] || 0) + 1; }); const k = Object.keys(c).sort((a, b) => c[b] - c[a] || a - b)[0]; return k == null ? null : Number(k); };
  const mediana = l => { const s = l.filter(x => x != null).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
  const perto = (a, b, tol) => a != null && b != null && Math.abs(a - b) <= tol;

  // Uma linha por placa: ocupação do relatório, capacidade do sistema e comparação com o cadastro
  function comparar(mapas, cadastro) {
    const cad = {}; (cadastro || []).forEach(v => { cad[placaLimpa(v.placa)] = v; });
    const por = {}; mapas.forEach(m => { (por[m.placa] = por[m.placa] || []).push(m); });
    // padrão de peso de cada tipo (mediana das capacidades em peso do relatório), para achar peso cadastrado errado no sistema
    const padraoPeso = {}; Object.values(TIPO).forEach(t => { padraoPeso[t] = mediana(mapas.filter(m => m.tipo === t).map(m => m.capPeso)); });
    return Object.keys(por).sort().map(p => {
      const l = por[p], m = l[l.length - 1], c = cad[p] || null;
      const capCx = moda(l.map(x => x.capCx)), capPeso = moda(l.map(x => x.capPeso));
      const cadCx = c && c.capacidadeCaixas !== '' && c.capacidadeCaixas != null ? Number(c.capacidadeCaixas) : null;
      const cadPeso = c && c.capacidadePeso !== '' && c.capacidadePeso != null ? Number(c.capacidadePeso) : null;
      const avisos = [];
      if (!c) avisos.push('fora do cadastro');
      else {
        if (c.tipo && m.tipo && c.tipo !== m.tipo) avisos.push('tipo no cadastro: ' + c.tipo);
        if (cadCx != null && capCx != null && !perto(cadCx, capCx, 1)) avisos.push('caixas no cadastro: ' + cadCx);
        if (cadPeso != null && capPeso != null && !perto(cadPeso, capPeso, Math.max(10, capPeso * 0.01))) avisos.push('peso no cadastro: ' + cadPeso + ' kg');
        if (c.ativo === false) avisos.push('inativo no cadastro');
      }
      const pp = padraoPeso[m.tipo];
      const pesoEstranho = capPeso != null && pp ? (capPeso < pp * 0.5 || capPeso > pp * 1.5) : false;
      if (pesoEstranho) avisos.push('peso do sistema fora do padrão ' + m.tipo + ' (' + pp + ' kg)');
      const soma = k => l.reduce((s, x) => s + (x[k] || 0), 0);
      return { placa: p, tipo: m.tipo, carga: m.carga, mapas: l.map(x => x.mapa), cx: soma('cx'), peso: soma('peso'),
        pcx: l.length === 1 ? m.pcx : null, ppeso: l.length === 1 ? m.ppeso : null, capCx, capPeso, cadCx, cadPeso,
        noCadastro: !!c, pesoEstranho, padraoPeso: pp || null, avisos,
        acima: l.some(x => (x.pcx || 0) > 100 || (x.ppeso || 0) > 100),
        igual: !!c && (cadCx == null || perto(cadCx, capCx, 1)) && (cadPeso == null || capPeso == null || perto(cadPeso, capPeso, Math.max(10, capPeso * 0.01))) && cadCx != null && cadPeso != null };
    });
  }

  // O que gravar no cadastro: preenche/atualiza as capacidades; placas novas só se incluirNovas
  function aplicar(linhas, cadastro, incluirNovas) {
    const cad = {}; (cadastro || []).forEach(v => { cad[placaLimpa(v.placa)] = v; });
    const mudar = [];
    linhas.forEach(r => {
      const c = cad[r.placa];
      if (!c && !incluirNovas) return;
      if (!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(r.placa)) return;
      const n = Object.assign(c ? {} : { placa: r.placa, tipo: Object.values(TIPO).includes(r.tipo) ? r.tipo : 'Toco', capacidadePaletes: '', pontoPartida: '', ativo: true,
        obs: 'Incluído pelo Relatório PCD (' + (r.carga || 'sem carga') + ').' }, c || {});
      let muda = !c;
      if (r.capCx != null && String(n.capacidadeCaixas) !== String(r.capCx)) { n.capacidadeCaixas = String(r.capCx); muda = true; }
      if (r.capPeso != null && String(n.capacidadePeso) !== String(r.capPeso)) { n.capacidadePeso = String(r.capPeso); muda = true; }
      if (muda) mudar.push(n);
    });
    return mudar;
  }

  const api = { CHAVE, ler, comparar, aplicar, num };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.FrotaPCD = api;

  // ---------- tela (dentro de Frota › Veículos) ----------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f0 = n => n == null ? '–' : Math.round(n).toLocaleString('pt-BR');
  const f1 = n => n == null ? '–' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const CSS = `.fpcd{margin:18px 0 0;font-family:Roboto,Arial,sans-serif;color:#221c15}.fpcd h3{font-family:Jost,Roboto,sans-serif;font-size:16px;margin:0 0 6px}
.fpcd-barra{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 8px}.fpcd button,.fpcd .fpcd-btn{font:inherit;font-size:14px;padding:7px 12px;border-radius:6px;border:1px solid #b08240;background:#fff;color:#7a5424;cursor:pointer}
.fpcd .prim{background:#b08240;color:#fff}.fpcd-info{font-size:13px;color:#5f5446}.fpcd-msg{padding:9px 12px;border-radius:6px;font-size:14px;margin:8px 0;background:#faf6ee;border:1px solid #ebe4d8}.fpcd-msg.erro{background:#fdecea;border-color:#f3c3be;color:#8c1d18}
.fpcd-rolar{overflow-x:auto;border:1px solid #ebe4d8;border-radius:8px;background:#fff}.fpcd table{border-collapse:collapse;width:100%;font-size:14px}.fpcd th{background:#faf6ee;text-align:left;padding:8px;font-weight:600;white-space:nowrap}
.fpcd td{padding:7px 8px;border-top:1px solid #f1ebe0;white-space:nowrap}.fpcd .n{text-align:right}.fpcd .ok{color:#2e7d32;font-weight:600}.fpcd .at{color:#a86b00;font-weight:600}.fpcd .rx{color:#b3261e;font-weight:600}.fpcd td.av{white-space:normal;min-width:220px}`;

  function montar(el, aoMudar) {
    if (!document.getElementById('fpcd-css')) { const s = document.createElement('style'); s.id = 'fpcd-css'; s.textContent = CSS; document.head.appendChild(s); }
    el.classList.add('fpcd');
    const tab = () => root.Cadastro.tabela('veiculos');
    let msg = '', erro = false, novas = false;
    function desenhar() {
      const d = root.Util.lerSalvo(CHAVE, null, v => root.Util.objeto(v) && Array.isArray(v.mapas));
      const L = d ? comparar(d.mapas, tab().listar()) : [];
      const fora = L.filter(r => !r.noCadastro).length, dif = L.filter(r => r.noCadastro && !r.igual).length, est = L.filter(r => r.pesoEstranho).length;
      const pct = (v, cap) => v == null ? '–' : `<span class="${v > 100 ? 'rx' : v >= 70 ? 'ok' : 'at'}">${f1(v)}%</span>`;
      el.innerHTML = `<h3>Relatório PCD (03.11.49.02) · capacidade e ocupação</h3>
        <div class="fpcd-barra"><label class="fpcd-btn prim">Enviar relatório PCD (.csv)<input type="file" id="fpcdArq" accept=".csv,.txt" hidden></label>
        ${L.length ? `<button id="fpcdAplicar">Gravar capacidades no cadastro</button><label class="fpcd-info"><input type="checkbox" id="fpcdNovas"${novas ? ' checked' : ''}> incluir placas fora do cadastro</label>` : ''}
        <span class="fpcd-info">${d ? 'Último: ' + esc(d.arquivo) + ' · entrega ' + esc(d.data) + ' · ' + d.mapas.length + ' mapa(s)' : 'O mesmo arquivo de mapas usado na Escala. A capacidade vem do sistema: caixas ÷ % de ocupação.'}</span></div>
        ${msg ? `<div class="fpcd-msg${erro ? ' erro' : ''}">${msg}</div>` : ''}
        ${L.length ? `<p class="fpcd-info">${L.length} placa(s) · ${fora} fora do cadastro · ${dif} com capacidade diferente ou em branco no cadastro · ${est} com peso do sistema fora do padrão do tipo.</p>
        <div class="fpcd-rolar"><table><thead><tr><th>Placa</th><th>Tipo</th><th>Carga</th><th>Mapa</th><th class="n">Caixas</th><th class="n">% caixas</th><th class="n">Peso (kg)</th><th class="n">% peso</th>
          <th class="n">Cap. caixas (sistema)</th><th class="n">Cap. caixas (cadastro)</th><th class="n">Cap. peso (sistema)</th><th class="n">Cap. peso (cadastro)</th><th>Situação</th></tr></thead><tbody>${
          L.map(r => `<tr><td><b>${esc(r.placa)}</b></td><td>${esc(r.tipo)}</td><td>${esc(r.carga)}</td><td>${esc(r.mapas.join(', '))}</td><td class="n">${f1(r.cx)}</td><td class="n">${pct(r.pcx)}</td><td class="n">${f0(r.peso)}</td><td class="n">${pct(r.ppeso)}</td>
            <td class="n">${f0(r.capCx)}</td><td class="n">${f0(r.cadCx)}</td><td class="n">${f0(r.capPeso)}</td><td class="n">${f0(r.cadPeso)}</td>
            <td class="av">${r.avisos.length ? `<span class="${r.noCadastro ? 'at' : 'rx'}">${esc(r.avisos.join(' · '))}</span>` : r.igual ? '<span class="ok">confere</span>' : '<span class="at">cadastro sem capacidade</span>'}</td></tr>`).join('')}</tbody></table></div>
        <p class="fpcd-info">% abaixo de 70 em amarelo; acima de 100 em vermelho. "Peso do sistema fora do padrão" = capacidade em peso menor que metade ou maior que 1,5 vez a mediana do tipo neste relatório: confira o cadastro do veículo no sistema.</p>` : ''}`;
      el.querySelector('#fpcdArq').onchange = async e => {
        const f = e.target.files[0]; e.target.value = ''; if (!f) return;
        try {
          const r = ler(await root.Util.lerTexto(f));
          if (r.erro) { msg = esc(r.erro); erro = true; return desenhar(); }
          if (!root.Util.salvar(CHAVE, { v: 1, arquivo: f.name, lidoEm: new Date().toISOString(), data: r.data, mapas: r.mapas })) { msg = 'Não foi possível gravar: armazenamento do navegador cheio.'; erro = true; return desenhar(); }
          msg = 'Relatório lido: ' + r.mapas.length + ' mapa(s).'; erro = false; desenhar();
        } catch (err) { root.Util.falha('ler o Relatório PCD', err); msg = 'Não foi possível ler o arquivo. Envie o .csv do 03.11.49.02 sem alterar.'; erro = true; desenhar(); }
      };
      const nv = el.querySelector('#fpcdNovas'); if (nv) nv.onchange = e => { novas = e.target.checked; };
      const ap = el.querySelector('#fpcdAplicar');
      if (ap) ap.onclick = () => {
        const lista = aplicar(L, tab().listar(), novas);
        if (!lista.length) { msg = 'Nada a mudar: o cadastro já tem as capacidades do relatório.'; erro = false; return desenhar(); }
        const novos = lista.filter(n => !tab().obter(n.placa)).length;
        if (!confirm('Gravar capacidade em caixas e peso de ' + lista.length + ' veículo(s)' + (novos ? ', incluindo ' + novos + ' placa(s) nova(s)' : '') + '?')) return;
        let ok = 0; const falhas = [];
        lista.forEach(n => { if (tab().salvar(n)) ok++; else falhas.push(n.placa + ': ' + tab().ultimoErro); });
        msg = ok + ' veículo(s) atualizado(s).' + (falhas.length ? '<br>' + falhas.map(esc).join('<br>') : ''); erro = !!falhas.length;
        desenhar(); if (aoMudar) aoMudar();
      };
    }
    desenhar();
    return { desenhar };
  }
  root.FrotaPCD.montar = montar;
})(typeof window !== 'undefined' ? window : globalThis);
