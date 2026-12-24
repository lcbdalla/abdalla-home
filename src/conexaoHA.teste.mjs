// Conferência da conexão local/nuvem, sem rede: node src/conexaoHA.teste.mjs
import assert from "node:assert/strict";
import { listarEnderecos, conectarEmOrdem, localResponde } from "./conexaoHA.js";

const L = "https://local.test", X = "https://externa.test", N = "https://nabu.test";
let casa = {}, log = [], abertas = 0, maxAbertas = 0; // casa: endereço -> "ok" | "mudo" | "recusa" | "tokenRuim" | "travaAuth"
globalThis.WebSocket = class {
  constructor(url) {
    this.host = new URL(url).hostname; this.modo = casa[this.host] || "recusa"; log.push("abre " + this.host);
    assert.ok(url.startsWith("wss://")); this.viva = true; maxAbertas = Math.max(maxAbertas, ++abertas);
    if (this.modo === "recusa") setTimeout(() => this.onerror?.({}), 5);
    else if (this.modo !== "mudo") setTimeout(() => this.diz({ type: "auth_required" }), 5);
  }
  diz(m) { this.onmessage?.({ data: JSON.stringify(m) }); }
  send(t) {
    const m = JSON.parse(t); log.push("token " + this.host); assert.equal(m.access_token, "T");
    if (this.modo !== "travaAuth") setTimeout(() => this.diz({ type: this.modo === "tokenRuim" ? "auth_invalid" : "auth_ok" }), 5);
  }
  close() { if (this.viva) { this.viva = false; abertas--; log.push("fecha " + this.host); } }
};
const zera = (c) => { casa = c; log = []; abertas = maxAbertas = 0; };
const lista = listarEnderecos({ url_local: L + "/", url_externa: X, base_url: N });

// Lista: ordem, só https, sem repetir, e sem as colunas novas = só o de hoje.
assert.deepEqual(lista, [{ base: L, onde: "Local" }, { base: X, onde: "Nuvem" }, { base: N, onde: "Nuvem" }]);
assert.deepEqual(listarEnderecos({ base_url: N + "/" }), [{ base: N, onde: "Nuvem" }]);
assert.deepEqual(listarEnderecos({ url_local: "http://192.168.0.2:8123", url_externa: "lixo", base_url: N }), [{ base: N, onde: "Nuvem" }]);
assert.equal(listarEnderecos({ url_local: null, url_externa: N, base_url: N }).length, 1);
assert.deepEqual(listarEnderecos(null), []);

// No rancho: entra pelo local e nem procura os outros.
zera({ "local.test": "ok", "externa.test": "ok" });
assert.equal((await conectarEmOrdem(lista, "T")).onde, "Local"); assert.deepEqual(log, ["abre local.test", "token local.test"]);

// Fora do rancho: local mudo → desiste em ~1,5 s, fecha e vai para a nuvem. Nunca duas abertas, e o mudo não recebe o token.
zera({ "local.test": "mudo", "externa.test": "ok" }); let t = Date.now();
assert.equal((await conectarEmOrdem(lista, "T")).base, X); t = Date.now() - t;
assert.ok(t >= 1400 && t < 2200, `levou ${t} ms`); assert.equal(maxAbertas, 1);
assert.deepEqual(log, ["abre local.test", "fecha local.test", "abre externa.test", "token externa.test"]);

// Externa fora do ar → Nabu. Tudo fora do ar → erro.
zera({ "nabu.test": "ok" }); assert.equal((await conectarEmOrdem(lista, "T")).base, N);
zera({}); await assert.rejects(conectarEmOrdem(lista, "T")); assert.equal(abertas, 0);

// Token recusado: para na hora (não insiste nos outros endereços).
zera({ "local.test": "tokenRuim", "externa.test": "ok" });
await assert.rejects(conectarEmOrdem(lista, "T"), (e) => e.tokenRecusado === true); assert.ok(!log.includes("abre externa.test"));

// Cancelar no meio fecha a tentativa e não abre outra.
zera({ "local.test": "mudo", "externa.test": "ok" }); const c = new AbortController(); setTimeout(() => c.abort(), 50);
await assert.rejects(conectarEmOrdem(lista, "T", c.signal)); assert.deepEqual(log, ["abre local.test", "fecha local.test"]);

// Conferência do local: não manda o token, fecha no fim; com a rede local negada nem abre; com a pergunta na tela, espera.
let perm = "granted"; const falsa = { query: async ({ name }) => { if (name !== "local-network") throw new TypeError(); return { state: perm }; } };
Object.defineProperty(globalThis, "navigator", { value: { permissions: falsa }, configurable: true });
zera({ "local.test": "ok" }); assert.equal(await localResponde(L), true); assert.deepEqual(log, ["abre local.test", "fecha local.test"]);
perm = "denied"; zera({ "local.test": "ok" }); assert.equal(await localResponde(L), false); assert.deepEqual(log, []);
perm = "prompt"; zera({ "local.test": "mudo" }); const c2 = new AbortController(); setTimeout(() => c2.abort(), 2500); t = Date.now();
assert.equal(await localResponde(L, c2.signal), false); assert.ok(Date.now() - t >= 2400); assert.equal(abertas, 0);
console.log("conexaoHA: tudo certo");
