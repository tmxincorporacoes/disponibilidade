/* Formulário de proposta do corretor (página de disponibilidade). Usa valores.js e config.js. */
(function () {
  var navegador = typeof document !== "undefined";
  var V = navegador ? window : require("../regras/valores.js");
  var NUMEROS = ["valor", "sinal", "financiamento", "avaliacao", "avista", "veiculoValor", "comissao"];
  var TEXTOS = ["unidade", "corretor", "fone", "cliente", "sinalData", "veiculoDesc", "obs"];

  function lerFormulario(t) {
    var p = { id: t.id, obraId: t.obraId, obra: t.obra };
    TEXTOS.forEach(function (c) { p[c] = String(t[c] || "").trim(); });
    NUMEROS.forEach(function (c) { p[c] = V.lerDinheiro(t[c]); });
    p.parcelas = (t.parcelas || []).map(function (x) {
      var parcela = { mes: x.mes, valor: V.lerDinheiro(x.texto) };
      if (x.data) parcela.data = x.data;
      return parcela;
    });
    return p;
  }

  if (!navegador) { module.exports = { lerFormulario: lerFormulario }; return; }

  var atual = null; // rascunho: { id, obra, datadas: [{mes, data, texto}], parcelas: [{mes, texto}] }
  var $ = function (id) { return document.getElementById(id); };
  var CAMPOS = NUMEROS.concat(TEXTOS);

  function novoId() {
    var b = new Uint8Array(16);
    window.crypto.getRandomValues(b);
    return Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
  }

  function tela() {
    var t = { id: atual.id, obraId: atual.obra.id, obra: atual.obra.nome, parcelas: atual.datadas.concat(atual.parcelas) };
    CAMPOS.forEach(function (c) { t[c] = $("p-" + c).value; });
    return t;
  }

  function conferir() {
    var p = lerFormulario(tela());
    var erros = V.validarProposta(p);
    var soma = $("p-soma");
    var entendido = NUMEROS.every(function (c) { return p[c] !== null; }) && p.parcelas.every(function (x) { return x.valor !== null; });
    if (entendido && p.valor > 0) {
      var s = V.conferirSoma(p);
      soma.className = "p-soma " + (s.diferenca === 0 ? "ok" : "erro");
      soma.textContent = "Soma das condições: " + V.formatarDinheiro(s.total) + " de " + V.formatarDinheiro(p.valor) +
        (s.diferenca === 0 ? " ✓" : (s.diferenca > 0 ? " — faltam " + V.formatarDinheiro(s.diferenca) : " — sobram " + V.formatarDinheiro(-s.diferenca)));
    } else {
      soma.className = "p-soma";
      soma.textContent = "Preencha os valores para conferir a soma.";
    }
    $("p-erros").textContent = erros.join(" ");
    $("p-enviar").disabled = erros.length > 0;
    return { p: p, erros: erros };
  }

  function desenharParcelas(id, itens) {
    var lista = $(id);
    lista.innerHTML = "";
    itens.forEach(function (x, i) {
      var linha = document.createElement("label");
      linha.className = "p-parcela";
      var nome = document.createElement("span");
      nome.textContent = (i + 1) + "ª — " + (x.data ? x.data.slice(8) + "/" : "") + x.mes.slice(5) + "/" + x.mes.slice(0, 4);
      var campo = document.createElement("input");
      campo.type = "text";
      campo.inputMode = "decimal";
      campo.value = x.texto;
      campo.oninput = function () { x.texto = campo.value; conferir(); };
      linha.appendChild(nome);
      linha.appendChild(campo);
      lista.appendChild(linha);
    });
  }

  function quantas(id) { return Math.max(0, Math.min(120, parseInt($(id).value, 10) || 0)); }

  function gerarDatadas() {
    var qtd = quantas("p-dqtd"), primeira = $("p-ddata").value, texto = $("p-dcada").value;
    atual.datadas = qtd && /^\d{4}-\d{2}-\d{2}$/.test(primeira) ? V.gerarParcelasDatadas(qtd, 0, primeira).map(function (x) { return { mes: x.mes, data: x.data, texto: texto }; }) : [];
    desenharParcelas("p-dlista", atual.datadas);
    conferir();
  }

  function gerar() {
    var qtd = quantas("p-qtd"), mes = $("p-mes").value, texto = $("p-cada").value;
    atual.parcelas = qtd && /^\d{4}-\d{2}$/.test(mes) ? V.gerarParcelas(qtd, 0, mes).map(function (x) { return { mes: x.mes, texto: texto }; }) : [];
    desenharParcelas("p-lista", atual.parcelas);
    conferir();
  }

  function abrir(obra) {
    if (!obra) return;
    if (!atual || atual.obra.id !== obra.id) {
      atual = { id: novoId(), obra: obra, datadas: [], parcelas: [] };
      CAMPOS.concat(["dqtd", "dcada", "ddata", "qtd", "cada", "mes", "site"]).forEach(function (c) { $("p-" + c).value = ""; });
      $("p-corretor").value = localStorage.getItem("tmxCorretor") || "";
      $("p-fone").value = localStorage.getItem("tmxFone") || "";
      desenharParcelas("p-dlista", atual.datadas);
      desenharParcelas("p-lista", atual.parcelas);
    }
    atual.obra = obra;
    $("p-empr").value = obra.nome;
    var sel = $("p-unidade"), antes = sel.value;
    sel.innerHTML = '<option value="">Selecione a casa...</option>';
    (obra.unidades || []).filter(function (u) { return u.s === "disp"; }).forEach(function (u) {
      var o = document.createElement("option");
      var preco = Number(u.v || obra.valor || 0);
      o.value = u.n;
      o.textContent = u.n + (preco ? " — R$ " + preco.toLocaleString("pt-BR") : "");
      o.dataset.preco = preco;
      sel.appendChild(o);
    });
    sel.value = antes;
    $("p-form").style.display = "";
    $("p-enviado").style.display = "none";
    $("p-rodape").style.display = "";
    $("modal-proposta").classList.add("open");
    document.body.style.overflow = "hidden";
    conferir();
  }

  function fechar() {
    $("modal-proposta").classList.remove("open");
    document.body.style.overflow = "";
  }

  function casaEscolhida() {
    var o = $("p-unidade").selectedOptions[0];
    if (o && Number(o.dataset.preco) && !$("p-valor").value) $("p-valor").value = Number(o.dataset.preco).toLocaleString("pt-BR");
    conferir();
  }

  function enviar() {
    var r = conferir();
    if (r.erros.length) return;
    var botao = $("p-enviar");
    if (!window.TMX_ENVIO_URL) { $("p-erros").textContent = "O envio ainda não está configurado."; return; }
    botao.disabled = true;
    botao.textContent = "Enviando...";
    fetch(window.TMX_ENVIO_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ tipo: "proposta", site: $("p-site").value, proposta: r.p }) })
      .then(function (x) { return x.json(); })
      .then(function (x) {
        if (!x.ok) throw { doServidor: x.erro || "Não foi possível enviar." };
        localStorage.setItem("tmxCorretor", r.p.corretor);
        localStorage.setItem("tmxFone", r.p.fone);
        enviado(r.p);
      })
      .catch(function (e) {
        botao.disabled = false;
        $("p-erros").textContent = (e && e.doServidor || "Sem conexão ou serviço fora do ar.") + " Seus dados continuam aqui; tente de novo.";
      })
      .then(function () { botao.textContent = "Enviar proposta"; });
  }

  function enviado(p) {
    var texto = "Enviei uma proposta pelo sistema: " + p.obra + ", " + p.unidade + ", cliente " + p.cliente + ", " + V.formatarDinheiro(p.valor) + ". Corretor: " + p.corretor + ".";
    $("p-w1").href = "https:" + "//wa.me/31987848187?text=" + encodeURIComponent(texto);
    $("p-w2").href = "https:" + "//wa.me/31999254275?text=" + encodeURIComponent(texto);
    $("p-form").style.display = "none";
    $("p-rodape").style.display = "none";
    $("p-enviado").style.display = "";
    atual = null;
  }

  document.addEventListener("DOMContentLoaded", function () {
    $("modal-proposta").addEventListener("input", function (e) {
      if (!atual) return;
      if (e.target.id === "p-dqtd" || e.target.id === "p-dcada" || e.target.id === "p-ddata") gerarDatadas();
      else if (e.target.id === "p-qtd" || e.target.id === "p-cada" || e.target.id === "p-mes") gerar();
      else if (e.target.id !== "p-unidade" && !e.target.closest("#p-lista, #p-dlista")) conferir();
    });
    $("p-unidade").addEventListener("change", casaEscolhida);
    $("p-enviar").addEventListener("click", enviar);
  });

  window.Proposta = { abrir: abrir, fechar: fechar };
})();
