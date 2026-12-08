/* Regras de valores, parcelas, situações e comprador. Dinheiro sempre em centavos (inteiro).
   Usado no computador (testes), na página dos corretores e no Apps Script. */

function lerDinheiro(texto) {
  var t = String(texto == null ? "" : texto).replace(/R\$/i, "").replace(/\s/g, "");
  if (t === "") return 0;
  if (!/^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(t)) return null;
  var partes = t.replace(/\./g, "").split(",");
  return Number(partes[0]) * 100 + Number(((partes[1] || "") + "00").slice(0, 2));
}

function formatarDinheiro(centavos) {
  var s = String(Math.abs(centavos));
  while (s.length < 3) s = "0" + s;
  var reais = s.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (centavos < 0 ? "-" : "") + "R$ " + reais + "," + s.slice(-2);
}

function gerarParcelas(qtd, valor, primeiroMes) {
  var ano = Number(String(primeiroMes).slice(0, 4)), mes = Number(String(primeiroMes).slice(5, 7)), lista = [];
  for (var i = 0; i < qtd; i++) {
    var m = mes - 1 + i;
    lista.push({ mes: (ano + Math.floor(m / 12)) + "-" + ("0" + (m % 12 + 1)).slice(-2), valor: valor });
  }
  return lista;
}

/* Parcelas com dia certo: repetem o dia da primeira; em mês mais curto, vale o último dia. */
function gerarParcelasDatadas(qtd, valor, primeiraData) {
  var dia = Number(String(primeiraData).slice(8, 10));
  return gerarParcelas(qtd, valor, primeiraData).map(function (x) {
    x.data = x.mes + "-" + ("0" + Math.min(dia, diasDoMes(x.mes))).slice(-2);
    return x;
  });
}

function diasDoMes(mes) { return new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate(); }

function dataDaParcelaOk(x) {
  if (x.data === undefined) return true;
  var dia = Number(String(x.data).slice(8, 10));
  return /^\d{4}-\d{2}-\d{2}$/.test(x.data) && x.data.slice(0, 7) === x.mes && dia >= 1 && dia <= diasDoMes(x.mes);
}

var CAMPOS_SOMA = ["sinal", "financiamento", "avista", "veiculoValor"];

function conferirSoma(p) {
  var total = CAMPOS_SOMA.reduce(function (s, c) { return s + (p[c] || 0); }, 0);
  total += (p.parcelas || []).reduce(function (s, x) { return s + x.valor; }, 0);
  return { total: total, diferenca: p.valor - total };
}

function centavosOk(v) { return typeof v === "number" && Number.isInteger(v) && v >= 0; }
function vazio(v) { return String(v == null ? "" : v).trim() === ""; }

function validarProposta(p) {
  var erros = [];
  var nomes = { obra: "a obra", unidade: "a casa", corretor: "o nome do corretor", fone: "o telefone do corretor", cliente: "o nome do cliente" };
  Object.keys(nomes).forEach(function (c) { if (vazio(p[c])) erros.push("Informe " + nomes[c] + "."); });
  var numeros = CAMPOS_SOMA.concat(["valor", "avaliacao", "comissao"]);
  var parcelasOk = Array.isArray(p.parcelas) && p.parcelas.length <= 120 && p.parcelas.every(function (x) {
    return x && /^\d{4}-(0[1-9]|1[0-2])$/.test(x.mes) && centavosOk(x.valor) && x.valor > 0 && dataDaParcelaOk(x);
  });
  if (!numeros.every(function (c) { return centavosOk(p[c]); }) || !parcelasOk) {
    erros.push("Há um valor ou parcela que não foi entendido.");
    return erros;
  }
  if (p.valor <= 0) erros.push("Informe o valor proposto.");
  else {
    var d = conferirSoma(p).diferenca;
    if (d > 0) erros.push("Faltam " + formatarDinheiro(d) + " para fechar o valor proposto.");
    if (d < 0) erros.push("As condições passam " + formatarDinheiro(-d) + " do valor proposto.");
  }
  if (p.sinal > 0 && !/^\d{4}-\d{2}-\d{2}$/.test(p.sinalData || "")) erros.push("Informe a data do sinal.");
  if (p.veiculoValor > 0 && vazio(p.veiculoDesc)) erros.push("Descreva o veículo.");
  return erros;
}

var CAMINHOS = {
  aceitar: { nova: "aceita", contraproposta: "aceita" },
  contrapor: { nova: "contraproposta", contraproposta: "contraproposta" },
  recusar: { nova: "recusada", contraproposta: "recusada" },
  cancelar: { aceita: "cancelada", pronta: "cancelada", contrato: "cancelada", contraproposta: "cancelada" },
  receberDados: { aceita: "pronta" },
  pedirDados: { pronta: "aceita", contrato: "aceita" },
  gerar: { pronta: "contrato", contrato: "contrato" }
};

function proximaSituacao(atual, acao) {
  var nova = CAMINHOS[acao] && CAMINHOS[acao][atual];
  if (!nova) throw new Error("Não é possível " + acao + " uma proposta que está como " + atual + ".");
  return nova;
}

function cpfValido(cpf) {
  var d = String(cpf || "").replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  return [9, 10].every(function (n) {
    var s = 0;
    for (var i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    return (s * 10) % 11 % 10 === Number(d[n]);
  });
}

function validarComprador(c) {
  var erros = [];
  var nomes = { nome: "o nome", estadoCivil: "o estado civil", rg: "o RG", endereco: "o endereço", email: "o e-mail", fone: "o telefone" };
  Object.keys(nomes).forEach(function (k) { if (vazio(c[k])) erros.push("Informe " + nomes[k] + " do comprador."); });
  if (c.sexo !== "F" && c.sexo !== "M") erros.push("Informe o sexo do comprador.");
  if (!cpfValido(c.cpf)) erros.push("CPF do comprador inválido.");
  return erros;
}

if (typeof module !== "undefined") {
  module.exports = { lerDinheiro: lerDinheiro, formatarDinheiro: formatarDinheiro, gerarParcelas: gerarParcelas, gerarParcelasDatadas: gerarParcelasDatadas, conferirSoma: conferirSoma,
    validarProposta: validarProposta, proximaSituacao: proximaSituacao, cpfValido: cpfValido, validarComprador: validarComprador };
}
