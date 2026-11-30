// Funções comuns do portal: leitura de arquivo com detecção de codificação e gravação no navegador com aviso.
(function (root) {
  // O Promax exporta em ISO-8859-1; o Atlas e o CORA em UTF-8. Se a leitura em UTF-8 gerar "�"
  // (caractere inválido), relê como Latin-1 para não perder os acentos dos cabeçalhos ("Fábrica", "Cód. Produto").
  const lerTexto = file => file.arrayBuffer().then(buf => {
    const utf8 = new TextDecoder('utf-8').decode(buf);
    return utf8.includes('�') ? new TextDecoder('iso-8859-1').decode(buf) : utf8;
  });

  // Grava no localStorage e devolve true/false. O espaço (cerca de 5 MB) é dividido entre o portal e a Roteirização;
  // quando enche, marca armazenamentoCheio para a tela avisar que o dado vale só até fechar a página.
  const api = { lerTexto, armazenamentoCheio: false };
  api.salvar = (chave, valor) => {
    try { localStorage.setItem(chave, JSON.stringify(valor)); return true; }
    catch (e) { api.armazenamentoCheio = true; console.warn('Armazenamento do navegador cheio ao salvar', chave, e); return false; }
  };
  // Erro que não impede o uso (preferência ou dado salvo ilegível): fica registrado no console em vez de sumir.
  api.falha = (oque, e) => console.warn('Portal UMBEER: falha ao ' + oque + '.', e);
  // Lê um dado salvo no navegador. Se estiver ilegível ou em formato antigo (valido devolve false), avisa no console
  // e usa o padrão, como se o arquivo ainda não tivesse sido enviado; o dado salvo é trocado no próximo envio.
  api.objeto = v => !!v && typeof v === 'object' && !Array.isArray(v);
  api.lerSalvo = (chave, padrao, valido) => {
    try {
      const v = JSON.parse(localStorage.getItem(chave));
      if (v == null) return padrao;
      if (valido && !valido(v)) { api.falha('ler o dado salvo "' + chave + '" (formato não reconhecido; envie o arquivo de novo)'); return padrao; }
      return v;
    } catch (e) { api.falha('ler o dado salvo "' + chave + '"', e); return padrao; }
  };
  root.Util = api;
})(window);
