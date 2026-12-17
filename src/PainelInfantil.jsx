import React, { useEffect, useMemo, useRef, useState } from "react";

/* ---- Modelo INFANTIL do Controle ("Castelo Encantado") ----
   No lugar de níveis e cômodos em caixas: um castelo em que cada cômodo é uma janela. Tocar na janela
   leva ao palco daquele cômodo, com uma personagem e os aparelhos em forma de brinquedo.
   Só desenha e chama as ações que recebe: quem fala com a casa é o ControleApp.
   comodos: [{ id, nome, andar, itens: [{ key, nome, tipo, ligado, disponivel, alternar, abrir, fechar, temp, mudarTemp }] }]
   tipo: luz | ar | cortina | tv | som | chafariz. Personagens originais, desenhadas aqui em SVG. */

const norm = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// O que aparece para as crianças: no 1º Pavimento só o quarto delas e o corredor; Living e Varanda viram
// um lugar só (cada aparelho guarda a "parte" de onde veio); o resto entra como está cadastrado.
export function arrumar(lista) {
  const l = lista.filter((c) => !/^(1|primeiro)/.test(norm(c.andar)) || /\blele\b|\blala\b|corredor/.test(norm(c.nome)));
  const a = l.find((c) => /^living\b/.test(norm(c.nome))), b = l.find((c) => /^varanda\b/.test(norm(c.nome)) && c.andar === a?.andar);
  if (!a || !b) return l;
  const parte = (c) => c.itens.map((x) => ({ ...x, parte: c.nome }));
  return l.flatMap((c) => (c === a ? [{ ...a, id: `${a.id}+${b.id}`, nome: `${a.nome} e ${b.nome}`, itens: [...parte(a), ...parte(b)] }] : c === b ? [] : [c]));
}

const TURMA = {
  rosa: { nome: "Princesa Rosa", corpo: "princesa", pele: "#f6cfae", cabelo: "#6b3a2a", roupa: "#f0609a", roupa2: "#ffb3d1", fundo: "#ffd3e4" },
  violeta: { nome: "Princesa Violeta", corpo: "princesa", pele: "#a86b45", cabelo: "#2c1a1d", roupa: "#8d5bd6", roupa2: "#cdb0f5", fundo: "#e2d2fb", cachos: true },
  mel: { nome: "Bailarina Mel", corpo: "bailarina", pele: "#fbdcc0", cabelo: "#c9792f", roupa: "#ff8f70", roupa2: "#ffd0bf", fundo: "#ffdfd2" },
  jade: { nome: "Bailarina Jade", corpo: "bailarina", pele: "#8a5233", cabelo: "#22151a", roupa: "#1fa58d", roupa2: "#a5e8d8", fundo: "#c8f1e7" },
  pipa: { nome: "Fada Pipa", corpo: "fada", pele: "#f3c6a0", cabelo: "#d8506f", roupa: "#57b657", roupa2: "#bdeaa6", fundo: "#d9f3c8" },
  coral: { nome: "Sereia Coral", corpo: "sereia", pele: "#d99a6c", cabelo: "#7a2e8f", roupa: "#1f9fc4", roupa2: "#8fe0ee", fundo: "#c4ecf6" },
  nuvem: { nome: "Unicórnio Nuvem", corpo: "unicornio", fundo: "#e4dcff" },
  bibi: { nome: "Gatinha Bibi", corpo: "bailarina", gata: true, pele: "#fff3e2", cabelo: "#f2a65a", roupa: "#e0489b", roupa2: "#ffc0df", fundo: "#ffe6c4" },
};
const POR_COMODO = [
  [/piscina|banheiro|lavabo|\bbwc\b|lago|ofuro|chafariz/, "coral"], [/varanda|jardim|extern|campo|quiosque|balizador|santuario/, "pipa"],
  [/brinquedo/, "nuvem"], [/cozinha|despensa|churras|gourmet|servico|adega/, "bibi"],
];
const GIRO = ["rosa", "mel", "violeta", "jade"];
// Cada cômodo tem sempre a mesma personagem: pelo tipo do lugar ou, nos quartos e salas, em rodízio.
function escalar(comodos) {
  let i = 0;
  return Object.fromEntries(comodos.map((c) => { const r = POR_COMODO.find(([re]) => re.test(norm(c.nome))); return [c.id, r ? r[1] : GIRO[i++ % GIRO.length]]; }));
}

/* ---------- Personagens ---------- */
function Rosto({ p, dorme }) {
  const boca = p.gata ? "M94 97 q3 4 6 0 q3 4 6 0" : "M92 97 Q100 106 108 97";
  return (
    <g>
      {dorme ? (
        <g fill="none" stroke="#43242f" strokeWidth="2.8" strokeLinecap="round"><path d="M78 86 q7 6 14 0" /><path d="M108 86 q7 6 14 0" /></g>
      ) : (
        <g className="pi-olhos">
          {[85, 115].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="85" rx="6.2" ry="8" fill="#43242f" /><circle cx={x + 2.2} cy="81.8" r="2.5" fill="#fff" /><circle cx={x - 2} cy="88.5" r="1.2" fill="#fff" />
              <path d={x < 100 ? "M79 79 l-4 -3 M78 84 l-4 -1" : "M121 79 l4 -3 M122 84 l4 -1"} stroke="#43242f" strokeWidth="2" strokeLinecap="round" />
            </g>
          ))}
        </g>
      )}
      <ellipse cx="74" cy="96" rx="6" ry="3.8" fill="#ff7d94" opacity=".5" /><ellipse cx="126" cy="96" rx="6" ry="3.8" fill="#ff7d94" opacity=".5" />
      {p.gata && <><path d="M97 92 h6 l-3 3.6z" fill="#e0489b" /><path d="M66 90 l-14 -3 M66 95 l-14 2 M134 90 l14 -3 M134 95 l14 2" stroke="#c98d55" strokeWidth="1.8" strokeLinecap="round" /></>}
      <path d={dorme ? "M96 99 q4 3 8 0" : boca} fill="none" stroke="#a8324f" strokeWidth="2.6" strokeLinecap="round" />
    </g>
  );
}
function Coroa({ y = 38 }) {
  return <g transform={`translate(100 ${y})`}><path d="M-21 12 L-24 -8 L-11 2 L0 -15 L11 2 L24 -8 L21 12 Q0 17 -21 12Z" fill="#ffd257" stroke="#e0a11f" strokeWidth="2" strokeLinejoin="round" /><circle cy="4" r="3.6" fill="#f0609a" /><circle cx="-13" cy="7" r="2.3" fill="#7bd5e8" /><circle cx="13" cy="7" r="2.3" fill="#7bd5e8" /></g>;
}
function Cabeca({ p, dorme }) {
  const longo = p.corpo === "princesa" || p.corpo === "sereia";
  return (
    <g className="pi-cabeca">
      {p.gata ? (
        <><path d="M64 66 L60 30 L88 50Z M136 66 L140 30 L112 50Z" fill={p.cabelo} /><path d="M68 58 L66 40 L80 51Z M132 58 L134 40 L120 51Z" fill="#ffb9cf" /></>
      ) : p.corpo === "bailarina" ? (
        <><circle cx="100" cy="35" r="16" fill={p.cabelo} /><path d="M84 45 Q100 53 116 45" fill="none" stroke={p.roupa} strokeWidth="6" strokeLinecap="round" /></>
      ) : p.corpo === "fada" ? (
        <><circle cx="57" cy="82" r="15" fill={p.cabelo} /><circle cx="143" cy="82" r="15" fill={p.cabelo} /></>
      ) : null}
      {longo && (p.cachos
        ? <g fill={p.cabelo}>{[[62, 70, 19], [138, 70, 19], [57, 96, 17], [143, 96, 17], [64, 119, 14], [136, 119, 14], [76, 50, 18], [124, 50, 18], [100, 43, 18]].map(([x, y, r]) => <circle key={x + "-" + y} cx={x} cy={y} r={r} />)}</g>
        : <path d="M100 36 C58 36 54 72 57 98 C58 122 50 134 54 146 C68 148 80 138 82 120 L118 120 C120 138 132 148 146 146 C150 134 142 122 143 98 C146 72 142 36 100 36Z" fill={p.cabelo} />)}
      <ellipse cx="100" cy="82" rx="39" ry="35" fill={p.pele} />
      {p.gata
        ? <path d="M84 49 Q100 43 116 49 L108 64 L100 52 L92 64Z" fill={p.cabelo} />
        : <path d="M61 82 C58 54 78 42 100 42 C122 42 142 54 139 82 C134 66 124 60 112 57 C104 66 78 64 61 82Z" fill={p.cabelo} />}
      <Rosto p={p} dorme={dorme} />
      {p.corpo === "princesa" && <Coroa />}
      {p.corpo === "fada" && <g transform="translate(126 52)">{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-7" rx="4.6" ry="6.6" fill="#fff" transform={`rotate(${a})`} />)}<circle r="4" fill="#ffd257" /></g>}
      {p.corpo === "sereia" && <path transform="translate(130 56) rotate(14)" d="M0 -11 L3.2 -3.6 L11 -3 L5 2.4 L7 10 L0 6 L-7 10 L-5 2.4 L-11 -3 L-3.2 -3.6Z" fill="#ff9a5c" stroke="#e5763a" strokeWidth="1.5" strokeLinejoin="round" />}
    </g>
  );
}
function Bracos({ p, varinha }) {
  const b = { stroke: p.pele, strokeWidth: 9.5, strokeLinecap: "round", fill: "none" };
  return (<>
    <g className="pi-braco-e"><path d="M83 124 Q66 136 62 152" {...b} /></g>
    <g className="pi-braco-d"><path d="M117 124 Q134 136 138 152" {...b} />
      {varinha && <g><path d="M138 154 L154 128" stroke="#e0a11f" strokeWidth="3.4" strokeLinecap="round" /><path className="pi-brilha" transform="translate(157 122)" d="M0 -12 L3.5 -3.8 L12 -3 L5.5 2.6 L7.6 11 L0 6.4 L-7.6 11 L-5.5 2.6 L-12 -3 L-3.5 -3.8Z" fill="#ffd257" /></g>}
    </g>
  </>);
}
function Corpo({ p }) {
  if (p.corpo === "princesa") return (<>
    <path d="M87 142 C66 164 46 204 40 234 Q52 246 64 237 Q76 248 88 239 Q100 250 112 239 Q124 248 136 237 Q148 246 160 234 C154 204 134 164 113 142Z" fill={p.roupa} />
    <path d="M94 144 C86 172 80 206 78 240 Q88 246 100 243 Q112 246 122 240 C120 206 114 172 106 144Z" fill={p.roupa2} />
    <g fill="#fff" opacity=".85"><circle cx="62" cy="212" r="3" /><circle cx="138" cy="212" r="3" /><circle cx="72" cy="188" r="2.4" /><circle cx="128" cy="188" r="2.4" /><circle cx="100" cy="206" r="3" /><circle cx="93" cy="184" r="2" /><circle cx="109" cy="226" r="2.2" /></g>
    <Bracos p={p} /><path d="M83 116 Q100 126 117 116 L114 145 Q100 151 86 145Z" fill={p.roupa} /><circle cx="82" cy="122" r="10" fill={p.roupa2} /><circle cx="118" cy="122" r="10" fill={p.roupa2} /><path d="M86 143 Q100 150 114 143" stroke="#ffd257" strokeWidth="4.5" fill="none" strokeLinecap="round" />
  </>);
  if (p.corpo === "bailarina") return (<>
    {p.gata && <path className="pi-rabo" d="M112 150 C150 160 158 188 142 206" stroke={p.cabelo} strokeWidth="9" strokeLinecap="round" fill="none" />}
    <g className="pi-perna"><path d="M108 156 L112 226" stroke={p.pele} strokeWidth="10.5" strokeLinecap="round" /><path d="M111 214 L113 242" stroke={p.roupa} strokeWidth="10" strokeLinecap="round" /></g>
    <path d="M93 156 L91 226" stroke={p.pele} strokeWidth="10.5" strokeLinecap="round" /><path d="M91 214 L90 242" stroke={p.roupa} strokeWidth="10" strokeLinecap="round" /><path d="M85 206 l12 7 M97 206 l-12 7" stroke={p.roupa} strokeWidth="2.6" strokeLinecap="round" />
    <Bracos p={p} />
    <path d="M85 116 Q100 126 115 116 L112 150 L88 150Z" fill={p.roupa} />
    <path d="M40 160 Q46 150 56 153 Q62 143 74 148 Q86 140 100 144 Q114 140 126 148 Q138 143 144 153 Q154 150 160 160 Q150 175 136 171 Q124 181 112 174 Q100 182 88 174 Q76 181 64 171 Q50 175 40 160Z" fill={p.roupa2} />
    <path d="M56 157 Q72 147 100 148 Q128 147 144 157 Q122 168 100 166 Q78 168 56 157Z" fill={p.roupa} opacity=".55" />
  </>);
  if (p.corpo === "fada") return (<>
    <path d="M92 168 L90 232 M108 168 L110 232" stroke={p.pele} strokeWidth="10" strokeLinecap="round" /><path d="M84 238 q8 -10 15 0z M101 238 q8 -10 15 0z" fill={p.roupa} stroke={p.roupa} strokeWidth="5" strokeLinejoin="round" />
    <Bracos p={p} varinha />
    <path d="M86 140 C72 152 62 172 60 188 Q72 186 76 194 Q84 186 92 198 Q100 188 108 198 Q116 186 124 194 Q128 186 140 188 C138 172 128 152 114 140Z" fill={p.roupa} /><path d="M92 142 C86 156 84 172 86 184 Q94 182 100 190 Q106 182 114 184 C116 172 114 156 108 142Z" fill={p.roupa2} />
    <path d="M84 116 Q100 126 116 116 L114 145 Q100 150 86 145Z" fill={p.roupa} />
  </>);
  return (<>{/* sereia */}
    <g className="pi-cauda"><path d="M86 146 C78 176 84 206 104 222 C112 228 120 226 122 220 C116 196 118 168 114 146Z" fill={p.roupa} />
      <path d="M106 218 C92 228 88 244 94 250 C104 250 112 242 116 234 C124 240 136 242 146 236 C146 224 130 214 118 216Z" fill={p.roupa2} stroke={p.roupa} strokeWidth="2" strokeLinejoin="round" />
      <g fill="none" stroke={p.roupa2} strokeWidth="2.4" strokeLinecap="round"><path d="M88 162 q6 6 12 0 q6 6 12 0" /><path d="M87 176 q6 6 12 0 q6 6 12 0" /><path d="M91 190 q6 6 11 0 q6 6 11 0" /><path d="M98 204 q5 5 9 0 q4 4 8 0" /></g></g>
    <Bracos p={p} /><path d="M85 118 Q100 124 115 118 L113 148 Q100 154 87 148Z" fill={p.pele} /><path d="M85 124 q7 -8 15 2 q8 -10 15 -2 q0 12 -8 12 q-6 0 -7 -5 q-1 5 -7 5 q-8 0 -8 -12z" fill="#ff8fb8" />
  </>);
}
function Unicornio({ dorme }) {
  return (<g className="pi-cabeca-nada">
    <path className="pi-rabo" d="M146 190 C180 182 184 214 166 236" fill="none" stroke="#f9a1c8" strokeWidth="13" strokeLinecap="round" /><path className="pi-rabo" d="M146 196 C168 194 172 216 158 234" fill="none" stroke="#9fd6f5" strokeWidth="8" strokeLinecap="round" />
    <path d="M62 176 Q60 148 100 146 Q146 146 148 186 L148 238 H128 L126 212 H88 L86 238 H66Z" fill="#fffafc" /><path d="M66 232 h20 v10 h-20z M128 232 h20 v10 h-20z" fill="#c9a6f2" />
    <path d="M88 40 L98 4 L108 40Z" fill="#ffd257" stroke="#e0a11f" strokeWidth="2" strokeLinejoin="round" /><path d="M92 28 l13 -5 M94 18 l8 -4" stroke="#e0a11f" strokeWidth="2" />
    <path d="M68 56 L62 26 L86 44Z M132 56 L138 26 L114 44Z" fill="#fffafc" /><path d="M71 50 L68 36 L80 45Z M129 50 L132 36 L120 45Z" fill="#ffc1da" />
    <path d="M64 88 C50 108 48 138 58 162 C66 150 74 134 74 110Z" fill="#f9a1c8" /><path d="M60 80 C42 92 40 116 46 136 C56 128 66 112 68 96Z" fill="#9fd6f5" />
    <path d="M60 84 Q60 42 100 42 Q140 42 140 84 Q142 130 100 132 Q58 130 60 84Z" fill="#fffafc" /><path d="M84 46 C82 60 92 66 100 58 C106 68 120 64 118 48 Q100 36 84 46Z" fill="#f9a1c8" /><path d="M96 42 C96 54 106 58 112 48Z" fill="#9fd6f5" />
    <ellipse cx="100" cy="113" rx="27" ry="17" fill="#ffd9e8" /><circle cx="91" cy="110" r="2.6" fill="#b5668a" /><circle cx="109" cy="110" r="2.6" fill="#b5668a" /><path d="M93 119 q7 6 14 0" fill="none" stroke="#b5668a" strokeWidth="2.6" strokeLinecap="round" />
    {dorme ? <g fill="none" stroke="#43242f" strokeWidth="3" strokeLinecap="round"><path d="M74 84 q8 7 16 0" /><path d="M110 84 q8 7 16 0" /></g>
      : <g className="pi-olhos">{[82, 118].map((x) => <g key={x}><ellipse cx={x} cy="82" rx="6.5" ry="8.5" fill="#43242f" /><circle cx={x + 2.2} cy="78.6" r="2.7" fill="#fff" /></g>)}</g>}
  </g>);
}
function Asas() {
  return <g className="pi-asas" opacity=".85"><path d="M92 140 C50 96 22 108 28 138 C32 158 66 160 92 148Z M92 148 C60 160 48 184 62 194 C76 200 90 176 94 154Z" fill="#d7f4ff" stroke="#8fd3ee" strokeWidth="2.4" /><path d="M108 140 C150 96 178 108 172 138 C168 158 134 160 108 148Z M108 148 C140 160 152 184 138 194 C124 200 110 176 106 154Z" fill="#d7f4ff" stroke="#8fd3ee" strokeWidth="2.4" /></g>;
}
// so="rosto": recorte da cabeça, usado nas janelas do castelo.
function Personagem({ quem, dorme, danca, so, style }) {
  const p = TURMA[quem];
  return (
    <div className={`pi-boneca ${danca ? "pi-danca-" + (p.corpo === "unicornio" ? "pulo" : p.corpo === "fada" || p.corpo === "sereia" ? "voo" : "giro") : ""} ${dorme ? "pi-dorme" : ""}`} style={style}>
      <svg viewBox={so === "rosto" ? "44 14 112 112" : "0 0 200 256"} width="100%" height="100%" aria-hidden="true" style={{ overflow: "visible", display: "block" }}>
        <g className="pi-respira">
          {p.corpo === "unicornio" ? <Unicornio dorme={dorme} /> : (<>{p.corpo === "fada" && !so && <Asas />}{!so && <Corpo p={p} />}<Cabeca p={p} dorme={dorme} /></>)}
        </g>
      </svg>
    </div>
  );
}

/* ---------- Brinquedos (os aparelhos) ---------- */
const Carinha = ({ x = 50, y = 52, on, cor = "#6a3b1c" }) => (
  <g transform={`translate(${x} ${y})`} stroke={cor} strokeLinecap="round" fill="none" strokeWidth="2.8">
    {on ? <><circle cx="-9" cy="0" r="2.2" fill={cor} /><circle cx="9" cy="0" r="2.2" fill={cor} /><path d="M-6 7 q6 7 12 0" /></> : <><path d="M-13 0 q4 4 8 0" /><path d="M5 0 q4 4 8 0" /><path d="M-3 9 q3 2 6 0" /></>}
  </g>
);
/* Luminárias: o desenho diz QUAL luz é (poste, abajur, lustre…). Servem de brinquedo e de destaque nos lugares.
   h = haste mais comprida (poste e refletor nos lugares). */
const TIPOS_LUZ = [
  [/poste/, "poste"], [/balizador/, "balizador"], [/abajur/, "abajur"], [/lustre/, "lustre"], [/arandela|espelho/, "arandela"], [/pendente|plafon/, "pendente"],
  [/campo|refletor|ten+is|quadra|futebol/, "refletor"], [/sanca|\bled\b|fita|cortineiro|armario/, "fita"], [/dicroica|spot/, "spot"],
];
const tipoLuz = (nome) => TIPOS_LUZ.find(([re]) => re.test(norm(nome)))?.[1] || "estrela";
function Luminaria({ t, on, face, h = 0 }) {
  const c = on ? "#ffd84d" : "#c9b8e4", b = on ? "#f5a91b" : "#9a83c0", m = on ? "#6b4a8a" : "#4d3570", cara = (y) => face && <Carinha y={y} on={on} cor={on ? "#7c4710" : "#5c4483"} />;
  const haste = { stroke: m, strokeWidth: 8, strokeLinecap: "round", fill: "none" };
  if (t === "poste") return <><path d={`M50 50 V${96 + h} M34 ${96 + h} h32`} {...haste} /><path d="M27 50 L32 15 H68 L73 50Z" fill={c} stroke={m} strokeWidth="5" strokeLinejoin="round" /><path d="M24 16 L50 -3 L76 16Z" fill={m} stroke={m} strokeWidth="4" strokeLinejoin="round" />{cara(31)}</>;
  if (t === "refletor") return <><path d={`M50 56 V${96 + h} M36 ${96 + h} h28`} {...haste} /><rect x="6" y="6" width="88" height="50" rx="12" fill={m} /><rect x="13" y="13" width="74" height="36" rx="8" fill={c} />{cara(28)}</>;
  if (t === "balizador") return <>{on && <path d="M50 50 L-4 94 H104Z" fill="#fff3a0" opacity=".75" />}<rect x="27" y="14" width="46" height="78" rx="20" fill={m} /><rect x="31" y="27" width="38" height="34" rx="10" fill={c} />{cara(40)}<path d="M8 94 q6 -14 12 0 q6 -14 12 0 M68 94 q6 -14 12 0 q6 -14 12 0" fill="#4fb862" stroke="#4fb862" strokeWidth="3" strokeLinejoin="round" /></>;
  if (t === "abajur") return <><path d="M50 54 V86" {...haste} /><ellipse cx="50" cy="90" rx="22" ry="7" fill={m} /><path d="M30 8 H70 L88 56 H12Z" fill={c} stroke={b} strokeWidth="4" strokeLinejoin="round" />{cara(32)}</>;
  if (t === "arandela") return <><rect x="40" y="44" width="20" height="50" rx="9" fill={m} /><path d="M16 22 H84 Q82 62 50 64 Q18 62 16 22Z" fill={c} stroke={b} strokeWidth="4" strokeLinejoin="round" />{on && <path d="M28 12 L22 -2 M50 10 V-6 M72 12 L78 -2" stroke="#ffc93c" strokeWidth="5" strokeLinecap="round" />}{cara(38)}</>;
  if (t === "pendente") return <><path d="M50 -6 V20" {...haste} strokeWidth="5" /><circle cx="50" cy="64" r="13" fill={on ? "#fffbd0" : "#e6dcf3"} /><path d="M10 64 Q14 18 50 18 Q86 18 90 64Z" fill={c} stroke={b} strokeWidth="4" strokeLinejoin="round" />{cara(44)}</>;
  if (t === "lustre") return <><path d="M50 -6 V66 M50 66 Q16 70 14 44 M50 66 Q84 70 86 44 M50 66 Q32 66 32 46 M50 66 Q68 66 68 46" fill="none" stroke="#e0a11f" strokeWidth="5" strokeLinecap="round" />{[[14, 34], [32, 34], [68, 34], [86, 34]].map(([x, y]) => <path key={x} d={`M${x} ${y - 14} q10 12 0 20 q-10 -8 0 -20z`} fill={c} stroke={b} strokeWidth="2.500" />)}<circle cx="50" cy="66" r="22" fill={c} stroke={b} strokeWidth="4" />{cara(63)}<path d="M50 90 l5 7 -5 7 -5 -7z" fill="#7bd5e8" /></>;
  if (t === "fita") return <>{on && <path d="M8 60 Q28 26 50 50 T92 42" fill="none" stroke="#fff3a0" strokeWidth="46" strokeLinecap="round" opacity=".8" />}<path d="M8 60 Q28 26 50 50 T92 42" fill="none" stroke={b} strokeWidth="32" strokeLinecap="round" /><path d="M8 60 Q28 26 50 50 T92 42" fill="none" stroke={c} strokeWidth="25" strokeLinecap="round" />{[[10, 57], [23, 44], [78, 53], [90, 44]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.600" fill="#fff" />)}{cara(46)}</>;
  if (t === "spot") return <>{on && <path d="M28 54 L2 100 H98 L72 54Z" fill="#fff3a0" opacity=".85" />}<path d="M14 6 H86" {...haste} /><path d="M32 8 H68 L80 50 H20Z" fill={m} /><ellipse cx="50" cy="51" rx="31" ry="12" fill={c} stroke={b} strokeWidth="3" />{face && <Carinha y={28} on={on} cor="#fff" />}</>;
  return null;
}
function Brinquedo({ tipo, on, nome }) {
  const lamp = tipo === "luz" ? tipoLuz(nome) : null;
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" style={{ overflow: "visible", display: "block" }}>
      {lamp && lamp !== "estrela" && <Luminaria t={lamp} on={on} face />}
      {lamp === "estrela" && (<>
        {on && <g className="pi-raios" stroke="#ffc93c" strokeWidth="5" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M50 3 v-9" transform={`rotate(${a + 22} 50 50)`} />)}</g>}
        <path d="M50 11 L61.500 34 L87 38 L68.500 56 L73 82 L50 70 L27 82 L31.500 56 L13 38 L38.500 34Z" fill={on ? "#ffd84d" : "#b9a5d8"} stroke={on ? "#f5a91b" : "#9a83c0"} strokeWidth="8" strokeLinejoin="round" />
        <path d="M50 11 L61.500 34 L87 38 L68.500 56 L73 82 L50 70 L27 82 L31.500 56 L13 38 L38.500 34Z" fill={on ? "#ffe27a" : "#c9b8e4"} stroke={on ? "#ffe27a" : "#c9b8e4"} strokeWidth="3" strokeLinejoin="round" />
        <Carinha y={48} on={on} cor={on ? "#7c4710" : "#5c4483"} />
        {!on && <><path d="M36 31 Q44 2 78 13 Q66 17 63 31 Q50 36 36 31Z" fill="#7f5fc0" /><circle cx="79" cy="14" r="5.5" fill="#fff" /><path d="M35 32 Q50 39 64 32" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" /></>}
      </>)}
      {tipo === "tv" && (<>
        <path d="M36 84 h28 l5 10 h-38z" fill="#d99a26" /><ellipse cx="50" cy="46" rx="36" ry="42" fill="#ffc94a" stroke="#d99a26" strokeWidth="3" /><ellipse cx="50" cy="46" rx="27" ry="33" fill={on ? "#8be1f7" : "#7d6ba6"} />
        {on ? <g className="pi-brilha-fraco"><path d="M30 58 Q42 34 52 54 T72 46 L74 58 Q64 78 50 79 Q36 78 28 62Z" fill="#ff9ccb" opacity=".85" /><circle cx="61" cy="30" r="5" fill="#fff3a8" /></g> : <path d="M34 40 L48 22 M36 52 L54 29" stroke="#fff" strokeWidth="4" opacity=".3" strokeLinecap="round" />}
        <Carinha y={44} on={on} cor={on ? "#24506b" : "#d9cdf2"} /><circle cx="50" cy="5" r="5.500" fill="#f0609a" />
      </>)}
      {tipo === "som" && (<>
        <g className={on ? "pi-caixinha" : ""}><circle cx="50" cy="17" r="7" fill="#8a5233" /><circle cx="50" cy="9" r="4" fill="#2c1a1d" /><path d="M50 24 v22 M50 30 Q36 24 40 10 M50 30 Q64 24 60 10" stroke="#8a5233" strokeWidth="3.4" strokeLinecap="round" fill="none" /><path d="M32 42 Q50 30 68 42 Q50 50 32 42Z" fill="#ff9ccb" /><path d="M50 46 v12" stroke="#8a5233" strokeWidth="3.4" /></g>
        <rect x="16" y="57" width="68" height="34" rx="9" fill={on ? "#f0609a" : "#a58cc9"} /><rect x="12" y="52" width="76" height="11" rx="5.500" fill={on ? "#ffb3d1" : "#c9b8e4"} /><Carinha y={74} on={on} cor="#fff" />
        {on && <g className="pi-notas" fill="#7f5fc0" fontSize="18" fontWeight="700"><text x="2" y="38">♪</text><text x="84" y="30">♫</text></g>}
      </>)}
      {tipo === "chafariz" && (<>
        {on && <g className="pi-agua" fill="none" stroke="#5cc9ef" strokeWidth="5" strokeLinecap="round"><path d="M50 36 Q34 2 22 42" /><path d="M50 36 Q66 2 78 42" /><path d="M50 36 V8" /></g>}
        <path d="M45 34 h10 l3 34 h-16z" fill="#cbb7ea" /><path d="M12 62 Q50 72 88 62 Q84 92 50 92 Q16 92 12 62Z" fill={on ? "#a78be0" : "#b9a5d8"} /><ellipse cx="50" cy="62" rx="38" ry="7" fill={on ? "#8be1f7" : "#d8ccee"} /><Carinha y={78} on={on} cor="#fff" />
      </>)}
      {tipo === "ar" && (
        <g className={on ? "pi-pinguim" : ""}><path d="M14 58 Q8 70 18 76 M86 58 Q92 70 82 76" stroke="#4c5fa8" strokeWidth="10" strokeLinecap="round" /><path d="M50 8 C24 8 20 38 20 60 C20 84 34 92 50 92 C66 92 80 84 80 60 C80 38 76 8 50 8Z" fill="#5b70bf" /><path d="M50 26 C34 14 28 36 32 48 C28 72 38 86 50 86 C62 86 72 72 68 48 C72 36 66 14 50 26Z" fill="#fff" />
          <Carinha y={40} on={on} cor="#2b3564" /><path d="M45 46 h10 l-5 7z" fill="#ffa63d" /><path d="M26 58 Q50 68 74 58" stroke={on ? "#f0609a" : "#b9a5d8"} strokeWidth="9" strokeLinecap="round" fill="none" /><path d="M66 60 l5 18" stroke={on ? "#f0609a" : "#b9a5d8"} strokeWidth="8" strokeLinecap="round" /><path d="M34 93 h11 M55 93 h11" stroke="#ffa63d" strokeWidth="6" strokeLinecap="round" /></g>
      )}
      {tipo === "cortina" && (<>
        <rect x="10" y="14" width="80" height="74" rx="10" fill={on ? "#9fe3f7" : "#5d4a92"} /><circle cx="50" cy="48" r="15" fill={on ? "#ffd84d" : "#efe6ff"} /><Carinha y={46} on={on} cor={on ? "#7c4710" : "#5c4483"} /><path d="M10 78 Q34 62 54 78 T90 76 V80 Q90 88 80 88 H20 Q10 88 10 80Z" fill={on ? "#7ecf6b" : "#463676"} />
        <g className="pi-pano pi-pano-e" style={{ transform: `scaleX(${on ? 0.3 : 1})` }}><path d="M8 12 H50 V90 Q42 84 36 90 Q29 84 22 90 Q15 84 8 90Z" fill="#f0609a" /><path d="M20 14 V84 M34 14 V84" stroke="#d1437d" strokeWidth="2.500" /></g>
        <g className="pi-pano pi-pano-d" style={{ transform: `scaleX(${on ? 0.3 : 1})` }}><path d="M92 12 H50 V90 Q58 84 64 90 Q71 84 78 90 Q85 84 92 90Z" fill="#f0609a" /><path d="M80 14 V84 M66 14 V84" stroke="#d1437d" strokeWidth="2.500" /></g>
        <path d="M4 12 H96" stroke="#ffc94a" strokeWidth="8" strokeLinecap="round" />
      </>)}
    </svg>
  );
}

/* ---------- Lugares (tudo que não é quarto): a janela mostra o desenho do lugar ---------- */
const LUGARES = [
  [/living.*varanda/, "integrado"], [/corredor/, "corredor"], [/escada/, "escada"], [/piscina|ofuro|hidro/, "piscina"], [/banheiro|lavabo|\bbwc\b/, "banheiro"], [/brinquedo/, "brinquedos"],
  [/churras/, "churrasco"], [/cozinha|gourmet/, "cozinha"], [/despensa/, "despensa"], [/adega/, "adega"], [/servico|lavanderia/, "servico"], [/garagem/, "garagem"],
  [/campo|futebol|ten+is|quadra/, "campo"], [/quiosque/, "quiosque"], [/varanda|deck|sacada/, "varanda"], [/\btv\b|cinema/, "tv"], [/hall/, "hall"], [/entrada|fachada|portaria/, "entrada"], [/living|sala|escrit/, "sala"],
  [/jardim|extern|balizador|santuario|poste|rampa|chafariz|lago/, "externa"], [/casa/, "casa"],
];
const lugarDe = (nome) => LUGARES.find(([re]) => re.test(norm(nome)))?.[1] || null; // null = quarto: quem aparece é a personagem
const Flor = ({ x, y, c }) => <g transform={`translate(${x} ${y})`}><path d="M0 0 V10" stroke="#2f8f4d" strokeWidth="2" />{[0, 72, 144, 216, 288].map((r) => <circle key={r} cy="-3.500" r="2.800" fill={c} transform={`rotate(${r})`} />)}<circle r="2.200" fill="#ffc93c" /></g>;
const Planta = ({ x, y, s = 1 }) => <g transform={`translate(${x} ${y}) scale(${s})`}><path d="M0 0 Q-16 -8 -14 -24 Q-2 -18 0 0 Q-4 -22 4 -34 Q12 -20 0 0 Q6 -18 18 -20 Q16 -6 0 0Z" fill="#3faa5a" /><path d="M-9 0 h18 l-3 14 h-12z" fill="#e5763a" /></g>;
const Sofa = ({ x, y, c = "#e0559a", c2 = "#ff9cc4" }) => <g transform={`translate(${x} ${y})`}><rect x="4" y="0" width="60" height="26" rx="9" fill={c} /><rect x="0" y="12" width="13" height="26" rx="6" fill={c} /><rect x="55" y="12" width="13" height="26" rx="6" fill={c} /><rect x="11" y="18" width="46" height="18" rx="5" fill={c2} /><path d="M8 38 v5 M60 38 v5" stroke="#7a4a24" strokeWidth="4" strokeLinecap="round" /></g>;
const Grama = ({ y = 78 }) => <><path d={`M0 ${y} Q30 ${y - 9} 62 ${y} T120 ${y - 3} V120 H0Z`} fill="#7ccf6d" /><path d={`M0 ${y + 18} Q40 ${y + 8} 120 ${y + 16} V120 H0Z`} fill="#5cb85a" /></>;
const Ceuzinho = () => <><rect width="120" height="120" fill="#a6e3fa" /><circle cx="98" cy="20" r="11" fill="#ffd84d" /><path d="M14 32 a8 8 0 0 1 2 -15 a11 11 0 0 1 20 -2 a8 8 0 0 1 8 17z" fill="#fff" /></>;
const Parede = ({ c = "#ffe3d3", chao = "#e0a06b", y = 88 }) => <><rect width="120" height="120" fill={c} /><rect y={y} width="120" height={120 - y} fill={chao} /><rect y={y - 4} width="120" height="4" fill="#fff" /></>;
// A luz principal do lugar, em destaque (com o brilho em volta quando está acesa).
const Luz = ({ t, on, x, y, s = 0.4, h }) => <g transform={`translate(${x - 50 * s} ${y}) scale(${s})`}>{on && <circle className="pi-brilha-fraco" cx="50" cy="36" r="62" fill="#fff3a0" fillOpacity=".55" />}<Luminaria t={t} on={on} h={h} /></g>;
const Cachorrinho = ({ x, y, s = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} stroke="#b9a9c9" strokeWidth="1.600" strokeLinejoin="round">
    <path className="pi-abana" d="M12 -5 Q24 -8 22 -20 Q17 -21 16 -14 Q14 -10 8 -11Z" fill="#fff" />
    <path d="M-12 0 Q-15 -24 0 -26 Q15 -24 12 0Z" fill="#fff" /><ellipse cx="-7" cy="-1" rx="6" ry="4" fill="#fff" /><ellipse cx="7" cy="-1" rx="6" ry="4" fill="#fff" />
    <path d="M-12 -46 Q-23 -46 -21 -29 Q-15 -25 -11 -34Z M12 -46 Q23 -46 21 -29 Q15 -25 11 -34Z" fill="#efe6f2" /><ellipse cx="0" cy="-36" rx="15" ry="13.500" fill="#fff" />
    <g stroke="none"><path d="M-9 -24 Q0 -19 9 -24 L9 -20.500 Q0 -15.500 -9 -20.500Z" fill="#f0609a" /><circle cy="-17" r="2.800" fill="#ffc93c" /><circle cx="-6" cy="-38" r="2.200" fill="#43242f" /><circle cx="6" cy="-38" r="2.200" fill="#43242f" /><circle cx="-5.300" cy="-38.800" r=".7" fill="#fff" /><circle cx="6.700" cy="-38.800" r=".7" fill="#fff" /><ellipse cy="-33" rx="3" ry="2.200" fill="#43242f" /><path d="M-2.500 -28.500 h5 v2 q-2.500 4 -5 0z" fill="#ff7d94" /></g>
    <path d="M0 -31 v2 M-5 -29 q2.500 2 5 0 q2.500 2 5 0" fill="none" stroke="#43242f" strokeWidth="1.300" strokeLinecap="round" />
  </g>
);
const CENAS = {
  integrado: (on) => (<>
    <Parede c="#ffe1ea" chao="#d99a6b" y={90} /><rect x="60" width="60" height="90" fill="#a6e3fa" /><path d="M60 66 Q84 52 120 62 V90 H60Z" fill="#6cc465" /><path d="M60 70 H120" stroke="#fff" strokeWidth="4" /><path d="M72 70 V90 M86 70 V90 M100 70 V90 M113 70 V90" stroke="#fff" strokeWidth="3" /><path d="M60 0 V90" stroke="#a5734a" strokeWidth="5" /><path d="M0 102 H120 M0 112 H120" stroke="#c98a5a" strokeWidth="2" />
    <Planta x={68} y={94} s={0.7} /><g className="pi-rede"><path d="M72 58 Q94 100 117 56 Q96 82 72 58Z" fill="#ffa63d" /></g><Sofa x={4} y={66} c="#36a8cf" c2="#8fe0ee" /><Luz t="lustre" on={on} x={32} y={2} s={0.5} /><Luz t="pendente" on={on} x={93} y={3} s={0.38} />
  </>),
  externa: (on) => (<><Ceuzinho /><Grama y={78} /><g fill="#3faa5a"><circle cx="104" cy="66" r="15" /><circle cx="118" cy="72" r="13" /><circle cx="8" cy="70" r="13" /></g><Luz t="poste" on={on} x={60} y={14} s={0.62} h={44} /><Cachorrinho x={34} y={106} s={0.95} /><Flor x={78} y={102} c="#ff8fc0" /><Flor x={92} y={94} c="#fff" /><Flor x={106} y={104} c="#ffa63d" /></>),
  entrada: (on) => (<><Ceuzinho /><Grama y={96} /><rect x="12" y="34" width="96" height="68" fill="#fff3ea" /><path d="M2 38 L60 2 L118 38Z" fill="#e0559a" /><path d="M46 102 V66 a14 14 0 0 1 28 0 V102Z" fill="#8d5bd6" stroke="#fff" strokeWidth="3" /><path d="M60 72 c-5 -7 -14 -2 -10 5 l10 9 l10 -9 c4 -7 -5 -12 -10 -5z" fill="#ff9cc4" /><circle cx="69" cy="90" r="2" fill="#ffc93c" /><path d="M48 102 H72 L88 120 H32Z" fill="#ffd9a8" /><Luz t="arandela" on={on} x={30} y={56} s={0.34} /><Luz t="arandela" on={on} x={90} y={56} s={0.34} /><Planta x={30} y={104} s={0.5} /><Planta x={90} y={104} s={0.5} /></>),
  hall: (on) => (<><Parede c="#e4d6fa" chao="#e8a66e" y={96} /><path d="M44 96 V62 a16 16 0 0 1 32 0 V96Z" fill="#8d5bd6" stroke="#fff" strokeWidth="3" /><path d="M36 100 H84 L98 120 H22Z" fill="#e0559a" /><Planta x={22} y={96} s={0.9} /><Planta x={98} y={96} s={0.9} /><Luz t="lustre" on={on} x={60} y={3} s={0.62} /></>),
  corredor: (on) => (<>
    <rect width="120" height="120" fill="#ffd9c2" /><path d="M0 0 L38 26 V84 L0 120Z M120 0 L82 26 V84 L120 120Z" fill="#f9bfa8" /><path d="M0 0 H120 L82 26 H38Z" fill="#fff3ea" /><rect x="38" y="26" width="44" height="58" fill="#ffe9dc" /><path d="M38 84 H82 L120 120 H0Z" fill="#c98a5a" /><path d="M50 84 H70 L88 120 H32Z" fill="#e0559a" /><path d="M53 84 H55 L41 120 H37Z M65 84 H67 L83 120 H79Z" fill="#ffc93c" />
    <path d="M8 30 L28 38 V94 L8 112Z M112 30 L92 38 V94 L112 112Z" fill="#8d5bd6" /><circle cx="24" cy="68" r="2" fill="#ffc93c" /><circle cx="96" cy="68" r="2" fill="#ffc93c" /><rect x="51" y="48" width="18" height="36" rx="9" fill="#8d5bd6" /><circle cx="65" cy="68" r="1.500" fill="#ffc93c" />
    {on && <path d="M60 34 L30 112 H90Z" fill="#fff3a0" opacity=".55" />}<path d="M60 0 V20" stroke="#7a4a24" strokeWidth="2.400" /><path d="M46 34 Q48 18 60 18 Q72 18 74 34Z" fill="#ffb62e" /><circle cx="60" cy="36" r="6" fill={on ? "#fffbd0" : "#c9b8e4"} />
  </>),
  escada: (on) => (<><Parede c="#e4d6fa" chao="#b98ae0" y={108} />{[0, 1, 2, 3, 4, 5].map((i) => <g key={i}><rect x={18 + i * 15} y={94 - i * 13} width={102 - i * 15} height="14" fill={i % 2 ? "#f3a6c6" : "#ffc0d8"} /><rect x={18 + i * 15} y={94 - i * 13} width={102 - i * 15} height="3.500" fill="#fff" /></g>)}<path d="M16 74 L94 6" stroke="#ffb62e" strokeWidth="5" strokeLinecap="round" /><path d="M22 92 V70 M46 72 V49 M70 52 V28" stroke="#ffb62e" strokeWidth="3" />{on && <circle cx="26" cy="26" r="20" fill="#fff3a0" opacity=".7" />}<path d="M26 12 l3.500 9 9 .5 -7 6 2.500 9 -8 -5 -8 5 2.500 -9 -7 -6 9 -.5z" fill={on ? "#ffd84d" : "#b9a5d8"} /></>),
  piscina: (on) => (<>
    <Ceuzinho /><path d="M0 62 Q30 52 60 60 T120 56 V80 H0Z" fill="#6cc465" /><rect y="66" width="120" height="54" fill="#ffe6b8" />
    <path d="M14 78 Q60 66 106 78 L118 120 H2Z" fill="#fff" /><path d="M19 82 Q60 71 101 82 L112 120 H8Z" fill={on ? "#35c3ee" : "#3aa9d0"} />{[[30, 92], [60, 86], [90, 92]].map(([x, y]) => <g key={x}>{on && <ellipse className="pi-brilha-fraco" cx={x} cy={y + 5} rx="17" ry="13" fill="#fff6a8" />}<circle cx={x} cy={y} r="4.500" fill={on ? "#ffd84d" : "#8fb7cf"} stroke="#fff" strokeWidth="1.800" /></g>)}<g className="pi-onda" fill="none" stroke="#b9f1ff" strokeWidth="2.600" strokeLinecap="round"><path d="M20 94 q6 -5 12 0 t12 0" /><path d="M78 90 q5 -4 10 0 t10 0" /><path d="M70 112 q6 -5 12 0 t12 0" /></g>
    <path d="M88 92 V68 q0 -6 6 -6 M99 94 V68 q0 -6 6 -6 M88 78 h11 M88 86 h11" fill="none" stroke="#8a93b5" strokeWidth="3" strokeLinecap="round" />
    <path d="M22 72 L28 30" stroke="#b57a3c" strokeWidth="3" /><path d="M4 36 Q12 16 30 17 Q48 20 52 42Z" fill="#ff7f6b" /><path d="M16 22 Q12 30 14 37.500 L28 39 Q30 26 30 17Z M39 20 Q42 30 40 40.500 L52 42 Q48 26 39 20Z" fill="#fff" />
    <g className="pi-boia"><ellipse cx="52" cy="101" rx="19" ry="9" fill="#ff8fc0" /><ellipse cx="52" cy="99" rx="9" ry="3.800" fill="#35c3ee" /><path d="M66 98 C76 92 64 82 70 74 C74 69 82 72 80 78" fill="none" stroke="#ff8fc0" strokeWidth="6" strokeLinecap="round" /><path d="M79 76 l7 4 -6 3z" fill="#43242f" /><circle cx="76" cy="74" r="1.500" fill="#43242f" /></g>
  </>),
  banheiro: (on) => (<><Parede c="#c9f0f5" chao="#8fd0dc" y={96} /><path d="M0 24 H120 M0 48 H120 M0 72 H120 M30 0 V92 M60 0 V92 M90 0 V92" stroke="#fff" strokeWidth="2" opacity=".7" /><circle cx="60" cy="27" r="15" fill="#fff" stroke="#ffb62e" strokeWidth="4" /><path d="M52 32 L64 20" stroke="#bdeaf2" strokeWidth="4" strokeLinecap="round" /><path d="M16 70 H104 Q104 104 84 104 H36 Q16 104 16 70Z" fill="#fff" /><rect x="12" y="66" width="96" height="8" rx="4" fill="#ffb3d1" /><path d="M34 104 v7 M86 104 v7" stroke="#ffb62e" strokeWidth="6" strokeLinecap="round" /><g fill="#fff" stroke="#bfe9f3" strokeWidth="1.500"><circle cx="30" cy="62" r="8" /><circle cx="42" cy="58" r="10" /><circle cx="55" cy="63" r="7" /><circle cx="92" cy="60" r="8" /></g><path d="M66 64 q2 -10 12 -8 q-2 -12 8 -11 q8 2 5 11 q-2 10 -14 9z" fill="#ffd84d" /><circle cx="85" cy="50" r="1.500" fill="#43242f" /><path d="M91 51 l6 2 -6 2z" fill="#ff8f4d" /><Luz t="arandela" on={on} x={26} y={18} s={0.3} /><Luz t="arandela" on={on} x={94} y={18} s={0.3} /></>),
  brinquedos: (on) => (<><Parede c="#fff0b8" chao="#f2b06a" /><path d="M0 22 L120 22" stroke="#e0559a" strokeWidth="2" />{["#ff5f9e", "#36b7d6", "#ffc93c", "#4fc07a", "#8d5bd6"].map((c, i) => <path key={c} d={`M${4 + i * 23} 22 h18 l-9 15z`} fill={c} />)}<rect x="66" y="84" width="22" height="22" rx="3" fill="#36b7d6" /><rect x="89" y="84" width="22" height="22" rx="3" fill="#ff5f9e" /><rect x="78" y="61" width="22" height="22" rx="3" fill="#4fc07a" /><g fill="#fff" fontSize="15" fontWeight="800" textAnchor="middle"><text x="77" y="100">A</text><text x="100" y="100">B</text><text x="89" y="77">C</text></g><g fill="#b57a4a"><circle cx="22" cy="54" r="7" /><circle cx="46" cy="54" r="7" /><circle cx="34" cy="64" r="16" /><ellipse cx="34" cy="92" rx="18" ry="17" /><circle cx="18" cy="84" r="6" /><circle cx="50" cy="84" r="6" /><circle cx="22" cy="106" r="7" /><circle cx="46" cy="106" r="7" /></g><ellipse cx="34" cy="69" rx="8" ry="6" fill="#f3d3ae" /><circle cx="28" cy="61" r="2" fill="#43242f" /><circle cx="40" cy="61" r="2" fill="#43242f" /><ellipse cx="34" cy="67" rx="2.600" ry="1.800" fill="#43242f" /><Luz t="pendente" on={on} x={62} y={2} s={0.46} /></>),
  cozinha: (on) => (<><Parede c="#ffeccf" chao="#e8a66e" y={100} /><rect y="60" width="120" height="44" fill="#f78fb3" /><rect y="56" width="120" height="7" fill="#fff" /><rect x="36" y="66" width="48" height="36" rx="4" fill="#fff" /><rect x="42" y="76" width="36" height="20" rx="4" fill={on ? "#ffb13d" : "#6f5aa0"} /><circle cx="46" cy="71" r="2" fill="#e0559a" /><circle cx="54" cy="71" r="2" fill="#e0559a" /><path d="M40 34 H80 V50 Q80 56 73 56 H47 Q40 56 40 50Z" fill="#36a8cf" /><rect x="35" y="30" width="50" height="6" rx="3" fill="#2686aa" /><circle cx="60" cy="27" r="3.500" fill="#ffc93c" /><path d="M8 82 h14 M98 82 h14" stroke="#fff" strokeWidth="4" strokeLinecap="round" /><path d="M94 56 a8 8 0 0 1 16 0z" fill="#e5484d" /><path d="M102 48 q1 -6 6 -7" stroke="#3faa5a" strokeWidth="3" fill="none" /><Luz t="pendente" on={on} x={60} y={1} s={0.33} /></>),
  despensa: (on) => (<><rect width="120" height="120" fill="#ffe3c2" />{[34, 70, 106].map((y) => <rect key={y} x="6" y={y} width="108" height="6" rx="2" fill="#b57a3c" />)}{[[12, 34, "#ff8f4d"], [38, 34, "#e0559a"], [64, 34, "#4fc07a"], [90, 34, "#ffc93c"], [22, 70, "#8d5bd6"], [50, 70, "#36b7d6"], [78, 70, "#e5484d"], [12, 106, "#4fc07a"], [40, 106, "#ffc93c"], [70, 106, "#ff8f4d"]].map(([x, y, c]) => <g key={x + "-" + y}><rect x={x} y={y - 20} width="18" height="20" rx="4" fill={c} /><rect x={x - 1} y={y - 24} width="20" height="6" rx="2" fill="#fff" /></g>)}{on && <path d="M6 42 H114 M6 78 H114" stroke="#fff3a0" strokeWidth="4" opacity=".9" />}<Luz t="pendente" on={on} x={60} y={1} s={0.42} /></>),
  churrasco: (on) => (<><Ceuzinho /><Grama /><path d="M32 66 H88 Q86 92 60 92 Q34 92 32 66Z" fill="#e5484d" /><path d="M44 88 L34 114 M76 88 L86 114" stroke="#6b4a63" strokeWidth="5" strokeLinecap="round" /><rect x="28" y="61" width="64" height="7" rx="3.500" fill="#6b4a63" /><path d="M34 54 H92" stroke="#b57a3c" strokeWidth="3" strokeLinecap="round" /><rect x="42" y="48" width="11" height="12" rx="4" fill="#b5553a" /><rect x="56" y="48" width="9" height="12" rx="4" fill="#4fc07a" /><rect x="68" y="48" width="11" height="12" rx="4" fill="#ffb13d" />{on && <path d="M48 84 q4 -14 12 -6 q8 -10 12 6z" fill="#ffc93c" />}<g className="pi-notas" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round"><path d="M50 40 q-6 -6 0 -12 q6 -6 0 -12" /><path d="M70 40 q-6 -6 0 -12 q6 -6 0 -12" /></g><Luz t="pendente" on={on} x={60} y={1} s={0.36} /></>),
  adega: (on) => (<><Parede c="#d9c0ea" chao="#a5734a" y={100} /><path d="M10 100 V52 A50 48 0 0 1 110 52 V100Z" fill="#b897d2" />{[[34, 84], [86, 84], [60, 46]].map(([x, y]) => <g key={x}><circle cx={x} cy={y} r="21" fill="#8a5233" /><circle cx={x} cy={y} r="16" fill="#c98a5a" /><path d={`M${x - 8} ${y - 13} v26 M${x} ${y - 16} v32 M${x + 8} ${y - 13} v26`} stroke="#a5734a" strokeWidth="2" /></g>)}<g fill="#7a3fb0"><circle cx="54" cy="94" r="5" /><circle cx="63" cy="94" r="5" /><circle cx="58" cy="102" r="5" /><circle cx="67" cy="102" r="5" /><circle cx="62" cy="110" r="5" /></g><path d="M58 90 q0 -7 8 -8" stroke="#3faa5a" strokeWidth="3" fill="none" /><Luz t="pendente" on={on} x={60} y={1} s={0.4} /></>),
  servico: (on) => (<><Parede c="#c8f1e7" chao="#8fcdbf" y={104} /><path d="M0 18 Q60 30 120 18" stroke="#7a4a24" strokeWidth="2" fill="none" /><path d="M16 21 h18 l5 8 -6 3 v14 h-16 v-14 l-6 -3z" fill="#ff8fc0" /><path d="M88 22 h18 v24 h-7 l-2 -12 -2 12 h-7z" fill="#36a8cf" /><rect x="32" y="52" width="56" height="56" rx="7" fill="#fff" /><circle cx="60" cy="84" r="18" fill="#8d5bd6" /><circle cx="60" cy="84" r="13" fill="#8be1f7" /><path className={on ? "pi-gira" : ""} d="M50 86 q5 -9 10 -2 t10 -2 q-2 11 -10 11 t-10 -7z" fill="#ff8fc0" /><circle cx="40" cy="60" r="3" fill="#e0559a" /><circle cx="49" cy="60" r="3" fill="#ffc93c" /><Luz t="pendente" on={on} x={60} y={1} s={0.42} /></>),
  garagem: (on) => (<><Parede c="#dbe3f7" chao="#9aa3c2" y={92} /><rect x="12" y="16" width="96" height="76" rx="6" fill="#b9c4e6" /><path d="M12 32 H108 M12 48 H108 M12 64 H108" stroke="#fff" strokeWidth="3" /><path d="M16 88 Q16 72 30 70 L40 54 Q43 50 50 50 H72 Q78 50 82 54 L92 70 Q106 72 106 88 V96 H16Z" fill="#ff5f9e" /><path d="M39 69 L46 57 H58 V69Z M63 57 H74 L83 69 H63Z" fill="#d4f4ff" /><circle cx="36" cy="97" r="10" fill="#43355e" /><circle cx="36" cy="97" r="4" fill="#fff" /><circle cx="86" cy="97" r="10" fill="#43355e" /><circle cx="86" cy="97" r="4" fill="#fff" /><circle cx="102" cy="80" r="4" fill={on ? "#fff3a0" : "#ffd9a0"} /><Luz t="arandela" on={on} x={24} y={24} s={0.3} /><Luz t="arandela" on={on} x={96} y={24} s={0.3} /></>),
  campo: (on) => (<><Ceuzinho /><rect y="62" width="120" height="58" fill="#6cc465" /><path d="M0 76 H120 V90 H0Z M0 104 H120 V120 H0Z" fill="#5cb85a" /><path d="M28 80 V46 H92 V80" fill="none" stroke="#fff" strokeWidth="5" strokeLinejoin="round" /><path d="M39 48 V78 M50 48 V78 M60 48 V78 M71 48 V78 M82 48 V78 M30 57 H90 M30 68 H90" stroke="#fff" strokeWidth="1.200" /><circle cx="60" cy="98" r="14" fill="#fff" /><path d="M60 91 l7 5 -2.600 8 h-8.800 L53 96z M60 84 v7 M74 95 l-7 1 M68 110 l-3.600 -6 M52 110 l3.600 -6 M46 95 l7 1" fill="#43355e" stroke="#43355e" strokeWidth="2" /><Luz t="refletor" on={on} x={27} y={18} s={0.36} h={80} /><Luz t="refletor" on={on} x={93} y={18} s={0.36} h={80} /></>),
  quiosque: (on) => (<><Ceuzinho /><Grama /><path d="M30 54 V104 M90 54 V104" stroke="#a5734a" strokeWidth="6" /><path d="M6 56 Q36 42 60 14 Q84 42 114 56 Q104 64 94 58 Q86 66 77 59 Q69 67 60 60 Q51 67 43 59 Q34 66 26 58 Q16 64 6 56Z" fill="#e9b85a" /><path d="M60 16 L44 52 M60 16 L60 54 M60 16 L76 52" stroke="#c98f36" strokeWidth="2.400" />{on && <path d="M60 60 L38 102 H82Z" fill="#fff3a0" opacity=".7" />}<Luz t="lustre" on={on} x={60} y={50} s={0.34} /><rect x="38" y="84" width="44" height="6" rx="3" fill="#e0559a" /><path d="M60 88 V106" stroke="#a5734a" strokeWidth="5" /><Flor x={14} y={98} c="#ff8fc0" /><Flor x={108} y={96} c="#fff" /></>),
  varanda: (on) => (<><Ceuzinho /><path d="M0 66 Q30 50 62 62 T120 58 V90 H0Z" fill="#6cc465" /><rect y="88" width="120" height="32" fill="#e0a06b" /><path d="M0 100 H120 M0 110 H120" stroke="#c98a5a" strokeWidth="2" /><path d="M0 64 H120" stroke="#fff" strokeWidth="5" /><path d="M8 64 V88 M22 64 V88 M98 64 V88 M112 64 V88" stroke="#fff" strokeWidth="4" /><path d="M14 40 V96 M106 40 V96" stroke="#a5734a" strokeWidth="5" strokeLinecap="round" /><g className="pi-rede"><path d="M14 48 Q60 108 106 48 Q60 84 14 48Z" fill="#ff8fc0" /><path d="M30 64 Q60 98 90 64" fill="none" stroke="#ffd84d" strokeWidth="4" /></g><Planta x={60} y={106} s={0.7} /><Luz t="pendente" on={on} x={60} y={2} s={0.46} /></>),
  tv: (on) => (<><Parede c="#d9c9f7" chao="#b98a6a" y={96} />{on && <rect className="pi-brilha-fraco" x="9" y="3" width="102" height="68" rx="14" fill="#ffe98a" />}<rect x="18" y="12" width="84" height="50" rx="6" fill="#43355e" /><rect x="23" y="17" width="74" height="40" rx="3" fill={on ? "#8be1f7" : "#6f5aa0"} /><path d="M60 48 c-18 -11 -13 -24 -5 -24 q4 0 5 5 q1 -5 5 -5 c8 0 13 13 -5 24z" fill="#ff5f9e" /><path d="M32 30 l2 4 4 .5 -3 3 1 4 -4 -2 -4 2 1 -4 -3 -3 4 -.5z M88 30 l2 4 4 .5 -3 3 1 4 -4 -2 -4 2 1 -4 -3 -3 4 -.5z" fill="#ffd84d" /><Sofa x={12} y={72} /><Luz t="abajur" on={on} x={95} y={64} s={0.42} /></>),
  sala: (on) => (<><Parede c="#ffe1ea" chao="#d99a6b" y={98} /><rect x="30" y="14" width="34" height="28" rx="3" fill="#fff" stroke="#ffb62e" strokeWidth="4" /><path d="M34 38 l8 -12 7 8 4 -4 7 8z" fill="#4fc07a" /><circle cx="54" cy="23" r="3.500" fill="#ffc93c" /><Sofa x={10} y={60} c="#36a8cf" c2="#8fe0ee" />{on && <path d="M96 34 L78 100 H118Z" fill="#fff3a0" opacity=".6" />}<path d="M96 44 V102 M86 104 H106" stroke="#7a4a24" strokeWidth="4" strokeLinecap="round" /><path d="M86 24 H106 L112 46 H80Z" fill={on ? "#ffd84d" : "#c9b8e4"} /></>),
  casa: (on) => (<><Ceuzinho /><Grama /><rect x="30" y="52" width="60" height="50" fill="#fff3ea" /><path d="M20 56 L60 20 L100 56Z" fill="#e0559a" /><rect x="52" y="74" width="16" height="28" rx="8" fill="#8d5bd6" /><rect x="35" y="64" width="13" height="13" rx="2" fill={on ? "#ffd84d" : "#8f7bc0"} /><rect x="72" y="64" width="13" height="13" rx="2" fill={on ? "#ffd84d" : "#8f7bc0"} /><Flor x={18} y={98} c="#ff8fc0" /><Flor x={104} y={96} c="#fff" /><Luz t="poste" on={on} x={100} y={42} s={0.42} h={44} /></>),
};
// Apagado: o mesmo desenho, escurecido como à noite.
const Cena = ({ lugar, on, style }) => (
  <svg viewBox="0 0 120 120" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style={{ display: "block", ...style }}>
    {CENAS[lugar](on)}<rect className="pi-sombra" width="120" height="120" fill="#2a1d63" opacity={on ? 0 : 0.5} />
  </svg>
);

/* ---------- Som (sinos curtinhos, sem arquivo de áudio) ---------- */
let _audio = null;
function sinos(notas) {
  try {
    _audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (_audio.state === "suspended") _audio.resume();
    notas.forEach((f, i) => {
      const t = _audio.currentTime + i * 0.085, o = _audio.createOscillator(), g = _audio.createGain();
      o.type = "triangle"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      o.connect(g).connect(_audio.destination); o.start(t); o.stop(t + 0.4);
    });
  } catch { /* sem áudio: segue mudo */ }
}
const NOTAS_ON = [523, 659, 784, 1047], NOTAS_OFF = [659, 523, 392];

const FALA_ON = { luz: (n) => `Plim! ${n} acordou!`, tv: () => "O espelho mágico acordou!", som: () => "Música! Vamos dançar!", chafariz: () => "Olha a água dançando!", ar: () => "Brrr! Que friozinho gostoso!", cortina: () => "Abre a cortina, sol!" };
const FALA_OFF = { luz: (n) => `Shhh… ${n} foi dormir.`, tv: () => "O espelho foi descansar.", som: () => "A música parou. Palmas!", chafariz: () => "A água foi descansar.", ar: () => "O pinguim foi tirar uma soneca.", cortina: () => "Fecha a cortina, boa noite!" };
const CONFETE = { luz: ["★", "✦", "★"], tv: ["✦", "♥", "★"], som: ["♪", "♫", "♥"], chafariz: ["●", "●", "✦"], ar: ["❄", "❅", "✦"], cortina: ["✿", "★", "✿"] };
const CORES = ["#ff5f9e", "#ffc93c", "#8d5bd6", "#36b7d6", "#4fc07a", "#ff8f4d"];

const CSS = `
.pi{--fonte:"Baloo 2","Nunito","Trebuchet MS",system-ui,sans-serif;font-family:var(--fonte);-webkit-tap-highlight-color:transparent;position:relative;margin:-12px -8px calc(-48px - env(safe-area-inset-bottom));min-height:calc(100dvh - 54px);overflow:hidden;color:#4a2350;user-select:none;-webkit-user-select:none}
.pi button{font-family:inherit;cursor:pointer;touch-action:manipulation}
.pi button:focus-visible{outline:4px solid #fff;outline-offset:3px;border-radius:20px}
.pi-dia{background:linear-gradient(#8fd8f7 0,#c9e9fb 26%,#ffdbe9 62%,#ffd0b8 100%)}
.pi-noite{background:linear-gradient(#241a56 0,#4a2f86 40%,#8a4b9e 78%,#d7779f 100%)}
.pi-boneca{transform-origin:50% 100%}
.pi-respira,.pi-olhos,.pi-braco-e,.pi-braco-d,.pi-perna,.pi-asas,.pi-cauda,.pi-rabo,.pi-cabeca{transform-box:fill-box}
.pi-respira{transform-origin:50% 100%;animation:pi-resp 3.2s ease-in-out infinite}
.pi-olhos{transform-origin:50% 50%;animation:pi-pisca 4.6s infinite}
.pi-braco-e{transform-origin:100% 0;transition:transform .5s cubic-bezier(.2,.9,.3,1)}
.pi-braco-d{transform-origin:0 0;transition:transform .5s cubic-bezier(.2,.9,.3,1)}
.pi-perna{transform-origin:50% 0;transition:transform .45s cubic-bezier(.2,.9,.3,1)}
.pi-asas{transform-origin:50% 50%;animation:pi-asa .5s ease-in-out infinite alternate}
.pi-cauda{transform-origin:40% 0;animation:pi-cauda 2s ease-in-out infinite alternate}
.pi-rabo{transform-origin:0 0;animation:pi-cauda 1.4s ease-in-out infinite alternate}
.pi-cabeca{transform-origin:50% 90%;transition:transform .6s}
.pi-dorme .pi-cabeca{transform:rotate(9deg)}
.pi-dorme .pi-asas{animation-duration:2.4s}
.pi-danca-giro{animation:pi-giro 1.5s cubic-bezier(.3,.1,.2,1)}
.pi-danca-voo{animation:pi-voo 1.5s cubic-bezier(.3,.1,.3,1)}
.pi-danca-pulo{animation:pi-pulo 1.5s cubic-bezier(.3,.1,.3,1)}
.pi-danca-giro .pi-braco-e,.pi-danca-voo .pi-braco-e{transform:rotate(128deg)}
.pi-danca-giro .pi-braco-d,.pi-danca-voo .pi-braco-d{transform:rotate(-128deg)}
.pi-danca-giro .pi-perna{transform:rotate(-38deg)}
.pi-oi .pi-braco-d{animation:pi-oi 1.1s ease-in-out infinite alternate}
.pi-raios{transform-origin:50% 50%;transform-box:fill-box;animation:pi-roda 14s linear infinite}
.pi-brilha-fraco{animation:pi-fraco 1.4s ease-in-out infinite alternate}
.pi-caixinha{transform-box:fill-box;transform-origin:50% 100%;animation:pi-vira 1.6s linear infinite}
.pi-notas{animation:pi-notas 1.2s ease-in-out infinite alternate}
.pi-agua path{stroke-dasharray:7 9;animation:pi-agua .6s linear infinite}
.pi-pinguim{transform-box:fill-box;transform-origin:50% 100%;animation:pi-ginga .9s ease-in-out infinite alternate}
.pi-pano{transition:transform .8s cubic-bezier(.3,.9,.3,1)}
.pi-pano-e{transform-origin:8px 0}.pi-pano-d{transform-origin:92px 0}
.pi-toy{background:none;border:0;padding:0;width:calc((100% - 12px) / 3);display:flex;flex-direction:column;align-items:center;color:inherit}
.pi-bola{width:92px;height:92px;border-radius:50%;padding:15px;box-sizing:border-box;transition:background .35s,box-shadow .35s,transform .18s}
.pi-toy:active .pi-bola{transform:scale(.88)}
.pi-acorda{animation:pi-acorda .7s cubic-bezier(.2,.9,.3,1)}
.pi-off{opacity:.45;filter:grayscale(.6)}
.pi-janela{background:none;border:0;padding:0;display:flex;flex-direction:column;align-items:center;min-width:0;color:inherit;transition:transform .18s}
.pi-janela:active{transform:scale(.93)}
.pi-espia{animation:pi-espia 2.6s ease-in-out infinite alternate}
.pi-nuvem{animation:pi-nuvem 26s ease-in-out infinite alternate}
.pi-estrela{animation:pi-fraco 1.8s ease-in-out infinite alternate}
.pi-bandeira{transform-box:fill-box;transform-origin:0 50%;animation:pi-band 1.3s ease-in-out infinite alternate}
.pi-palco{animation:pi-entra .55s cubic-bezier(.2,.9,.3,1)}
.pi-cortina-e{animation:pi-abre-e .9s cubic-bezier(.3,.9,.3,1) both}.pi-cortina-d{animation:pi-abre-d .9s cubic-bezier(.3,.9,.3,1) both}
.pi-neve span{position:absolute;top:-20px;color:#fff;animation:pi-neve 5s linear infinite}
.pi-solta span{position:absolute;bottom:20px;animation:pi-solta 3s ease-out infinite;font-weight:700}
.pi-zzz{animation:pi-zzz 2.4s ease-out infinite}
.pi-sombra{transition:opacity .6s}
.pi-onda{animation:pi-onda 1.8s ease-in-out infinite alternate}
.pi-boia{animation:pi-boia 2.4s ease-in-out infinite alternate}
.pi-rede{transform-origin:60px 40px;animation:pi-rede 2.2s ease-in-out infinite alternate}
.pi-gira{transform-box:fill-box;transform-origin:50% 50%;animation:pi-roda 1.6s linear infinite}
.pi-fala{animation:pi-acorda .4s cubic-bezier(.2,.9,.3,1)}
.pi-conf{position:fixed;z-index:70;pointer-events:none;font-weight:700;line-height:1;animation:pi-conf .95s cubic-bezier(.1,.8,.3,1) forwards}
.pi-redondo{width:46px;height:46px;border-radius:50%;border:0;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;line-height:1;transition:transform .15s}
.pi-redondo:active{transform:scale(.86)}
.pi-abana{transform-origin:12px -6px;animation:pi-rede .35s ease-in-out infinite alternate}
@keyframes pi-resp{50%{transform:scaleY(1.018)}}
@keyframes pi-pisca{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.08)}}
@keyframes pi-asa{from{transform:scaleX(1)}to{transform:scaleX(.82)}}
@keyframes pi-cauda{from{transform:rotate(-5deg)}to{transform:rotate(7deg)}}
@keyframes pi-oi{from{transform:rotate(-105deg)}to{transform:rotate(-138deg)}}
@keyframes pi-giro{0%{transform:none}18%{transform:translateY(-22px) rotateY(120deg)}72%{transform:translateY(-22px) rotateY(960deg)}100%{transform:rotateY(1080deg)}}
@keyframes pi-voo{0%{transform:none}25%{transform:translate(-46px,-12px) rotate(-14deg)}55%{transform:translate(42px,-24px) rotate(14deg)}80%{transform:translate(8px,-16px) rotate(4deg)}100%{transform:none}}
@keyframes pi-pulo{0%,100%{transform:none}20%{transform:translateY(-26px) rotate(-9deg)}40%{transform:scaleY(.93)}60%{transform:translateY(-26px) rotate(9deg)}80%{transform:scaleY(.95)}}
@keyframes pi-roda{to{transform:rotate(360deg)}}
@keyframes pi-vira{50%{transform:scaleX(-1)}}
@keyframes pi-notas{to{transform:translateY(-9px)}}
@keyframes pi-agua{to{stroke-dashoffset:-16}}
@keyframes pi-ginga{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}
@keyframes pi-onda{from{transform:translateX(-4px)}to{transform:translateX(6px)}}
@keyframes pi-boia{from{transform:translateY(-1.5px) rotate(-1deg)}to{transform:translateY(2px) rotate(1.5deg)}}
@keyframes pi-rede{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
@keyframes pi-fraco{from{opacity:.45}to{opacity:1}}
@keyframes pi-acorda{0%{transform:scale(.7)}45%{transform:scale(1.16) rotate(5deg)}100%{transform:none}}
@keyframes pi-espia{from{transform:translateY(5px) rotate(-3deg)}to{transform:translateY(0) rotate(3deg)}}
@keyframes pi-nuvem{from{transform:translateX(-14px)}to{transform:translateX(34px)}}
@keyframes pi-band{from{transform:skewY(-7deg)}to{transform:skewY(8deg) scaleX(.9)}}
@keyframes pi-entra{from{transform:scale(.9);opacity:.3}to{transform:none;opacity:1}}
@keyframes pi-abre-e{from{transform:scaleX(5)}to{transform:none}}
@keyframes pi-abre-d{from{transform:scaleX(5)}to{transform:none}}
@keyframes pi-neve{to{transform:translate(22px,360px) rotate(200deg);opacity:.2}}
@keyframes pi-solta{0%{transform:none;opacity:0}20%{opacity:1}100%{transform:translate(18px,-190px) rotate(22deg);opacity:0}}
@keyframes pi-zzz{0%{transform:translate(0,12px) scale(.6);opacity:0}30%{opacity:1}100%{transform:translate(20px,-34px) scale(1.25);opacity:0}}
@keyframes pi-conf{0%{transform:translate(-50%,-50%) scale(.3)}100%{transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) scale(1.1) rotate(var(--r));opacity:0}}
@media (prefers-reduced-motion:reduce){.pi *,.pi-conf{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
`;

function Ceu({ noite, semTopo }) {
  return (
    <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {noite
        ? <>{[[8, 30], [22, 96], [36, 22], [55, 64], [71, 18], [90, 120], [13, 190], [94, 36], [82, 210], [4, 270]].filter(([, y]) => !semTopo || y > 80).map(([x, y], i) => <span key={i} className="pi-estrela" style={{ position: "absolute", left: x + "%", top: y, color: "#fff3b8", fontSize: 10 + (i % 3) * 5, animationDelay: i * 0.23 + "s" }}>✦</span>)}
          <svg viewBox="0 0 60 60" width="62" style={{ position: "absolute", right: 22, top: 62 }}><path d="M40 6 A26 26 0 1 0 54 42 A21 21 0 0 1 40 6Z" fill="#fff0b3" /></svg></>
        : <><svg viewBox="0 0 400 210" width="100%" style={{ position: "absolute", top: 34, left: 0 }} fill="none" strokeWidth="11" opacity=".6">{["#ff8fab", "#ffc46b", "#fff09a", "#9be7a8", "#8fd0ff", "#c9a6f2"].map((c, i) => <path key={c} d={`M${18 + i * 11} 210 A${182 - i * 11} ${176 - i * 11} 0 0 1 ${382 - i * 11} 210`} stroke={c} />)}</svg>
          {[[4, 60, 92], [70, 24, 104], [78, 178, 70]].map(([x, y, w], i) => <svg key={i} className="pi-nuvem" viewBox="0 0 100 50" width={w} style={{ position: "absolute", left: x + "%", top: y, animationDelay: -i * 8 + "s" }}><path d="M22 46 A16 16 0 0 1 22 18 A22 22 0 0 1 62 13 A17 17 0 0 1 82 46Z" fill="#fff" opacity=".92" /></svg>)}</>}
    </div>
  );
}

function Telhado() {
  const torre = (x) => (<g key={x}><path d={`M${x} 116 V82 h52 v34z`} fill="#f3e3fb" /><path d={`M${x - 7} 84 L${x + 26} 26 L${x + 59} 84Z`} fill="#e0559a" /><path d={`M${x + 26} 26 L${x + 59} 84 H${x + 34}Z`} fill="#c43f82" /><path d={`M${x + 26} 28 V6`} stroke="#8a6a3a" strokeWidth="3" /><path className="pi-bandeira" d={`M${x + 27} 5 l20 6 l-20 7z`} fill="#ffc93c" /><path d={`M${x + 17} 112 v-10 a9 9 0 0 1 18 0 v10z`} fill="#8d5bd6" /></g>);
  return (
    <svg viewBox="0 0 400 116" width="100%" style={{ display: "block", flexShrink: 0, marginBottom: -1 }} aria-hidden="true">
      <path d="M150 70 L200 8 L250 70Z" fill="#8d5bd6" /><path d="M200 8 L250 70 H214Z" fill="#7446b8" /><path d="M158 70 h84 v46 h-84z" fill="#fbf1ff" /><path d="M200 82 c-6 -9 -20 -3 -14 8 l14 14 l14 -14 c6 -11 -8 -17 -14 -8z" fill="#ff7fb0" />
      {torre(14)}{torre(334)}
      <path d="M66 116 V94 h16 v9 h14 v-9 h16 v9 h14 v-9 h16 v9 h16 V116z M242 116 V103 h16 v-9 h16 v9 h14 v-9 h16 v9 h14 v-9 h16 V116z" fill="#ead6f7" />
    </svg>
  );
}

export default function PainelInfantil({ comodos: cadastrados, nome, horaFixa }) {
  const comodos = arrumar(cadastrados);
  const [abertoId, setAbertoId] = useState(null);
  const [danca, setDanca] = useState(0), [fala, setFala] = useState(""), [confetes, setConfetes] = useState([]);
  const [ultimo, setUltimo] = useState(null);
  const [mudo, setMudo] = useState(() => { try { return localStorage.getItem("infantilMudo") === "1"; } catch { return false; } });
  const timers = useRef([]), seq = useRef(0), raiz = useRef(null);
  const depois = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // letra redonda (sem internet, usa a do aparelho)
    if (document.getElementById("pi-fonte")) return;
    const l = document.createElement("link"); l.id = "pi-fonte"; l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;700;800&display=swap"; document.head.appendChild(l);
  }, []);
  const hora = horaFixa ?? new Date().getHours(), noite = hora < 6 || hora >= 18;
  const chave = comodos.map((c) => c.id).join();
  const elenco = useMemo(() => escalar(comodos), [chave]); // eslint-disable-line react-hooks/exhaustive-deps
  const andares = [...new Set(comodos.map((c) => c.andar))];
  const idx = comodos.findIndex((c) => c.id === abertoId), sala = idx >= 0 ? comodos[idx] : null;
  const irPara = (id) => { setAbertoId(id); setFala(""); setDanca(0); setUltimo(null); if (!mudo) sinos(id ? [659, 988] : [784, 523]); window.scrollTo({ top: 0 }); };
  const trocarSom = () => setMudo((m) => { try { localStorage.setItem("infantilMudo", m ? "0" : "1"); } catch { /* ok */ } if (m) sinos(NOTAS_ON); return !m; });

  const festa = (ev, tipo, liga, texto) => {
    const r = ev.currentTarget.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 46);
    const novos = Array.from({ length: liga ? 16 : 7 }, (_, i, a = (i / (liga ? 16 : 7)) * 6.283 + Math.random() * 0.5, d = 55 + Math.random() * (liga ? 75 : 30)) => ({
      id: ++seq.current, x, y, dx: Math.cos(a) * d, dy: Math.sin(a) * d - 18, r: Math.random() * 300 - 150, s: 14 + Math.random() * 16,
      t: liga ? CONFETE[tipo][i % 3] : "z", c: liga ? CORES[i % CORES.length] : "#fff" }));
    const ids = new Set(novos.map((n) => n.id));
    setConfetes((c) => [...c, ...novos]); depois(() => setConfetes((c) => c.filter((n) => !ids.has(n.id))), 1000);
    if (!mudo) sinos(liga ? NOTAS_ON : NOTAS_OFF);
    try { navigator.vibrate?.(liga ? 18 : 10); } catch { /* ok */ }
    setFala(texto);
    if (liga) { const n = ++seq.current; setDanca(n); depois(() => setDanca((d0) => (d0 === n ? 0 : d0)), 1550); }
  };
  const tocar = (ev, x, liga = !x.ligado, fn = x.alternar) => {
    if (!x.disponivel) { setFala(`${x.nome} está descansando agora.`); return; }
    setUltimo(x.key); festa(ev, x.tipo, liga, (liga ? FALA_ON : FALA_OFF)[x.tipo](x.nome)); fn();
  };

  const lugarSala = sala && lugarDe(sala.nome);
  const luzes = sala ? sala.itens.filter((x) => x.tipo === "luz") : [];
  const partes = sala ? [...new Set(sala.itens.map((x) => x.parte))] : [];
  const acesas = luzes.filter((x) => x.ligado);
  const todas = async (ev) => {
    const liga = acesas.length === 0, alvo = (liga ? luzes : acesas).filter((x) => x.disponivel);
    if (!alvo.length) return;
    festa(ev, "luz", liga, liga ? "Bom dia, estrelinhas!" : "Boa noite, estrelinhas!");
    for (const x of alvo) { x.alternar(); await new Promise((r) => setTimeout(r, 300)); }
  };
  const temAlgo = (c) => c.itens.some((x) => x.ligado && x.tipo !== "cortina");

  const botaoSom = <button onClick={trocarSom} className="pi-redondo" aria-label={mudo ? "Ligar os sons" : "Desligar os sons"} style={{ background: "#ffffffd9", color: "#8d3f86", fontSize: 21, flexShrink: 0 }}>
    <svg viewBox="0 0 24 24" width="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10v4h4l5 4V6l-5 4z" fill="currentColor" />{mudo ? <path d="M17 9.500l5 5M22 9.500l-5 5" /> : <path d="M16.500 9a4.500 4.500 0 0 1 0 6M19.500 6.500a8 8 0 0 1 0 11" />}</svg></button>;

  return (
    <div ref={raiz} className={`pi ${noite ? "pi-noite" : "pi-dia"}`}>
      <style>{CSS}</style>
      <Ceu noite={noite} semTopo={!!sala} />
      {confetes.map((c) => <span key={c.id} className="pi-conf" aria-hidden="true" style={{ left: c.x, top: c.y, color: c.c, fontSize: c.s, "--x": c.dx + "px", "--y": c.dy + "px", "--r": c.r + "deg", textShadow: "0 1px 2px #0003" }}>{c.t}</span>)}

      {!sala ? (
        <div style={{ position: "relative", padding: "16px 12px 0", minHeight: "calc(100dvh - 54px)", boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 4, margin: "0 2px -12px" }}>
            <Personagem quem="rosa" danca={danca} style={{ width: 118, height: 151, flexShrink: 0 }} />
            <div style={{ flex: 1, marginBottom: 54 }}>
              <div style={{ background: "#fff", borderRadius: "22px 22px 22px 5px", padding: "10px 15px", fontSize: 18, fontWeight: 700, lineHeight: 1.2, color: "#6b2d6b" }}>Oi{nome ? `, ${nome}` : ""}! Toque numa janela do castelo.</div>
            </div>
            <div style={{ alignSelf: "flex-start" }}>{botaoSom}</div>
          </div>
          <Telhado />
          <div style={{ background: "#fbf1ff", margin: "0 14px", padding: "2px 10px 0", borderRadius: "0 0 10px 10px" }}>
            {andares.map((a) => (
              <section key={a} style={{ paddingBottom: 16 }}>
                <h2 style={{ margin: "0 -22px 14px", padding: "4px 12px 5px", textAlign: "center", fontSize: 18, fontWeight: 800, color: "#fff", background: "#8d5bd6", borderRadius: 9, boxShadow: "0 4px 0 #7446b8" }}>{a}</h2>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "14px 8px" }}>
                  {comodos.filter((c) => c.andar === a).map((c) => {
                    const on = temAlgo(c), p = TURMA[elenco[c.id]], lugar = lugarDe(c.nome);
                    return (
                      <button key={c.id} className="pi-janela" style={{ width: "calc((100% - 16px) / 3)" }} onClick={() => irPara(c.id)} aria-label={`${c.nome}, ${on ? "aceso" : "apagado"}`}>
                        <span style={{ position: "relative", width: "100%", maxWidth: 96, aspectRatio: "1/1.08", borderRadius: "999px 999px 14px 14px", overflow: "hidden", background: on ? "radial-gradient(circle at 50% 60%,#fff6c4,#ffd25e)" : "linear-gradient(#4b3a86,#6f56ad)", border: `5px solid ${on ? "#ffb62e" : "#c7a9e6"}`, boxSizing: "border-box", boxShadow: on ? "0 0 22px #ffcf4d" : "none", transition: "background .4s, box-shadow .4s" }}>
                          {lugar ? <Cena lugar={lugar} on={on} style={{ position: "absolute", inset: 0 }} /> : (<>
                          <span className={on ? "pi-espia" : ""} style={{ position: "absolute", left: "7%", right: "7%", bottom: on ? "9%" : "-3%", display: "block", opacity: on ? 1 : 0.62, transition: "bottom .4s" }}><Personagem quem={elenco[c.id]} dorme={!on} so="rosto" /></span>
                          {!on && <span className="pi-zzz" style={{ position: "absolute", right: 16, top: 15, color: "#fff", fontWeight: 800, fontSize: 17 }}>z</span>}
                          <span style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 9, background: on ? p.roupa || "#c9a6f2" : "#a88acb" }} />
                          </>)}
                        </span>
                        <span style={{ marginTop: 5, fontSize: 15, fontWeight: 700, lineHeight: 1.08, textAlign: "center", color: "#5a2d63", overflowWrap: "anywhere" }}>{c.nome}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
          <svg viewBox="0 0 400 74" width="100%" aria-hidden="true" style={{ display: "block", flexShrink: 0, margin: "auto -12px 0", width: "calc(100% + 24px)" }}><path d="M0 26 Q60 2 130 20 T270 18 T400 24 V74 H0Z" fill="#6cc465" /><path d="M0 44 Q90 26 190 42 T400 40 V74 H0Z" fill="#55ad55" />{[[30, 30, "#ff8fc0"], [78, 22, "#fff"], [122, 42, "#ffd257"], [288, 28, "#ff8fc0"], [336, 40, "#fff"], [376, 30, "#ffd257"]].map(([x, y, c]) => <g key={x} transform={`translate(${x} ${y})`}><path d="M0 0 V16" stroke="#2f7d4f" strokeWidth="3" />{[0, 72, 144, 216, 288].map((r) => <circle key={r} cy="-6" r="4.600" fill={c} transform={`rotate(${r})`} />)}<circle r="3.600" fill="#f5a91b" /></g>)}</svg>
        </div>
      ) : (
        <div key={sala.id} className="pi-palco" style={{ position: "relative", padding: "12px 12px 34px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button onClick={() => irPara(null)} style={{ background: "#ffffffd9", color: "#8d3f86", border: 0, borderRadius: 999, padding: "8px 15px 8px 11px", fontWeight: 800, fontSize: 16, display: "flex", alignItems: "center", gap: 6, height: 46 }}>
              <svg viewBox="0 0 24 24" width="22" fill="currentColor" aria-hidden="true"><path d="M2 21V9l2-5 2 5v3h3V9l3-6 3 6v3h3V9l2-5 2 5v12h-7v-5a3 3 0 0 0-6 0v5z" /></svg> Castelo</button>
            <h2 style={{ flex: 1, margin: 0, textAlign: "center", fontSize: 22, fontWeight: 800, lineHeight: 1.05, color: noite ? "#fff" : "#6b2d6b" }}>{sala.nome}</h2>{botaoSom}
          </div>

          <div style={{ position: "relative", height: 350, marginTop: 10, borderRadius: 30, overflow: "hidden", background: acesas.length ? TURMA[elenco[sala.id]].fundo : "#59468f", transition: "background .6s" }}>
            {lugarSala && <Cena lugar={lugarSala} on={temAlgo(sala)} style={{ position: "absolute", inset: 0 }} />}
            {!lugarSala && <div aria-hidden="true" style={{ position: "absolute", left: "50%", top: -30, width: 330, height: 350, marginLeft: -165, background: "linear-gradient(#fffbe0,#fff6b800)", clipPath: "polygon(42% 0,58% 0,100% 100%,0 100%)", opacity: luzes.length ? acesas.length / luzes.length * 0.65 + (acesas.length ? 0.3 : 0) : 0.4, transition: "opacity .6s" }} />}
            {!lugarSala && <div aria-hidden="true" style={{ position: "absolute", left: -20, right: -20, bottom: -54, height: 112, borderRadius: "50%", background: acesas.length ? "#e89a5c" : "#3f3070", transition: "background .6s" }} />}
            {sala.itens.some((x) => x.tipo === "ar" && x.ligado) && <div className="pi-neve" aria-hidden="true">{[8, 22, 37, 52, 66, 80, 92].map((x, i) => <span key={x} style={{ left: x + "%", fontSize: 13 + (i % 3) * 6, animationDelay: -i * 0.8 + "s" }}>❄</span>)}</div>}
            {sala.itens.some((x) => x.tipo === "som" && x.ligado) && <div className="pi-solta" aria-hidden="true">{[16, 28, 72, 84].map((x, i) => <span key={x} style={{ left: x + "%", fontSize: 24, color: CORES[i], animationDelay: -i * 0.75 + "s" }}>{i % 2 ? "♫" : "♪"}</span>)}</div>}
            <Personagem key={danca || "parada"} quem={elenco[sala.id]} danca={danca} dorme={!lugarSala && !danca && !temAlgo(sala)} style={lugarSala ? { position: "absolute", right: 46, bottom: 10, width: 124, height: 159 } : { position: "absolute", left: "50%", bottom: 14, width: 180, height: 230, marginLeft: -90 }} />
            {!lugarSala && !danca && !temAlgo(sala) && <span className="pi-zzz" style={{ position: "absolute", left: "66%", top: 110, color: "#fff", fontWeight: 800, fontSize: 30 }}>z</span>}
            {["e", "d"].map((l) => <svg key={l} className={"pi-cortina-" + l} viewBox="0 0 40 316" preserveAspectRatio="none" aria-hidden="true" style={{ position: "absolute", top: 0, [l === "e" ? "left" : "right"]: 0, width: 38, height: "100%", transformOrigin: l === "e" ? "0 0" : "100% 0" }}><g transform={l === "d" ? "translate(40 0) scale(-1 1)" : undefined}><path d="M0 0 H40 C38 90 30 150 12 196 C22 230 26 280 24 316 H0Z" fill="#d93a7c" /><path d="M14 0 C14 90 10 150 4 196 M27 0 C27 80 20 140 9 192" stroke="#b32762" strokeWidth="3" fill="none" /><path d="M0 188 L15 196 L0 206Z" fill="#ffc93c" /></g></svg>)}
            {/* Varal (só nos quartos): cada lâmpada é uma luz do cômodo. */}
            {!lugarSala && luzes.length > 0 && <svg viewBox="0 0 400 54" width="100%" aria-hidden="true" style={{ position: "absolute", top: 0, left: 0 }}><path d="M0 4 Q200 50 400 4" stroke="#7a4a24" strokeWidth="3" fill="none" />{luzes.map((x, i) => { const t = (i + 1) / (luzes.length + 1), y = 4 + 92 * t * (1 - t); return <g key={x.key}>{x.ligado && <circle cx={t * 400} cy={y + 12} r="17" fill="#fff3a0" opacity=".65" />}<ellipse cx={t * 400} cy={y + 11} rx="7" ry="9" fill={x.ligado ? "#ffc21f" : "#9c8ac4"} /></g>; })}</svg>}
            <div key={fala} className="pi-fala" aria-live="polite" style={{ position: "absolute", left: 46, right: 46, top: lugarSala ? 9 : 50, textAlign: "center" }}><span style={{ display: "inline-block", background: "#fff", borderRadius: 18, padding: "6px 14px", fontSize: 16, fontWeight: 700, lineHeight: 1.15, color: "#6b2d6b" }}>{fala || `Eu sou a ${TURMA[elenco[sala.id]].nome}!`.replace("a Unicórnio", "o Unicórnio")}</span></div>
            {comodos.length > 1 && [-1, 1].map((d) => <button key={d} className="pi-redondo" onClick={() => irPara(comodos[(idx + d + comodos.length) % comodos.length].id)} aria-label={d < 0 ? "Cômodo anterior" : "Próximo cômodo"} style={{ position: "absolute", top: 150, [d < 0 ? "left" : "right"]: 8, background: "#fff", color: "#d93a7c" }}><svg viewBox="0 0 24 24" width="26" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d={d < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} /></svg></button>)}
          </div>

          {partes.map((parte) => { const itens = sala.itens.filter((x) => x.parte === parte); return (<React.Fragment key={parte || "tudo"}>
          {parte && <h3 style={{ margin: "20px 0 0", textAlign: "center", fontSize: 19, fontWeight: 800, color: "#fff", background: "#8d5bd6", borderRadius: 999, padding: "3px 0 4px" }}>{parte}</h3>}
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "16px 6px", marginTop: 18 }}>
            {itens.filter((x) => !["ar", "cortina"].includes(x.tipo)).map((x) => (
              <button key={x.key} className={`pi-toy ${x.disponivel ? "" : "pi-off"}`} aria-pressed={x.ligado} aria-label={`${x.nome}: ${x.ligado ? "ligado" : "desligado"}`} onClick={(ev) => tocar(ev, x)}>
                <span className={`pi-bola ${ultimo === x.key && x.ligado ? "pi-acorda" : ""}`} style={{ background: x.ligado ? "#fff" : noite ? "#ffffff3d" : "#ffffff8c", boxShadow: x.ligado ? "0 0 0 5px #ffd257, 0 0 26px #ffce4a" : "none" }}><Brinquedo tipo={x.tipo} nome={x.nome} on={x.ligado} /></span>
                <span style={{ marginTop: 8, fontSize: 16, fontWeight: 700, lineHeight: 1.08, textAlign: "center", color: noite ? "#fff" : "#5a2d63", overflowWrap: "anywhere" }}>{x.nome}</span>
              </button>
            ))}
          </div>

          {itens.filter((x) => ["ar", "cortina"].includes(x.tipo)).map((x) => {
            const grande = (cor, texto, fn, rot) => <button onClick={fn} aria-label={rot} style={{ flex: 1, minWidth: 0, background: cor, color: "#fff", border: 0, borderRadius: 999, height: 48, fontWeight: 800, fontSize: 17 }}>{texto}</button>;
            return (
              <div key={x.key} className={x.disponivel ? "" : "pi-off"} style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 16, background: "#ffffffe6", borderRadius: 30, padding: "10px 14px 10px 12px" }}>
                <button className="pi-toy" aria-label={`${x.nome}: ${x.ligado ? "ligado" : "desligado"}`} onClick={(ev) => (x.tipo === "ar" ? tocar(ev, x) : tocar(ev, x, !x.ligado, x.ligado ? x.fechar : x.abrir))} style={{ width: 82, height: 82, flexShrink: 0 }}><Brinquedo tipo={x.tipo} nome={x.nome} on={x.ligado} /></button>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.1, marginBottom: 7, color: "#5a2d63" }}>{x.nome}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {x.tipo === "cortina" ? <>{grande("#f5941f", "Abrir", (ev) => tocar(ev, x, true, x.abrir), `Abrir ${x.nome}`)}{grande("#7a55c4", "Fechar", (ev) => tocar(ev, x, false, x.fechar), `Fechar ${x.nome}`)}</>
                      : x.ligado && x.temp != null ? <><button className="pi-redondo" onClick={() => x.mudarTemp(-1)} aria-label="Mais frio" style={{ background: "#3aa3dc", color: "#fff" }}>−</button><span style={{ flex: 1, textAlign: "center", fontSize: 28, fontWeight: 800, color: "#2f6fb0" }}>{Math.round(x.temp)}°</span><button className="pi-redondo" onClick={() => x.mudarTemp(1)} aria-label="Mais quente" style={{ background: "#f5745f", color: "#fff" }}>+</button></>
                        : grande("#3a8fd0", "Acordar o pinguim", (ev) => tocar(ev, x), `Ligar ${x.nome}`)}
                  </div>
                </div>
              </div>
            );
          })}
          </React.Fragment>); })}

          {luzes.length > 1 && <button onClick={todas} style={{ width: "100%", marginTop: 20, border: 0, borderRadius: 999, height: 58, fontWeight: 800, fontSize: 19, color: acesas.length ? "#fff" : "#6b3d00", background: acesas.length ? "#5b3fa6" : "#ffcb3d" }}>{acesas.length ? "Boa noite, estrelinhas" : "Acordar as estrelinhas"}</button>}
        </div>
      )}
    </div>
  );
}
