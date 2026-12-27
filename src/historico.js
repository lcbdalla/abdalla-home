// "Quem ligou e desligou": junta o histórico do Home Assistant (24 h) com os toques dados no app
// (tabela acionamentos) e devolve, por aparelho, a última vez que ligou e a última que desligou, com
// quem foi. O HA sabe QUANDO mudou; só o app sabe O NOME de quem tocou. Na dúvida, não acusa ninguém.
const SEM_SINAL = ["unavailable", "unknown"];
const ALVO = /^(light|switch|fan|input_boolean|climate|media_player|cover|lock)\./;
export const temHistorico = (id) => ALVO.test(id);
export const rotulosHist = (id) => (id.startsWith("cover.") ? ["Abriu", "Fechou"] : id.startsWith("lock.") ? ["Destrancou", "Trancou"] : ["Ligou", "Desligou"]);

// Estado -> true (ligado/aberto), false (desligado/fechado) ou null (não diz nada).
export function ligado(id, state) {
  if (state == null || SEM_SINAL.includes(state)) return null;
  if (id.startsWith("cover.")) return ["open", "opening"].includes(state) ? true : ["closed", "closing"].includes(state) ? false : null;
  if (id.startsWith("lock.")) return ["unlocked", "unlocking", "open"].includes(state) ? true : ["locked", "locking"].includes(state) ? false : null;
  return !["off", "standby"].includes(state);
}

const SEM_ORIGEM = "Origem não identificada";
const ACOMODA = 5 * 60000; // depois de cair o sinal (ou do reinício diário da casa, 4h) os estados piscam por uns minutos

// Toques no app que podem ter causado a mudança: do pouco antes (o registro chega pela internet) até
// 25 s depois (90 s para TV, som, ar e cortina, que demoram a avisar), e no mesmo sentido (quem desligou não ligou).
function toquesPerto(toques, id, t, on) {
  const depois = /^(media_player|climate|cover)\./.test(id) ? 90000 : 25000;
  return toques.filter((c) => (c.ligou == null || c.ligou === on) && t - c.t >= -10000 && t - c.t <= depois).sort((a, b) => Math.abs(t - a.t) - Math.abs(t - b.t));
}
function quemFoi(ev, id, t, on, toques, uidApp) {
  const dom = ev?.context_domain, nome = ev?.context_name || "";
  if (dom === "automation") return `Automação${nome ? `: ${nome}` : ""}`;
  if (dom === "script") return `Rotina da casa${nome ? `: ${nome}` : ""}`;
  if (dom === "alexa" || /alexa/i.test(nome)) return "Alexa";
  const perto = toquesPerto(toques, id, t, on), deste = perto.find((c) => c.id === id);
  if (deste) return deste.nome;
  // O HA repete a origem do último comando por uns segundos: "turn_off" não explica ter LIGADO.
  if (!ev?.context_user_id || ev.context_service === (on ? "turn_off" : "turn_on")) return SEM_ORIGEM;
  if (ev.context_user_id !== uidApp) return "Alexa ou outro acesso à casa"; // outro login do HA
  // Mudou junto com outro (grupo, tecla paralela): vale o nome, se só uma pessoa tocou nessa hora.
  const nomes = [...new Set(perto.map((c) => c.nome))];
  return nomes.length === 1 ? nomes[0] : "App ou outro painel (sem nome)";
}

// historico: history_during_period { id: [{ s, lu, lc? }] }, a 1ª linha é o estado no começo das 24 h.
// eventos: logbook/get_events (só para a origem). acionamentos: linhas da tabela.
// ents: estados de agora { id: { state, mudou } }, para os aparelhos que o HA não grava.
export function montarHistorico({ ids, historico, eventos = [], acionamentos = [], ents = {}, uidApp = null, de }) {
  const toques = acionamentos.map((a) => ({ id: a.entity_id, nome: a.nome, ligou: a.ligou, t: Date.parse(a.em) }));
  const evPor = {}; eventos.forEach((e) => { if (e.entity_id) (evPor[e.entity_id] ||= []).push(e); });
  // Ao reiniciar, o HA zera a hora da última mudança de todos: a mais antiga é a hora do reinício.
  const reinicio = Math.min(...Object.values(ents).map((e) => e?.mudou || Infinity));
  const out = {};
  for (const id of ids) {
    const r = { ligou: null, desligou: null };
    const marca = (on, t, quem) => { r[on ? "ligou" : "desligou"] = { t, quem }; };
    const linhas = historico[id];
    if (linhas?.length) {
      let atual = ligado(id, linhas[0].s), ate = 0, solto = null; // ate: fim da acomodação; solto: último estado visto nela
      if (SEM_SINAL.includes(linhas[0].s)) ate = de + ACOMODA;
      const assentar = () => { if (solto && solto.on !== atual) { if (atual != null) marca(solto.on, solto.t, "Não dá para saber (estava sem sinal)"); atual = solto.on; } solto = null; };
      for (const l of linhas.slice(1)) {
        const t = (l.lc ?? l.lu) * 1000, on = ligado(id, l.s);
        if (SEM_SINAL.includes(l.s)) { ate = t + ACOMODA; continue; }
        if (on == null) continue;
        const ev = evPor[id]?.find((e) => e.state === l.s && Math.abs(e.when * 1000 - t) < 1500);
        const quem = quemFoi(ev, id, t, on, toques, uidApp);
        if (solto && t > ate) assentar();
        if (t <= ate && quem === SEM_ORIGEM) { solto = { on, t }; continue; }
        solto = null;
        if (on === atual) continue; // pausou/tocou: não ligou nem desligou
        atual = on; marca(on, t, quem);
      }
      assentar();
    } else {
      // O HA não grava este (muitas teclas): valem os toques no app e a hora da última mudança.
      toques.filter((c) => c.id === id && c.ligou != null).sort((a, b) => a.t - b.t).forEach((c) => marca(c.ligou, c.t, c.nome));
      const e = ents[id], on = ligado(id, e?.state), t = e?.mudou || 0;
      if (on != null && t >= de && t > reinicio + ACOMODA && !toquesPerto(toques, id, t, on).some((c) => c.id === id)) marca(on, t, SEM_ORIGEM);
    }
    if (r.ligou || r.desligou) out[id] = r;
  }
  return out;
}
