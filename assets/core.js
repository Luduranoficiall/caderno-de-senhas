(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.CofreCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Cofre local de verdade, com a criptografia do próprio navegador (WebCrypto).
  // Chave: PBKDF2 com SHA-256, 600.000 iterações e salt aleatório de 32 bytes.
  // Cifra: AES-GCM de 256 bits, IV aleatório de 12 bytes gerado a cada gravação.
  // Os parâmetros do cabeçalho entram como dados associados (AAD) do AES-GCM,
  // então adulterar salt, iterações ou formato faz a abertura falhar.
  // A senha mestra nunca e salva, nem aqui, nem no localStorage, nem em arquivo.
  var FORMATO = "luduran-cofre-v1";
  var ITERACOES = 600000;
  var ITER_MIN = 100000;
  var ITER_MAX = 2000000;

  function cripto() {
    var c = typeof globalThis !== "undefined" ? globalThis.crypto : null;
    if (!c || !c.subtle || !c.getRandomValues) {
      throw new Error("Este navegador não oferece WebCrypto neste contexto. Eu não salvo senha sem criptografia de verdade.");
    }
    return c;
  }
  function texto(v) { return String(v == null ? "" : v).trim(); }
  function escapeHtml(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function bytesParaBase64(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function base64ParaBytes(b64) {
    if (typeof b64 !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw new Error("Arquivo de cofre inválido.");
    var s = atob(b64), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function cabecalhoAAD(iteracoes, saltB64) {
    return new TextEncoder().encode(FORMATO + "|PBKDF2|SHA-256|" + iteracoes + "|" + saltB64 + "|AES-GCM");
  }

  function validarSenhaMestra(senha) {
    var e = [];
    if (typeof senha !== "string" || senha.length < 12) e.push("A senha mestra precisa de pelo menos 12 caracteres. Uma frase longa que só você sabe funciona bem.");
    if (typeof senha === "string" && senha.length > 512) e.push("A senha mestra passou de 512 caracteres.");
    return e;
  }

  function conferirEnvelope(cofre) {
    if (!cofre || typeof cofre !== "object") throw new Error("Arquivo de cofre inválido.");
    if (cofre.formato !== FORMATO) throw new Error("Este arquivo não é um cofre da Luduranoficiall na versão que eu leio.");
    var k = cofre.kdf || {}, c = cofre.cifra || {};
    if (k.nome !== "PBKDF2" || k.hash !== "SHA-256") throw new Error("Parâmetros de chave não reconhecidos.");
    if (!Number.isInteger(k.iteracoes) || k.iteracoes < ITER_MIN || k.iteracoes > ITER_MAX) throw new Error("Número de iterações fora da faixa segura que eu aceito.");
    if (c.nome !== "AES-GCM") throw new Error("Cifra não reconhecida.");
    var salt = base64ParaBytes(k.salt), iv = base64ParaBytes(c.iv), dados = base64ParaBytes(c.dados);
    if (salt.length < 16 || salt.length > 64) throw new Error("Salt fora do tamanho esperado.");
    if (iv.length !== 12) throw new Error("IV fora do tamanho esperado.");
    if (dados.length < 17) throw new Error("Conteúdo cifrado curto demais.");
    return { iteracoes: k.iteracoes, salt: salt, saltB64: k.salt, iv: iv, dados: dados };
  }

  async function derivarChave(senha, salt, iteracoes) {
    var c = cripto();
    var material = await c.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveKey"]);
    // Chave não extraível: nem o meu código consegue ler os bytes dela.
    return c.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt: salt, iterations: iteracoes },
      material,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function cifrar(chave, salt, iteracoes, dados) {
    var c = cripto();
    var iv = c.getRandomValues(new Uint8Array(12)); // IV novo a cada gravação
    var saltB64 = bytesParaBase64(salt);
    var claro = new TextEncoder().encode(JSON.stringify(dados));
    var cifrado = await c.subtle.encrypt(
      { name: "AES-GCM", iv: iv, additionalData: cabecalhoAAD(iteracoes, saltB64) },
      chave, claro
    );
    return {
      formato: FORMATO,
      kdf: { nome: "PBKDF2", hash: "SHA-256", iteracoes: iteracoes, salt: saltB64 },
      cifra: { nome: "AES-GCM", iv: bytesParaBase64(iv), dados: bytesParaBase64(new Uint8Array(cifrado)) }
    };
  }

  async function criarCofre(senha, dados) {
    var erros = validarSenhaMestra(senha);
    if (erros.length) throw new Error(erros.join(" "));
    var salt = cripto().getRandomValues(new Uint8Array(32)); // salt aleatório por cofre
    var chave = await derivarChave(senha, salt, ITERACOES);
    var cofre = await cifrar(chave, salt, ITERACOES, dados || { entradas: [] });
    return { cofre: cofre, chave: chave, salt: salt, iteracoes: ITERACOES };
  }

  async function abrirCofre(senha, cofre) {
    var p = conferirEnvelope(cofre);
    var chave = await derivarChave(String(senha == null ? "" : senha), p.salt, p.iteracoes);
    var claro;
    try {
      claro = await cripto().subtle.decrypt(
        { name: "AES-GCM", iv: p.iv, additionalData: cabecalhoAAD(p.iteracoes, p.saltB64) },
        chave, p.dados
      );
    } catch (e) {
      // Senha errada e arquivo adulterado dão o mesmo erro, de propósito.
      throw new Error("Eu não consegui abrir o cofre. A senha mestra não confere ou o arquivo foi alterado.");
    }
    var dados = JSON.parse(new TextDecoder().decode(claro));
    if (!dados || !Array.isArray(dados.entradas)) throw new Error("Conteúdo do cofre fora do formato esperado.");
    return { dados: dados, chave: chave, salt: p.salt, iteracoes: p.iteracoes };
  }

  function validarEntrada(e) {
    var erros = []; e = e || {};
    if (!texto(e.servico)) erros.push("Informe o serviço.");
    if (!texto(e.senha)) erros.push("Informe a senha deste serviço, ou gere uma.");
    if (texto(e.endereco) && !/^https?:\/\/\S+$/i.test(texto(e.endereco))) erros.push("O endereço precisa começar com http:// ou https://, ou ficar em branco.");
    return erros;
  }
  function normalizarEntrada(e) {
    e = e || {};
    return {
      id: texto(e.id), servico: texto(e.servico), endereco: texto(e.endereco),
      usuario: texto(e.usuario), senha: String(e.senha == null ? "" : e.senha),
      nota: texto(e.nota), atualizadoEm: texto(e.atualizadoEm)
    };
  }

  function gerarSenha(comprimento) {
    var n = Math.min(64, Math.max(12, Number(comprimento) || 20));
    var alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*+-=?";
    var limite = Math.floor(256 / alfabeto.length) * alfabeto.length; // amostragem sem viés
    var saida = "";
    while (saida.length < n) {
      var b = cripto().getRandomValues(new Uint8Array(32));
      for (var i = 0; i < b.length && saida.length < n; i++) {
        if (b[i] < limite) saida += alfabeto[b[i] % alfabeto.length];
      }
    }
    return saida;
  }

  return {
    FORMATO: FORMATO, ITERACOES: ITERACOES, escapeHtml: escapeHtml,
    validarSenhaMestra: validarSenhaMestra, conferirEnvelope: conferirEnvelope,
    criarCofre: criarCofre, abrirCofre: abrirCofre, cifrar: cifrar,
    validarEntrada: validarEntrada, normalizarEntrada: normalizarEntrada, gerarSenha: gerarSenha
  };
});
