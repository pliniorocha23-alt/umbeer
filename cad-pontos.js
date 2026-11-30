// Cadastro · aba Pontos de apoio (C3.2). Edita a chave "escala_apoio_v1" ([{n:"Ponto",c:["CIDADE"]}]), a mesma que a Escala lê.
// Usa window.Cadastro (cad-dados.js). Dados só no navegador. Cidades sem ponto vêm dos mapas do dia da Escala (leitura).
(function (root) {
  // Lista padrão da Escala (mesma do APOIO0 em escala.html): grava-se uma cópia ao primeiro uso para a edição partir dela.
  const PADRAO = [{"n":"São José da Tapera","c":["BATALHA","BELO MONTE","CACIMBINHAS","CANAPI","CARNEIROS","DOIS RIACHOS","INHAPI","JACARE DOS HOMENS","JARAMATAIA","LAGOA DA CANOA","MAJOR ISIDORO","MARAVILHA","MINADOR DO NEGRAO","MONTEIROPOLIS","OLHO D'AGUA DAS FLORES","OLHO D'AGUA DO CASADO","OLIVENCA","OURO BRANCO","PALESTINA","PAO DE ACUCAR","POCO DAS TRINCHEIRAS","SANTANA DO IPANEMA","SAO JOSE DA TAPERA","SENADOR RUI PALMEIRA"]},{"n":"Palmeira dos Índios","c":["ESTRELA DE ALAGOAS","IGACI","PALMEIRA DOS INDIOS"]},{"n":"Delmiro Gouveia","c":["AGUA BRANCA","DELMIRO GOUVEIA","MATA GRANDE","PARICONHA"]},{"n":"Girau do Ponciano","c":["CAMPO GRANDE","GIRAU DO PONCIANO","OLHO D'AGUA GRANDE","SAO BRAS","TRAIPU"]},{"n":"Piranhas","c":["PIRANHAS"]}];
  const CHAVE = 'escala_apoio_v1', CHAVE_ESCALA = 'disman_escala_v2';
  const normC = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z]/g, '');   // igual ao da Escala
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tab = () => root.Cadastro.tabela('pontos');
  const lista = () => { tab().semear(PADRAO); return tab().listar().map(p => ({ n: p.n, c: p.c.slice() })); };
  // Cidades dos mapas do dia (sem "retira") que não estão em nenhum ponto: [{cidade, dias:[...]}]
  function semPonto(pontos) {
    const mapa = {}; pontos.forEach(p => p.c.forEach(c => { if (!(normC(c) in mapa)) mapa[normC(c)] = p.n; }));
    const db = Util.lerSalvo(CHAVE_ESCALA, null, v => Util.objeto(v) && Util.objeto(v.days));
    const out = {};
    if (db) Object.keys(db.days).forEach(dia => ((db.days[dia] || {}).rows || []).forEach(r => {
      if (!r || r.retira || !r.cid || normC(r.cid) in mapa) return;
      const o = out[normC(r.cid)] = out[normC(r.cid)] || { cidade: String(r.cid), dias: [] };
      if (!o.dias.includes(dia)) o.dias.push(dia);
    }));
    return Object.values(out).sort((a, b) => a.cidade.localeCompare(b.cidade, 'pt-BR'));
  }
  const repetidas = pontos => { const v = {}, r = []; pontos.forEach(p => p.c.forEach(c => { const k = normC(c); if (v[k] && v[k] !== p.n && !r.some(x => x.k === k)) r.push({ k, c, a: v[k], b: p.n }); else if (!v[k]) v[k] = p.n; })); return r; };
  // grava a lista inteira (mantém a ordem, que importa: cidade em dois pontos vale o primeiro)
  function gravar(novos) {
    if (!novos.length) return 'Precisa existir ao menos um ponto de apoio.';
    const nomes = {}; for (const p of novos) { const k = normC(p.n); if (!k) return 'Informe o nome do ponto.'; if (nomes[k]) return 'Já existe um ponto com o nome "' + p.n + '".'; nomes[k] = 1; }
    const rel = tab().importar(novos, 'substituir');
    return rel.rejeitadas.length ? rel.rejeitadas.map(x => x.motivo).join(' ') : '';
  }

  const CSS = `.cadp{font-family:Roboto,Arial,sans-serif;color:#221c15}.cadp h2{font-family:Jost,Roboto,sans-serif;font-size:18px;margin:0 0 10px}
.cadp button,.cadp-f button{font:inherit;padding:7px 12px;border-radius:6px;border:1px solid #b08240;background:#fff;color:#7a5424;cursor:pointer}.cadp button.prim,.cadp-f button.prim{background:#b08240;color:#fff}
.cadp-barra{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px}.cadp-info{font-size:13px;color:#5f5446;margin:6px 0 10px}
.cadp-aviso{border:1px solid #e3c9a0;background:#fbf3e3;border-radius:8px;padding:10px 12px;margin-bottom:12px;font-size:14px}.cadp-aviso b{color:#7a5424}
.cadp-aviso li{margin:4px 0}.cadp-aviso select{font:inherit;padding:4px 6px;border:1px solid #ebe4d8;border-radius:6px;background:#fff;max-width:100%}
.cadp-rolar{overflow-x:auto;border:1px solid #ebe4d8;border-radius:8px;background:#fff}.cadp table{border-collapse:collapse;width:100%;font-size:14px}
.cadp th{background:#faf6ee;text-align:left;padding:8px;font-weight:600;white-space:nowrap}.cadp td{padding:7px 8px;border-top:1px solid #f1ebe0;vertical-align:top}
.cadp tbody tr{cursor:pointer}.cadp tbody tr:hover{background:#fbf8f1}.cadp-c{color:#5f5446;font-size:13px}.cadp-vazio{padding:18px;text-align:center;color:#5f5446;font-size:14px}
.cadp-ficha,.cadp-f{font-family:Roboto,Arial,sans-serif;color:#221c15}.cadp-f{position:fixed;inset:0;background:rgba(34,28,21,.35);display:flex;justify-content:flex-end;z-index:50}
.cadp-f form{background:#faf6ee;width:min(420px,100%);height:100%;overflow:auto;padding:16px;box-sizing:border-box}.cadp-f h2{font-family:Jost,Roboto,sans-serif;font-size:18px;margin:0 0 10px}
.cadp-f label{display:block;font-size:13px;margin:8px 0 2px;color:#5f5446}.cadp-f input,.cadp-f textarea{width:100%;box-sizing:border-box;font:inherit;padding:7px 9px;border:1px solid #ebe4d8;border-radius:6px;background:#fff}
.cadp-erro{color:#b3261e;font-size:13px;margin-top:8px}.cadp-acoes{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}`;

  function montar(el) {
    if (!root.Cadastro) { el.innerHTML = '<div class="cadp-vazio">Cadastro indisponível: atualize a página (Ctrl+F5).</div>'; return; }
    if (!document.getElementById('cadp-css')) { const s = document.createElement('style'); s.id = 'cadp-css'; s.textContent = CSS; document.head.appendChild(s); }
    el.classList.add('cadp');
    let msg = '';
    function desenhar() {
      const L = lista(), sp = semPonto(L), rep = repetidas(L), tot = L.reduce((a, p) => a + p.c.length, 0);
      el.innerHTML = `<h2>Pontos de apoio</h2>
        <div class="cadp-barra"><button class="prim" id="cadp-novo">Novo ponto</button><button id="cadp-padrao">Voltar à lista padrão</button></div>
        <div class="cadp-info">${L.length} pontos · ${tot} cidades. A Escala usa esta mesma lista.${msg ? ' <b>' + esc(msg) + '</b>' : ''}</div>
        ${sp.length ? `<div class="cadp-aviso"><b>Cidades dos mapas do dia sem ponto de apoio (${sp.length})</b><ul style="margin:6px 0 0;padding-left:18px">${sp.map(s => `<li>${esc(s.cidade)} <span class="cadp-c">· ${esc(s.dias.join(', '))}</span> <select data-cid="${esc(s.cidade)}"><option value="">Adicionar a…</option>${L.map((p, i) => `<option value="${i}">${esc(p.n)}</option>`).join('')}</select></li>`).join('')}</ul></div>` : ''}
        ${rep.length ? `<div class="cadp-aviso"><b>Cidade em mais de um ponto (vale o primeiro da lista):</b> ${rep.map(r => esc(r.c) + ' (' + esc(r.a) + ' e ' + esc(r.b) + ')').join('; ')}.</div>` : ''}
        <div class="cadp-rolar"><table><thead><tr><th>Ponto de partida</th><th>Cidades</th><th></th></tr></thead><tbody>${L.map((p, i) => `<tr data-i="${i}"><td>${esc(p.n)}</td><td class="cadp-c">${p.c.length} · ${esc(p.c.join(' · ')) || '—'}</td><td>›</td></tr>`).join('')}</tbody></table></div>`;
      el.querySelector('#cadp-novo').onclick = () => ficha(-1);
      el.querySelectorAll('tbody tr').forEach(tr => { tr.onclick = () => ficha(+tr.dataset.i); });
      el.querySelector('#cadp-padrao').onclick = () => {
        if (!confirm('Voltar à lista padrão? As alterações feitas aqui e na planilha da Escala serão trocadas pela lista original.')) return;
        const e = gravar(PADRAO.map(p => ({ n: p.n, c: p.c.slice() }))); msg = e || 'Lista padrão restaurada.'; desenhar();
      };
      el.querySelectorAll('select[data-cid]').forEach(s => { s.onchange = () => {
        if (s.value === '') return;
        const N = lista(); N[+s.value].c.push(s.dataset.cid);
        const e = gravar(N); msg = e || s.dataset.cid + ' adicionada a ' + N[+s.value].n + '.'; desenhar();
      }; });
    }
    function ficha(i) {
      const L = lista(), novo = i < 0, p = novo ? { n: '', c: [] } : L[i];
      const w = document.createElement('div'); w.className = 'cadp-f';
      w.innerHTML = `<form><h2>${novo ? 'Novo ponto de apoio' : esc(p.n)}</h2>
        <label>Ponto de partida<input name="n" value="${esc(p.n)}"></label>
        <label>Cidades (uma por linha)<textarea name="c" rows="12">${esc(p.c.join('\n'))}</textarea></label>
        <div class="cadp-erro" id="cadp-erro"></div>
        <div class="cadp-acoes"><button class="prim" type="submit">Salvar</button><button type="button" id="cadp-cancelar">Cancelar</button>${!novo ? '<button type="button" id="cadp-remover">Remover</button>' : ''}</div></form>`;
      document.body.appendChild(w);
      const f = w.querySelector('form'), erro = t => { w.querySelector('#cadp-erro').textContent = t; };
      w.onclick = e => { if (e.target === w) w.remove(); };
      f.querySelector('#cadp-cancelar').onclick = () => w.remove();
      const rm = f.querySelector('#cadp-remover');
      if (rm) rm.onclick = () => {
        if (!confirm('Remover o ponto "' + p.n + '"? As cidades dele ficarão sem ponto de apoio na Escala.')) return;
        const N = L.filter((_, k) => k !== i), e = gravar(N); if (e) { erro(e); return; } msg = ''; w.remove(); desenhar();
      };
      f.onsubmit = e => {
        e.preventDefault();
        const cid = [], vistos = {}; f.c.value.split(/\r?\n|;/).map(s => s.trim()).filter(Boolean).forEach(c => { const k = normC(c); if (k && !vistos[k]) { vistos[k] = 1; cid.push(c); } });
        const N = L.slice(); const reg = { n: f.n.value.trim(), c: cid };
        if (novo) N.push(reg); else N[i] = reg;
        const er = gravar(N); if (er) { erro(er); return; }
        msg = ''; w.remove(); desenhar();
      };
      f.n.focus();
    }
    desenhar();
  }
  const api = { montar, semPonto, PADRAO, normC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CadPontos = api;
})(typeof window !== 'undefined' ? window : globalThis);
