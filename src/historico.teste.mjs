// node src/historico.teste.mjs
import assert from "node:assert/strict";
import { montarHistorico, ligado } from "./historico.js";
const T = 1.8e9, ms = (s) => (T + s) * 1000, L = "light.a", APP = { context_user_id: "app" };
const toque = (s, entity_id, nome, ligou = null) => ({ entity_id, nome, ligou, em: new Date(ms(s)).toISOString() });
// h(id, "off", [[seg, estado, origem?]...], toques) -> resultado do aparelho
const h = (id, ini, mud, acionamentos = [], mais = {}) => montarHistorico({ ids: [id], de: ms(0), uidApp: "app", acionamentos,
  historico: { [id]: [{ s: ini, lu: T }, ...mud.map(([s, st]) => ({ s: st, lu: T + s }))] },
  eventos: mud.filter((m) => m[2]).map(([s, state, x]) => ({ when: T + s + 0.01, entity_id: id, state, ...x })), ...mais })[id];
const N = /não identificada/;

let r = h(L, "off", [[100, "on", APP], [500, "off"]], [toque(99, L, "Ana", true)]);
assert.equal(r.ligou.quem, "Ana"); assert.match(r.desligou.quem, N); assert.equal(r.desligou.t, ms(500));
assert.equal(h(L, "off", [[100, "on"], [500, "off"], [900, "on"]], [toque(100, L, "Ana", true), toque(899, L, "Bia", true)]).ligou.quem, "Bia"); // só a última
assert.equal(h(L, "off", [[100, "on"]], [toque(102, L, "Ana", true)]).ligou.quem, "Ana"); // o registro chegou depois
assert.match(h(L, "off", [[200, "on"]], [toque(100, L, "Ana", true)]).ligou.quem, N); // toque antigo não conta
// caso real da luz do closet: desligou pelo app e ela religou sozinha 4 s depois
r = h(L, "on", [[100, "off", { ...APP, context_service: "turn_off" }], [104, "on", { ...APP, context_service: "turn_off" }]], [toque(99, L, "Leo", false)]);
assert.equal(r.desligou.quem, "Leo"); assert.match(r.ligou.quem, N);
// mudou junto (grupo/paralelo): nome só se uma única pessoa tocou
assert.equal(h("switch.p", "off", [[100, "on", APP]], [toque(99, L, "Ana", true)]).ligou.quem, "Ana");
assert.match(h("switch.p", "off", [[100, "on", APP]], [toque(99, L, "Ana", true), toque(98, "light.b", "Bia", true)]).ligou.quem, /sem nome/);
assert.match(h("switch.p", "off", [[100, "on"]], [toque(99, L, "Ana", true)]).ligou.quem, N);
// automação e Alexa ganham do nome
assert.equal(h(L, "off", [[100, "on", { context_domain: "automation", context_name: "Anoitecer" }]], [toque(99, L, "Ana", true)]).ligou.quem, "Automação: Anoitecer");
assert.equal(h(L, "off", [[100, "on", { context_user_id: "z", context_domain: "alexa", context_name: "Amazon Alexa" }]]).ligou.quem, "Alexa");
// reinício diário: unavailable -> off -> on (como estava) não é "ligou"; se mudou de verdade, não acusa ninguém
assert.equal(h(L, "on", [[100, "unavailable"], [120, "off"], [240, "on"]]), undefined);
r = h(L, "off", [[100, "unavailable"], [120, "off"], [240, "on"]]); assert.match(r.ligou.quem, /sem sinal/); assert.equal(r.desligou, null);
assert.equal(h(L, "off", [[100, "unavailable"], [130, "off"], [150, "on", APP]], [toque(149, L, "Ana", true)]).ligou.quem, "Ana"); // tocaram logo depois do reinício
r = h(L, "on", [[100, "unavailable"], [120, "off"], [240, "on"], [9000, "off"]]); assert.equal(r.ligou, null); assert.equal(r.desligou.t, ms(9000));
assert.equal(h(L, "unavailable", [[20, "on"]]), undefined);
// som: pausar/tocar não é ligar; TV demora a avisar
const S = "media_player.s";
assert.equal(h(S, "playing", [[100, "paused"], [110, "playing"]]), undefined);
assert.equal(h(S, "off", [[170, "on"]], [toque(100, S, "Ana")]).ligou.quem, "Ana");
assert.equal(h("climate.x", "off", [[160, "cool"]], [toque(100, "climate.x", "Leo", true)]).ligou.quem, "Leo"); // ar avisa tarde e sem origem
// persiana: vale o começo do movimento
r = h("cover.c", "closed", [[100, "opening"], [130, "open"]], [toque(99, "cover.c", "Ana", true)]);
assert.equal(r.ligou.t, ms(100)); assert.equal(r.ligou.quem, "Ana");
// tecla que o HA não grava: toques do app + hora da última mudança (menos a do reinício)
const K = "switch.k", sem = (state, mudou, acionamentos) => montarHistorico({ ids: [K], de: ms(0), historico: {}, acionamentos, ents: { [K]: { state, mudou }, "light.parada": { state: "off", mudou: ms(1000) } } })[K];
r = sem("on", ms(5000), [toque(4999, K, "Ana", true), toque(3000, K, "Bia", false)]); assert.equal(r.ligou.quem, "Ana"); assert.equal(r.desligou.quem, "Bia");
r = sem("off", ms(8000), [toque(4999, K, "Ana", true)]); assert.equal(r.ligou.quem, "Ana"); assert.match(r.desligou.quem, N);
assert.equal(sem("on", ms(1100), []), undefined); // hora do reinício, não de uma mudança
assert.equal(ligado("lock.p", "unlocked"), true); assert.equal(ligado("climate.a", "cool"), true); assert.equal(ligado("lock.p", "jammed"), null);
console.log("historico: ok");
