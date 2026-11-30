// Tela do Master: cadastrar colaboradores e alterar perfil, área e situação. Qualquer outro usuário é mandado de volta ao portal.
import { configurado } from './firebase-config.js';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const aviso = (txt, ok = true) => {
  const m = $('msg'); m.textContent = txt; m.className = 'mb-4 rounded-lg border px-3 py-2 text-sm ' + (ok ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800');
  clearTimeout(aviso.t); aviso.t = setTimeout(() => m.classList.add('hidden'), 8000);
};

if (!configurado) { location.replace('login.html'); }
else (async () => {
  const [{ auth, db, appSecundario }, acesso, fa, fs] = await Promise.all([
    import('./firebase.js'), import('./acesso.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
  ]);
  const { onAuthStateChanged, getAuth, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut } = fa;
  const { collection, getDocs, doc, setDoc, updateDoc, serverTimestamp } = fs;
  const { PERFIS, AREAS, mensagemErro } = acesso;
  const PERFIS_EDITAVEIS = Object.entries(PERFIS).filter(([k]) => k !== 'master');
  const opts = (obj, vazio) => (vazio ? `<option value="">${vazio}</option>` : '') + obj.map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  $('nPerfil').innerHTML = $('ePerfil').innerHTML = opts(PERFIS_EDITAVEIS);
  $('nArea').innerHTML = $('eArea').innerHTML = opts(Object.entries(AREAS), 'Sem área');
  $('nPerfil').value = 'consulta';
  let usuarios = [], eu = null, editando = null;

  async function carregar() {
    const snap = await getDocs(collection(db, 'usuarios'));
    usuarios = snap.docs.map(d => ({ uid: d.id, ...d.data() })).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
    $('lista').innerHTML = usuarios.length ? usuarios.map(u => {
      const m = u.perfil === 'master', ativo = u.ativo !== false;
      return `<tr class="border-t border-creme-200"><td class="px-3 py-2 font-medium">${esc(u.nome)}</td><td class="px-3 py-2">${esc(u.email)}</td>
        <td class="px-3 py-2">${esc(PERFIS[u.perfil] || 'Consulta')}</td><td class="px-3 py-2">${esc(AREAS[u.area] || '—')}</td>
        <td class="px-3 py-2">${m ? '<span class="text-ouro-escuro">Sempre ativo</span>' : ativo ? '<span class="text-green-700">Ativo</span>' : '<span class="text-red-700">Desativado</span>'}</td>
        <td class="whitespace-nowrap px-3 py-2">${m ? '' : `<button data-ed="${esc(u.uid)}" class="mr-2 text-ouro-escuro hover:underline">Editar</button><button data-rs="${esc(u.uid)}" class="text-ouro-escuro hover:underline">Reenviar senha</button>`}</td></tr>`;
    }).join('') : '<tr><td colspan="6" class="px-3 py-6 text-center text-[#7a6e5e]">Nenhum colaborador cadastrado ainda.</td></tr>';
  }

  $('lista').addEventListener('click', async ev => {
    const ed = ev.target.closest('[data-ed]'), rs = ev.target.closest('[data-rs]');
    if (ed) {
      editando = usuarios.find(u => u.uid === ed.dataset.ed); if (!editando) return;
      $('edEmail').textContent = editando.email; $('eNome').value = editando.nome || '';
      $('ePerfil').value = PERFIS[editando.perfil] && editando.perfil !== 'master' ? editando.perfil : 'consulta';
      $('eArea').value = editando.area || ''; $('eAtivo').checked = editando.ativo !== false; $('dlg').showModal();
    } else if (rs) {
      const u = usuarios.find(x => x.uid === rs.dataset.rs); if (!u) return;
      try { await sendPasswordResetEmail(auth, u.email); aviso('E-mail de redefinição enviado para ' + u.email + '.'); } catch (e) { aviso(mensagemErro(e), false); }
    }
  });
  $('edCancelar').onclick = () => $('dlg').close();
  $('formEd').addEventListener('submit', async ev => {
    ev.preventDefault(); if (!editando) return;
    $('edSalvar').disabled = true;
    try {
      await updateDoc(doc(db, 'usuarios', editando.uid), { nome: $('eNome').value.trim() || editando.nome, perfil: $('ePerfil').value, area: $('eArea').value, ativo: $('eAtivo').checked, atualizadoEm: serverTimestamp() });
      $('dlg').close(); aviso('Alterações salvas.'); await carregar();
    } catch (e) { aviso(mensagemErro(e), false); }
    $('edSalvar').disabled = false;
  });

  $('formNovo').addEventListener('submit', async ev => {
    ev.preventDefault();
    const nome = $('nNome').value.trim(), email = $('nEmail').value.trim().toLowerCase();
    if (!nome || !email) return aviso('Informe nome e e-mail.', false);
    $('btnNovo').disabled = true;
    const sec = getAuth(appSecundario());
    try {
      const temp = crypto.randomUUID() + 'aA1!';   // senha provisória que ninguém conhece: a pessoa define a dela pelo e-mail
      const cred = await createUserWithEmailAndPassword(sec, email, temp);
      await setDoc(doc(db, 'usuarios', cred.user.uid), { nome, email, perfil: $('nPerfil').value, area: $('nArea').value, ativo: true, criadoEm: serverTimestamp(), criadoPor: eu.uid });
      await sendPasswordResetEmail(sec, email);
      $('formNovo').reset(); $('nPerfil').value = 'consulta';
      aviso('Cadastrado. ' + email + ' recebeu o e-mail para criar a senha.'); await carregar();
    } catch (e) {
      aviso(e.code === 'auth/email-already-in-use' ? 'Este e-mail já existe no Firebase. Se ele não aparece na lista, apague-o em Authentication no Console e cadastre de novo.' : mensagemErro(e), false);
    }
    await signOut(sec).catch(() => {}); $('btnNovo').disabled = false;
  });

  onAuthStateChanged(auth, async user => {
    if (!user) return location.replace('login.html');
    try { eu = await acesso.carregarPerfil(user); } catch (e) { return location.replace('index.html'); }
    if (!eu.master) return location.replace('index.html');
    $('quem').textContent = eu.nome + ' · Master'; document.body.classList.add('ok');
    try { await carregar(); } catch (e) { aviso(mensagemErro(e), false); }
  });
})().catch(e => { console.error(e); location.replace('login.html'); });
