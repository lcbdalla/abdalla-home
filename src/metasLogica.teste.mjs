// Rodar: node src/metasLogica.teste.mjs
import assert from "node:assert";
import { diasDoAno, diasDoMes, minutosPorDia, resumo, situacao } from "../public/metas/logica.js";

assert.equal(diasDoAno().length, 365);
assert.equal(diasDoMes(1).at(-1), "2027-02-28");

const t = (inicio, min, atividade) => ({ inicio: new Date(inicio).toISOString(), fim: new Date(+new Date(inicio) + min * 60000).toISOString(), valor: min * 60, extra: { atividade } });
const min = minutosPorDia([
  t("2027-01-02T07:00:00", 20, "running"), t("2027-01-02T18:00:00", 15, "cycling"), // soma no dia
  t("2027-01-03T07:00:00", 40, "strengthTraining"), t("2027-01-03T09:00:00", 40, "other"), // musculação não conta
  t("2027-01-04T07:00:00", 30, "walking"), t("2027-01-04T07:01:00", 28, "walking"), // o mesmo treino, dois apps
  t("2027-01-05T23:30:00", 30, "running"), // fica no dia em que começou
]);
assert.deepEqual(min, { "2027-01-02": 35, "2027-01-04": 30, "2027-01-05": 30 });

const hoje = "2027-01-05", dias = diasDoMes(0), vazio = new Set();
const calma = { tipo: "evitar" }, banho = { tipo: "fazer" }, cardio = { tipo: "cardio", alvo: 30 };
assert.deepEqual(resumo(calma, dias, hoje, new Set(["2027-01-03"]), null), { ok: 4, nao: 1, total: 5, pct: 80 });
assert.deepEqual(resumo(banho, dias, hoje, new Set(["2027-01-01"]), null), { ok: 1, nao: 3, total: 4, pct: 25 }); // hoje ainda em aberto
assert.equal(situacao(cardio, "2027-01-03", hoje, vazio, min), "nao");
assert.equal(situacao(cardio, "2027-01-03", hoje, vazio, null), "sem"); // relógio não ligado não vira "não fez"
assert.deepEqual(resumo(cardio, dias, hoje, vazio, min), { ok: 3, nao: 2, total: 5, pct: 60 });
assert.equal(resumo(banho, dias, "2026-12-30", vazio, null).pct, null);
console.log("ok");
