// node src/semInternet.teste.mjs
import assert from "node:assert/strict";
const m = new Map();
globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
const { podeSemInternet, ligarCopia, lerCopia, atualizarCopia, perfilConfirmado, contaEntrou, limparAparelho } = await import("./semInternet.js");
const DIA = 24 * 3600e3, leo = { id: "u1", papel: "admin", ativo: true, podeControle: true };
const ligar = () => { m.clear(); contaEntrou("u1"); m.set("controleEnts", "{}"); assert.ok(ligarCopia(leo, { ha: { token: "T" }, config: {} })); };

for (const papel of ["colaborador", "crianca", "visitante"]) { assert.ok(!podeSemInternet({ ...leo, papel })); m.clear(); assert.ok(!ligarCopia({ ...leo, papel }, { ha: { token: "T" } })); assert.equal(m.size, 0); }
assert.ok(!podeSemInternet({ ...leo, podeControle: false })); assert.ok(!podeSemInternet({ ...leo, expiraEm: 1 })); assert.ok(!podeSemInternet(null));

m.clear(); atualizarCopia("u1", { ha: { token: "T" } }); assert.equal(m.size, 0); // desligada: nada é guardado
ligar(); assert.equal(lerCopia("u1").ha.token, "T");
atualizarCopia("u1", { ha: { token: "N" } }); assert.equal(lerCopia("u1").ha.token, "N");
ligar(); assert.ok(lerCopia("u1", Date.now() + 29 * DIA)); assert.equal(lerCopia("u1", Date.now() + 31 * DIA), null); assert.ok(!m.has("semInternet")); // venceu: apagou
ligar(); assert.equal(lerCopia("u1", Date.now() - 3 * DIA), null); // relógio voltado para esticar o prazo
ligar(); assert.equal(lerCopia("u2"), null); assert.ok(!m.has("semInternet")); // outra conta
ligar(); contaEntrou("u2"); assert.deepEqual([...m.keys()], ["contaAparelho"]);
ligar(); contaEntrou("u1"); assert.ok(lerCopia("u1"));
ligar(); perfilConfirmado("u1", leo); assert.ok(lerCopia("u1"));
ligar(); perfilConfirmado("u1", { ...leo, podeControle: false }); assert.ok(!m.has("semInternet")); // perdeu a permissão
for (const p of [null, { ...leo, ativo: false }]) { ligar(); perfilConfirmado("u1", p); assert.equal(m.size, 0); } // bloqueado
ligar(); limparAparelho(); assert.equal(m.size, 0);
m.set("semInternet", "{estragado"); assert.equal(lerCopia("u1"), null);
console.log("semInternet: tudo certo");
