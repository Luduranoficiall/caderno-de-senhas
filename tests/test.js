"use strict";
// Testes de criptografia de verdade, com a WebCrypto do Node (a mesma API do navegador).
const assert = require("assert");
const C = require("../assets/core.js");
let n = 0;
function ok(nome) { n++; console.log("ok " + n + " : " + nome); }
async function deveFalhar(nome, fn) {
  let falhou = false;
  try { await fn(); } catch (e) { falhou = true; }
  assert.strictEqual(falhou, true, nome + " deveria falhar");
  ok(nome);
}
function adulterar(b64) {
  const b = Buffer.from(b64, "base64");
  b[0] = b[0] ^ 0xff;
  return b.toString("base64");
}

(async function () {
  const mestra = "frase longa que so eu sei 2026";
  const dados = { entradas: [{ id: "1", servico: "E-mail", endereco: "https://exemplo.com", usuario: "eu@exemplo.com", senha: "Segredo!DoServico42", nota: "", atualizadoEm: "2026-12-10" }] };

  assert.strictEqual(C.escapeHtml('<img src=x onerror="a">'), "&lt;img src=x onerror=&quot;a&quot;&gt;"); ok("escape de HTML");
  assert.ok(C.validarSenhaMestra("curta").length); ok("senha mestra curta recusada");
  assert.deepStrictEqual(C.validarSenhaMestra(mestra), []); ok("senha mestra longa aceita");
  assert.strictEqual(C.ITERACOES, 600000); ok("PBKDF2 com 600.000 iterações");

  const a = await C.criarCofre(mestra, dados);
  assert.strictEqual(a.cofre.kdf.nome, "PBKDF2");
  assert.strictEqual(a.cofre.cifra.nome, "AES-GCM");
  assert.strictEqual(Buffer.from(a.cofre.kdf.salt, "base64").length, 32);
  assert.strictEqual(Buffer.from(a.cofre.cifra.iv, "base64").length, 12);
  ok("envelope com salt de 32 bytes e IV de 12 bytes");

  const serializado = JSON.stringify(a.cofre);
  assert.ok(!serializado.includes("Segredo!DoServico42"));
  assert.ok(!serializado.includes(mestra));
  assert.ok(!serializado.includes("eu@exemplo.com"));
  ok("nada em texto puro no cofre salvo, nem a senha mestra");

  const aberto = await C.abrirCofre(mestra, JSON.parse(serializado));
  assert.deepStrictEqual(aberto.dados, dados); ok("cifrar e decifrar devolve os dados exatos");

  await deveFalhar("senha mestra errada falha", () => C.abrirCofre("frase longa que so eu sei 2027", a.cofre));
  await deveFalhar("senha vazia falha", () => C.abrirCofre("", a.cofre));

  const mexido = JSON.parse(serializado);
  mexido.cifra.dados = adulterar(mexido.cifra.dados);
  await deveFalhar("conteúdo adulterado falha na autenticação do AES-GCM", () => C.abrirCofre(mestra, mexido));

  const ivMexido = JSON.parse(serializado);
  ivMexido.cifra.iv = adulterar(ivMexido.cifra.iv);
  await deveFalhar("IV adulterado falha", () => C.abrirCofre(mestra, ivMexido));

  const iterMexido = JSON.parse(serializado);
  iterMexido.kdf.iteracoes = 600001;
  await deveFalhar("iterações adulteradas falham", () => C.abrirCofre(mestra, iterMexido));

  const fraco = JSON.parse(serializado);
  fraco.kdf.iteracoes = 1000;
  await deveFalhar("cofre com iterações fracas é recusado", () => C.abrirCofre(mestra, fraco));

  await deveFalhar("arquivo de outro formato é recusado", () => C.abrirCofre(mestra, { formato: "outro" }));
  await deveFalhar("arquivo vazio é recusado", () => C.abrirCofre(mestra, null));

  const b = await C.criarCofre(mestra, dados);
  assert.notStrictEqual(a.cofre.kdf.salt, b.cofre.kdf.salt);
  assert.notStrictEqual(a.cofre.cifra.dados, b.cofre.cifra.dados);
  ok("dois cofres com a mesma senha têm salt e cifra diferentes");

  const regravado = await C.cifrar(aberto.chave, aberto.salt, aberto.iteracoes, aberto.dados);
  assert.notStrictEqual(regravado.cifra.iv, a.cofre.cifra.iv);
  assert.strictEqual(regravado.kdf.salt, a.cofre.kdf.salt);
  assert.deepStrictEqual((await C.abrirCofre(mestra, regravado)).dados, dados);
  ok("cada gravação usa IV novo e continua abrindo");

  assert.strictEqual(aberto.chave.extractable, false); ok("chave derivada não é extraível");

  const gerada = C.gerarSenha(20);
  assert.strictEqual(gerada.length, 20);
  assert.ok(/^[A-Za-z0-9!@#$%&*+\-=?]+$/.test(gerada));
  assert.notStrictEqual(C.gerarSenha(20), C.gerarSenha(20));
  assert.strictEqual(C.gerarSenha(4).length, 12);
  ok("gerador de senha forte com aleatoriedade do sistema");

  assert.deepStrictEqual(C.validarEntrada({ servico: "E-mail", senha: "x", endereco: "https://exemplo.com" }), []);
  assert.ok(C.validarEntrada({ servico: "", senha: "" }).length >= 2);
  assert.ok(C.validarEntrada({ servico: "X", senha: "y", endereco: "javascript:alert(1)" }).length);
  ok("validação de entrada recusa endereço perigoso");

  const norm = C.normalizarEntrada({ servico: "  E-mail  ", senha: "  com espaços de verdade  " });
  assert.strictEqual(norm.servico, "E-mail");
  assert.strictEqual(norm.senha, "  com espaços de verdade  ");
  ok("senha do serviço nunca é aparada nem alterada");

  console.log(n + "/" + n + " testes passaram.");
})().catch(function (e) { console.error(e); process.exit(1); });
