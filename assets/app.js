(function () {
  "use strict";
  var C = window.CofreCore, CHAVE = "luduran.caderno-senhas.cofre.v1";
  var sessao = null; // {chave, salt, iteracoes, dados} somente na memória, enquanto aberto
  var temporizador = null, revelados = {};

  function $(s) { return document.querySelector(s); }
  function cofreSalvo() {
    try { return JSON.parse(localStorage.getItem(CHAVE) || "null"); } catch (e) { return null; }
  }
  function id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }

  function mostrarTelas() {
    var existe = !!cofreSalvo();
    $("#tela-criar").hidden = existe || !!sessao;
    $("#tela-abrir").hidden = !existe || !!sessao;
    $("#tela-cofre").hidden = !sessao;
    // A tela de arquivo fica sempre visível: é por ela que um aparelho novo importa a cópia cifrada.
  }

  function travar(motivo) {
    sessao = null; revelados = {};
    clearTimeout(temporizador);
    $("#lista").innerHTML = "";
    $("#form-entrada").reset();
    $("#form-abrir").reset();
    $("#form-criar").reset();
    mostrarTelas();
    $("#aviso-sessao").textContent = motivo || "";
  }
  function armarTravaAutomatica() {
    clearTimeout(temporizador);
    temporizador = setTimeout(function () { travar("Eu travei o cofre depois de 5 minutos sem uso."); }, 5 * 60 * 1000);
  }
  ["click", "keydown", "input"].forEach(function (ev) {
    document.addEventListener(ev, function () { if (sessao) armarTravaAutomatica(); }, true);
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && sessao) travar("Eu travei o cofre porque a aba saiu da tela.");
  });

  async function gravar() {
    var cofre = await C.cifrar(sessao.chave, sessao.salt, sessao.iteracoes, sessao.dados);
    localStorage.setItem(CHAVE, JSON.stringify(cofre));
  }

  function render() {
    if (!sessao) return;
    var busca = $("#busca").value.trim().toLowerCase();
    var lista = sessao.dados.entradas.slice().sort(function (a, b) { return a.servico.localeCompare(b.servico, "pt-BR"); })
      .filter(function (e) { return !busca || (e.servico + " " + e.usuario + " " + e.endereco).toLowerCase().indexOf(busca) >= 0; });
    $("#resumo").textContent = sessao.dados.entradas.length + (sessao.dados.entradas.length === 1 ? " senha guardada neste cofre." : " senhas guardadas neste cofre.");
    $("#lista").innerHTML = lista.length ? lista.map(function (e) {
      var visivel = !!revelados[e.id];
      return '<article class="cartao"><h3>' + C.escapeHtml(e.servico) + "</h3>" +
        (e.endereco ? '<p><a href="' + C.escapeHtml(e.endereco) + '" target="_blank" rel="noopener noreferrer">' + C.escapeHtml(e.endereco) + "</a></p>" : "") +
        (e.usuario ? "<p><strong>Usuário:</strong> " + C.escapeHtml(e.usuario) + "</p>" : "") +
        '<p><strong>Senha:</strong> <span class="senha">' + (visivel ? C.escapeHtml(e.senha) : "••••••••••••") + "</span></p>" +
        (e.nota ? "<p><strong>Nota:</strong> " + C.escapeHtml(e.nota) + "</p>" : "") +
        '<div class="acoes"><button type="button" data-revelar="' + C.escapeHtml(e.id) + '">' + (visivel ? "Esconder" : "Mostrar por 15 segundos") + "</button>" +
        '<button type="button" class="secundario" data-copiar="' + C.escapeHtml(e.id) + '">Copiar senha</button>' +
        '<button type="button" class="secundario" data-editar="' + C.escapeHtml(e.id) + '">Editar</button>' +
        '<button type="button" class="secundario" data-apagar="' + C.escapeHtml(e.id) + '">Apagar</button></div></article>';
    }).join("") : "<p>Nenhuma senha guardada ainda.</p>";
  }

  $("#form-criar").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var f = ev.target, senha = f.elements["mestra"].value, confere = f.elements["confere"].value;
    var erros = C.validarSenhaMestra(senha);
    if (senha !== confere) erros.push("As duas senhas mestras não conferem.");
    if (!f.elements["ciente"].checked) erros.push("Marque que você entendeu que não existe recuperação de senha.");
    if (erros.length) { $("#erro-criar").textContent = erros.join("\n"); return; }
    try {
      var novo = await C.criarCofre(senha, { entradas: [] });
      localStorage.setItem(CHAVE, JSON.stringify(novo.cofre));
      sessao = { chave: novo.chave, salt: novo.salt, iteracoes: novo.iteracoes, dados: { entradas: [] } };
      f.reset(); $("#erro-criar").textContent = ""; $("#aviso-sessao").textContent = "";
      mostrarTelas(); render(); armarTravaAutomatica();
    } catch (e) { $("#erro-criar").textContent = e.message; }
  });

  $("#form-abrir").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var f = ev.target;
    try {
      var aberto = await C.abrirCofre(f.elements["mestra"].value, cofreSalvo());
      sessao = aberto;
      f.reset(); $("#erro-abrir").textContent = ""; $("#aviso-sessao").textContent = "";
      mostrarTelas(); render(); armarTravaAutomatica();
    } catch (e) { $("#erro-abrir").textContent = e.message; }
  });

  $("#form-entrada").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    if (!sessao) return;
    var f = ev.target;
    var dados = { id: f.elements["id"].value || id(), atualizadoEm: new Date().toISOString().slice(0, 10) };
    ["servico", "endereco", "usuario", "senha", "nota"].forEach(function (c) { dados[c] = f.elements[c].value; });
    var erros = C.validarEntrada(dados);
    if (erros.length) { $("#erro-entrada").textContent = erros.join("\n"); return; }
    var e2 = C.normalizarEntrada(dados);
    var i = sessao.dados.entradas.findIndex(function (x) { return x.id === e2.id; });
    if (i >= 0) sessao.dados.entradas[i] = e2; else sessao.dados.entradas.push(e2);
    await gravar();
    f.reset(); f.elements["id"].value = ""; $("#erro-entrada").textContent = "";
    render();
  });

  $("#gerar").addEventListener("click", function () {
    var f = $("#form-entrada");
    f.elements["senha"].value = C.gerarSenha(20);
    $("#erro-entrada").textContent = "Eu gerei uma senha de 20 caracteres no campo. Ela só entra no cofre quando você salvar.";
  });
  $("#busca").addEventListener("input", render);
  $("#travar").addEventListener("click", function () { travar("Cofre travado."); });

  $("#lista").addEventListener("click", async function (ev) {
    if (!sessao) return;
    var t = ev.target;
    var revelar = t.getAttribute("data-revelar"), copiar = t.getAttribute("data-copiar");
    var editar = t.getAttribute("data-editar"), apagar = t.getAttribute("data-apagar");
    function achar(x) { return sessao.dados.entradas.find(function (e) { return e.id === x; }); }
    if (revelar) {
      revelados[revelar] = !revelados[revelar]; render();
      if (revelados[revelar]) setTimeout(function () { delete revelados[revelar]; render(); }, 15000);
    }
    if (copiar && achar(copiar)) {
      try {
        await navigator.clipboard.writeText(achar(copiar).senha);
        $("#aviso-sessao").textContent = "Senha copiada. A área de transferência do aparelho fica com ela até você copiar outra coisa.";
      } catch (e) { $("#aviso-sessao").textContent = "Este navegador não deixou copiar. Mostre a senha e copie à mão."; }
    }
    if (editar && achar(editar)) {
      var x = achar(editar), f = $("#form-entrada");
      f.elements["id"].value = x.id;
      ["servico", "endereco", "usuario", "senha", "nota"].forEach(function (c) { f.elements[c].value = x[c]; });
      f.scrollIntoView({ behavior: "smooth" });
    }
    if (apagar && confirm("Apagar esta senha do cofre?")) {
      sessao.dados.entradas = sessao.dados.entradas.filter(function (e) { return e.id !== apagar; });
      await gravar(); render();
    }
  });

  $("#exportar").addEventListener("click", function () {
    var cofre = cofreSalvo();
    if (!cofre) return;
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(cofre, null, 2)], { type: "application/json" }));
    a.download = "cofre-luduran-cifrado.json"; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  $("#importar").addEventListener("change", async function (ev) {
    var arquivo = ev.target.files[0];
    if (!arquivo) return;
    try {
      var cofre = JSON.parse(await arquivo.text());
      C.conferirEnvelope(cofre); // recusa arquivo fora do formato antes de trocar qualquer coisa
      if (cofreSalvo() && !confirm("Já existe um cofre neste aparelho. Importar substitui o cofre atual pelo do arquivo. Você tem a cópia cifrada do atual?")) return;
      localStorage.setItem(CHAVE, JSON.stringify(cofre));
      travar("Cofre cifrado importado. Abra com a senha mestra dele.");
    } catch (e) { $("#aviso-sessao").textContent = "Eu não importei: " + e.message; }
    ev.target.value = "";
  });

  $("#apagar-cofre").addEventListener("click", function () {
    if (confirm("Apagar o cofre cifrado deste aparelho? Sem a cópia do arquivo, as senhas somem para sempre.") &&
        confirm("Confirme de novo: apagar o cofre deste aparelho?")) {
      localStorage.removeItem(CHAVE);
      travar("Cofre apagado deste aparelho.");
    }
  });

  mostrarTelas();
})();
