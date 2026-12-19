// Dados INVENTADOS para os testes. Nenhum número aqui é da vida real.
// O repositório é público: nunca cole valores reais neste arquivo.

const lancamentoDoMes = (i, extra = {}) => ({
  santander: 900 + i * 40, casa: 100, pix: 300, juros: 5,
  interCartao: 300 + i * 10, interConta: 200,
  bbCartao: 100, bbConta: 5,
  salario: 2000, bolsa: 900, outras: 100,
  saldoSantander: -50, previsto: false,
  ...extra,
});

const mesesDe2026 = {};
for (let m = 3; m <= 11; m++) {
  mesesDe2026[`meses/2026-${String(m).padStart(2, "0")}`] = lancamentoDoMes(m);
}

const docs = {
  ...mesesDe2026,
  // Dezembro incompleto: faltam informações.
  "meses/2026-12": lancamentoDoMes(12, { previsto: true, faltam: ["contas da casa", "fatura do BB"] }),
  "meses/2027-01": { aberto: true, previsto: true, santander: 800 },
  "config/renda": { salario: 2000, bolsa: 900 },
  "config/metas": {
    tetoSantander: 1200, tetoInter: 400, reservaMeta: 4000, reservaPrazo: "2027-10",
    grupos: { Necessidades: 1500, Desejos: 900, Futuro: 600 }, caju: {}, aportes: [],
  },
  "config/compromissos": {
    fixos: [{ bolso: "Salário", item: "Streaming", meio: "Santander", dia: 8, valor: 50 }],
    parcelas: [{ item: "Compra", meio: "Inter", de: "2026-07", ate: "2027-06", valor: 75 }],
  },
};

const comAportes = (aportes) => ({
  ...docs,
  "config/metas": { ...docs["config/metas"], aportes },
});

// Arquivo de backup no formato que o botão "Baixar backup" gera.
const backupInventado = (quais = ["meses/2026-03", "meses/2026-04", "config/renda"]) => ({
  app: "painel-financeiro",
  versao: 1,
  exportado: "2026-12-11",
  docs: Object.fromEntries(quais.map((k) => [k, docs[k]])),
});

// Os mesmos dados, sem alguns meses (para testar "faltam meses no meio").
const mesesSemMarco = (retirar) => {
  const copia = { ...docs };
  retirar.forEach((k) => delete copia[k]);
  return copia;
};

// Junho sem salário nem bolsa comprovados: o painel completa com a renda base e precisa avisar que é previsão.
const comRendaPrevista = () => {
  const { salario, bolsa, ...semRenda } = docs["meses/2026-06"];
  return { ...docs, "meses/2026-06": semRenda };
};

// Um mês em que saiu muito mais do que entrou (resultado negativo).
const comMesNegativo = () => ({ ...docs, "meses/2026-07": { ...docs["meses/2026-07"], santander: 6000 } });

// Sem renda base cadastrada.
const semRendaBase = () => ({ ...docs, "config/renda": { salario: 0, bolsa: 0 } });

// Dados para o teste de caracterização: inclui lançamentos e uma nota com [CONFIRMAR].
const comLancamentos = () => ({
  ...docs,
  "meses/2026-12": { ...docs["meses/2026-12"], obs: "Nota inventada. [CONFIRMAR] um valor." },
  "lancamentos/a1": { data: "2026-12-03", desc: "Mercado", cat: "Alimentação (necessidade)", meio: "Caju", valor: 120 },
  "lancamentos/a2": { data: "2026-12-04", desc: "Corrida de carro", cat: "Mobilidade", meio: "Cartão Inter", valor: 30 },
  "lancamentos/a3": { data: "2026-12-05", desc: "Camiseta", cat: "Roupa de trabalho", meio: "Cartão Santander", valor: 80 },
  "lancamentos/a4": { data: "2026-12-06", desc: "Aporte", cat: "Reserva/Investimento", meio: "Pix/débito", valor: 100 },
  "config/metas": { ...docs["config/metas"], aceitas: true, aportes: [{ de: "2026-01", valor: 50 }], caju: { "Saúde": 200, "Mobilidade": 100 } },
});

// Reserva por objetivo (inventado): o extrato diz quanto foi guardado e resgatado; os objetivos dividem o total.
const comObjetivos = () => {
  const d = comLancamentos();
  let saldo = 0;
  for (let m = 3; m <= 12; m++) {
    const k = `meses/2026-${String(m).padStart(2, "0")}`;
    const aplicado = m === 3 ? 800 : m === 12 ? 100 : m === 5 ? 200 : 300;
    const resgate = m === 5 ? 200 : m === 12 ? undefined : 0;
    saldo += aplicado - (resgate || 0);
    d[k] = { ...d[k], aplicado, reserva: saldo, ...(resgate === undefined ? {} : { resgate }) };
  }
  d["config/objetivos"] = {
    lista: [
      { id: "seg", nome: "Segurança", icone: "shield-check", seisMeses: true, meta: null, prazo: "", planos: [{ de: "2026-01", valor: 150 }] },
      { id: "curso", nome: "Curso", icone: "car", meta: 1000, prazo: "2027-06", planos: [{ de: "2026-01", valor: 100 }] },
      { id: "passeio", nome: "Passeio", icone: "plane", meta: 5000, prazo: "2027-12", planos: [{ de: "2026-01", valor: 50 }] },
      { id: "sofa", nome: "Sofá", icone: "house", meta: 2000, prazo: "", planos: [] },
    ],
  };
  d["reserva/m1"] = { data: "2026-03-10", objetivo: "seg", valor: 1200 };
  d["reserva/m2"] = { data: "2026-04-10", objetivo: "curso", valor: 700 };
  d["reserva/m3"] = { data: "2026-06-10", objetivo: "passeio", valor: 300 };
  d["reserva/m4"] = { data: "2026-05-10", objetivo: "seg", valor: -200 };
  return d;
};

// Revisão do mês (inventado): novembro fechado, com 2 gastos sem categoria e um combinado de categoria que passou.
const comRevisao = () => {
  const d = comObjetivos();
  d["lancamentos/n1"] = { data: "2026-11-22", desc: "Pix para amiga", cat: "", meio: "Conta Inter", valor: 60 };
  d["lancamentos/n2"] = { data: "2026-11-27", desc: "Farmácia", cat: "", meio: "Conta Santander", valor: 38.9 };
  d["lancamentos/n3"] = { data: "2026-11-10", desc: "Jantar", cat: "Alimentação (desejo)", meio: "Conta Inter", valor: 162 };
  d["lancamentos/n4"] = { data: "2026-11-12", desc: "Cinema", cat: "Cultura e lazer", meio: "Conta Inter", valor: 40 };
  d["config/metas"] = {
    ...d["config/metas"],
    combinados: {
      "categoria:Alimentação (desejo)": [{ de: "2026-03", valor: 100 }],
      "categoria:Cultura e lazer": [{ de: "2026-03", valor: 80 }],
    },
  };
  return d;
};

module.exports = { docs, comAportes, backupInventado, mesesSemMarco, comRendaPrevista, comMesNegativo, semRendaBase, comLancamentos, comObjetivos, comRevisao };
