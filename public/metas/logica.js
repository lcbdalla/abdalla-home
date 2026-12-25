// Regras das metas (sem tela e sem banco), testadas em src/metasLogica.teste.mjs.
export const ANO = 2027;
const p2 = (n) => String(n).padStart(2, "0");
export const isoLocal = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const diasDoMes = (m) => Array.from({ length: new Date(ANO, m + 1, 0).getDate() }, (_, i) => `${ANO}-${p2(m + 1)}-${p2(i + 1)}`);
export const diasDoAno = () => Array.from({ length: 12 }, (_, m) => diasDoMes(m)).flat();

// Exercícios do relógio que contam como cardio. Musculação ("strengthTraining", "weightlifting" e
// "other", que é como o Samsung grava a musculação) fica de fora.
export const CARDIO = new Set(["running", "runningTreadmill", "walking", "hiking", "cycling", "bikingStationary",
  "swimming", "swimmingPool", "swimmingOpenWater", "elliptical", "rowing", "rowingMachine", "stairClimbing",
  "stairClimbingMachine", "crossTraining", "highIntensityIntervalTraining", "dance", "dancing", "boxing", "martialArts",
  "soccer", "basketball", "volleyball", "handball", "tennis", "tableTennis", "squash", "racquetball", "badminton",
  "pickleball", "paddling", "skating", "waterPolo", "bootCamp"]);

// Treinos do banco -> { dia: minutos }. O mesmo treino gravado por dois apps se sobrepõe: conta só o maior.
export function minutosPorDia(treinos) {
  const blocos = [];
  for (const t of treinos.filter((x) => CARDIO.has(x.extra?.atividade)).sort((a, b) => new Date(a.inicio) - new Date(b.inicio))) {
    const ini = +new Date(t.inicio), fim = t.fim ? +new Date(t.fim) : ini + (t.valor || 0) * 1000;
    const seg = t.valor || (fim - ini) / 1000, u = blocos.at(-1);
    if (u && ini < u.fim) { u.seg = Math.max(u.seg, seg); u.fim = Math.max(u.fim, fim); }
    else blocos.push({ ini, fim, seg });
  }
  const seg = {};
  for (const b of blocos) { const d = isoLocal(new Date(b.ini)); seg[d] = (seg[d] || 0) + b.seg; }
  return Object.fromEntries(Object.entries(seg).map(([d, s]) => [d, Math.floor(s / 60)]));
}

// Como ficou a meta no dia: "ok", "nao", "aberto" (hoje, ainda dá tempo), "futuro" ou "sem" (relógio não ligado).
// marcas = Set dos dias marcados; minutos = { dia: min } ou null se o relógio não está ligado.
export function situacao(meta, dia, hoje, marcas, minutos) {
  if (dia > hoje) return "futuro";
  if (meta.tipo === "evitar") return marcas.has(dia) ? "nao" : "ok"; // só marca quando errou
  if (meta.tipo === "cardio") {
    if (!minutos) return "sem";
    if ((minutos[dia] || 0) >= meta.alvo) return "ok";
  } else if (marcas.has(dia)) return "ok";
  return dia === hoje ? "aberto" : "nao";
}

export function resumo(meta, dias, hoje, marcas, minutos) {
  let ok = 0, nao = 0;
  for (const d of dias) { const s = situacao(meta, d, hoje, marcas, minutos); if (s === "ok") ok++; else if (s === "nao") nao++; }
  return { ok, nao, total: ok + nao, pct: ok + nao ? Math.round((ok / (ok + nao)) * 100) : null };
}
