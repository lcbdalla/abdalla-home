import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  BatteryMedium,
  ListTodo, CalendarDays, ShoppingCart, Package, Users, PersonStanding, Plus, Check,
  Camera, Bell, X, Trash2, Pencil, Info, MapPin, Fuel, Wrench, Wine,
  ShoppingBasket, Repeat, Clock, User, RefreshCw, Star, Smartphone, Tag, Lock, Search, ArrowDownToLine, ArrowUpFromLine, Mail, LogOut, KeyRound, BarChart3, ChevronLeft, ChevronRight, UserPlus, MessageCircle, Copy, Shuffle, CheckCircle2, MoreVertical, Images, Home, Moon, Sun, Power, Layers,
  ChevronDown, Lightbulb, Fan, Snowflake, Tv, Speaker, Volume2, VolumeX, CloudSun, CloudMoon, Cloud, Cloudy, CloudFog, CloudDrizzle, CloudRain, CloudRainWind, CloudLightning, Zap, Wind, SunMedium, Umbrella, WavesLadder, Funnel, Bubbles, Flame, Link2, Radio, SkipBack, SkipForward, Play, Pause, Droplets, Blinds, DoorOpen, DoorClosed, LockOpen, Gauge, ToyBrick, Cctv, ShieldCheck, Music, LayoutGrid, EyeOff, ArrowLeftRight, Undo2, Menu, ChevronUp, Rewind, FastForward, Thermometer, AirVent, CircleDot, Minus, WifiOff,
  Bot, LampDesk, MonitorUp, Sofa, BedDouble, Bath, CookingPot, Refrigerator, WashingMachine, Armchair, Warehouse, Trees, Briefcase,
} from "lucide-react";
import QRCode from "qrcode";
import { supabase, sessaoGuardada, apagarSessaoGuardada } from "./supabaseClient";
import { listarEnderecos, conectarEmOrdem, permissaoRedeLocal, localResponde } from "./conexaoHA.js";
import { podeSemInternet, lerCopia, ligarCopia, desligarCopia, atualizarCopia, perfilConfirmado, contaEntrou, limparAparelho } from "./semInternet.js";
import { montarHistorico, temHistorico, rotulosHist, ligado } from "./historico.js"; // quem ligou e desligou (24 h)
import PainelInfantil from "./PainelInfantil.jsx"; // modelo infantil do Controle ("Castelo Encantado")
import CATALOGO_LAB from "./catalogoLab.json"; // aparelhos do painel LAB do Home Assistant (lista revisada)

/* ============================================================
   ABDALLA HOME — Rancho Abdalla
   Tarefas + Compras + Estoque (catálogo + autocomplete)
   Dados no Supabase (Auth + Postgres + Realtime + Storage)
   ============================================================ */

// Cores vindas das variaveis de CSS (ver src/index.css) — permite o modo noturno.
const C = {
  bg: "var(--c-bg,#f6f3ea)", card: "var(--c-card,#ffffff)", linha: "var(--c-linha,#e6dfcd)",
  pasto: "var(--c-pasto,#2f7d4f)", pastoEsc: "var(--c-pastoEsc,#1f5c39)", pastoClaro: "var(--c-pastoClaro,#e6f2ea)",
  lago: "var(--c-lago,#2b7a8c)", lagoClaro: "var(--c-lagoClaro,#e2f0f2)", areia: "var(--c-areia,#efe7d4)",
  terra: "var(--c-terra,#33302a)", cinza: "var(--c-cinza,#726b5e)", cinzaClaro: "var(--c-cinzaClaro,#a49c8c)",
  ambar: "var(--c-ambar,#c8862a)", ambarClaro: "var(--c-ambarClaro,#fbf0dc)", vermelho: "var(--c-vermelho,#b34a3a)", vermelhoClaro: "var(--c-vermelhoClaro,#f7e6e2)",
  ambarTexto: "var(--c-ambarTexto,#8f5c10)", cabecalho: "var(--c-cabecalho,#1f5c39)",
  nivel: "var(--c-nivel,#fbf9f4)", nivelBorda: "var(--c-nivelBorda,#e6dfcd)", tela: "var(--c-tela,#f6f3ea)", aceso: "var(--c-aceso,#f2ae2e)",
  nivelSombra: "var(--c-nivelSombra,none)", comodoSombra: "var(--c-comodoSombra,none)",
};
const alfa = (cor, pct) => `color-mix(in srgb, ${cor} ${pct}%, transparent)`;

const CATEGORIAS = [
  { id: "Supermercado", icon: ShoppingBasket, cor: "#3a8a5a" },
  { id: "Bebidas", icon: Wine, cor: "#8c5a2b" },
  { id: "Combustível", icon: Fuel, cor: "#c8862a" },
  { id: "Material de manutenção", icon: Wrench, cor: "#5a6b7a" },
];
const SUBCOMBUSTIVEL = ["Gasolina", "Diesel", "Gás"];
const UNIDADES = ["un", "kg", "g", "L", "mL", "cx", "pct", "saco", "m", "par", "lata", "dz", "fardo", "rolo", "frasco", "tubo", "barra"];

// Setores para agrupar a equipe e as tarefas (um colega do mesmo setor cobre o outro).
const SETORES = [
  { id: "Casa", cor: "#2b7a8c" },
  { id: "Área externa", cor: "#c8862a" },
];
const SETOR_EXTERNO = "Área externa"; // no Controle, colaborador deste setor só usa as luzes da Área Externa (regra no banco)
const setorCor = (s) => (SETORES.find((x) => x.id === s)?.cor) || "#726b5e";

// Convite de instalação (PWA). O navegador avisa quando o app pode ser instalado
// pelo evento "beforeinstallprompt"; guardamos esse convite para usar num botão.
let _installEvt = null;
const _installSubs = new Set();
const _installOpen = { fn: null }; // o botão "Instalar app" do cabeçalho chama isto
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); _installEvt = e; _installSubs.forEach((fn) => fn()); });
  window.addEventListener("appinstalled", () => { _installEvt = null; try { localStorage.setItem("instalarDispensado", "1"); } catch { /* sem storage */ } _installSubs.forEach((fn) => fn()); });
}
const estaInstalado = () => {
  try { if (window.matchMedia("(display-mode: standalone)").matches) return true; } catch { /* ok */ }
  return window.navigator.standalone === true; // iPhone
};

// Troca claro/escuro: <html data-theme>, guarda no aparelho e pinta a barra do celular.
function aplicarTema(novo) {
  document.documentElement.dataset.theme = novo;
  try { localStorage.setItem("tema", novo); } catch { /* ok */ }
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", novo === "dark" ? "#0e1a12" : "#1f5c39");
}

/* global __BUILD_ID__ */
// Número desta versão do app (injetado no build). Serve para detectar atualização.
const APP_BUILD = typeof __BUILD_ID__ !== "undefined" ? __BUILD_ID__ : "dev";

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// Data de HOJE no fuso do aparelho (Tocantins). toISOString() usaria UTC e, depois
// das 21h, o app já consideraria "amanhã" (conclusões e tarefas no dia errado).
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
let _openDialog = null;
const Dialog = {
  confirm: (o) => new Promise((res) => { if (_openDialog) _openDialog({ tipo: "confirm", ...o, resolve: res }); else res(false); }),
  prompt: (o) => new Promise((res) => { if (_openDialog) _openDialog({ tipo: "prompt", ...o, resolve: res }); else res(null); }),
};
const papelLabel = (p) => (p === "admin" ? "Administrador" : p === "crianca" ? "Criança" : p === "visitante" ? "Visitante" : "Colaborador");
const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// ---------- Imagem: redimensiona e devolve um Blob para subir ao Storage ----------
function resizeImageToBlob(file, maxDim = 1000, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxDim) { height = Math.round((height * maxDim) / width); width = maxDim; }
        else if (height > maxDim) { width = Math.round((width * maxDim) / height); height = maxDim; }
        const cv = document.createElement("canvas"); cv.width = width; cv.height = height;
        cv.getContext("2d").drawImage(img, 0, 0, width, height);
        cv.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao gerar imagem"))), "image/jpeg", quality);
      };
      img.onerror = reject; img.src = e.target.result;
    };
    reader.onerror = reject; reader.readAsDataURL(file);
  });
}

// Sobe a foto para o bucket público "fotos" e devolve a URL pública.
async function uploadFoto(file) {
  const blob = await resizeImageToBlob(file);
  const nome = `${hojeISO()}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from("fotos").upload(nome, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from("fotos").getPublicUrl(nome);
  return data.publicUrl;
}

const fmtData = (iso) => { if (!iso) return ""; const [a, m, d] = iso.split("-"); return `${d}/${m}`; };
const nomeUser = (users, id) => { const u = users.find((x) => x.id === id); return u ? u.nome : "Sem responsável"; };
const itensDaCompra = (t) => { if (!t || !t.compra) return []; if (Array.isArray(t.compra.itens)) return t.compra.itens; if (t.compra.produtoId) return [{ id: "leg", produtoId: t.compra.produtoId, quantidade: t.compra.quantidade }]; return []; };
function weekIndex(iso) {
  const d = new Date(iso + "T12:00:00");
  const epoch = new Date("1970-01-05T12:00:00"); // uma segunda-feira de referência
  return Math.floor((d - epoch) / 604800000);
}
function aplicaHoje(t, iso = hojeISO()) {
  if (t.tipo === "unica") return t.data === iso;
  if (t.dataInicio && iso < t.dataInicio) return false;
  const dow = new Date(iso + "T12:00:00").getDay();
  if (t.freq === "diaria") return true;
  if (t.freq === "semanal") {
    if (!(t.dias || []).includes(dow)) return false;
    const n = Math.max(1, parseInt(t.intervaloSemanas) || 1);
    if (n === 1) return true;
    const base = t.dataInicio || iso;
    return ((weekIndex(iso) - weekIndex(base)) % n) === 0;
  }
  return false;
}
function textoRecorrencia(t) {
  if (t.freq === "diaria") return "Todo dia";
  const dd = (t.dias || []).map((d) => DIAS[d]).join(" ");
  const n = Math.max(1, parseInt(t.intervaloSemanas) || 1);
  return n > 1 ? dd + " · a cada " + n + " sem" : dd;
}
function isConcluida(t, iso = hojeISO()) {
  if (t.tipo === "unica") return t.status === "concluida";
  return !!(t.conclusoes && t.conclusoes[iso]);
}
// A tarefa foi concluída em algum dia do período [de, ate] (datas ISO)?
function concluidaEntre(t, de, ate) {
  if (t.tipo === "unica") {
    if (t.status !== "concluida" || !t.concluidaEm) return false;
    const iso = isoLocal(t.concluidaEm);
    return iso >= de && iso <= ate;
  }
  return Object.keys(t.conclusoes || {}).some((iso) => iso >= de && iso <= ate);
}

// ---------- Ajudantes do Painel (dashboard) ----------
const duracaoMin = (t) => {
  if (!t.horaInicio || !t.horaFim) return 0;
  const [h1, m1] = t.horaInicio.split(":").map(Number);
  const [h2, m2] = t.horaFim.split(":").map(Number);
  const d = (h2 * 60 + m2) - (h1 * 60 + m1);
  return d > 0 ? d : 0;
};
const isoLocal = (ms) => { const x = new Date(ms); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const inicioSemana = (d) => { const x = new Date(d); const dow = (x.getDay() + 6) % 7; x.setDate(x.getDate() - dow); x.setHours(0, 0, 0, 0); return x; };
const fmtDM = (d) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
const fmtHoras = (min) => { const h = Math.round(min) / 60; return `${h.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}h`; };
// Quantas vezes uma tarefa recorrente cai no intervalo [inicio, fim] (datas ISO).
function ocorrenciasNoPeriodo(t, inicioISO, fimISO) {
  let n = 0; const d = new Date(inicioISO + "T12:00:00"); const fim = new Date(fimISO + "T12:00:00");
  while (d <= fim) { if (aplicaHoje(t, isoLocal(d))) n++; d.setDate(d.getDate() + 1); }
  return n;
}

// Pessoa (não admin) com só alguns cômodos e/ou aparelhos liberados. Sem escolha nenhuma = tudo.
const podeUsarEquip = (eu, q) => eu?.papel === "admin" || (!eu?.ambientesControle && !eu?.equipamentosControle)
  || (eu.ambientesControle || []).includes(q.ambiente_id) || (eu.equipamentosControle || []).includes(q.id);
// Nomes dos aparelhos vindos do HA (preenchido pelo Controle), para a Equipe mostrar nomes legíveis.
const NOMES_HA = {};

// ---------- Conversores banco (snake_case) <-> app (camelCase) ----------
const timeHM = (t) => (t ? String(t).slice(0, 5) : "");
const toMs = (ts) => (ts ? new Date(ts).getTime() : null);
const mapPerfil = (r) => ({ id: r.id, nome: r.nome, papel: r.papel, telefone: r.telefone || "", setor: r.setor || "", ativo: r.ativo !== false, podeControle: r.pode_controle === true, podeGerirControle: r.pode_gerir_controle === true, podeMenuControle: r.pode_menu_controle === true, podePersonalizar: r.pode_personalizar === true, podeGerarVisitante: r.pode_gerar_visitante === true, spotifyEntity: r.spotify_entity || null, ambientesControle: Array.isArray(r.ambientes_controle) ? r.ambientes_controle : null, equipamentosControle: Array.isArray(r.equipamentos_controle) ? r.equipamentos_controle : null, podeGerirEquipe: r.pode_gerir_equipe !== false, ehTv: r.eh_tv === true, expiraEm: r.expira_em ? new Date(r.expira_em).getTime() : null });
const mapProduto = (r) => ({ id: r.id, nome: r.nome, categoria: r.categoria, subcategoria: r.subcategoria || "", unidade: r.unidade });
const mapMov = (r) => ({ id: r.id, produtoId: r.produto_id, tipo: r.tipo, qtd: Number(r.qtd) || 0, userId: r.user_id, origem: r.origem || "manual", em: toMs(r.criado_em) });

function buildTarefas(ts, itens, concl) {
  const itensBy = {};
  (itens || []).forEach((i) => { (itensBy[i.tarefa_id] || (itensBy[i.tarefa_id] = [])).push({ id: i.id, produtoId: i.produto_id, quantidade: Number(i.quantidade) }); });
  const conBy = {};
  (concl || []).forEach((c) => { (conBy[c.tarefa_id] || (conBy[c.tarefa_id] = {}))[c.data] = { fotoUrl: c.foto_url || null, userId: c.user_id }; });
  return (ts || []).map((r) => ({
    id: r.id, titulo: r.titulo || "", descricao: r.descricao || "",
    responsavelId: r.responsavel_id, criadoPorId: r.criado_por_id,
    tipo: r.tipo, freq: r.freq || "diaria", dias: r.dias || [], intervaloSemanas: r.intervalo_semanas || 1,
    data: r.data || "", dataInicio: r.data_inicio || "", horaInicio: timeHM(r.hora_inicio), horaFim: timeHM(r.hora_fim),
    imagemUrl: r.imagem_url || (Array.isArray(r.imagens) ? r.imagens[0] : null) || null, imagens: (Array.isArray(r.imagens) && r.imagens.length) ? r.imagens : (r.imagem_url ? [r.imagem_url] : []), ehCompra: !!r.eh_compra, status: r.status || "pendente", setor: r.setor || "", estoqueAplicado: !!r.estoque_aplicado, darEntrada: r.dar_entrada !== false,
    concluidaEm: toMs(r.concluida_em), fotoConclusaoUrl: r.foto_conclusao_url || null, concluidaPorId: r.concluida_por_id || null,
    conclusoes: conBy[r.id] || {},
    compra: { itens: itensBy[r.id] || [] },
  })).sort((a, b) => String(b.dataInicio || b.data || "").localeCompare(String(a.dataInicio || a.data || "")));
}

// Monta a linha para gravar na tabela "tarefas".
function tarefaRow(d) {
  const recorrente = d.tipo === "recorrente";
  return {
    titulo: d.ehCompra ? (String(d.titulo || "").trim() || "Compras") : String(d.titulo || "").trim(),
    descricao: d.descricao ? String(d.descricao).trim() : null,
    responsavel_id: d.responsavelId || null,
    tipo: d.tipo,
    freq: recorrente ? d.freq : null,
    dias: recorrente && d.freq === "semanal" ? (d.dias || []) : [],
    intervalo_semanas: parseInt(d.intervaloSemanas) || 1,
    data: d.tipo === "unica" ? (d.data || null) : null,
    data_inicio: recorrente ? (d.dataInicio || null) : null,
    hora_inicio: d.horaInicio || null,
    hora_fim: d.horaFim || null,
    imagens: Array.isArray(d.imagens) ? d.imagens : (d.imagemUrl ? [d.imagemUrl] : []),
    imagem_url: (Array.isArray(d.imagens) && d.imagens[0]) || d.imagemUrl || null,
    eh_compra: !!d.ehCompra,
    dar_entrada: d.ehCompra ? (d.darEntrada !== false) : true,
    setor: d.setor || null,
  };
}

// ---------- Base pré-cadastrada de produtos (usada só no primeiro acesso) ----------
function produtosSeed() {
  const out = [];
  const add = (categoria, arr, sub = false) => arr.forEach(([nome, unidade, subcategoria = ""]) => out.push({ nome, categoria, unidade, subcategoria: sub ? subcategoria : "" }));

  add("Supermercado", [
    ["Arroz", "kg"], ["Feijão carioca", "kg"], ["Feijão preto", "kg"], ["Açúcar", "kg"], ["Café", "kg"], ["Sal", "kg"],
    ["Farinha de trigo", "kg"], ["Farinha de mandioca", "kg"], ["Fubá", "kg"], ["Macarrão", "pct"], ["Óleo de soja", "un"],
    ["Azeite", "un"], ["Vinagre", "un"], ["Molho de tomate", "un"], ["Extrato de tomate", "un"], ["Leite", "L"],
    ["Leite em pó", "pct"], ["Leite condensado", "un"], ["Creme de leite", "un"], ["Manteiga", "un"], ["Margarina", "un"],
    ["Queijo mussarela", "kg"], ["Queijo prato", "kg"], ["Presunto", "kg"], ["Mortadela", "kg"], ["Ovos", "dz"],
    ["Pão de forma", "un"], ["Pão francês", "kg"], ["Biscoito cream cracker", "pct"], ["Bolacha recheada", "pct"],
    ["Cereal matinal", "pct"], ["Achocolatado em pó", "pct"], ["Sardinha em lata", "lata"], ["Atum em lata", "lata"],
    ["Milho verde em lata", "lata"], ["Ervilha em lata", "lata"], ["Maionese", "un"], ["Ketchup", "un"], ["Mostarda", "un"],
    ["Tempero pronto", "un"], ["Caldo de galinha", "cx"], ["Gelatina", "cx"], ["Fermento", "un"], ["Chocolate em barra", "barra"],
    ["Alho", "kg"], ["Cebola", "kg"], ["Batata", "kg"], ["Batata-doce", "kg"], ["Tomate", "kg"], ["Cenoura", "kg"],
    ["Mandioca", "kg"], ["Abóbora", "kg"], ["Pimentão", "kg"], ["Banana", "kg"], ["Maçã", "kg"], ["Laranja", "kg"],
    ["Limão", "kg"], ["Melancia", "un"], ["Mamão", "un"], ["Alface", "un"], ["Couve", "un"], ["Cheiro-verde", "un"],
    ["Frango", "kg"], ["Carne bovina", "kg"], ["Costela", "kg"], ["Linguiça", "kg"], ["Bacon", "kg"], ["Peixe", "kg"],
    ["Sabonete", "un"], ["Shampoo", "un"], ["Condicionador", "un"], ["Creme dental", "un"], ["Escova de dente", "un"],
    ["Papel higiênico", "fardo"], ["Desodorante", "un"], ["Papel toalha", "rolo"], ["Absorvente", "pct"],
    ["Lâmina de barbear", "un"], ["Álcool em gel", "un"], ["Cotonete", "cx"],
    ["Detergente", "un"], ["Sabão em pó", "kg"], ["Sabão em barra", "un"], ["Amaciante", "un"], ["Água sanitária", "L"],
    ["Desinfetante", "L"], ["Limpador multiuso", "un"], ["Esponja de aço", "pct"], ["Esponja de louça", "un"],
    ["Álcool líquido", "L"], ["Pano de chão", "un"], ["Vassoura", "un"], ["Rodo", "un"], ["Saco de lixo", "pct"],
    ["Inseticida", "un"], ["Papel filme", "rolo"], ["Papel alumínio", "rolo"], ["Guardanapo", "pct"], ["Fósforo", "cx"],
    ["Vela", "un"], ["Pilha AA", "cartela"], ["Pilha AAA", "cartela"], ["Ração para cão", "kg"], ["Ração para gato", "kg"],
  ]);

  add("Bebidas", [
    ["Água mineral 500ml", "un"], ["Água mineral 1,5L", "un"], ["Galão de água 20L", "un"], ["Refrigerante 2L", "un"],
    ["Refrigerante lata", "lata"], ["Guaraná 2L", "un"], ["Suco de caixinha", "un"], ["Suco concentrado", "un"],
    ["Cerveja lata", "lata"], ["Cerveja long neck", "un"], ["Cerveja 600ml", "un"], ["Vinho tinto", "un"],
    ["Vinho branco", "un"], ["Espumante", "un"], ["Cachaça", "un"], ["Whisky", "un"], ["Vodka", "un"], ["Gin", "un"],
    ["Energético", "lata"], ["Isotônico", "un"], ["Água de coco", "un"], ["Leite fermentado", "un"], ["Chá gelado", "un"],
    ["Água tônica", "un"], ["Café solúvel", "un"], ["Gelo", "saco"],
  ]);

  add("Combustível", [
    ["Gasolina comum", "L", "Gasolina"], ["Gasolina aditivada", "L", "Gasolina"],
    ["Diesel S10", "L", "Diesel"], ["Diesel S500", "L", "Diesel"], ["Arla 32", "L", "Diesel"],
    ["Gás de cozinha P13", "un", "Gás"], ["Gás de cozinha P20", "un", "Gás"], ["Gás de cozinha P45", "un", "Gás"],
  ], true);

  add("Material de manutenção", [
    ["Parafuso", "un"], ["Prego", "kg"], ["Bucha", "un"], ["Porca", "un"], ["Arruela", "un"], ["Fita isolante", "rolo"],
    ["Fita veda rosca", "rolo"], ["Cola instantânea", "un"], ["Cola de madeira", "un"], ["Silicone", "tubo"],
    ["Arame recozido", "kg"], ["Arame farpado", "rolo"], ["Tela de alambrado", "m"], ["Madeira pinus", "m"], ["Tábua", "un"],
    ["Sarrafo", "un"], ["Compensado", "un"], ["Cimento", "saco"], ["Areia", "saco"], ["Brita", "saco"], ["Cal", "saco"],
    ["Tijolo", "un"], ["Telha", "un"], ["Cano PVC", "m"], ["Conexão PVC", "un"], ["Torneira", "un"], ["Registro", "un"],
    ["Fio elétrico 2,5mm", "m"], ["Fio elétrico 4mm", "m"], ["Tomada", "un"], ["Interruptor", "un"], ["Disjuntor", "un"],
    ["Lâmpada LED", "un"], ["Lixa", "un"], ["Broca", "un"], ["Disco de corte", "un"], ["Rolo de pintura", "un"],
    ["Pincel", "un"], ["Tinta", "un"], ["Massa corrida", "un"], ["Verniz", "un"], ["Solvente", "L"], ["Estopa", "kg"],
    ["Corrente", "m"], ["Cadeado", "un"], ["Dobradiça", "un"], ["Fechadura", "un"], ["Mangueira", "m"],
    ["Abraçadeira", "un"], ["Eletroduto", "m"], ["Fita métrica", "un"], ["Serra", "un"], ["Luva de proteção", "par"],
  ]);

  return out;
}

// Volta do link "esqueci a senha" do e-mail. Lido ao carregar, antes de o Supabase limpar o endereço.
const HASH_INICIAL = window.location.hash || "";
const LINK_SENHA = /[#&]type=recovery(&|$)/.test(HASH_INICIAL);
const LINK_SENHA_VENCIDO = /[#&]error_code=/.test(HASH_INICIAL);
if (LINK_SENHA_VENCIDO) history.replaceState(null, "", window.location.pathname + window.location.search);

export default function App() {
  // --- Autenticação ---
  const [trocandoSenha, setTrocandoSenha] = useState(LINK_SENHA);
  // Quem ligou "Usar sem internet neste celular" abre na hora com a cópia guardada; a conferência vem por trás.
  const [copiaInicial] = useState(() => {
    const s = LINK_SENHA ? null : sessaoGuardada();
    return s ? { session: s, perfil: lerCopia(s.user.id)?.perfil } : {};
  });
  const [session, setSession] = useState(copiaInicial.perfil ? copiaInicial.session : undefined); // undefined = carregando; null = deslogado
  const [logandoQR, setLogandoQR] = useState(() => /[#&]v=/.test((typeof window !== "undefined" && window.location.hash) || ""));
  const [perfil, setPerfil] = useState(copiaInicial.perfil);   // undefined = carregando; "removido" = sem acesso; objeto = ok

  // --- Dados ---
  const [carregado, setCarregado] = useState(false);
  const [users, setUsers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [estoque, setEstoque] = useState({});
  const [movs, setMovs] = useState([]);

  // --- UI ---
  const [aba, setAba] = useState("tarefas");
  const [filtro, setFiltro] = useState("todas");
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState(null);
  const [infoAberto, setInfoAberto] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);
  const [temAtualizacao, setTemAtualizacao] = useState(false);
  const [semNet, setSemNet] = useState(false); // sem internet (o endereço do app não responde)
  const [falhaAcesso, setFalhaAcesso] = useState(false); // tem internet, mas o servidor não confirmou o perfil
  const semNetRef = useRef(false); semNetRef.current = semNet;
  // Gravações: sem internet avisa e não faz nada (nunca finge que salvou).
  const semNetAviso = () => { if (semNetRef.current) showToast("Sem internet: não foi salvo"); return semNetRef.current; };
  const [tema, setTema] = useState(() => (typeof document !== "undefined" && document.documentElement.dataset.theme === "dark") ? "dark" : "light");
  const alternarTema = () => { const novo = tema === "dark" ? "light" : "dark"; aplicarTema(novo); setTema(novo); };
  const [rota, setRota] = useState(() => (window.location.hash || "").replace(/^#/, ""));
  useEffect(() => { const h = () => setRota((window.location.hash || "").replace(/^#/, "")); window.addEventListener("hashchange", h); return () => window.removeEventListener("hashchange", h); }, []);
  const [produtosAberto, setProdutosAberto] = useState(false);
  const [avisos, setAvisos] = useState([]);

  const meIdRef = useRef(null);
  const timersRef = useRef({});
  const seedRef = useRef(false);

  const eu = perfil && typeof perfil === "object" ? perfil : null;
  const euId = eu?.id || null;
  const souAdmin = eu?.papel === "admin";
  // Editar/excluir: administrador pode tudo; colaborador só o que ele mesmo criou.
  const podeMexer = (t) => souAdmin || (!!euId && t.criadoPorId === euId);
  const souCrianca = eu?.papel === "crianca";
  const souVisitante = eu?.papel === "visitante";
  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 2600); };

  // Só com resposta do servidor (falha de rede não passa por aqui). null = sem perfil.
  const confirmarPerfil = useCallback((id, pf) => {
    perfilConfirmado(id, pf);
    setFalhaAcesso(false);
    setPerfil(!pf || pf.ativo === false ? "removido" : pf.papel === "visitante" && pf.expiraEm && Date.now() > pf.expiraEm ? "expirado" : pf);
  }, []);
  const carregarPerfil = useCallback(async () => {
    const id = meIdRef.current; if (!id) return;
    const { data, error } = await supabase.from("perfis").select("*").eq("id", id).maybeSingle();
    if (meIdRef.current !== id) return;
    if (error) setFalhaAcesso(true); else confirmarPerfil(id, data ? mapPerfil(data) : null);
  }, [confirmarPerfil]);

  // ---------- Recarregadores (usados no primeiro load e no realtime) ----------
  const reloadPerfis = useCallback(async () => {
    const { data, error } = await supabase.from("perfis").select("*").order("nome");
    if (error) return;
    const lista = (data || []).map(mapPerfil);
    setUsers(lista);
    // Se o meu próprio perfil sumiu ou foi desativado, cai para "Acesso removido".
    if (meIdRef.current) confirmarPerfil(meIdRef.current, lista.find((u) => u.id === meIdRef.current) || null);
  }, [confirmarPerfil]);

  const reloadProdutos = useCallback(async () => {
    const { data, error } = await supabase.from("produtos").select("*").order("nome");
    if (!error) setProdutos((data || []).map(mapProduto));
  }, []);

  const reloadEstoque = useCallback(async () => {
    const { data, error } = await supabase.from("estoque").select("*");
    if (error) return;
    const map = {};
    (data || []).forEach((r) => { map[r.produto_id] = Number(r.quantidade) || 0; });
    setEstoque(map);
  }, []);

  const reloadMovs = useCallback(async () => {
    const { data, error } = await supabase.from("movimentacoes").select("*").order("criado_em", { ascending: false }).limit(150);
    if (!error) setMovs((data || []).map(mapMov));
  }, []);

  const reloadTarefas = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      supabase.from("tarefas").select("*"),
      supabase.from("compra_itens").select("*"),
      supabase.from("conclusoes").select("*"),
    ]);
    if (a.error || b.error || c.error) return false;
    setTasks(buildTarefas(a.data, b.data, c.data));
    return true;
  }, []);

  // Evita "tempestade" de recargas quando chegam muitos eventos juntos (ex.: seed).
  const debounced = useCallback((key, fn, ms = 250) => {
    clearTimeout(timersRef.current[key]);
    timersRef.current[key] = setTimeout(fn, ms);
  }, []);

  // ---------- Sessão de login ----------
  useEffect(() => {
    const receber = (s, evento) => {
      if (s) { setSession(s); return; }
      // Sem rede para renovar, o Supabase também responde "sem sessão", mas o login continua guardado:
      // não desloga. Recusa de verdade (ou "Sair") apaga o login e chega como SIGNED_OUT.
      if (evento !== "SIGNED_OUT" && sessaoGuardada()) return;
      limparAparelho(); setSession(null);
    };
    supabase.auth.getSession().then(({ data }) => receber(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((evento, s) => receber(s, evento));
    return () => sub.subscription.unsubscribe();
  }, []);

  // ---------- Acesso por QR Code (visitante): loga sozinho a partir da hash #v= ----------
  useEffect(() => {
    const entrarPeloQR = () => {
      const m = (window.location.hash || "").match(/[#&]v=([^&]+)/);
      if (!m) return;
      let email = "", senha = "";
      try { const dec = atob(decodeURIComponent(m[1])); const i = dec.indexOf(":"); email = dec.slice(0, i); senha = dec.slice(i + 1); } catch { /* QR inválido */ }
      history.replaceState(null, "", window.location.pathname + window.location.search); // tira a credencial da URL
      if (!email || !senha) { setLogandoQR(false); return; }
      setLogandoQR(true);
      (async () => {
        // Se já tem alguém logado neste celular, confirma antes de trocar para o visitante.
        const { data } = await supabase.auth.getSession();
        if (data.session && !window.confirm("Atenção: este link é de VISITANTE e este celular já está com uma conta.\n\nSe continuar, a conta atual sai e este celular passa a ser do visitante. Para voltar, será preciso entrar de novo com e-mail e senha.\n\nTrocar para visitante?")) { setLogandoQR(false); return; }
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
        if (error) { setLogandoQR(false); window.alert("Este QR Code não vale mais. Peça um novo ao administrador do rancho."); }
      })();
    };
    entrarPeloQR();
    // Também quando o app já está aberto e o link só troca o endereço (#v=...).
    window.addEventListener("hashchange", entrarPeloQR);
    return () => window.removeEventListener("hashchange", entrarPeloQR);
  }, []);
  useEffect(() => { if (session) setLogandoQR(false); }, [session]);

  // ---------- Carrega o perfil da pessoa logada ----------
  useEffect(() => {
    if (session === undefined) return;
    if (!session) { setPerfil(null); meIdRef.current = null; setCarregado(false); return; }
    const id = session.user.id;
    contaEntrou(id);
    if (meIdRef.current && meIdRef.current !== id) { setPerfil(undefined); setCarregado(false); } // trocou de conta
    meIdRef.current = id;
    carregarPerfil();
  }, [session, carregarPerfil]);
  useEffect(() => { // o servidor não confirmou: tenta de novo de tempos em tempos
    if (!falhaAcesso) return;
    const t = setInterval(carregarPerfil, 15000);
    return () => clearInterval(t);
  }, [falhaAcesso, carregarPerfil]);
  // A internet voltou: confere o acesso e atualiza o que está na tela.
  const estavaSemNet = useRef(false);
  useEffect(() => {
    const voltou = estavaSemNet.current && !semNet; estavaSemNet.current = semNet;
    if (!voltou) return;
    // Parado na tela "Sem internet": recomeça (o Supabase demora mais de 1 min para tentar o login de novo sozinho).
    if (session === undefined || perfil === undefined || (!carregado && window.location.hash !== "#controle" && !souCrianca && !souVisitante)) { window.location.reload(); return; }
    carregarPerfil();
    if (carregado) { reloadPerfis(); reloadProdutos(); reloadEstoque(); reloadMovs(); reloadTarefas(); }
  }, [semNet]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Primeiro carregamento dos dados + Realtime ----------
  useEffect(() => {
    // Criança e visitante só usam o Controle: não carregam (nem veem) dados do app de tarefas.
    if (!eu || eu.papel === "crianca" || eu.papel === "visitante") return;
    let vivo = true;
    (async () => {
      // Semeia a base de produtos apenas se a tabela estiver vazia.
      if (!seedRef.current) {
        const { count, error } = await supabase.from("produtos").select("id", { count: "exact", head: true });
        seedRef.current = !error;
        if (!error && (count || 0) === 0) { // falha de rede não é "tabela vazia"
          await supabase.from("produtos").insert(produtosSeed());
        }
      }
      while (vivo) {
        const ok = (await Promise.all([reloadTarefas(), reloadPerfis(), reloadProdutos(), reloadEstoque(), reloadMovs()]))[0];
        if (!vivo) return;
        if (ok) { setCarregado(true); return; }
        await esperar(10000); // sem rede: não mostra lista vazia como se fosse a verdadeira
      }
    })();

    const ch = supabase.channel("rancho-abdalla")
      .on("postgres_changes", { event: "*", schema: "public", table: "tarefas" }, () => debounced("t", reloadTarefas))
      .on("postgres_changes", { event: "*", schema: "public", table: "compra_itens" }, () => debounced("t", reloadTarefas))
      .on("postgres_changes", { event: "*", schema: "public", table: "conclusoes" }, () => debounced("t", reloadTarefas))
      .on("postgres_changes", { event: "*", schema: "public", table: "produtos" }, () => debounced("p", reloadProdutos))
      .on("postgres_changes", { event: "*", schema: "public", table: "estoque" }, () => debounced("e", reloadEstoque))
      .on("postgres_changes", { event: "*", schema: "public", table: "movimentacoes" }, () => debounced("m", reloadMovs))
      .on("postgres_changes", { event: "*", schema: "public", table: "perfis" }, () => debounced("u", reloadPerfis))
      .subscribe();

    return () => { vivo = false; supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [euId]);

  // "local": sai só deste aparelho. O padrão ("global") derrubava a mesma conta em todos
  // os outros celulares — ex.: o QR do visitante aberto em dois aparelhos.
  const sair = async () => {
    limparAparelho();
    await Promise.race([supabase.auth.signOut({ scope: "local" }), esperar(semNet ? 300 : 4000)]);
    // Sem internet o Supabase não conclui a saída: apaga o login daqui e recomeça.
    if (sessaoGuardada()) { apagarSessaoGuardada(); window.location.reload(); return; }
    setPerfil(null);
  };

  // Visitante: se o prazo vencer com o app aberto, bloqueia na hora.
  useEffect(() => {
    if (!eu?.expiraEm) return;
    const conferir = () => { if (Date.now() > eu.expiraEm) setPerfil("expirado"); };
    conferir();
    const iv = setInterval(conferir, 60000);
    return () => clearInterval(iv);
  }, [eu?.expiraEm]);

  // ---------- Lembretes locais (15 min antes) ----------
  // Cada lembrete avisa uma vez por dia: dispensar no X não faz ele voltar.
  const avisadosRef = useRef(new Set());
  useEffect(() => {
    if (!carregado || !euId) return;
    const check = () => {
      const agora = new Date(); const iso = hojeISO();
      tasks.forEach((t) => {
        if (!t.horaInicio || t.responsavelId !== euId) return;
        if (!aplicaHoje(t, iso) || isConcluida(t, iso)) return;
        const [h, m] = t.horaInicio.split(":").map(Number);
        const inicio = new Date(); inicio.setHours(h, m, 0, 0);
        const diff = (inicio - agora) / 60000;
        const chave = t.id + ":" + iso;
        if (diff <= 15 && diff >= -1 && !avisadosRef.current.has(chave)) {
          avisadosRef.current.add(chave);
          setAvisos((p) => [...p, { id: t.id, titulo: t.titulo, hora: t.horaInicio }]);
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            const titulo = "Abdalla Home — tarefa em breve", corpo = `${t.titulo} às ${t.horaInicio}`;
            // No Android, "new Notification" não funciona: a notificação precisa sair pelo service worker.
            // Mesma "tag" do push do servidor, então as duas não aparecem repetidas.
            const porSW = navigator.serviceWorker?.ready.then((reg) => reg.showNotification(titulo, { body: corpo, icon: "./icon-192.png", tag: "tarefa-" + t.id }));
            if (!porSW) { try { new Notification(titulo, { body: corpo }); } catch { /* sem suporte */ } }
          }
        }
      });
    };
    check(); const iv = setInterval(check, 30000); return () => clearInterval(iv);
  }, [carregado, tasks, euId]);

  // Se deixar de ser admin (ex.: rebaixado em tempo real), sai das abas restritas.
  useEffect(() => {
    if (!souAdmin && (aba === "painel" || (aba === "equipe" && !eu?.podeGerarVisitante))) setAba("tarefas");
  }, [souAdmin, aba]);

  // Ativa os lembretes: pede permissão e inscreve ESTE aparelho para receber avisos
  // mesmo com o app fechado (web push). A inscrição fica salva em "push_subs".
  // ---------- Aviso de nova versão ----------
  // Confere o version.json publicado; se o número for diferente do que está
  // rodando, mostra a barra "Atualizar" (ao entrar, ao voltar ao app e de tempos
  // em tempos). Não roda em desenvolvimento (sem version.json). Também serve para
  // saber se há internet: se o endereço do app não responde, está sem.
  useEffect(() => {
    if (APP_BUILD === "dev") return;
    let vivo = true, relogio, vez = 0;
    const conferir = async () => {
      clearTimeout(relogio); const minha = ++vez;
      let semRede = false;
      try {
        const r = await fetch(import.meta.env.BASE_URL + "version.json?ts=" + Date.now(), { cache: "no-store", signal: AbortSignal.timeout?.(5000) });
        const j = r.ok ? await r.json() : null;
        if (vivo && j?.id && j.id !== APP_BUILD) setTemAtualizacao(true);
      } catch { semRede = true; }
      if (!vivo || minha !== vez) return; // só vale a conferência mais recente
      setSemNet(semRede);
      relogio = setTimeout(conferir, semRede ? 15000 : 5 * 60 * 1000);
    };
    conferir();
    const aoVoltar = () => { if (document.visibilityState === "visible") conferir(); };
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("online", conferir); window.addEventListener("offline", conferir);
    return () => { vivo = false; clearTimeout(relogio); document.removeEventListener("visibilitychange", aoVoltar); window.removeEventListener("online", conferir); window.removeEventListener("offline", conferir); };
  }, []);

  // Família (quem tem o Controle e não é colaborador): o app abre direto no Controle da Casa.
  const abriuControle = useRef(false);
  useEffect(() => {
    if (abriuControle.current || !eu) return;
    abriuControle.current = true;
    if (!window.location.hash && eu.papel !== "colaborador" && (eu.podeControle || eu.podeGerirControle)) window.location.hash = "controle";
  }, [eu]);

  const atualizarAgora = async () => {
    // A versão guardada para abrir sem internet fica até o service worker novo terminar de baixar a dele.
    try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.update(); } catch { /* ok */ }
    // Recarrega furando o cache do navegador (URL única).
    window.location.href = import.meta.env.BASE_URL + "?v=" + Date.now() + window.location.hash;
  };

  // ---------- Mutações (gravam no Supabase; o realtime propaga aos outros) ----------
  async function salvarTarefa(dados) {
    if (semNetAviso()) return;
    const row = tarefaRow(dados);
    if (dados.id) {
      const { error } = await supabase.from("tarefas").update(row).eq("id", dados.id);
      if (error) { showToast("Não consegui salvar: " + error.message); return; }
      if (dados.ehCompra) {
        const del = await supabase.from("compra_itens").delete().eq("tarefa_id", dados.id);
        const itens = itensDaCompra(dados).filter((i) => i.produtoId && parseFloat(i.quantidade) > 0);
        const ins = itens.length ? await supabase.from("compra_itens").insert(itens.map((i) => ({ tarefa_id: dados.id, produto_id: i.produtoId, quantidade: parseFloat(i.quantidade) }))) : { error: null };
        if (del.error || ins.error) { showToast("Salvei a compra, mas os itens deram erro: " + (del.error || ins.error).message); reloadTarefas(); return; }
      }
      showToast("Tarefa atualizada");
    } else {
      const { data, error } = await supabase.from("tarefas").insert({ ...row, criado_por_id: euId, status: "pendente" }).select().single();
      if (error) { showToast("Não consegui criar: " + error.message); return; }
      if (dados.ehCompra) {
        const itens = itensDaCompra(dados).filter((i) => i.produtoId && parseFloat(i.quantidade) > 0);
        const ins = itens.length ? await supabase.from("compra_itens").insert(itens.map((i) => ({ tarefa_id: data.id, produto_id: i.produtoId, quantidade: parseFloat(i.quantidade) }))) : { error: null };
        if (ins.error) { showToast("Criei a compra, mas os itens deram erro: " + ins.error.message); reloadTarefas(); setModal(null); return; }
      }
      showToast("Tarefa criada");
    }
    reloadTarefas();
    setModal(null);
  }

  async function concluirTarefa(t, fotoUrl) {
    if (semNetAviso()) return;
    const iso = hojeISO();
    const { error } = t.tipo === "unica"
      ? await supabase.from("tarefas").update({ status: "concluida", concluida_em: new Date().toISOString(), foto_conclusao_url: fotoUrl || t.fotoConclusaoUrl || null, concluida_por_id: euId }).eq("id", t.id)
      : await supabase.from("conclusoes").upsert({ tarefa_id: t.id, data: iso, user_id: euId, foto_url: fotoUrl || null }, { onConflict: "tarefa_id,data" });
    if (error) { showToast("Não consegui concluir: " + error.message); return; }
    const itensC = t.ehCompra ? itensDaCompra(t) : [];
    if (itensC.length && t.darEntrada !== false) {
      // Só entra no estoque na PRIMEIRA conclusão desta compra. A "reserva" é atômica:
      // só quem virar a marca de não-aplicado para aplicado dá a entrada. Evita estoque
      // em dobro com dois toques rápidos ou dois celulares ao mesmo tempo.
      const { data: reserva, error: eRes } = await supabase.from("tarefas").update({ estoque_aplicado: true }).eq("id", t.id).or("estoque_aplicado.is.null,estoque_aplicado.eq.false").select("id");
      if (eRes) showToast("Compra concluída, mas não consegui lançar no estoque: " + eRes.message);
      else if (reserva && reserva.length) {
        if (await aplicarMovimentos(itensC.map((it) => ({ produtoId: it.produtoId, quantidade: it.quantidade })), "entrada", "compra")) showToast(itensC.length === 1 ? "Compra concluída • item no estoque" : `Compra concluída • ${itensC.length} itens no estoque`);
      } else {
        showToast("Compra concluída (já estava no estoque)");
      }
    } else if (t.ehCompra) {
      showToast(itensC.length && t.darEntrada === false ? "Compra concluída (sem entrada no estoque)" : "Compra concluída ✓");
    } else showToast("Tarefa concluída ✓");
    setAvisos((p) => p.filter((a) => a.id !== t.id));
    reloadTarefas();
  }

  async function reabrir(t) {
    if (semNetAviso()) return;
    const iso = hojeISO();
    const { error } = t.tipo === "unica"
      ? await supabase.from("tarefas").update({ status: "pendente", concluida_em: null, concluida_por_id: null }).eq("id", t.id)
      : await supabase.from("conclusoes").delete().eq("tarefa_id", t.id).eq("data", iso);
    if (error) showToast("Não consegui reabrir: " + error.message);
    reloadTarefas();
  }

  async function excluirTarefa(id) {
    if (semNetAviso()) return;
    await supabase.from("compra_itens").delete().eq("tarefa_id", id);
    await supabase.from("conclusoes").delete().eq("tarefa_id", id);
    const { error } = await supabase.from("tarefas").delete().eq("id", id);
    reloadTarefas();
    showToast(error ? "Não consegui excluir: " + error.message : "Tarefa excluída");
  }

  async function trocarResponsavel(t, novoId) {
    if (semNetAviso()) return;
    const { error } = await supabase.from("tarefas").update({ responsavel_id: novoId || null }).eq("id", t.id);
    reloadTarefas();
    showToast(error ? "Não consegui trocar: " + error.message : "Responsável alterado");
  }

  // Movimenta o estoque. Caminho principal: função "mover_estoque" no banco, que faz a
  // conta de uma vez só (dois celulares ao mesmo tempo não se apagam). Se ela ainda não
  // existir no banco, usa o cálculo antigo aqui no app.
  async function aplicarMovimento(produtoId, tipo, quantidade, origem) {
    const qtd = Math.abs(parseFloat(quantidade) || 0);
    if (!produtoId || qtd <= 0) return false;
    return aplicarMovimentos([{ produtoId, quantidade: qtd }], tipo, origem);
  }

  async function aplicarMovimentos(lista, tipo, origem) {
    const validos = (lista || []).filter((m) => m.produtoId && (parseFloat(m.quantidade) || 0) > 0);
    if (!validos.length || semNetAviso()) return false; // true = gravou tudo
    let semFuncao = false, ok = true;
    for (const m of validos) {
      const { error } = await supabase.rpc("mover_estoque", { p_produto: m.produtoId, p_tipo: tipo, p_qtd: Math.abs(parseFloat(m.quantidade)), p_origem: origem || "manual" });
      if (error?.code === "PGRST202") { semFuncao = true; break; } // função ainda não criada no banco
      if (error) { showToast("Não consegui atualizar o estoque: " + error.message); ok = false; break; }
    }
    if (semFuncao) ok = await aplicarMovimentosNoApp(validos, tipo, origem);
    reloadEstoque(); reloadMovs();
    return ok;
  }

  // Cálculo antigo (lê, soma e grava) — só usado enquanto "mover_estoque" não existir.
  async function aplicarMovimentosNoApp(validos, tipo, origem) {
    const ids = [...new Set(validos.map((m) => m.produtoId))];
    const { data, error: eLer } = await supabase.from("estoque").select("produto_id, quantidade").in("produto_id", ids);
    if (eLer) { showToast("Não consegui atualizar o estoque: " + eLer.message); return false; } // sem ler, a conta sairia do zero
    const cur = {}; (data || []).forEach((r) => { cur[r.produto_id] = Number(r.quantidade) || 0; });
    const ups = {}; const novasMovs = [];
    validos.forEach((m) => {
      const qtd = Math.abs(parseFloat(m.quantidade) || 0);
      const base = ups[m.produtoId] != null ? ups[m.produtoId] : (cur[m.produtoId] || 0);
      ups[m.produtoId] = tipo === "saida" ? Math.max(0, base - qtd) : base + qtd;
      novasMovs.push({ produto_id: m.produtoId, tipo, qtd, origem: origem || "manual", user_id: euId });
    });
    const { error } = await supabase.from("estoque").upsert(Object.entries(ups).map(([produto_id, quantidade]) => ({ produto_id, quantidade })), { onConflict: "produto_id" });
    if (error) { showToast("Não consegui atualizar o estoque: " + error.message); return false; }
    if (novasMovs.length) await supabase.from("movimentacoes").insert(novasMovs);
    return true;
  }

  function saidaRapida(p) {
    Dialog.prompt({ titulo: "Registrar saída", mensagem: "Quanto saiu de " + p.nome + "? (" + p.unidade + ")", valor: "", inputType: "number", okLabel: "Registrar saída" }).then((v) => {
      const q = parseFloat(v);
      if (v !== null && v !== "" && q > 0) aplicarMovimento(p.id, "saida", q, "manual").then((ok) => { if (ok) showToast("Saída: " + q + " " + p.unidade + " de " + p.nome); });
    });
  }

  async function cadastrarProduto(p) {
    if (semNetAviso()) return null;
    const { data, error } = await supabase.from("produtos").insert({ nome: p.nome, categoria: p.categoria, subcategoria: p.subcategoria || "", unidade: p.unidade }).select().single();
    if (error || !data) { showToast("Erro ao cadastrar produto"); return null; }
    reloadProdutos();
    return mapProduto(data);
  }
  async function removerProduto(id) {
    if (semNetAviso()) return;
    await supabase.from("estoque").delete().eq("produto_id", id);
    await supabase.from("produtos").delete().eq("id", id);
    reloadProdutos(); reloadEstoque();
  }
  async function renomearProduto(id, nome) {
    if (semNetAviso()) return;
    await supabase.from("produtos").update({ nome }).eq("id", id);
    reloadProdutos();
  }
  async function ajustarEstoque(produtoId, valor) {
    if (semNetAviso()) return;
    await supabase.from("estoque").upsert({ produto_id: produtoId, quantidade: Math.max(0, valor) }, { onConflict: "produto_id" });
    reloadEstoque();
  }

  // Barra "Nova versão" (bottom: altura acima da barra de abas; no Controle não há abas).
  const barraAtualizar = (bottom) => temAtualizacao && (
    <div style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom, width: "calc(100% - 24px)", maxWidth: 436, background: C.pastoEsc, color: "#fff", borderRadius: 14, padding: "10px 12px", zIndex: 65, boxShadow: "0 8px 22px #0004", display: "flex", alignItems: "center", gap: 10 }}>
      <RefreshCw size={18} style={{ flexShrink: 0 }} />
      <div className="flex-1" style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.2 }}>Nova versão disponível</div>
      <button onClick={() => setTemAtualizacao(false)} title="Agora não" style={{ color: "#ffffffcc", padding: 4 }}><X size={18} /></button>
      <button onClick={atualizarAgora} style={{ background: C.card, color: C.pastoEsc, borderRadius: 10, padding: "8px 16px", fontWeight: 700, fontSize: 14 }}>Atualizar</button>
    </div>
  );

  // ---------- Telas de porta de entrada ----------
  if (session && trocandoSenha) return <TrocarSenhaScreen onPronto={() => setTrocandoSenha(false)} />;
  const semServidor = semNet || falhaAcesso;
  if (session === undefined || perfil === undefined) return semServidor ? <TelaSemInternet semNet={semNet} /> : <TelaCarregando />;
  if (!session) return logandoQR ? <TelaCarregando /> : (<><LoginScreen /><InstalarPrompt /><DialogHost /></>);
  if (perfil === "removido") return (<><AcessoRemovido onSair={sair} /><DialogHost /></>);
  if (perfil === "expirado") return (<><AcessoExpirado onSair={sair} /><DialogHost /></>);
  // Criança e visitante: só o Controle da Casa, sem o app de tarefas (nem carregam os dados dele).
  if (souCrianca || souVisitante) {
    return (<><ControleApp eu={eu} semNet={semNet} onSair={sair} />{barraAtualizar(16)}</>);
  }
  // App separado de Controle da Casa (mesmo login), aberto por #controle.
  if (rota === "controle") {
    return (<>{barraAtualizar(16)}{(eu?.podeControle || eu?.podeGerirControle)
      ? <ControleApp eu={eu} semNet={semNet} onVoltar={() => { window.location.hash = ""; }} onSair={sair}
          onEquipe={souAdmin || eu?.podeGerarVisitante ? () => { setAba("equipe"); window.location.hash = ""; } : null}
          podeSobre={souAdmin} />
      : <ControleSemAcesso onVoltar={() => { window.location.hash = ""; }} />}</>);
  }

  if (!carregado) return semServidor ? <TelaSemInternet semNet={semNet} onControle={eu?.podeControle || eu?.podeGerirControle ? () => { window.location.hash = "controle"; } : null} /> : <TelaCarregando />;

  const ABAS = [
    { id: "tarefas", nome: "Tarefas", icon: ListTodo },
    { id: "agenda", nome: "Agenda", icon: CalendarDays },
    { id: "compras", nome: "Compras", icon: ShoppingCart },
    { id: "estoque", nome: "Estoque", icon: Package },
    ...(souAdmin ? [{ id: "painel", nome: "Painel", icon: BarChart3 }] : []), // Equipe fica no menu ⋮
  ];

  return (
    <div style={{ background: C.tela, minHeight: "100vh", fontFamily: "system-ui, -apple-system, sans-serif", color: C.terra }}>
      <div className="mx-auto" style={{ maxWidth: 460, position: "relative", minHeight: "100vh", paddingBottom: "calc(88px + env(safe-area-inset-bottom))" }}>

        {/* Cabeçalho fixo no alto (não rola com a tela). */}
        <header style={{ background: C.cabecalho, color: "#fff", padding: "14px 16px 14px", borderBottomLeftRadius: 22, borderBottomRightRadius: 22, position: "sticky", top: 0, zIndex: 45 }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {/* Ícone de localização: leva ao Controle da Casa (quem tem acesso). */}
              {(eu?.podeControle || eu?.podeGerirControle)
                ? <button onClick={() => { window.location.hash = "controle"; }} title="Ir para o Controle da Casa" aria-label="Ir para o Controle da Casa" style={{ background: "#ffffff22", borderRadius: 12, padding: 7, display: "flex", color: "#fff" }}><MapPin size={20} /></button>
                : <div style={{ background: "#ffffff22", borderRadius: 12, padding: 7 }}><MapPin size={20} /></div>}
              <div><div className="font-bold text-lg leading-tight">Abdalla Home</div><div style={{ color: "#ffffffcc" }} className="text-xs leading-tight">Rancho Abdalla</div></div>
            </div>
            <div className="flex items-center gap-2">
              <BotaoTempo eu={eu} />
              <MenuPontinhos aberto={menuAberto} setAberto={setMenuAberto} itens={[
                ...(!estaInstalado() ? [{ key: "inst", icon: ArrowDownToLine, cor: C.pasto, txt: "Instalar app", on: () => _installOpen.fn && _installOpen.fn() }] : []),
                ...(souAdmin || eu?.podeGerarVisitante ? [{ key: "equipe", icon: Users, cor: C.pasto, txt: "Equipe", on: () => setAba("equipe") }] : []),
                { key: "tema", icon: tema === "dark" ? Sun : Moon, cor: C.ambar, txt: tema === "dark" ? "Modo claro" : "Modo noturno", on: alternarTema },
                ...(souAdmin ? [{ key: "sobre", icon: Info, cor: C.lago, txt: "Sobre a propriedade", on: () => setInfoAberto(true) }] : []),
                { key: "sair", icon: LogOut, cor: C.vermelho, txt: "Sair", on: async () => { if (await Dialog.confirm({ titulo: "Sair", mensagem: "Deseja sair desta conta?", okLabel: "Sair" })) sair(); } },
              ]} />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2" style={{ background: "#ffffff1a", borderRadius: 12, padding: "8px 12px" }}>
            {souAdmin ? <Star size={16} /> : <User size={16} />}
            <div className="flex-1"><div className="text-xs" style={{ color: "#ffffffbb" }}>Conectado como</div><div className="font-bold leading-tight">{eu.nome} <span style={{ color: "#ffffffbb", fontWeight: 500, fontSize: 12 }}>· {papelLabel(eu.papel)}</span></div></div>
          </div>
        </header>

        {semNet && (
          <div role="status" className="mx-3 mt-3 p-3 flex items-center gap-2 text-sm" style={{ background: C.ambarClaro, border: `1px solid ${alfa(C.ambar, 33)}`, borderRadius: 12 }}>
            <WifiOff size={18} style={{ color: C.ambar, flexShrink: 0 }} /><div><b>Sem internet.</b> A lista pode estar desatualizada e nada novo será salvo até ela voltar.</div>
          </div>
        )}
        {avisos.length > 0 && (
          <div className="px-3 pt-3">
            {avisos.map((a) => (
              <div key={a.id} style={{ background: C.ambarClaro, border: `1px solid ${alfa(C.ambar, 33)}`, borderRadius: 12 }} className="p-3 mb-2 flex items-center gap-2">
                <Bell size={18} style={{ color: C.ambar }} /><div className="flex-1 text-sm"><b>Começa às {a.hora}:</b> {a.titulo}</div>
                <button onClick={() => setAvisos((p) => p.filter((x) => x.id !== a.id))}><X size={16} style={{ color: C.cinza }} /></button>
              </div>
            ))}
          </div>
        )}

        <main className="px-3 pt-3">
          {aba === "tarefas" && <TarefasView {...{ tasks, users, euId, souAdmin, meuSetor: eu?.setor || "", filtro, setFiltro, podeMexer, onConcluir: (t) => setModal({ tipo: "concluir", task: t }), onReabrir: reabrir, onEditar: (t) => setModal({ tipo: "tarefa", task: t }), onExcluir: excluirTarefa, onTrocar: trocarResponsavel, onAbrir: (t) => setModal({ tipo: "detalhe", task: t }) }} />}
          {aba === "agenda" && <AgendaView {...{ tasks, users, souAdmin, meuSetor: eu?.setor || "", euId }} />}
          {aba === "compras" && <ComprasView {...{ tasks, produtos, podeMexer, onConcluir: (t) => setModal({ tipo: "concluir", task: t }), onEditar: (t) => setModal({ tipo: "tarefa", task: t }), onExcluir: excluirTarefa, onReabrir: reabrir, onAbrir: (t) => setModal({ tipo: "detalhe", task: t }) }} />}
          {aba === "estoque" && <EstoqueView {...{ produtos, estoque, movs, users, onAjustar: ajustarEstoque, onAbrirProdutos: () => setProdutosAberto(true), onMovimento: (mv) => setModal({ tipo: "movimento", mov: mv }), onSaidaRapida: saidaRapida }} />}
          {aba === "painel" && souAdmin && <PainelView {...{ tasks, users }} />}
          {/* Admin com "Pode mexer na equipe" desligado vê a Equipe como quem só gera visitante. */}
          {aba === "equipe" && (souAdmin || eu?.podeGerarVisitante) && <EquipeView {...{ users, souAdmin: souAdmin && eu?.podeGerirEquipe !== false, euId, showToast, onRecarregar: reloadPerfis }} />}
        </main>

        {(aba === "tarefas" || aba === "compras" || aba === "agenda") && (
          <button onClick={() => setModal({ tipo: "tarefa", task: null, ehCompra: aba === "compras" })} style={{ position: "fixed", right: "max(16px, calc(50% - 214px))", bottom: 100, background: C.pasto, color: "#fff", borderRadius: 999, padding: "14px 20px", boxShadow: "0 6px 18px #2f7d4f66", fontWeight: 700, display: "flex", alignItems: "center", gap: 7, zIndex: 30 }}><Plus size={20} /> {aba === "compras" ? "Nova compra" : "Nova tarefa"}</button>
        )}

        <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: C.card, borderTop: `1px solid ${C.linha}`, zIndex: 40 }}>
          <div className="mx-auto flex" style={{ maxWidth: 460 }}>
            {ABAS.map((a) => {
              const Ic = a.icon; const ativo = aba === a.id;
              const badge = a.id === "compras" ? tasks.filter((t) => t.ehCompra && !isConcluida(t)).length : 0;
              return (
                <button key={a.id} onClick={() => setAba(a.id)} className="flex-1 flex flex-col items-center justify-center" style={{ padding: "9px 0 12px", color: ativo ? C.pasto : C.cinzaClaro, position: "relative" }}>
                  <Ic size={22} strokeWidth={ativo ? 2.4 : 2} /><span style={{ fontSize: 11, fontWeight: ativo ? 700 : 500, marginTop: 2 }}>{a.nome}</span>
                  {badge > 0 && <span style={{ position: "absolute", top: 4, right: "50%", marginRight: -22, background: C.vermelho, color: "#fff", borderRadius: 999, fontSize: 10, fontWeight: 700, minWidth: 17, height: 17, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px" }}>{badge}</span>}
                </button>
              );
            })}
          </div>
        </nav>

        {modal?.tipo === "tarefa" && <TarefaModal {...{ task: modal.task, users, eu, produtos, ehCompraInicial: modal.ehCompra, onCadastrarProduto: cadastrarProduto, showToast, onFechar: () => setModal(null), onSalvar: salvarTarefa }} />}
        {modal?.tipo === "detalhe" && <DetalheTarefaModal {...{ t: modal.task, users, produtos, podeEditar: podeMexer(modal.task), onFechar: () => setModal(null), onEditar: (t) => setModal({ tipo: "tarefa", task: t }) }} />}
        {modal?.tipo === "concluir" && <ConcluirModal {...{ task: modal.task, produtos, showToast, onFechar: () => setModal(null), onConfirmar: (fotoUrl) => { concluirTarefa(modal.task, fotoUrl); setModal(null); } }} />}
        {infoAberto && <InfoModal eu={eu} onFechar={() => setInfoAberto(false)} />}
        {produtosAberto && <ProdutosModal {...{ produtos, onCadastrar: cadastrarProduto, onRemover: removerProduto, onRenomear: renomearProduto, onFechar: () => setProdutosAberto(false) }} />}
        {modal?.tipo === "movimento" && <MovimentoModal {...{ tipo: modal.mov, produtos, estoque, onFechar: () => setModal(null), onAplicar: async (lista) => { if (!(await aplicarMovimentos(lista, modal.mov, "manual"))) return; showToast((modal.mov === "saida" ? "Saída" : "Entrada") + " registrada (" + lista.length + (lista.length === 1 ? " item" : " itens") + ")"); setModal(null); } }} />}

        {toast && <div style={{ position: "fixed", bottom: 96, left: "50%", transform: "translateX(-50%)", background: C.terra, color: C.card, padding: "10px 18px", borderRadius: 999, fontSize: 14, fontWeight: 600, zIndex: 60, boxShadow: "0 4px 14px #0003", whiteSpace: "nowrap" }}>{toast}</div>}
        {barraAtualizar(74)}
        <InstalarPrompt />
        <DialogHost />
      </div>
    </div>
  );
}

/* ===================== TELAS DE ENTRADA ===================== */
function TelaCarregando() {
  return (<div style={{ background: C.bg, color: C.terra, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, sans-serif" }}><div className="text-center"><div style={{ color: C.pasto }} className="font-bold text-2xl">Abdalla Home</div><div style={{ color: C.cinza }} className="text-sm mt-1">Carregando…</div></div></div>);
}

// Não deu para falar com o servidor. Não é "sem acesso": o login continua guardado neste aparelho.
function TelaSemInternet({ semNet, onControle }) {
  return (
    <div style={{ background: C.bg, minHeight: "100vh", fontFamily: "system-ui, sans-serif", color: C.terra, display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <div className="mx-auto w-full px-5 text-center" style={{ maxWidth: 400 }}>
        <div style={{ background: C.ambarClaro, borderRadius: 18, width: 66, height: 66, display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }}><WifiOff size={30} style={{ color: C.ambar }} /></div>
        <div className="font-bold text-2xl">{semNet ? "Sem internet" : "O servidor não respondeu"}</div>
        <div style={{ color: C.cinza }} className="text-sm mt-2 px-2">{onControle
          ? "Tarefas, compras e estoque precisam de internet. O Controle da Casa você pode tentar abrir pelo Wi-Fi do rancho."
          : "Seu login continua guardado e o app tenta de novo sozinho. Para abrir o Controle sem internet, é preciso ligar antes, com internet, a opção \"Usar sem internet\" no menu ⋮ do Controle (só para a família)."}</div>
        {onControle && <button onClick={onControle} style={{ marginTop: 22, width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16 }}>Abrir o Controle da Casa</button>}
        <button onClick={() => window.location.reload()} style={{ marginTop: 10, width: "100%", color: C.pasto, padding: 14, fontWeight: 700, fontSize: 15 }}>Tentar de novo</button>
      </div>
    </div>
  );
}

function LoginScreen() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [entrando, setEntrando] = useState(false);
  const [esqueci, setEsqueci] = useState(false); // tela "Esqueci a senha"
  const [enviado, setEnviado] = useState(false);
  const mudarTela = (v) => { setEsqueci(v); setEnviado(false); setErro(""); };
  const pedirLink = async (e) => {
    e?.preventDefault();
    if (!email.trim()) return;
    setEntrando(true); setErro("");
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: new URL(import.meta.env.BASE_URL, window.location.href).href });
    setEntrando(false);
    if (!error) setEnviado(true);
    else if (error.status === 429) setErro("Muitos pedidos seguidos. Espere alguns minutos e tente de novo.");
    else setErro("Não consegui enviar o e-mail. Peça uma senha nova ao administrador do rancho.");
  };
  const entrar = async (e) => {
    e?.preventDefault();
    if (!email.trim() || !senha) return;
    setEntrando(true); setErro("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha });
    if (error) setErro(/invalid login/i.test(error.message) ? "E-mail ou senha incorretos." : error.status === 0 || !navigator.onLine ? "Sem internet. Para entrar na conta é preciso estar conectado." : "Não foi possível entrar: " + error.message);
    setEntrando(false);
  };
  return (
    <div style={{ background: C.bg, minHeight: "100vh", fontFamily: "system-ui, sans-serif", color: C.terra, display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <form onSubmit={esqueci ? pedirLink : entrar} className="mx-auto w-full px-5" style={{ maxWidth: 400 }}>
        <div className="text-center mb-6">
          <div style={{ background: C.pastoEsc, borderRadius: 18, width: 62, height: 62, display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 14 }}><MapPin size={30} color="#fff" /></div>
          <div className="font-bold text-2xl" style={{ color: C.pastoEsc }}>Abdalla Home</div>
          <div style={{ color: C.cinza }} className="text-sm mt-1">{esqueci ? "Digite seu e-mail para receber o link e criar uma senha nova." : "Entre com seu e-mail e senha do Rancho Abdalla."}</div>
        </div>
        {LINK_SENHA_VENCIDO && !esqueci && <div style={{ background: C.ambarClaro, color: C.terra, borderRadius: 12, padding: 12, fontSize: 14 }} className="mb-3">Este link de senha venceu ou já foi usado. Toque em "Esqueci a senha" para receber outro.</div>}
        {enviado ? (<>
          <div role="status" style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14, padding: 16, fontSize: 14.5, lineHeight: 1.45 }}>
            <div className="font-bold mb-1" style={{ color: C.pasto, fontSize: 16 }}>Confira seu e-mail</div>
            Se <b style={{ wordBreak: "break-all" }}>{email.trim()}</b> tiver cadastro, o link chega em alguns minutos. Olhe também o spam.
            <div style={{ color: C.cinza }} className="mt-2">Não chegou? Peça uma senha nova ao administrador do rancho.</div>
          </div>
          <button type="button" onClick={() => mudarTela(false)} style={{ width: "100%", color: C.pasto, padding: 14, fontWeight: 700, fontSize: 15 }}>Voltar para o login</button>
        </>) : (<>
        <div style={lblSt}>E-mail</div>
        <div style={{ position: "relative", marginBottom: 12 }}>
          <Mail size={16} style={{ position: "absolute", left: 11, top: 13, color: C.cinzaClaro }} />
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" style={{ ...inpSt, paddingLeft: 34 }} />
        </div>
        {!esqueci && <><div style={lblSt}>Senha</div>
        <div style={{ position: "relative", marginBottom: 8 }}>
          <KeyRound size={16} style={{ position: "absolute", left: 11, top: 13, color: C.cinzaClaro }} />
          <input type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Sua senha" style={{ ...inpSt, paddingLeft: 34 }} />
        </div></>}
        {erro && <div style={{ color: C.vermelho, fontSize: 13 }} className="mb-2">{erro}</div>}
        {(() => { const travado = entrando || !email.trim() || (!esqueci && !senha); return (
          <button type="submit" disabled={travado} style={{ width: "100%", background: travado ? C.cinzaClaro : C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16, marginTop: 6 }}>{esqueci ? (entrando ? "Enviando…" : "Enviar link") : entrando ? "Entrando…" : "Entrar"}</button>
        ); })()}
        <button type="button" onClick={() => mudarTela(!esqueci)} style={{ width: "100%", color: C.pasto, padding: 14, fontWeight: 700, fontSize: 15 }}>{esqueci ? "Voltar para o login" : "Esqueci a senha"}</button>
        </>)}
        <div style={{ color: C.cinzaClaro, fontSize: 11.5 }} className="text-center mt-1 flex items-center justify-center gap-1"><Lock size={12} /> O acesso é liberado pelo administrador do rancho.</div>
      </form>
    </div>
  );
}

// Aberta pelo link do e-mail "esqueci a senha": a pessoa já chega identificada e só cria a senha nova.
function TrocarSenhaScreen({ onPronto }) {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const salvar = async (e) => {
    e.preventDefault();
    if (senha.length < 6) { setErro("A senha precisa ter pelo menos 6 caracteres."); return; }
    setSalvando(true); setErro("");
    const { error } = await supabase.auth.updateUser({ password: senha });
    setSalvando(false);
    if (!error) { onPronto(); return; }
    setErro(error.code === "same_password" ? "Essa já é a sua senha atual. Escolha outra."
      : error.code === "weak_password" ? "Senha muito fácil. Use mais letras e números."
        : "Não consegui salvar a senha: " + error.message);
  };
  return (
    <div style={{ background: C.bg, minHeight: "100vh", fontFamily: "system-ui, sans-serif", color: C.terra, display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <form onSubmit={salvar} className="mx-auto w-full px-5" style={{ maxWidth: 400 }}>
        <div className="text-center mb-6">
          <div style={{ background: C.pastoEsc, borderRadius: 18, width: 62, height: 62, display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 14 }}><KeyRound size={30} color="#fff" /></div>
          <div className="font-bold text-2xl" style={{ color: C.pastoEsc }}>Criar senha nova</div>
          <div style={{ color: C.cinza }} className="text-sm mt-1">Anote a senha: é com ela que você vai entrar no app.</div>
        </div>
        <Campo label="Senha nova (6 caracteres ou mais)">
          <input value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} style={inpSt} />
        </Campo>
        {erro && <div role="alert" style={{ color: C.vermelho, fontSize: 13.5 }} className="mb-2">{erro}</div>}
        <button type="submit" disabled={salvando || !senha} style={{ width: "100%", background: salvando || !senha ? C.cinzaClaro : C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16 }}>{salvando ? "Salvando…" : "Salvar e entrar"}</button>
      </form>
    </div>
  );
}

function AcessoRemovido({ onSair }) {
  return (
    <div style={{ background: C.bg, minHeight: "100vh", fontFamily: "system-ui, sans-serif", color: C.terra, display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <div className="mx-auto w-full px-5 text-center" style={{ maxWidth: 400 }}>
        <div style={{ background: C.vermelhoClaro, borderRadius: 18, width: 66, height: 66, display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }}><Lock size={30} style={{ color: C.vermelho }} /></div>
        <div className="font-bold text-2xl" style={{ color: C.terra }}>Acesso removido</div>
        <div style={{ color: C.cinza }} className="text-sm mt-2 px-2">Sua conta não faz mais parte da equipe ou foi desativada. Fale com o administrador do Rancho Abdalla para liberar o acesso novamente.</div>
        <button onClick={onSair} style={{ marginTop: 22, background: C.pasto, color: "#fff", borderRadius: 12, padding: "13px 22px", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 8 }}><LogOut size={17} /> Sair</button>
      </div>
    </div>
  );
}

function AcessoExpirado({ onSair }) {
  return (
    <div style={{ background: C.bg, minHeight: "100vh", fontFamily: "system-ui, sans-serif", color: C.terra, display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <div className="mx-auto w-full px-5 text-center" style={{ maxWidth: 400 }}>
        <div style={{ background: C.ambarClaro, borderRadius: 18, width: 66, height: 66, display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }}><Clock size={30} style={{ color: C.ambar }} /></div>
        <div className="font-bold text-2xl" style={{ color: C.terra }}>Acesso expirado</div>
        <div style={{ color: C.cinza }} className="text-sm mt-2 px-2">O prazo do seu acesso de visitante terminou. Peça um novo QR Code ao administrador do Rancho Abdalla.</div>
        <button onClick={onSair} style={{ marginTop: 22, background: C.pasto, color: "#fff", borderRadius: 12, padding: "13px 22px", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 8 }}><LogOut size={17} /> Sair</button>
      </div>
    </div>
  );
}

/* ============================= TAREFAS ============================= */
function TarefasView({ tasks, users, euId, souAdmin, meuSetor, filtro, setFiltro, podeMexer, onConcluir, onReabrir, onEditar, onExcluir, onTrocar, onAbrir }) {
  const [periodoFeitas, setPeriodoFeitas] = useState("hoje"); // hoje | semana
  let lista = tasks.filter((t) => !t.ehCompra);
  // Colaborador só enxerga o próprio setor (e o que estiver no nome dele).
  if (!souAdmin) lista = lista.filter((t) => (meuSetor && t.setor === meuSetor) || t.responsavelId === euId);
  if (filtro === "minhas") lista = lista.filter((t) => t.responsavelId === euId);
  else if (filtro.startsWith("setor:")) { const s = filtro.slice(6); lista = lista.filter((t) => t.setor === s); }
  const pendentes = lista.filter((t) => !isConcluida(t));
  const hoje = hojeISO();
  const feitasHoje = lista.filter((t) => concluidaEntre(t, hoje, hoje));
  // Histórico da semana: cada conclusão (dia + quem fez) desta semana.
  const segIso = isoLocal(inicioSemana(new Date()));
  const historicoSemana = [];
  lista.forEach((t) => {
    if (t.tipo === "unica") {
      if (t.status === "concluida" && t.concluidaEm) { const iso = isoLocal(t.concluidaEm); if (iso >= segIso && iso <= hoje) historicoSemana.push({ t, iso, userId: t.concluidaPorId || t.responsavelId }); }
    } else {
      Object.entries(t.conclusoes || {}).forEach(([iso, c]) => { if (iso >= segIso && iso <= hoje) historicoSemana.push({ t, iso, userId: c.userId || t.responsavelId }); });
    }
  });
  historicoSemana.sort((a, b) => b.iso.localeCompare(a.iso));
  const filtros = souAdmin
    ? [{ id: "todas", n: "Todas" }, { id: "minhas", n: "Minhas" }, ...SETORES.map((s) => ({ id: "setor:" + s.id, n: s.id }))]
    : [{ id: "todas", n: "Todas" }, { id: "minhas", n: "Minhas" }];
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-3">
        {filtros.map((f) => (
          <button key={f.id} onClick={() => setFiltro(f.id)} style={{ background: filtro === f.id ? C.pasto : C.card, color: filtro === f.id ? "#fff" : C.cinza, border: `1px solid ${filtro === f.id ? C.pasto : C.linha}`, borderRadius: 999, padding: "6px 16px", fontWeight: 600, fontSize: 13 }}>{f.n}</button>
        ))}
      </div>
      {lista.length === 0 && <Vazio icon={ListTodo} titulo="Nenhuma tarefa ainda" texto="Toque em “Nova tarefa” para começar a organizar o rancho." />}
      {pendentes.map((t) => <CardTarefa key={t.id} {...{ t, users, podeMexer, onConcluir, onReabrir, onEditar, onExcluir, onTrocar, onAbrir }} />)}
      {(feitasHoje.length > 0 || historicoSemana.length > 0) && (
        <div className="mt-4">
          <div className="flex items-center gap-2 mb-2">
            <div style={{ color: C.cinza }} className="text-xs font-semibold uppercase flex-1">Concluídas</div>
            {[{ id: "hoje", n: "Hoje" }, { id: "semana", n: "Na semana" }].map((o) => (
              <button key={o.id} onClick={() => setPeriodoFeitas(o.id)} style={{ background: periodoFeitas === o.id ? C.pasto : C.card, color: periodoFeitas === o.id ? "#fff" : C.cinza, border: `1px solid ${periodoFeitas === o.id ? C.pasto : C.linha}`, borderRadius: 999, padding: "4px 12px", fontWeight: 600, fontSize: 12 }}>{o.n}</button>
            ))}
          </div>
          {periodoFeitas === "hoje"
            ? (feitasHoje.length ? feitasHoje.map((t) => <CardTarefa key={t.id} {...{ t, users, podeMexer, onConcluir, onReabrir, onEditar, onExcluir, onTrocar, onAbrir }} />) : <div style={{ color: C.cinzaClaro, fontSize: 13 }} className="px-1 pb-2">Nenhuma tarefa concluída hoje.</div>)
            : (historicoSemana.length ? historicoSemana.map((h, i) => (
                <div key={h.t.id + h.iso + i} style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 12 }} className="p-3 mb-2 flex items-center gap-3">
                  <div style={{ width: 26, height: 26, borderRadius: 999, background: C.pasto, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Check size={15} color="#fff" strokeWidth={3} /></div>
                  <div className="flex-1 min-w-0"><div className="font-medium truncate" style={{ fontSize: 14.5, color: C.terra }}>{h.t.titulo}</div><div style={{ color: C.cinzaClaro, fontSize: 12 }}>Feito por {nomeUser(users, h.userId)}</div></div>
                  <span style={{ color: C.cinza, fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap" }}>{fmtData(h.iso)}</span>
                </div>
              )) : <div style={{ color: C.cinzaClaro, fontSize: 13 }} className="px-1 pb-2">Nenhuma tarefa concluída nesta semana.</div>)}
        </div>
      )}
    </div>
  );
}
function CardTarefa({ t, users, podeMexer, onConcluir, onReabrir, onEditar, onExcluir, onTrocar, onAbrir }) {
  const iso = hojeISO();
  const feito = isConcluida(t, iso);
  const [abrirResp, setAbrirResp] = useState(false);
  // Quem realizou (por dia nas recorrentes; direto nas únicas).
  const concluinteId = t.tipo === "unica" ? t.concluidaPorId : (t.conclusoes && t.conclusoes[iso] ? t.conclusoes[iso].userId : null);
  const concluinte = feito && concluinteId ? nomeUser(users, concluinteId) : null;
  const coberto = !!concluinte && concluinteId !== t.responsavelId;
  return (
    <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 16, opacity: feito ? 0.72 : 1 }} className="p-3 mb-2.5">
      <div className="flex gap-3">
        <button onClick={() => (feito ? onReabrir(t) : onConcluir(t))} style={{ flexShrink: 0, width: 30, height: 30, borderRadius: 999, border: `2px solid ${feito ? C.pasto : C.cinzaClaro}`, background: feito ? C.pasto : "transparent", display: "flex", alignItems: "center", justifyContent: "center", marginTop: 1 }}>{feito && <Check size={18} color="#fff" strokeWidth={3} />}</button>
        <div className="flex-1 min-w-0">
          <button onClick={() => onAbrir && onAbrir(t)} style={{ display: "block", width: "100%", textAlign: "left" }}>
            <div style={{ textDecoration: feito ? "line-through" : "none", fontWeight: 600, fontSize: 15.5, lineHeight: 1.25 }}>{t.titulo}</div>
            {t.descricao && <div style={{ color: C.cinza }} className="text-sm mt-0.5">{t.descricao}</div>}
          </button>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2">
            {t.setor && <Chip icon={Users} texto={t.setor} cor={setorCor(t.setor)} />}
            {t.tipo === "recorrente" && <Chip icon={Repeat} texto={textoRecorrencia(t)} cor={C.lago} />}
            {(t.horaInicio || t.horaFim) && <Chip icon={Clock} texto={`${t.horaInicio || "?"}${t.horaFim ? "–" + t.horaFim : ""}`} cor={C.ambar} />}
            {t.tipo === "unica" && t.data && <Chip icon={CalendarDays} texto={fmtData(t.data)} cor={C.cinza} />}
          </div>
          {(t.imagens && t.imagens.length > 0) && (
            <button onClick={() => onAbrir && onAbrir(t)} title="Ver fotos e detalhes" style={{ display: "block", position: "relative", width: "100%", marginTop: 8, borderRadius: 10, overflow: "hidden", border: `1px solid ${C.linha}` }}>
              <img src={t.imagens[0]} alt="Foto da tarefa" style={{ display: "block", maxHeight: 130, width: "100%", objectFit: "cover" }} />
              <span style={{ position: "absolute", right: 8, bottom: 8, background: "#0009", color: "#fff", borderRadius: 999, padding: "3px 10px", fontSize: 11, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4 }}><Search size={12} /> {t.imagens.length > 1 ? `Ver ${t.imagens.length} fotos` : "Ver foto"}</span>
            </button>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <div className="relative">
              <button onClick={() => setAbrirResp((v) => !v)} title="Responsável (de quem é a tarefa)" style={{ background: C.pastoClaro, color: C.pastoEsc, borderRadius: 999, padding: "4px 11px", fontSize: 12.5, fontWeight: 600, display: "flex", alignItems: "center", gap: 5 }}><User size={13} /> {nomeUser(users, t.responsavelId)} <RefreshCw size={11} /></button>
              {abrirResp && (
                <div style={{ position: "absolute", top: 34, left: 0, background: C.card, border: `1px solid ${C.linha}`, borderRadius: 12, boxShadow: "0 6px 18px #0002", zIndex: 20, minWidth: 180, overflow: "hidden" }}>
                  <div style={{ padding: "8px 12px", fontSize: 11, color: C.cinza, borderBottom: `1px solid ${C.linha}` }}>Passar para:</div>
                  {users.filter((u) => u.ativo !== false && u.papel !== "visitante").map((u) => <button key={u.id} onClick={() => { onTrocar(t, u.id); setAbrirResp(false); }} style={{ display: "block", width: "100%", textAlign: "left", padding: "9px 12px", fontSize: 14, background: t.responsavelId === u.id ? C.pastoClaro : "#fff" }}>{u.nome}</button>)}
                </div>
              )}
            </div>
            {concluinte && (
              <span title="Quem realizou a tarefa" style={{ display: "inline-flex", alignItems: "center", gap: 4, background: coberto ? C.ambar : C.pasto, color: "#fff", borderRadius: 999, padding: "4px 10px", fontSize: 12, fontWeight: 600 }}>
                <Check size={12} strokeWidth={3} /> Feito por {concluinte}
              </span>
            )}
          </div>
        </div>
        {podeMexer(t) && (
          <div className="flex flex-col gap-1.5">
            <button onClick={() => onEditar(t)} style={{ color: C.cinza, padding: 4 }}><Pencil size={17} /></button>
            <button onClick={async () => { if (await Dialog.confirm({ titulo: "Excluir tarefa", mensagem: "Deseja excluir esta tarefa?", okLabel: "Excluir", perigo: true })) onExcluir(t.id); }} style={{ color: C.vermelho, padding: 4 }}><Trash2 size={17} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================= AGENDA ============================= */
function AgendaView({ tasks, users, souAdmin, meuSetor, euId }) {
  const hoje = hojeISO();
  const doDia = tasks
    .filter((t) => !t.ehCompra && aplicaHoje(t, hoje))
    .filter((t) => souAdmin || (meuSetor && t.setor === meuSetor) || t.responsavelId === euId)
    .sort((a, b) => (a.horaInicio || "99:99").localeCompare(b.horaInicio || "99:99"));
  const dataBr = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
  return (
    <div>
      <div style={{ background: C.lagoClaro, borderRadius: 14 }} className="p-3 mb-3"><div style={{ color: C.lago }} className="text-xs font-semibold uppercase">Cronograma de hoje</div><div className="font-bold text-lg capitalize" style={{ color: C.pastoEsc }}>{dataBr}</div></div>
      {doDia.length === 0 && <Vazio icon={CalendarDays} titulo="Nada agendado para hoje" texto="Tarefas com horário aparecem aqui em ordem." />}
      {doDia.map((t) => {
        const feito = isConcluida(t, hoje);
        return (
          <div key={t.id} className="flex gap-3 mb-2.5">
            <div style={{ width: 54, flexShrink: 0, textAlign: "right", paddingTop: 12 }}><div style={{ fontWeight: 700, fontSize: 14, color: C.terra }}>{t.horaInicio || "—"}</div>{t.horaFim && <div style={{ fontSize: 11, color: C.cinzaClaro }}>{t.horaFim}</div>}</div>
            <div style={{ width: 2, background: C.linha, position: "relative" }}><div style={{ position: "absolute", top: 14, left: -4, width: 10, height: 10, borderRadius: 999, background: feito ? C.pasto : C.ambar, border: "2px solid #fff" }} /></div>
            <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14, opacity: feito ? 0.7 : 1 }} className="flex-1 p-3">
              <div style={{ fontWeight: 600, textDecoration: feito ? "line-through" : "none" }}>{t.titulo}</div>
              <div className="flex items-center gap-1 mt-1" style={{ color: C.cinza, fontSize: 12.5 }}><User size={12} /> {nomeUser(users, t.responsavelId)}{t.tipo === "recorrente" && <><Repeat size={12} style={{ marginLeft: 6 }} /> recorrente</>}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ============================= COMPRAS ============================= */
function ComprasView({ tasks, produtos, podeMexer, onConcluir, onEditar, onExcluir, onReabrir, onAbrir }) {
  const compras = tasks.filter((t) => t.ehCompra);
  const pendentes = compras.filter((t) => !isConcluida(t));
  // "Compradas" mostra só os últimos 30 dias (as antigas continuam no banco).
  const limite = Date.now() - 30 * 864e5;
  const feitas = compras.filter((t) => isConcluida(t) && (!t.concluidaEm || t.concluidaEm >= limite)).sort((a, b) => (b.concluidaEm || 0) - (a.concluidaEm || 0));
  const prodDe = (id) => produtos.find((p) => p.id === id);
  return (
    <div>
      <div style={{ background: C.ambarClaro, borderRadius: 14 }} className="p-3 mb-3"><div style={{ color: C.ambar }} className="text-xs font-semibold uppercase">Lista de compras</div><div style={{ color: C.terra }} className="text-sm mt-0.5">Tudo que precisa comprar para levar ao rancho. Ao concluir, entra no estoque.</div></div>
      {compras.length === 0 && <Vazio icon={ShoppingCart} titulo="Nenhuma compra pendente" texto="Qualquer pessoa pode abrir um pedido de compra em “Nova compra”." />}
      {pendentes.map((t) => {
        const itens = itensDaCompra(t);
        return (
          <div key={t.id} style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14 }} className="p-3 mb-2.5 flex items-start gap-3">
            <button onClick={() => onConcluir(t)} style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 999, border: `2px solid ${C.cinzaClaro}`, marginTop: 2 }} />
            <div className="flex-1 min-w-0" onClick={() => onAbrir && onAbrir(t)} style={{ cursor: "pointer" }}>
              <div className="flex items-center gap-2 flex-wrap"><span className="font-semibold" style={{ fontSize: 15 }}>{t.titulo}</span>{t.darEntrada === false && <Chip icon={Package} texto="Sem estoque" cor={C.cinza} />}</div>
              <div className="flex flex-col gap-1 mt-1.5">
                {itens.map((it, i) => { const p = prodDe(it.produtoId); return (<div key={i} className="flex items-center gap-2 text-sm"><span style={{ width: 6, height: 6, borderRadius: 999, background: C.ambar, flexShrink: 0 }} /><span className="flex-1 min-w-0 truncate">{p ? p.nome : "Produto"}{p?.subcategoria ? " · " + p.subcategoria : ""}</span><b style={{ color: C.pastoEsc, whiteSpace: "nowrap" }}>{it.quantidade} {p?.unidade || ""}</b></div>); })}
              </div>
            </div>
            {podeMexer(t) && (
              <div className="flex flex-col gap-1">
                <button onClick={() => onEditar(t)} style={{ color: C.cinza, padding: 4 }}><Pencil size={16} /></button>
                <button onClick={async () => { if (await Dialog.confirm({ titulo: "Excluir", mensagem: "Deseja excluir?", okLabel: "Excluir", perigo: true })) onExcluir(t.id); }} style={{ color: C.vermelho, padding: 4 }}><Trash2 size={16} /></button>
              </div>
            )}
          </div>
        );
      })}
      {feitas.length > 0 && (
        <div className="mt-4"><div style={{ color: C.cinza }} className="text-xs font-semibold mb-2 uppercase">Compradas · últimos 30 dias</div>
          {feitas.map((t) => (
            <div key={t.id} style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14, opacity: 0.7 }} className="p-3 mb-2 flex items-center gap-3">
              <button onClick={() => onReabrir(t)} style={{ flexShrink: 0, width: 26, height: 26, borderRadius: 999, background: C.pasto, display: "flex", alignItems: "center", justifyContent: "center" }}><Check size={16} color="#fff" strokeWidth={3} /></button>
              <div className="flex-1 font-medium" style={{ textDecoration: "line-through" }}>{t.titulo}</div>
              {podeMexer(t) && <button onClick={async () => { if (await Dialog.confirm({ titulo: "Excluir", mensagem: "Deseja excluir?", okLabel: "Excluir", perigo: true })) onExcluir(t.id); }} style={{ color: C.vermelho, padding: 4 }}><Trash2 size={16} /></button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================= ESTOQUE ============================= */
function EstoqueView({ produtos, estoque, movs, users, onAjustar, onAbrirProdutos, onMovimento, onSaidaRapida }) {
  const nomeProd = (id) => (produtos.find((p) => p.id === id) || {}).nome || "Produto";
  const nomePessoa = (id) => { const u = users.find((x) => x.id === id); return u ? u.nome : ""; };
  const quando = (ts) => { if (!ts) return ""; const d = Math.floor((Date.now() - ts) / 60000); if (d < 1) return "agora"; if (d < 60) return d + " min"; const h = Math.floor(d / 60); if (h < 24) return h + " h"; return Math.floor(h / 24) + " d"; };
  return (
    <div>
      <div style={{ background: C.pastoClaro, borderRadius: 14 }} className="p-3 mb-3">
        <div className="flex items-start justify-between gap-2">
          <div><div style={{ color: C.pastoEsc }} className="text-xs font-semibold uppercase">Controle de estoque</div><div style={{ color: C.terra }} className="text-sm mt-0.5">Entrada automática pelas compras. Registre aqui as saídas de consumo.</div></div>
          <button onClick={onAbrirProdutos} style={{ background: C.card, color: C.pastoEsc, border: `1px solid ${C.pasto}`, borderRadius: 999, padding: "8px 12px", fontSize: 12.5, fontWeight: 700, display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}><Tag size={14} /> Produtos</button>
        </div>
        <div className="flex gap-2 mt-3">
          <button onClick={() => onMovimento("entrada")} style={{ flex: 1, background: C.pasto, color: "#fff", borderRadius: 10, padding: "11px", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}><ArrowDownToLine size={17} /> Entrada</button>
          <button onClick={() => onMovimento("saida")} style={{ flex: 1, background: C.vermelho, color: "#fff", borderRadius: 10, padding: "11px", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}><ArrowUpFromLine size={17} /> Saída</button>
        </div>
      </div>
      {CATEGORIAS.map((cat) => {
        const Ic = cat.icon;
        const itens = produtos.filter((p) => p.categoria === cat.id).filter((p) => (parseFloat(estoque[p.id]) || 0) > 0);
        return (
          <div key={cat.id} style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 16 }} className="p-3 mb-3">
            <div className="flex items-center gap-2 mb-2"><div style={{ background: cat.cor + "22", borderRadius: 9, padding: 6 }}><Ic size={18} style={{ color: cat.cor }} /></div><div className="font-bold flex-1">{cat.id}</div></div>
            {itens.length === 0 && <div style={{ color: C.cinzaClaro }} className="text-sm py-1">Sem itens em estoque.</div>}
            {itens.map((p) => {
              const q = parseFloat(estoque[p.id]) || 0;
              return (
                <div key={p.id} className="flex items-center gap-2 py-2" style={{ borderTop: `1px solid ${C.bg}` }}>
                  <div className="flex-1 min-w-0"><div className="text-sm font-medium">{p.nome}{p.subcategoria && <span style={{ color: C.cinzaClaro, fontWeight: 500 }}> · {p.subcategoria}</span>}</div></div>
                  <button onClick={() => Dialog.prompt({ titulo: "Corrigir estoque", mensagem: p.nome + " (" + p.unidade + ")", valor: String(q), inputType: "number", okLabel: "Salvar" }).then((v) => { if (v !== null && v !== "" && !isNaN(parseFloat(v))) onAjustar(p.id, parseFloat(v)); })} style={{ minWidth: 70, textAlign: "right", fontWeight: 700, fontSize: 15 }}>{q.toLocaleString("pt-BR")} <span style={{ color: C.cinzaClaro, fontWeight: 500, fontSize: 12 }}>{p.unidade}</span></button>
                  <button onClick={() => onSaidaRapida(p)} style={{ background: C.vermelhoClaro, color: C.vermelho, borderRadius: 8, padding: "7px 11px", fontSize: 12.5, fontWeight: 700, display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}><ArrowUpFromLine size={13} /> Saída</button>
                </div>
              );
            })}
          </div>
        );
      })}
      {movs.length > 0 && (
        <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 16 }} className="p-3 mb-3">
          <div className="font-bold mb-2">Últimas movimentações</div>
          {movs.slice(0, 12).map((m) => (
            <div key={m.id} className="flex items-center gap-2 py-1.5" style={{ borderTop: `1px solid ${C.bg}` }}>
              <div style={{ background: m.tipo === "saida" ? C.vermelhoClaro : C.pastoClaro, color: m.tipo === "saida" ? C.vermelho : C.pasto, borderRadius: 8, padding: 5, display: "flex" }}>{m.tipo === "saida" ? <ArrowUpFromLine size={14} /> : <ArrowDownToLine size={14} />}</div>
              <div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{nomeProd(m.produtoId)}</div><div style={{ color: C.cinzaClaro, fontSize: 11.5 }}>{nomePessoa(m.userId)}{m.origem === "compra" ? " · compra" : ""} · {quando(m.em)}</div></div>
              <div style={{ fontWeight: 700, color: m.tipo === "saida" ? C.vermelho : C.pasto }}>{m.tipo === "saida" ? "−" : "+"}{Number(m.qtd).toLocaleString("pt-BR")} {(produtos.find((p) => p.id === m.produtoId) || {}).unidade || ""}</div>
            </div>
          ))}
        </div>
      )}
      <div style={{ color: C.cinzaClaro, fontSize: 12 }} className="flex items-center gap-1 px-1 pb-2"><Info size={12} /> Toque no número para corrigir. Use “Saída” para registrar consumo.</div>
    </div>
  );
}

/* ============================= EQUIPE ============================= */
// Convite pelo WhatsApp: só o link (com ?instalar=1, o app já abre oferecendo instalar com 1 toque). Vai para o número da pessoa
// (sem número, o WhatsApp abre para escolher o contato). Senha não vai: o app não a conhece.
function linkConviteWhats(u) {
  const primeiro = String(u.nome || "").split(" ")[0] || "tudo bem";
  const link = new URL(import.meta.env.BASE_URL, window.location.href).href;
  const msg = `Olá, ${primeiro}! Toque no link para instalar o app do Rancho Abdalla:

${link}?instalar=1`;
  const fone = String(u.telefone || "").replace(/\D/g, "");
  return "https://wa.me/" + (fone ? (fone.length <= 11 ? "55" + fone : fone) : "") + "?text=" + encodeURIComponent(msg);
}
function EquipeView({ users, souAdmin, euId, showToast, onRecarregar }) {
  const [ambientesDe, setAmbientesDe] = useState(null); // pessoa com a lista de cômodos liberados aberta
  const [convite, setConvite] = useState(false);
  const [novo, setNovo] = useState(false);
  const [visitante, setVisitante] = useState(false);
  const [senhaPara, setSenhaPara] = useState(null); // pessoa recebendo senha nova
  // E-mail de cada pessoa: fica no Auth; a função emails_equipe (supabase/sql/equipe-email-senha.sql) só responde ao admin.
  const [emails, setEmails] = useState({});
  useEffect(() => {
    if (!souAdmin) return;
    supabase.rpc("emails_equipe").then(({ data }) => { if (Array.isArray(data)) setEmails(Object.fromEntries(data.map((x) => [x.id, x.email]))); });
  }, [souAdmin, users.length]);
  const editar = async (id, campo, valor) => {
    const { error } = await supabase.from("perfis").update({ [campo]: valor }).eq("id", id);
    if (error) { showToast("Erro ao salvar: " + error.message); return; }
    onRecarregar();
  };
  const alternarPapel = async (u) => {
    if (u.papel === "crianca") { showToast("Conta de criança: mude a função pelo campo, se precisar."); return; }
    if (u.papel === "visitante") { showToast("Visitante não muda de função: gere um acesso novo se precisar."); return; }
    if (u.id === euId) { showToast("Você não pode mudar a sua própria função."); return; }
    const virarAdmin = u.papel !== "admin";
    if (!(await Dialog.confirm(virarAdmin
      ? { titulo: "Tornar administrador", mensagem: `${u.nome} vai poder ver e mudar tudo no app, inclusive a equipe. Continuar?`, okLabel: "Tornar administrador", perigo: true }
      : { titulo: "Tirar de administrador", mensagem: `${u.nome} volta a ser colaborador. Continuar?`, okLabel: "Tirar de administrador" }))) return;
    const { error } = await supabase.from("perfis").update({ papel: virarAdmin ? "admin" : "colaborador" }).eq("id", u.id);
    if (error) { showToast("Erro ao salvar: " + error.message); return; }
    onRecarregar();
  };
  // Remover = ativo:false. A pessoa some da equipe, mas o histórico (quem fez o quê) continua.
  const remover = (u) => {
    Dialog.confirm({ titulo: "Remover pessoa", mensagem: "Remover " + u.nome + " da equipe? A pessoa deixa de entrar no app e sai desta lista.", okLabel: "Remover", perigo: true }).then(async (ok) => {
      if (!ok) return;
      const { error } = await supabase.from("perfis").update({ ativo: false }).eq("id", u.id);
      if (error) { showToast("Não consegui remover: " + error.message); return; }
      onRecarregar();
      showToast(u.nome + " foi removido(a)");
    });
  };

  if (!souAdmin) return (
    // Quem tem só "Pode gerar acesso de visitante": a Equipe mostra apenas o QR Code de visitante.
    <div>
      <button onClick={() => setConvite(true)} className="flex items-center justify-center gap-2 mb-2" style={{ width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16 }}><MessageCircle size={18} /> Convite para visitante (WhatsApp)</button>
      <button onClick={() => setVisitante(true)} className="flex items-center justify-center gap-2 mb-3" style={{ width: "100%", background: C.card, color: C.lago, border: `1px solid ${C.lago}`, borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16 }}><Clock size={18} /> Gerar acesso de visitante (QR Code)</button>
      {visitante && <VisitanteSheet showToast={showToast} onCriado={onRecarregar} onFechar={() => setVisitante(false)} />}
      {convite && <ConviteSheet nomeEu={users.find((x) => x.id === euId)?.nome || ""} showToast={showToast} onFechar={() => setConvite(false)} />}
    </div>
  );
  return (
    <div>
      <div style={{ background: C.lagoClaro, borderRadius: 14 }} className="p-3 mb-3"><div style={{ color: C.lago }} className="text-xs font-semibold uppercase">Equipe do rancho</div><div style={{ color: C.terra }} className="text-sm mt-0.5">Administradores criam e organizam. Colaboradores executam e pedem compras. {souAdmin ? "Para dar acesso a alguém, toque em Adicionar pessoa." : "Somente administradores podem alterar a equipe."}</div></div>
      {souAdmin && <button onClick={() => setNovo(true)} className="flex items-center justify-center gap-2 mb-2" style={{ width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16 }}><UserPlus size={19} /> Adicionar pessoa</button>}
      {souAdmin && <button onClick={() => setConvite(true)} className="flex items-center justify-center gap-2 mb-2" style={{ width: "100%", background: C.card, color: C.pasto, border: `1px solid ${C.pasto}`, borderRadius: 12, padding: 12, fontWeight: 700, fontSize: 15 }}><MessageCircle size={18} /> Convite para visitante (WhatsApp)</button>}
      {souAdmin && <button onClick={() => setVisitante(true)} className="flex items-center justify-center gap-2 mb-3" style={{ width: "100%", background: C.card, color: C.lago, border: `1px solid ${C.lago}`, borderRadius: 12, padding: 12, fontWeight: 700, fontSize: 15 }}><Clock size={18} /> Gerar acesso de visitante (QR Code)</button>}
      {users.filter((u) => u.ativo !== false).map((u) => {
        return (
          <div key={u.id} style={{ background: C.card, border: `1px solid ${u.id === euId ? C.pasto : C.linha}`, borderRadius: 14 }} className="p-3 mb-2">
            <div className="flex items-center gap-2">
              <button onClick={() => souAdmin && alternarPapel(u)} title="Trocar função" disabled={!souAdmin} style={{ background: u.papel === "admin" ? C.ambarClaro : C.pastoClaro, borderRadius: 9, padding: 7 }}>{u.papel === "admin" ? <Star size={17} style={{ color: C.ambar }} /> : <User size={17} style={{ color: C.pasto }} />}</button>
              {souAdmin ? (
                <input key={"n" + u.id + u.nome} defaultValue={u.nome} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== u.nome) editar(u.id, "nome", v); }} placeholder="Nome da pessoa" style={{ flex: 1, minWidth: 0, border: "none", background: "transparent", fontWeight: 600, fontSize: 15, outline: "none" }} />
              ) : (
                <div className="truncate" style={{ flex: 1, minWidth: 0, fontWeight: 600, fontSize: 15 }}>{u.nome}</div>
              )}
              <span style={{ color: C.cinzaClaro, fontSize: 12, flexShrink: 0, whiteSpace: "nowrap" }}>{(u.papel === "visitante" && u.expiraEm && Date.now() > u.expiraEm) ? "Visitante (expirado)" : papelLabel(u.papel)}</span>
              {souAdmin && u.id !== euId && u.papel !== "visitante" && (
                <a href={linkConviteWhats(u)} target="_blank" rel="noreferrer" title="Enviar convite pelo WhatsApp" aria-label={`Enviar convite para ${u.nome} pelo WhatsApp`}
                  style={{ color: C.pasto, padding: 4, display: "flex", flexShrink: 0 }}><MessageCircle size={17} /></a>
              )}
              {souAdmin && u.id !== euId && <button onClick={() => remover(u)} title="Remover pessoa" style={{ color: C.vermelho, padding: 4, flexShrink: 0 }}><Trash2 size={16} /></button>}
            </div>
            {souAdmin && u.papel !== "visitante" && (
              <div className="flex items-center gap-2 mt-1" style={{ paddingLeft: 40 }}>
                <Mail size={13} style={{ color: C.cinzaClaro, flexShrink: 0 }} />
                <div className="truncate" style={{ flex: 1, minWidth: 0, fontSize: 13, color: C.cinza }}>{emails[u.id] || "—"}</div>
                <button onClick={() => setSenhaPara(u)} className="flex items-center gap-1" style={{ flexShrink: 0, background: C.pastoClaro, color: C.pastoEsc, borderRadius: 999, padding: "4px 10px", fontSize: 12, fontWeight: 700 }}>
                  <KeyRound size={13} /> Nova senha
                </button>
              </div>
            )}
            <div className="flex items-center gap-2 mt-1" style={{ paddingLeft: 40 }}>
              <Smartphone size={13} style={{ color: C.cinzaClaro }} />
              {souAdmin ? (
                <input key={"t" + u.id + (u.telefone || "")} defaultValue={u.telefone || ""} onBlur={(e) => { const v = e.target.value.trim(); if (v !== (u.telefone || "")) editar(u.id, "telefone", v); }} placeholder="Telefone (ex.: 63 99999-0000)" style={{ flex: 1, border: "none", background: "transparent", fontSize: 13, color: C.cinza, outline: "none" }} />
              ) : (
                <div style={{ flex: 1, fontSize: 13, color: C.cinza }}>{u.telefone || "—"}</div>
              )}
              {u.id === euId && <span style={{ background: C.pastoClaro, color: C.pastoEsc, fontSize: 10.5, fontWeight: 700, borderRadius: 999, padding: "2px 8px" }}>VOCÊ</span>}
            </div>
            <div className="flex items-center gap-2 mt-1" style={{ paddingLeft: 40 }}>
              <Users size={13} style={{ color: C.cinzaClaro }} />
              {souAdmin ? (
                <select value={u.setor || ""} onChange={(e) => editar(u.id, "setor", e.target.value)} style={{ flex: 1, border: "none", background: "transparent", fontSize: 13, color: u.setor ? setorCor(u.setor) : C.cinzaClaro, fontWeight: u.setor ? 600 : 400, outline: "none" }}>
                  <option value="">Sem setor</option>
                  {SETORES.map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}
                </select>
              ) : (
                <div style={{ flex: 1, fontSize: 13, color: u.setor ? setorCor(u.setor) : C.cinzaClaro, fontWeight: u.setor ? 600 : 400 }}>{u.setor || "Sem setor"}</div>
              )}
            </div>
            {souAdmin && (<>
              <div className="flex items-center gap-2 mt-1.5" style={{ paddingLeft: 40 }}>
                <Home size={13} style={{ color: C.cinzaClaro }} />
                <div className="flex-1" style={{ fontSize: 13, color: C.cinza }}>Pode controlar a casa</div>
                <Toggle on={u.podeControle === true} onToggle={() => editar(u.id, "pode_controle", !(u.podeControle === true))} />
              </div>
              {u.papel === "admin" && u.id !== euId && (
                <div className="flex items-center gap-2 mt-1.5" style={{ paddingLeft: 40 }}>
                  <Users size={13} style={{ color: C.cinzaClaro }} />
                  <div className="flex-1" style={{ fontSize: 13, color: C.cinza }}>Pode mexer na equipe (desligado: só gera visitante)</div>
                  <Toggle on={u.podeGerirEquipe !== false} onToggle={() => editar(u.id, "pode_gerir_equipe", u.podeGerirEquipe === false)} />
                </div>
              )}
              {u.papel !== "admin" && (
                <div className="flex items-center gap-2 mt-1.5" style={{ paddingLeft: 40 }}>
                  <Tv size={13} style={{ color: C.cinzaClaro }} />
                  <div className="flex-1" style={{ fontSize: 13, color: C.cinza }}>É a TV do Quarto Visita (mostra o QR do visitante)</div>
                  <Toggle on={u.ehTv === true} onToggle={() => editar(u.id, "eh_tv", !(u.ehTv === true))} />
                </div>
              )}
              {u.papel !== "admin" && u.papel !== "visitante" && (
                <div className="flex items-center gap-2 mt-1.5" style={{ paddingLeft: 40 }}>
                  <Clock size={13} style={{ color: C.cinzaClaro }} />
                  <div className="flex-1" style={{ fontSize: 13, color: C.cinza }}>Pode gerar acesso de visitante</div>
                  <Toggle on={u.podeGerarVisitante === true} onToggle={() => editar(u.id, "pode_gerar_visitante", !(u.podeGerarVisitante === true))} />
                </div>
              )}
              {u.podeControle && u.papel !== "admin" && u.papel !== "visitante" && (
                <div className="flex items-center gap-2 mt-1.5" style={{ paddingLeft: 40 }}>
                  <DoorOpen size={13} style={{ color: C.cinzaClaro }} />
                  <div className="flex-1" style={{ fontSize: 13, color: C.cinza }}>O que pode controlar</div>
                  {u.papel === "colaborador" && u.setor === SETOR_EXTERNO ? <span style={{ fontSize: 13, fontWeight: 700, color: setorCor(u.setor) }}>Só luzes da área externa</span> : <button onClick={() => setAmbientesDe(u)} style={{ fontSize: 13, fontWeight: 700, color: C.pasto, padding: "4px 2px" }}>
                    {!u.ambientesControle && !u.equipamentosControle ? "Tudo" : [
                      u.ambientesControle?.length ? `${u.ambientesControle.length} ${u.ambientesControle.length === 1 ? "ambiente" : "ambientes"}` : "",
                      u.equipamentosControle?.length ? `${u.equipamentosControle.length} ${u.equipamentosControle.length === 1 ? "aparelho" : "aparelhos"}` : "",
                    ].filter(Boolean).join(" + ") || "Nada"} ›
                  </button>}
                </div>
              )}
              {u.podeControle && (
                <div className="flex items-center gap-2 mt-1.5" style={{ paddingLeft: 40 }}>
                  <LayoutGrid size={13} style={{ color: C.cinzaClaro }} />
                  <div className="flex-1" style={{ fontSize: 13, color: C.cinza }}>Pode montar o próprio painel</div>
                  <Toggle on={u.podePersonalizar === true} onToggle={() => editar(u.id, "pode_personalizar", !(u.podePersonalizar === true))} />
                </div>
              )}
              {u.podeControle && (
                <div className="flex items-center gap-2 mt-1.5" style={{ paddingLeft: 40 }}>
                  <MoreVertical size={13} style={{ color: C.cinzaClaro }} />
                  <div className="flex-1" style={{ fontSize: 13, color: C.cinza }}>Menu ⋮ do Controle</div>
                  <Toggle on={u.podeMenuControle === true} onToggle={() => editar(u.id, "pode_menu_controle", !(u.podeMenuControle === true))} />
                </div>
              )}
              {u.papel === "admin" && (
                <div className="flex items-center gap-2 mt-1.5" style={{ paddingLeft: 40 }}>
                  <Wrench size={13} style={{ color: C.cinzaClaro }} />
                  <div className="flex-1" style={{ fontSize: 13, color: C.cinza }}>Pode configurar o controle</div>
                  <Toggle on={u.podeGerirControle === true} onToggle={async () => { const novo = !(u.podeGerirControle === true); const { error } = await supabase.from("perfis").update(novo ? { pode_gerir_controle: true, pode_controle: true } : { pode_gerir_controle: false }).eq("id", u.id); if (error) { showToast("Erro ao salvar: " + error.message); return; } onRecarregar(); }} />
                </div>
              )}
            </>)}
          </div>
        );
      })}
      {novo && <NovaPessoaSheet showToast={showToast} onCriado={onRecarregar} onFechar={() => setNovo(false)} />}
      {visitante && <VisitanteSheet showToast={showToast} onCriado={onRecarregar} onFechar={() => setVisitante(false)} />}
      {convite && <ConviteSheet nomeEu={users.find((x) => x.id === euId)?.nome || ""} showToast={showToast} onFechar={() => setConvite(false)} />}
      {ambientesDe && <AmbientesPessoaSheet u={ambientesDe} showToast={showToast} onSalvo={() => { setAmbientesDe(null); onRecarregar(); }} onFechar={() => setAmbientesDe(null)} />}
      {senhaPara && <NovaSenhaSheet u={senhaPara} email={emails[senhaPara.id]} showToast={showToast} onFechar={() => setSenhaPara(null)} />}
    </div>
  );
}

// O que uma pessoa (colaborador etc.) pode usar no Controle: cômodos inteiros e/ou só alguns aparelhos.
// Cômodo marcado = tudo dele (inclusive aparelhos cadastrados depois). Tudo marcado = sem limite.
const nomeEquipLegivel = (q) => q.nome || NOMES_HA[q.entity_id] || String(q.entity_id).replace(/^[a-z_]+\./, "").replace(/_/g, " ");
function AmbientesPessoaSheet({ u, showToast, onSalvo, onFechar }) {
  const [pavs, setPavs] = useState(null), [ambs, setAmbs] = useState([]), [eqs, setEqs] = useState([]);
  const [selA, setSelA] = useState(null), [selE, setSelE] = useState(new Set()), [abertos, setAbertos] = useState(new Set()), [salvando, setSalvando] = useState(false);
  useEffect(() => {
    Promise.all([
      supabase.from("pavimentos").select("id, nome, ordem").order("ordem"),
      supabase.from("ambientes").select("id, nome, ordem, pavimento_id").order("ordem"),
      supabase.from("controle_equipamentos").select("id, nome, entity_id, ambiente_id, ordem").order("ordem"),
    ]).then(([p, a, e]) => {
      const lista = a.data || [];
      setPavs(p.data || []); setAmbs(lista); setEqs(e.data || []);
      const livre = !u.ambientesControle && !u.equipamentosControle;
      setSelA(new Set(livre ? lista.map((x) => x.id) : u.ambientesControle || []));
      setSelE(new Set(livre ? [] : u.equipamentosControle || []));
      // Abre os cômodos que têm só alguns aparelhos marcados.
      setAbertos(new Set((e.data || []).filter((q) => (u.equipamentosControle || []).includes(q.id)).map((q) => q.ambiente_id)));
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const doAmb = (id) => eqs.filter((q) => q.ambiente_id === id);
  const alternarAmb = (id) => {
    const tinha = selA.has(id);
    setSelA((s0) => { const n = new Set(s0); if (tinha) n.delete(id); else n.add(id); return n; });
    setSelE((s0) => { const n = new Set(s0); doAmb(id).forEach((q) => n.delete(q.id)); return n; }); // o cômodo inteiro manda
  };
  const alternarEq = (q) => {
    if (selA.has(q.ambiente_id)) { // tirar um aparelho de um cômodo inteiro: vira "só estes aparelhos"
      setSelA((s0) => { const n = new Set(s0); n.delete(q.ambiente_id); return n; });
      setSelE((s0) => { const n = new Set(s0); doAmb(q.ambiente_id).forEach((x) => { if (x.id !== q.id) n.add(x.id); }); return n; });
      return;
    }
    setSelE((s0) => { const n = new Set(s0); if (n.has(q.id)) n.delete(q.id); else n.add(q.id); return n; });
  };
  const abrir = (id) => setAbertos((s0) => { const n = new Set(s0); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const marcarTudo = (on) => { setSelA(new Set(on ? ambs.map((a) => a.id) : [])); setSelE(new Set()); };
  const salvar = async () => {
    if (!selA.size && !selE.size) { showToast("Marque pelo menos um ambiente ou aparelho (ou desligue \"Pode controlar a casa\")."); return; }
    setSalvando(true);
    const tudo = ambs.every((a) => selA.has(a.id));
    const valor = tudo ? { ambientes_controle: null, equipamentos_controle: null } : { ambientes_controle: [...selA], equipamentos_controle: selE.size ? [...selE] : null };
    const { error } = await supabase.from("perfis").update(valor).eq("id", u.id);
    setSalvando(false);
    if (error) { showToast(/_controle/.test(error.message) ? "Falta rodar o SQL colaborador-equipamentos.sql no Supabase." : "Erro ao salvar: " + error.message); return; }
    showToast("Salvo"); onSalvo();
  };
  const grupos = [...(pavs || []), { id: null, nome: "Outros" }].map((p) => ({ ...p, itens: ambs.filter((a) => (a.pavimento_id || null) === p.id) })).filter((g) => g.itens.length);
  const caixa = { width: 20, height: 20, accentColor: C.pasto, flexShrink: 0 };
  return (
    <Sheet titulo={`O que ${u.nome.split(" ")[0]} pode controlar`} onFechar={onFechar}>
      {!selA ? <div style={{ color: C.cinza, fontSize: 14 }}>Carregando…</div> : (<>
        <div style={{ color: C.cinza, fontSize: 13, marginBottom: 8 }}>Marque o ambiente inteiro ou toque na setinha para escolher só alguns aparelhos dele.</div>
        <div className="flex gap-2" style={{ marginBottom: 8 }}>
          <button onClick={() => marcarTudo(true)} style={{ fontSize: 13, fontWeight: 700, color: C.pasto }}>Marcar tudo</button>
          <button onClick={() => marcarTudo(false)} style={{ fontSize: 13, fontWeight: 700, color: C.cinza, marginLeft: 12 }}>Desmarcar tudo</button>
        </div>
        {grupos.map((g) => (
          <div key={g.id || "outros"} style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: C.cinza, textTransform: "uppercase", marginBottom: 4 }}>{g.nome}</div>
            {g.itens.map((a) => {
              const lista = doAmb(a.id), inteiro = selA.has(a.id), alguns = !inteiro && lista.filter((q) => selE.has(q.id)).length;
              const aberto = abertos.has(a.id);
              return (
                <div key={a.id} style={{ borderTop: `1px solid ${C.linha}` }}>
                  <div className="flex items-center gap-3" style={{ padding: "9px 4px" }}>
                    <input type="checkbox" checked={inteiro} ref={(el) => { if (el) el.indeterminate = !!alguns; }} onChange={() => alternarAmb(a.id)} style={caixa} aria-label={`Ambiente ${a.nome} inteiro`} />
                    <button onClick={() => abrir(a.id)} className="flex-1 flex items-center gap-2" style={{ textAlign: "left", fontSize: 15, color: C.terra, minWidth: 0 }}>
                      <span className="flex-1 truncate">{a.nome}</span>
                      <span style={{ fontSize: 12, color: C.cinza, flexShrink: 0 }}>{inteiro ? "inteiro" : alguns ? `${alguns} de ${lista.length}` : ""}</span>
                      {lista.length > 0 && <ChevronDown size={18} style={{ color: C.cinza, flexShrink: 0, transform: aberto ? "none" : "rotate(-90deg)", transition: "transform .2s" }} />}
                    </button>
                  </div>
                  {aberto && lista.map((q) => (
                    <label key={q.id} className="flex items-center gap-3" style={{ padding: "7px 4px 7px 34px", fontSize: 14, cursor: "pointer", color: C.terra }}>
                      <input type="checkbox" checked={inteiro || selE.has(q.id)} onChange={() => alternarEq(q)} style={caixa} />
                      <span className="flex-1 truncate">{nomeEquipLegivel(q)}</span>
                    </label>
                  ))}
                </div>
              );
            })}
          </div>
        ))}
        <button onClick={salvar} disabled={salvando} style={{ width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16, marginTop: 6, opacity: salvando ? 0.6 : 1 }}>{salvando ? "Salvando…" : "Salvar"}</button>
      </>)}
    </Sheet>
  );
}

// Senha nova para alguém da equipe (admin): já vem uma sugestão fácil; depois de salvar, mostra
// os dados e envia pelo WhatsApp, como no "Pessoa adicionada".
function NovaSenhaSheet({ u, email, showToast, onFechar }) {
  const [senha, setSenha] = useState(gerarSenha);
  const [salvando, setSalvando] = useState(false), [erro, setErro] = useState(""), [feito, setFeito] = useState(false);
  const primeiro = String(u.nome || "").split(" ")[0];
  const salvar = async () => {
    const v = senha.trim();
    if (v.length < 6) { setErro("A senha precisa ter pelo menos 6 caracteres."); return; }
    setSalvando(true); setErro("");
    const { error } = await supabase.rpc("definir_senha", { p_user: u.id, p_senha: v });
    setSalvando(false);
    if (error) { setErro(/definir_senha/.test(error.message) ? "Falta rodar o SQL equipe-email-senha.sql no Supabase." : error.message); return; }
    setSenha(v); setFeito(true);
  };
  if (feito) {
    const link = new URL(import.meta.env.BASE_URL, window.location.href).href;
    const msg = `Olá, ${primeiro}! Sua nova senha do app do Rancho Abdalla:\n\n${link}\n\n${email ? `E-mail: ${email}\n` : ""}Senha: ${senha}`;
    const fone = String(u.telefone || "").replace(/\D/g, "");
    const whats = "https://wa.me/" + (fone ? (fone.length <= 11 ? "55" + fone : fone) : "") + "?text=" + encodeURIComponent(msg);
    const copiar = async () => { try { await navigator.clipboard.writeText(msg); showToast("Dados copiados"); } catch { showToast("Não foi possível copiar"); } };
    return (
      <Sheet titulo="Senha alterada" onFechar={onFechar}>
        <div className="text-center py-2">
          <CheckCircle2 size={44} style={{ color: C.pasto, display: "inline" }} />
          <div className="font-bold text-lg mt-2">Nova senha de {primeiro}</div>
        </div>
        <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14, fontSize: 14 }} className="px-3 py-1 my-3">
          {email && <div className="flex justify-between gap-3 py-2"><span style={{ color: C.cinza }}>E-mail</span><span className="font-bold" style={{ wordBreak: "break-all", textAlign: "right" }}>{email}</span></div>}
          <div className="flex justify-between gap-3 py-2" style={{ borderTop: email ? `1px solid ${C.bg}` : "none" }}><span style={{ color: C.cinza }}>Senha</span><span className="font-bold">{senha}</span></div>
        </div>
        <a href={whats} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 mb-2" style={{ width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16, textDecoration: "none", boxSizing: "border-box" }}><MessageCircle size={19} /> Enviar pelo WhatsApp</a>
        <button onClick={copiar} className="flex items-center justify-center gap-2 mb-2" style={{ width: "100%", background: C.card, color: C.terra, border: `1px solid ${C.linha}`, borderRadius: 12, padding: 13, fontWeight: 600 }}><Copy size={17} /> Copiar dados</button>
        <button onClick={onFechar} style={{ width: "100%", color: C.cinza, padding: 12, fontWeight: 600 }}>Concluir</button>
      </Sheet>
    );
  }
  return (
    <Sheet titulo={`Nova senha · ${u.nome}`} onFechar={onFechar}>
      <Campo label="Nova senha">
        <div className="flex gap-2">
          <input value={senha} onChange={(e) => setSenha(e.target.value)} style={{ ...inpSt, flex: 1, minWidth: 0 }} />
          <button onClick={() => setSenha(gerarSenha())} title="Sugerir outra" aria-label="Sugerir outra senha" style={{ flexShrink: 0, background: C.card, border: `1px solid ${C.linha}`, borderRadius: 12, padding: "0 12px", color: C.terra }}><RefreshCw size={17} /></button>
        </div>
      </Campo>
      {erro && <div style={{ color: C.vermelho, fontSize: 13.5, marginBottom: 8 }}>{erro}</div>}
      <button onClick={salvar} disabled={salvando} className="flex items-center justify-center gap-2" style={{ width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16, opacity: salvando ? 0.6 : 1 }}>
        <KeyRound size={18} /> {salvando ? "Salvando…" : "Salvar nova senha"}
      </button>
    </Sheet>
  );
}

// Senha fácil de ditar/digitar: palavra do rancho + 6 números (~8 milhões de combinações).
// ponytail: continua simples para usuários leigos; o login do Supabase limita tentativas.
const PALAVRAS_SENHA = ["lago", "pasto", "serra", "ipe", "vento", "sol", "rio", "boi"];
const gerarSenha = () => { const r = crypto.getRandomValues(new Uint32Array(2)); return PALAVRAS_SENHA[r[0] % PALAVRAS_SENHA.length] + String(r[1] % 1000000).padStart(6, "0"); };
// Senha forte e aleatória (ninguém digita: vai dentro do QR Code do visitante).
const senhaForte = () => { const b = crypto.getRandomValues(new Uint8Array(18)); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_"); };

// Tira a mensagem real de dentro do erro da Edge Function (o supabase-js esconde o corpo da resposta).
async function erroDaFuncao(error, data) {
  if (data?.error) return data.error;
  try { const corpo = await error?.context?.json(); if (corpo?.error) return corpo.error; } catch { /* sem corpo */ }
  if (error?.context?.status === 404) return "O cadastro ainda não foi ativado no servidor (função quick-service).";
  return "Não foi possível criar o acesso" + (error?.message ? ": " + error.message : ".");
}

function NovaPessoaSheet({ showToast, onCriado, onFechar }) {
  const [f, setF] = useState(() => ({ nome: "", telefone: "", email: "", senha: gerarSenha(), papel: "colaborador", setor: SETORES[0].id }));
  const [erro, setErro] = useState("");
  const [criando, setCriando] = useState(false);
  const [criado, setCriado] = useState(null);
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErro(""); };

  const criar = async () => {
    const nome = f.nome.trim(), email = f.email.trim().toLowerCase(), telefone = f.telefone.trim();
    if (!nome) return setErro("Escreva o nome da pessoa.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErro("Confira o e-mail — parece incompleto.");
    if (f.senha.length < 6) return setErro("A senha precisa ter pelo menos 6 caracteres.");
    setCriando(true);
    // A função "criar-usuario" foi criada pelo painel e ficou com o endereço "quick-service".
    const { data, error } = await supabase.functions.invoke("quick-service", {
      body: { nome, email, senha: f.senha, telefone, papel: f.papel === "crianca" ? "colaborador" : f.papel, setor: (f.papel === "admin" || f.papel === "crianca") ? "" : f.setor },
    });
    if (error || data?.error) { setErro(await erroDaFuncao(error, data)); setCriando(false); return; }
    // Criança: só controle da casa, sem tarefas. Ajusta o perfil recém-criado.
    if (f.papel === "crianca" && data?.id) {
      const { error: e2 } = await supabase.from("perfis").update({ papel: "crianca", pode_controle: true, setor: null }).eq("id", data.id);
      if (e2) {
        // Não deixa a conta como colaborador (com acesso às tarefas) se não virou criança.
        await supabase.from("perfis").update({ ativo: false }).eq("id", data.id);
        onCriado();
        setErro("Não consegui criar a conta de criança: " + e2.message); setCriando(false); return;
      }
    }
    setCriando(false);
    setCriado({ nome, email, senha: f.senha, telefone });
    onCriado();
  };

  if (criado) {
    const primeiro = criado.nome.split(" ")[0];
    const link = new URL(import.meta.env.BASE_URL, window.location.href).href;
    const msg = `Olá, ${primeiro}! Este é o seu acesso ao app do Rancho Abdalla:\n\n${link}\n\nE-mail: ${criado.email}\nSenha: ${criado.senha}`;
    const fone = criado.telefone.replace(/\D/g, "");
    const whats = "https://wa.me/" + (fone ? (fone.length <= 11 ? "55" + fone : fone) : "") + "?text=" + encodeURIComponent(msg);
    const copiar = async () => { try { await navigator.clipboard.writeText(msg); showToast("Dados copiados"); } catch { showToast("Não foi possível copiar"); } };
    const linha = (l, v) => (<div className="flex justify-between gap-3 py-2" style={{ borderTop: `1px solid ${C.bg}` }}><span style={{ color: C.cinza }}>{l}</span><span className="font-bold" style={{ wordBreak: "break-all", textAlign: "right" }}>{v}</span></div>);
    return (
      <Sheet titulo="Pessoa adicionada" onFechar={onFechar}>
        <div className="text-center py-2">
          <CheckCircle2 size={48} style={{ color: C.pasto, display: "inline" }} />
          <div className="font-bold text-lg mt-2">{primeiro} já pode entrar no app</div>
          <div style={{ color: C.cinza }} className="text-sm mt-1">Envie os dados de acesso abaixo.</div>
        </div>
        <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14, fontSize: 14 }} className="px-3 py-1 my-3">
          {linha("E-mail", criado.email)}
          {linha("Senha", criado.senha)}
        </div>
        <a href={whats} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 mb-2" style={{ width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16, textDecoration: "none", boxSizing: "border-box" }}><MessageCircle size={19} /> Enviar pelo WhatsApp</a>
        <button onClick={copiar} className="flex items-center justify-center gap-2 mb-2" style={{ width: "100%", background: C.card, color: C.terra, border: `1px solid ${C.linha}`, borderRadius: 12, padding: 13, fontWeight: 600 }}><Copy size={17} /> Copiar dados</button>
        <button onClick={onFechar} style={{ width: "100%", color: C.cinza, padding: 12, fontWeight: 600 }}>Concluir</button>
      </Sheet>
    );
  }

  const opcao = (on, onClick, titulo, texto, key) => (
    <button key={key} type="button" onClick={onClick} style={{ flex: 1, textAlign: "left", padding: 12, borderRadius: 12, background: on ? C.pastoClaro : C.card, border: `2px solid ${on ? C.pasto : C.linha}` }}>
      <div className="font-bold text-sm" style={{ color: on ? C.pastoEsc : C.terra }}>{titulo}</div>
      {texto && <div style={{ color: C.cinza, fontSize: 12, marginTop: 2, lineHeight: 1.3 }}>{texto}</div>}
    </button>
  );

  return (
    <Sheet titulo="Adicionar pessoa" onFechar={onFechar}>
      <Campo label="Nome"><input autoFocus value={f.nome} onChange={(e) => set("nome", e.target.value)} placeholder="Ex.: João da Silva" style={inpSt} /></Campo>
      <Campo label="WhatsApp (opcional)"><input type="tel" inputMode="tel" value={f.telefone} onChange={(e) => set("telefone", e.target.value)} placeholder="Ex.: 63 99999-0000" style={inpSt} /></Campo>
      <Campo label="Função">
        <div className="flex flex-col gap-2">
          {opcao(f.papel === "colaborador", () => set("papel", "colaborador"), "Colaborador", "Faz as tarefas e pede compras", "c")}
          {opcao(f.papel === "admin", () => set("papel", "admin"), "Administrador", "Cria e organiza tudo", "a")}
          {opcao(f.papel === "crianca", () => set("papel", "crianca"), "Criança", "Só o controle da casa (sem tarefas)", "k")}
        </div>
      </Campo>
      {f.papel === "colaborador" && (
        <Campo label="Setor">
          <div className="flex gap-2">{SETORES.map((s) => opcao(f.setor === s.id, () => set("setor", s.id), s.id, null, s.id))}</div>
        </Campo>
      )}
      <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14 }} className="p-3 mb-3">
        <div className="font-semibold text-sm mb-3 flex items-center gap-2"><KeyRound size={16} style={{ color: C.ambar }} /> Dados para entrar no app</div>
        <Campo label="E-mail da pessoa"><input type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" value={f.email} onChange={(e) => set("email", e.target.value)} placeholder="Ex.: joao@gmail.com" style={inpSt} /></Campo>
        <Campo label="Senha">
          <div className="flex gap-2">
            <input value={f.senha} onChange={(e) => set("senha", e.target.value)} autoCapitalize="none" autoCorrect="off" style={{ ...inpSt, flex: 1, fontWeight: 600, letterSpacing: 0.5 }} />
            <button type="button" onClick={() => set("senha", gerarSenha())} title="Gerar outra senha" style={{ background: C.bg, border: `1px solid ${C.linha}`, borderRadius: 10, padding: "0 13px", color: C.cinza }}><Shuffle size={18} /></button>
          </div>
        </Campo>
        <div style={{ color: C.cinzaClaro, fontSize: 12 }} className="flex items-center gap-1"><Info size={12} /> Já deixamos uma senha fácil pronta. No próximo passo você envia pelo WhatsApp.</div>
      </div>
      {erro && <div style={{ background: C.vermelhoClaro, color: C.vermelho, borderRadius: 10, fontSize: 14 }} className="p-3 mb-3">{erro}</div>}
      <button onClick={criar} disabled={criando} style={{ width: "100%", background: criando ? C.cinzaClaro : C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16 }}>{criando ? "Criando acesso…" : "Criar acesso"}</button>
    </Sheet>
  );
}

// Acesso de visitante: cria um perfil temporário (só controle) e um QR Code de entrada rápida.
/* ---- Convite para visitante (link pelo WhatsApp) ----
   Quem convida escolhe dia e horário; o convite vale do horário até 5 h depois e abre o Portão
   Principal UMA vez, com o convidado a até 500 m do portão (tudo conferido na função "convite").
   Convite de GRUPO (grupo=true): o mesmo link abre o portão várias vezes no período (1 vez por minuto,
   no máximo) e não destranca a porta da casa. */
const linkConvite = (token) => `${window.location.origin}${window.location.pathname}#convite=${token}`;
const fmtConvite = (iso) => new Date(iso).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const horaBR = (ms) => new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
function textoConvite(c, nomeEu) {
  const ini = Date.parse(c.inicio);
  return `Olá${c.convidado ? ", " + c.convidado : ""}! ${c.grupo ? "Vocês foram convidados" : "Você foi convidado"} por ${String(nomeEu).split(" ")[0]} para o Rancho Abdalla.\n`
    + `Acesse ${c.grupo ? "o convite (cada um pode abrir o portão com este mesmo link)" : "seu convite"}: ${linkConvite(c.token)}\n`
    + `Vale em ${new Date(ini).toLocaleDateString("pt-BR")} das ${horaBR(ini)} às ${horaBR(ini + 5 * 3600000)}.`;
}
function ConviteSheet({ nomeEu, showToast, onFechar }) {
  const hoje = new Date(), dois = (n) => String(n).padStart(2, "0");
  const [data, setData] = useState(`${hoje.getFullYear()}-${dois(hoje.getMonth() + 1)}-${dois(hoje.getDate())}`);
  const [hora, setHora] = useState(`${dois(hoje.getHours())}:00`);
  const [convidado, setConvidado] = useState(""), [salvando, setSalvando] = useState(false), [grupo, setGrupo] = useState(false);
  const [criado, setCriado] = useState(null), [lista, setLista] = useState(null);
  const carregar = () => supabase.from("convites").select("*").is("encerrado_em", null).gte("inicio", new Date(Date.now() - 5 * 3600000).toISOString()).order("inicio")
    .then(({ data: d }) => setLista(d || []));
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const criar = async () => {
    const inicio = new Date(`${data}T${hora}`);
    if (isNaN(inicio)) { showToast("Escolha o dia e o horário."); return; }
    if (inicio.getTime() + 5 * 3600000 < Date.now()) { showToast("Esse horário já passou."); return; }
    setSalvando(true);
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const { data: c, error } = await supabase.from("convites").insert({ token, nome_criador: nomeEu || "Rancho Abdalla", convidado: convidado.trim() || null, inicio: inicio.toISOString(), ...(grupo ? { grupo: true } : {}) }).select().single();
    setSalvando(false);
    if (error) { showToast(/grupo/.test(error.message) ? "Falta rodar o SQL convites-grupo.sql no Supabase." : /convites/.test(error.message) ? "Falta rodar o SQL convites.sql no Supabase." : "Erro ao criar: " + error.message); return; }
    setCriado(c); carregar();
  };
  const cancelar = async (c) => {
    if (!(await Dialog.confirm({ titulo: "Cancelar convite", mensagem: `Cancelar o convite${c.convidado ? " de " + c.convidado : ""}? O link para de funcionar.`, okLabel: "Cancelar convite", perigo: true }))) return;
    const { error } = await supabase.from("convites").update({ encerrado_em: new Date().toISOString() }).eq("id", c.id);
    if (error) { showToast("Erro: " + error.message); return; }
    if (criado?.id === c.id) setCriado(null);
    carregar();
  };
  const compartilhar = async (c) => {
    const texto = textoConvite(c, nomeEu);
    if (navigator.share) { try { await navigator.share({ text: texto }); return; } catch { /* cancelou: tenta o WhatsApp */ } }
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank");
  };
  const campo = { border: `1px solid ${C.linha}`, borderRadius: 10, padding: "10px 12px", fontSize: 16, background: C.card, color: C.terra, width: "100%", boxSizing: "border-box" };
  const verde = { width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 };
  return (
    <Sheet titulo="Convite para visitante" onFechar={onFechar}>
      {!criado ? (
        <div className="flex flex-col" style={{ gap: 10 }}>
          <label className="flex items-center gap-3" style={{ fontSize: 14.5, color: C.terra, cursor: "pointer", fontWeight: 600 }}>
            <input type="checkbox" checked={grupo} onChange={(e) => setGrupo(e.target.checked)} style={{ width: 20, height: 20, accentColor: C.pasto }} />
            Convite para grupo (várias pessoas usam o mesmo link)
          </label>
          <div style={{ color: C.cinza, fontSize: 13.5 }}>{grupo
            ? "Todos do grupo recebem o mesmo link. A partir do horário escolhido, e por 5 horas, cada um pode abrir o Portão Principal quando chegar, estando a até 500 m do portão. O portão fecha sozinho depois de cada entrada. A porta da casa NÃO é destrancada."
            : "O convidado recebe um link. A partir do horário escolhido, e por 5 horas, ele pode abrir o Portão Principal uma vez, estando a até 500 m do portão. A porta da frente da Casa Alta é destrancada quando o portão abre."}</div>
          <label style={{ fontSize: 13, fontWeight: 700, color: C.cinza }}>{grupo ? "Nome do grupo (opcional)" : "Nome do convidado (opcional)"}<input value={convidado} onChange={(e) => setConvidado(e.target.value)} placeholder={grupo ? "Ex.: Amigos do futebol" : "Ex.: João"} style={{ ...campo, marginTop: 4 }} /></label>
          <div className="flex gap-2">
            <label className="flex-1" style={{ fontSize: 13, fontWeight: 700, color: C.cinza }}>Dia<input type="date" value={data} onChange={(e) => setData(e.target.value)} style={{ ...campo, marginTop: 4 }} /></label>
            <label style={{ fontSize: 13, fontWeight: 700, color: C.cinza, width: 130 }}>Horário<input type="time" value={hora} onChange={(e) => setHora(e.target.value)} style={{ ...campo, marginTop: 4 }} /></label>
          </div>
          <button onClick={criar} disabled={salvando} style={{ ...verde, opacity: salvando ? 0.6 : 1 }}>{salvando ? "Criando…" : "Criar convite"}</button>
        </div>
      ) : (
        <div className="flex flex-col" style={{ gap: 10 }}>
          <div style={{ background: C.pastoClaro, borderRadius: 12, padding: 12, fontSize: 14, color: C.terra, whiteSpace: "pre-wrap" }}>{textoConvite(criado, nomeEu)}</div>
          <button onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(textoConvite(criado, nomeEu))}`, "_blank")} style={verde}><MessageCircle size={18} /> Enviar pelo WhatsApp</button>
          <button onClick={() => compartilhar(criado)} style={{ ...verde, background: C.card, color: C.pasto, border: `1px solid ${C.pasto}` }}>Compartilhar de outro jeito</button>
          <button onClick={() => { navigator.clipboard?.writeText(linkConvite(criado.token)); showToast("Link copiado"); }} style={{ color: C.cinza, fontWeight: 700, fontSize: 14, padding: 6 }}><Copy size={14} style={{ display: "inline", verticalAlign: -2 }} /> Copiar só o link</button>
          <button onClick={() => setCriado(null)} style={{ color: C.pasto, fontWeight: 700, fontSize: 14, padding: 6 }}>Criar outro convite</button>
        </div>
      )}
      {lista && lista.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 12.5, fontWeight: 800, color: C.cinza, textTransform: "uppercase", marginBottom: 4 }}>Convites valendo</div>
          {lista.map((c) => (
            <div key={c.id} className="flex items-center gap-2" style={{ borderTop: `1px solid ${C.linha}`, padding: "8px 0" }}>
              <div className="flex-1 min-w-0">
                <div style={{ fontSize: 14, fontWeight: 700, color: C.terra }}>{c.convidado || (c.grupo ? "Grupo" : "Convidado")}{c.grupo ? " · grupo" : c.usado_em ? " · já entrou" : ""}</div>
                <div style={{ fontSize: 12.5, color: C.cinza }}>{fmtConvite(c.inicio)} · por {String(c.nome_criador).split(" ")[0]}</div>
              </div>
              {(c.grupo || !c.usado_em) && <button onClick={() => compartilhar(c)} aria-label="Enviar de novo" style={{ padding: 6, color: C.pasto }}><MessageCircle size={17} /></button>}
              <button onClick={() => cancelar(c)} aria-label="Cancelar convite" style={{ padding: 6, color: C.vermelho }}><Trash2 size={17} /></button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}

// Tela do convidado (abre pelo link #convite=…, sem login).
export function ConvitePage({ token }) {
  const [info, setInfo] = useState(null), [erro, setErro] = useState(""), [passo, setPasso] = useState(""), [aviso, setAviso] = useState("");
  const chamar = async (body) => {
    // A função "convite" ficou publicada no Supabase com o endereço "dynamic-worker" (nome automático).
    const { data, error } = await supabase.functions.invoke("dynamic-worker", { body: { token, ...body } });
    if (!error && !data?.error) return data;
    let msg = data?.error;
    if (!msg && error?.context) { try { msg = (await error.context.json())?.error; } catch { /* sem corpo */ } }
    throw new Error(msg || "Não deu para falar com o rancho agora. Tente de novo.");
  };
  const ver = () => chamar({ acao: "ver" }).then(setInfo).catch((e) => setErro(e.message));
  useEffect(() => { ver(); const t = setInterval(ver, 60000); return () => clearInterval(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const abrir = () => {
    setAviso(""); setPasso("local");
    if (!navigator.geolocation) { setPasso(""); setAviso("Este celular não informa a localização."); return; }
    navigator.geolocation.getCurrentPosition(async (pos) => {
      setPasso("abrindo");
      try {
        await chamar({ acao: "abrir", lat: pos.coords.latitude, lon: pos.coords.longitude, precisao: pos.coords.accuracy });
        setPasso("aberto");
      } catch (e) { setPasso(""); setAviso(e.message); }
    }, () => { setPasso(""); setAviso("Permita a localização do celular para abrir o portão (o botão só funciona perto do rancho)."); },
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  };
  const ini = info ? Date.parse(info.inicio) : null;
  const mapa = info?.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${info.lat},${info.lon}` : null;
  return (
    <div style={{ minHeight: "100dvh", background: C.bg, color: C.terra, fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <div className="mx-auto" style={{ maxWidth: 460, padding: "0 16px 30px" }}>
        <div style={{ background: C.cabecalho, color: "#fff", borderRadius: "0 0 22px 22px", padding: "34px 20px 26px", textAlign: "center", margin: "0 -16px 20px" }}>
          <div style={{ fontSize: 30, fontWeight: 900, letterSpacing: "0.02em" }}>BEM-VINDO</div>
          <div style={{ fontSize: 18, fontWeight: 600, marginTop: 4, opacity: 0.95 }}>ao Rancho Abdalla</div>
          {info?.convidadoPor && <div style={{ fontSize: 13.5, marginTop: 10, opacity: 0.85 }}>Convite de {String(info.convidadoPor).split(" ")[0]}{info.convidado ? ` para ${info.convidado}` : ""}</div>}
        </div>
        {!info && !erro && <div className="text-center" style={{ color: C.cinza, padding: 20 }}>Abrindo o seu convite…</div>}
        {erro && <div className="text-center" style={{ color: C.vermelho, padding: 20, fontWeight: 700 }}>{erro}</div>}
        {info && (<>
          <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 18, padding: 18, textAlign: "center" }}>
            <div style={{ fontSize: 17, fontWeight: 800, marginBottom: 12 }}>Acesso ao Portão Principal</div>
            {info.estado === "cedo" && <div style={{ color: C.cinza, fontSize: 15 }}>Seu convite começa em <b style={{ color: C.terra }}>{new Date(ini).toLocaleDateString("pt-BR")} às {horaBR(ini)}</b>. O botão para abrir o portão aparece nesse horário.</div>}
            {(info.estado === "encerrado" || info.estado === "expirado") && passo !== "aberto" && <div style={{ color: C.cinza, fontSize: 15 }}>Este convite já foi encerrado.</div>}
            {info.estado === "usado" && passo !== "aberto" && <div style={{ color: C.cinza, fontSize: 15 }}>O portão já foi aberto com este convite.</div>}
            {passo === "aberto" ? (
              <div style={{ color: C.pasto, fontSize: 16, fontWeight: 700 }}>Portão abrindo! Pode entrar.{info.grupo ? "" : " A porta da frente da casa está sendo destrancada para você."} O portão fecha sozinho em seguida.</div>
            ) : info.estado === "ativo" && (<>
              <button onClick={abrir} disabled={!!passo} className="flex items-center justify-center gap-3"
                style={{ width: "100%", background: C.pasto, color: "#fff", borderRadius: 16, padding: "20px 14px", fontWeight: 800, fontSize: 20, opacity: passo ? 0.7 : 1, boxShadow: "0 12px 26px -14px rgba(0,0,0,.5)" }}>
                <DoorOpen size={26} /> {passo === "local" ? "Conferindo onde você está…" : passo === "abrindo" ? "Abrindo…" : "Abrir o portão"}
              </button>
              <div style={{ fontSize: 12.5, color: C.cinza, marginTop: 8 }}>{info.grupo ? `Funciona para todos do grupo até as ${horaBR(Date.parse(info.fim))}, quando cada um estiver a até 500 m do portão.` : "Funciona uma vez, quando você estiver a até 500 m do portão."}</div>
            </>)}
            {aviso && <div style={{ color: C.vermelho, fontSize: 14, fontWeight: 600, marginTop: 10 }}>{aviso}</div>}
          </div>
          {mapa && (
            <a href={mapa} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-3"
              style={{ marginTop: 16, background: C.card, border: `1px solid ${C.linha}`, borderRadius: 16, padding: 16, color: C.lago, fontWeight: 800, fontSize: 16, textDecoration: "none" }}>
              <MapPin size={24} /> Como chegar (abrir no Maps)
            </a>
          )}
        </>)}
      </div>
    </div>
  );
}

function VisitanteSheet({ showToast, onCriado, onFechar }) {
  const [dias, setDias] = useState("1");
  const [nomeVis, setNomeVis] = useState(""), [naTv, setNaTv] = useState(true); // nome aparece na TV ("Bem-vindo, Maria")
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState("");
  const [pronto, setPronto] = useState(null); // { qr, url, dias, ate }

  const gerar = async () => {
    const d = Math.max(1, Math.min(90, parseInt(dias) || 1));
    setCriando(true); setErro("");
    const email = `visitante-${uid()}@convidado.local`;
    const senha = senhaForte();
    const { data, error } = await supabase.functions.invoke("quick-service", {
      body: { nome: "Visitante", email, senha, telefone: "", papel: "colaborador", setor: "", visitante: true, dias: d },
    });
    if (error || data?.error) { setErro(await erroDaFuncao(error, data)); setCriando(false); return; }
    const ate = new Date(Date.now() + d * 86400000);
    if (data?.id && !data?.visitante) {
      const { error: e2 } = await supabase.from("perfis").update({ papel: "visitante", pode_controle: true, expira_em: ate.toISOString(), nome: `Visitante · ${d}d` }).eq("id", data.id);
      if (e2) {
        // Não deixa para trás uma conta de colaborador sem dono.
        await supabase.from("perfis").update({ ativo: false }).eq("id", data.id);
        onCriado && onCriado();
        setErro("Não consegui criar o acesso de visitante: " + e2.message); setCriando(false); return;
      }
    }
    const url = new URL(import.meta.env.BASE_URL, window.location.href).href + "#v=" + encodeURIComponent(btoa(email + ":" + senha));
    const nomeLimpo = nomeVis.trim().slice(0, 60);
    // Nome na Equipe (só admin consegue mudar o perfil; para os outros fica "Visitante · Nd").
    if (data?.id && nomeLimpo) await supabase.from("perfis").update({ nome: nomeLimpo }).eq("id", data.id);
    // QR na TV do Quarto Visita: o último visitante gerado substitui o anterior.
    if (data?.id && naTv) {
      const { error: eTv } = await supabase.from("tv_qr").upsert({ id: "quarto_visita", visitante_id: data.id, nome: nomeLimpo || null, link: url, atualizado_em: new Date().toISOString() });
      if (eTv) showToast(/tv_qr/.test(eTv.message) ? "Visitante criado. Para aparecer na TV, falta rodar o SQL tv-qr.sql." : "Visitante criado, mas não foi para a TV: " + eTv.message);
    }
    let qr = null;
    try { qr = await QRCode.toDataURL(url, { width: 320, margin: 1, errorCorrectionLevel: "M" }); } catch { /* sem imagem de QR */ }
    setPronto({ qr, url, dias: d, ate });
    setCriando(false);
    onCriado();
  };

  if (pronto) {
    const copiar = async () => { try { await navigator.clipboard.writeText(pronto.url); showToast("Link copiado"); } catch { showToast("Não foi possível copiar"); } };
    return (
      <Sheet titulo="Acesso de visitante" onFechar={onFechar}>
        <div className="text-center">
          <div style={{ color: C.cinza }} className="text-sm mb-3">Peça para o visitante ler este QR Code com a câmera do celular. Ele entra direto no Controle, sem senha.</div>
          {pronto.qr
            ? <img src={pronto.qr} alt="QR Code de acesso" style={{ width: 260, height: 260, maxWidth: "100%", borderRadius: 14, border: `1px solid ${C.linha}`, background: "#fff", padding: 8, display: "inline-block" }} />
            : <div style={{ color: C.vermelho }} className="text-sm">Não consegui gerar a imagem do QR. Use o link abaixo.</div>}
          <div style={{ background: C.pastoClaro, color: C.pastoEsc, borderRadius: 999, fontSize: 13, fontWeight: 700 }} className="inline-block px-4 py-1.5 mt-3">Válido por {pronto.dias} {pronto.dias === 1 ? "dia" : "dias"} · até {pronto.ate.toLocaleDateString("pt-BR")}</div>
        </div>
        <button onClick={copiar} className="flex items-center justify-center gap-2 mt-4" style={{ width: "100%", background: C.card, color: C.terra, border: `1px solid ${C.linha}`, borderRadius: 12, padding: 13, fontWeight: 600 }}><Copy size={17} /> Copiar link de acesso</button>
        <button onClick={onFechar} style={{ width: "100%", color: C.cinza, padding: 12, fontWeight: 600 }}>Concluir</button>
        <div style={{ color: C.cinzaClaro, fontSize: 11.5 }} className="text-center mt-1 flex items-center justify-center gap-1"><Info size={12} /> Quando o prazo acabar, gere um novo QR Code.</div>
      </Sheet>
    );
  }

  return (
    <Sheet titulo="Acesso de visitante" onFechar={onFechar}>
      <div style={{ color: C.cinza }} className="text-sm mb-3">Gera um acesso temporário que abre <b>só o Controle da Casa</b> (sem tarefas), por QR Code — sem precisar de e-mail e senha.</div>
      <Campo label="Nome do visitante (opcional)">
        <input value={nomeVis} onChange={(e) => setNomeVis(e.target.value)} placeholder="Ex.: Maria" style={inpSt} />
      </Campo>
      <Campo label="Quantos dias de acesso?">
        <div className="flex items-center gap-2">
          <button onClick={() => setDias((v) => String(Math.max(1, (parseInt(v) || 1) - 1)))} style={{ width: 44, height: 44, borderRadius: 12, border: `1px solid ${C.linha}`, background: C.card, color: C.terra, fontSize: 20, fontWeight: 700 }}>−</button>
          <input type="number" inputMode="numeric" value={dias} onChange={(e) => setDias(e.target.value)} style={{ ...inpSt, textAlign: "center", fontWeight: 700, fontSize: 18 }} />
          <button onClick={() => setDias((v) => String(Math.min(90, (parseInt(v) || 1) + 1)))} style={{ width: 44, height: 44, borderRadius: 12, border: `1px solid ${C.linha}`, background: C.card, color: C.terra, fontSize: 20, fontWeight: 700 }}>+</button>
        </div>
      </Campo>
      <label className="flex items-center gap-3 mb-3" style={{ fontSize: 14.5, color: C.terra, cursor: "pointer" }}>
        <input type="checkbox" checked={naTv} onChange={(e) => setNaTv(e.target.checked)} style={{ width: 20, height: 20, accentColor: C.pasto }} />
        Mostrar na TV do Quarto Visita (QR e "Bem-vindo" com o nome)
      </label>
      {erro && <div style={{ background: C.vermelhoClaro, color: C.vermelho, borderRadius: 10, fontSize: 14 }} className="p-3 mb-3">{erro}</div>}
      <button onClick={gerar} disabled={criando} style={{ width: "100%", background: criando ? C.cinzaClaro : C.lago, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16 }}>{criando ? "Gerando…" : "Gerar QR Code"}</button>
    </Sheet>
  );
}

// Popup que convida a instalar o app na tela inicial (some quando já instalado).
function InstalarPrompt() {
  const [visivel, setVisivel] = useState(false);
  const [ajuda, setAjuda] = useState(false);
  const [convite, setConvite] = useState(!!_installEvt); // o navegador oferece instalar com 1 toque?
  const ua = navigator.userAgent;
  const iOS = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); // iPad se passa por Mac
  const samsung = /SamsungBrowser/i.test(ua);

  // Deixa o botão do cabeçalho reabrir este convite quando quiser.
  useEffect(() => {
    _installOpen.fn = () => { setAjuda(false); setVisivel(true); };
    return () => { _installOpen.fn = null; };
  }, []);

  // Na primeira vez que abre (em qualquer navegador), se ainda não instalou e não dispensou.
  // Sem o convite de 1 toque do navegador, o botão mostra o passo a passo.
  useEffect(() => {
    const atualizar = () => setConvite(!!_installEvt);
    _installSubs.add(atualizar);
    let dispensado = false;
    try { dispensado = localStorage.getItem("instalarDispensado") === "1"; } catch { /* ok */ }
    // Veio pelo link do convite: oferece instalar mesmo se já tinha dispensado antes.
    if (new URLSearchParams(window.location.search).has("instalar")) dispensado = false;
    const t = (!dispensado && !estaInstalado()) ? setTimeout(() => { if (!estaInstalado()) setVisivel(true); }, 1500) : null;
    return () => { _installSubs.delete(atualizar); clearTimeout(t); };
  }, []);

  if (!visivel || estaInstalado()) return null;

  const dispensar = () => { try { localStorage.setItem("instalarDispensado", "1"); } catch { /* ok */ } setVisivel(false); };
  const instalar = async () => {
    if (_installEvt) {
      _installEvt.prompt();
      const escolha = await _installEvt.userChoice.catch(() => null);
      _installEvt = null; setConvite(false);
      if (escolha?.outcome === "accepted") setVisivel(false);
      return;
    }
    // Sem convite automático: mostra o passo a passo (iPhone, Samsung ou outros navegadores).
    setAjuda(true);
  };

  const Passo = ({ n, children }) => (
    <div className="flex items-start gap-3 mb-2">
      <span style={{ flexShrink: 0, width: 24, height: 24, borderRadius: 999, background: C.pastoClaro, color: C.pastoEsc, fontWeight: 700, fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center" }}>{n}</span>
      <div style={{ fontSize: 14, color: C.terra, paddingTop: 1 }}>{children}</div>
    </div>
  );

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0007", zIndex: 85, display: "flex", alignItems: "flex-end", justifyContent: "center", padding: 12 }} onClick={dispensar}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: C.card, width: "100%", maxWidth: 420, borderRadius: 20, padding: 18, boxShadow: "0 12px 34px #0004" }}>
        <div className="flex items-center gap-3 mb-2">
          <div style={{ background: C.pastoEsc, borderRadius: 14, width: 48, height: 48, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><MapPin size={26} color="#fff" /></div>
          <div><div className="font-bold text-lg leading-tight" style={{ color: C.terra }}>Instalar o Abdalla Home</div><div style={{ color: C.cinza, fontSize: 13 }}>Fica na tela do celular como um app.</div></div>
        </div>
        {ajuda ? (
          <div style={{ background: C.bg, borderRadius: 14 }} className="p-3 mt-2 mb-3">
            {iOS ? (<>
              <Passo n={1}>Toque no botão <b>Compartilhar</b> (o quadradinho com a seta pra cima). No Safari fica na barra de baixo; no Chrome, no alto à direita.</Passo>
              <Passo n={2}>Role e toque em <b>Adicionar à Tela de Início</b> (se não aparecer, toque em <b>Ver mais</b>).</Passo>
              <Passo n={3}>Toque em <b>Adicionar</b>. Pronto!</Passo>
            </>) : samsung ? (<>
              <Passo n={1}>Toque no menu do navegador (os <b>três risquinhos ☰</b>, embaixo à direita).</Passo>
              <Passo n={2}>Toque em <b>Adicionar página a</b> e depois em <b>Tela inicial</b>.</Passo>
              <Passo n={3}>Confirme em <b>Adicionar</b>. Pronto!</Passo>
            </>) : (<>
              <Passo n={1}>Toque no menu do navegador (os <b>três pontinhos ⋮</b> no canto de cima).</Passo>
              <Passo n={2}>Toque em <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).</Passo>
              <Passo n={3}>Confirme. Pronto!</Passo>
            </>)}
          </div>
        ) : (
          <div style={{ color: C.cinza, fontSize: 14 }} className="mb-3 mt-1">Abre rapidinho, sem digitar endereço, e recebe os lembretes de tarefa.</div>
        )}
        <div className="flex gap-2">
          <button onClick={dispensar} style={{ flex: 1, padding: 13, borderRadius: 12, fontWeight: 600, color: C.cinza, background: C.bg }}>{ajuda ? "Fechar" : "Agora não"}</button>
          {!ajuda && <button onClick={instalar} className="flex items-center justify-center gap-2" style={{ flex: 1.4, padding: 13, borderRadius: 12, fontWeight: 700, color: "#fff", background: C.pasto }}><ArrowDownToLine size={18} /> {convite ? "Instalar" : "Como instalar"}</button>}
          {ajuda && <button onClick={dispensar} style={{ flex: 1.4, padding: 13, borderRadius: 12, fontWeight: 700, color: "#fff", background: C.pasto }}>Entendi</button>}
        </div>
      </div>
    </div>
  );
}

/* ===================== CONTROLE DA CASA (Home Assistant) ===================== */

// Tipos de controle que o app entende (o gestor escolhe ao vincular o aparelho).
const CTRL_TIPOS = [
  { id: "interruptor", nome: "Liga / Desliga", ajuda: "Luz, tomada, ventilador" },
  { id: "persiana", nome: "Persiana / Cortina / Flap / Portão", ajuda: "Abrir · Parar · Fechar" },
  { id: "ar", nome: "Ar-condicionado", ajuda: "Temperatura, modo e vento" },
  { id: "tv", nome: "TV / Mídia", ajuda: "Liga, volume, play/pausa" },
  { id: "irrigacao", nome: "Irrigação", ajuda: "Iniciar · Parar" },
  { id: "fechadura", nome: "Fechadura", ajuda: "Trancar / destrancar" },
  { id: "sensor", nome: "Só leitura (sensor)", ajuda: "Mostra o valor" },
  { id: "alexa", nome: "Alexa (Spotify)", ajuda: "Toca/pausa o seu Spotify na Alexa" },
  { id: "botao", nome: "Botão (apertar)", ajuda: "Um toque; sem ligado/desligado" },
];
const CTRL_TIPO_NOME = Object.fromEntries(CTRL_TIPOS.map((t) => [t.id, t.nome]));
const CTRL_EMOJI = { botao: "🔘", interruptor: "💡", persiana: "🪟", ar: "❄️", tv: "📺", irrigacao: "💧", fechadura: "🔒", sensor: "📊" };
const CTRL_LARGO = ["ar", "tv", "persiana", "irrigacao", "alexa", "grupoPersianas", "grupoLuzes", "grupoBotoes"]; // ocupam a linha inteira (têm mais botões)
const CTRL_COMPACTAVEL = ["ar", "persiana", "grupoLuzes"]; // começam pequenos; tocar no quadro amplia; encolhem ao recarregar
// Botões de ação que dá para renomear, por tipo de aparelho. [chave, nome padrão].
const ROTULOS_POR_TIPO = {
  persiana: [["abrir", "Abrir"], ["parar", "Parar"], ["fechar", "Fechar"]],
};
const rotulo = (e, chave, padrao) => (e?.rotulos && e.rotulos[chave]) || padrao;

// Só guardamos/ouvimos estes domínios: evita a enxurrada de eventos de câmeras,
// sensores e switches de rede (isso causava lentidão / "lag" na tela).
// As câmeras não entram em HA_SHOW (geram muitos eventos); só as do portão são acompanhadas.
// Mesa de som Behringer X Air XR18 da fonte TV (Entrada 1 do AAT). Ela liga quando recebe energia:
// o liga/desliga é o plug. Os faders vão de 0 a 1 (0,75 ≈ 0 dB); "on" = canal ativo (sem mudo).
const MESA_TV = {
  fonte: "Entrada 1", plug: "switch.plug_mesa_de_som_behring",
  canais: [
    { nome: "TV", fader: "number.channel_1_fader", on: "switch.channel_1_on" },        // canal 1
    { nome: "Microfone", fader: "number.channel_4_fader", on: "switch.channel_4_on" }, // canal 4
    { nome: "Mesa Som", fader: "number.main_fader", on: "switch.main_on" },            // main
  ],
};
const MESA_IDS = [MESA_TV.plug, ...MESA_TV.canais.flatMap((c) => [c.fader, c.on])];
// Bateria da fechadura Yale da Porta da Frente: em 35% ou menos o app avisa (popup, 1x por dia em
// cada aparelho) e cria uma tarefa para a Ana Carolina comprar as pilhas (só se não houver uma aberta).
// Acima de 60% (pilhas trocadas) o aviso "zera" para a próxima vez.
// Caixa d'água (sensor Zigbee de nível, em %): abaixo de 55% abre uma "ocorrência" (tabela
// avisos_ocorrencia) e cada pessoa vê o popup até ELA fechar (avisos_dispensa, por usuário).
// Ocorrência nova só depois de o nível passar de 60% e cair de novo.
const CAIXA_AGUA = { sensor: "sensor.0xa4c13818adff06db_liquid_level_percent", limite: 55, recupera: 60 };
const BATERIA_PORTA = {
  sensor: "sensor.fechadura_porta_frente_battery", limite: 35, recupera: 60, responsavel: "ana carolina",
  titulo: "Comprar 4 pilhas AA (fechadura da porta da frente)",
};
// Alarmes Intelbras (integrações amt8000 e amt4010). O administrador arma/desarma com a senha
// guardada no servidor (alarme_senha); os demais digitam a senha da central. "zonas" = sensores de porta/janela/movimento (on = aberta/violada);
// "memoria" = zonas que dispararam (atributo zones), que é o que diz onde disparou.
const ALARMES = [
  { nome: "Casa principal", painel: "alarm_control_panel.intelbras_amt_8000_all_groups",
    zona: /^binary_sensor\.intelbras_amt_8000_(\d{2}_|sensor_\d+$)/, memoria: "binary_sensor.intelbras_amt_8000_memoria_de_disparo", sirene: "binary_sensor.intelbras_amt_8000_siren" },
  { nome: "Casa Baixa", painel: "alarm_control_panel.amt_4010_central",
    zona: /^binary_sensor\.amt_4010_zona_\d+$/, memoria: "binary_sensor.amt_4010_memoria_de_disparo", sirene: "binary_sensor.amt_4010_sirene",
    // A central pode seguir "desarmada" enquanto as partições estão armadas: conta como armado.
    partes: ["alarm_control_panel.amt_4010_particao_a", "alarm_control_panel.amt_4010_particao_b", "alarm_control_panel.amt_4010_particao_c"] },
];
const ehDoAlarme = (id) => ALARMES.some((a) => id === a.painel || id === a.memoria || id === a.sirene || a.zona.test(id) || (a.partes || []).includes(id));
const ehTomAAT = (id) => /^number\.aat_pmr7_zona_\d+_(graves|agudos|balanco)$/.test(id);
// Lareira elétrica do Subsolo (Tuya local): a chave liga; os ajustes são select/number do HA.
const LAREIRA = { sw: "switch.lareira", aquec: "select.lareira_aquecimento", temp: "number.lareira_temperatura", chama: "select.lareira_intensidade_da_chama",
  corChama: "select.lareira_cor_da_chama", corCarvao: "select.lareira_cor_do_carvao", brilhoCarvao: "select.lareira_brilho_do_carvao" };
const LAREIRA_IDS = Object.values(LAREIRA);
// Sensores que a pessoa mandou "Exibir" na barra de cima do Controle (caixa d'água, baterias), neste aparelho.
const MAX_NA_BARRA = 2; // mais que isso não cabe ao lado do título num celular pequeno
let _naBarra = []; try { _naBarra = JSON.parse(localStorage.getItem("sensoresNaBarra") || "[]"); } catch { /* sem storage */ }
const estaNaBarra = (id) => _naBarra.some((x) => x.id === id);
function useNaBarra() {
  const lista = React.useSyncExternalStore((f) => { window.addEventListener("na-barra", f); return () => window.removeEventListener("na-barra", f); }, () => _naBarra);
  const mudar = (sensor) => {
    _naBarra = estaNaBarra(sensor.id) ? _naBarra.filter((x) => x.id !== sensor.id) : [..._naBarra, sensor].slice(0, MAX_NA_BARRA);
    try { localStorage.setItem("sensoresNaBarra", JSON.stringify(_naBarra)); } catch { /* ok */ }
    window.dispatchEvent(new Event("na-barra"));
  };
  return [lista, mudar];
}
const acompanhar = (id, attrs) => (estaNaBarra(id) || HA_SHOW.has(id.split(".")[0]) || LAREIRA_IDS.includes(id) || ehTomAAT(id) || ehDoAlarme(id) || MESA_IDS.includes(id) || id === BATERIA_PORTA.sensor || id === CAIXA_AGUA.sensor || id === CASCATA_DESLIGOU || ROBO_IDS.has(id) || [...PORTAO_CAMERAS, ...PORTA_CAMERAS].some((c) => c.id === id)) && !ehGrupoLuz(id, attrs);
// Pedido ao HA na abertura (conexão direta): destes domínios, que têm MUITOS aparelhos na casa, só
// entram os vinculados no app e os fixos do código (lareira, mesa, alarme, portão, LED do ar). Os demais
// (TV, som, Spotify, fechadura, sensores especiais) entram todos. A lista completa só no Gerenciar.
const SO_SE_USADO = new Set(["light", "switch", "cover", "fan", "climate", "input_boolean", "input_button"]);
const precisaDoHA = (id, usados) => acompanhar(id, null) && (usados.has(id) || !SO_SE_USADO.has(id.split(".")[0]) || LAREIRA_IDS.includes(id)
  || MESA_IDS.includes(id) || ehDoAlarme(id) || id === PORTAO_ID || Object.values(LED_POR_CHAVE).includes(id) || /^switch\..+_display$/.test(id));
const HA_SHOW = new Set(["light", "switch", "climate", "fan", "media_player", "cover", "lock", "input_boolean", "input_button", "remote"]);
const ABERTOS_TTL = 8 * 3600000; // 8h sem uso: o Controle volta a mostrar só os pavimentos
const PROXY_FN = "controle-proxy"; // intermediário no servidor (supabase/functions/controle-proxy)
// Colaborador e visitante controlam a casa só pela rede do rancho: o pedido vai para a ponte de lá
// (mesmas regras do controle-proxy). Enquanto o endereço dela não estiver no banco, segue pelo controle-proxy.
const soNoRancho = (eu) => ["colaborador", "visitante"].includes(eu?.papel) && !eu.ehTv;
const _ponte = { uid: null, url: null };
async function pedirControle(eu, body) {
  if (!soNoRancho(eu)) return supabase.functions.invoke(PROXY_FN, { body });
  if (_ponte.uid !== eu.id) {
    const { data, error } = await supabase.rpc("endereco_ponte");
    if (!error) Object.assign(_ponte, { uid: eu.id, url: data || null });
  }
  if (_ponte.uid !== eu.id || !_ponte.url) return supabase.functions.invoke(PROXY_FN, { body });
  const perm = await permissaoRedeLocal();
  if (perm === "denied") return { error: { naPonte: "Este celular bloqueou o acesso à rede do rancho. Libere em: configurações do site > Rede local." } };
  const { data: { session } } = await supabase.auth.getSession();
  try {
    // Com a pergunta do Chrome na tela, espera a pessoa responder.
    const r = await fetch(_ponte.url, { method: "POST", headers: { Authorization: "Bearer " + session?.access_token, "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(perm === "prompt" ? 60000 : 8000) });
    return r.ok ? { data: await r.json() } : { error: { context: r, naPonte: r.status === 502 ? "A casa não respondeu agora. Tente de novo em instantes." : "" } };
  } catch { return { error: { naPonte: "O controle da casa funciona só no Wi-Fi do rancho. Confira se este celular está nele." } }; }
}
// Grupo de luz (entidade light que só junta outras) — não mostramos para não duplicar.
const ehGrupoLuz = (id, attrs) => id.split(".")[0] === "light" && Array.isArray(attrs?.entity_id);
// Domínios que aparecem para o gestor escolher (o resto é ruído).
const HA_ESCOLHIVEIS = ["light", "switch", "fan", "cover", "climate", "media_player", "lock", "input_boolean", "input_button"];

// Sugere um tipo de controle a partir do identificador do aparelho (ex.: climate.sala).
function tipoSugerido(entityId) {
  const d = String(entityId).split(".")[0];
  if (d === "cover") return "persiana";
  if (d === "climate") return "ar";
  if (d === "media_player") return "tv";
  if (d === "lock") return "fechadura";
  if (d === "input_button") return "botao";
  if (["light", "switch", "fan", "input_boolean"].includes(d)) return "interruptor";
  return "sensor";
}

// Nomes amigáveis para modos e ventos do ar-condicionado.
const AR_MODO_NOME = { off: "Desligado", cool: "Frio", heat: "Quente", dry: "Seco", fan_only: "Ventilar", heat_cool: "Auto", auto: "Auto" };
const AR_VENTO_NOME = { auto: "Auto", low: "Baixo", medium: "Médio", middle: "Médio", high: "Alto", quiet: "Silencioso", silent: "Silencioso", focus: "Focado", diffuse: "Difuso", on: "Ligado", off: "Desligado" };

function haEstado(s, attrs) {
  const map = {
    on: ["Ligado", "#2f7d4f"], off: ["Desligado", "#a49c8c"],
    open: ["Aberto", "#c8862a"], closed: ["Fechado", "#a49c8c"], opening: ["Abrindo…", "#c8862a"], closing: ["Fechando…", "#c8862a"],
    locked: ["Trancado", "#2f7d4f"], unlocked: ["Destrancado", "#c8862a"],
    home: ["Em casa", "#2f7d4f"], not_home: ["Fora", "#a49c8c"],
    playing: ["Tocando", "#2b7a8c"], paused: ["Pausado", "#a49c8c"], idle: ["Parado", "#a49c8c"], standby: ["Repouso", "#a49c8c"],
    unavailable: ["Indisponível", "#c9c2b2"], unknown: ["—", "#c9c2b2"],
    cool: ["Frio", "#2b7a8c"], heat: ["Quente", "#c8862a"], dry: ["Seco", "#c8862a"], fan_only: ["Ventilando", "#2b7a8c"], heat_cool: ["Auto", "#2b7a8c"], auto: ["Auto", "#2b7a8c"],
  };
  if (map[s]) return { texto: map[s][0], cor: map[s][1] };
  const u = attrs?.unit_of_measurement;
  return { texto: u ? `${s} ${u}` : String(s), cor: "#2b7a8c" };
}

const LAGO = "#2b7a8c", LAGO_ESC = "#1f5c6b";
const inpControle = { flex: 1, minWidth: 0, border: `1px solid ${C.linha}`, borderRadius: 10, padding: "10px 12px", fontSize: 14, background: C.card, color: C.terra, outline: "none" };

function ControleSemAcesso({ onVoltar }) {
  return (
    <div style={{ background: C.bg, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, sans-serif", padding: 20 }}>
      <div className="text-center" style={{ maxWidth: 360 }}>
        <div style={{ background: C.vermelhoClaro, borderRadius: 18, width: 66, height: 66, display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }}><Lock size={30} style={{ color: C.vermelho }} /></div>
        <div className="font-bold text-xl" style={{ color: C.terra }}>Sem acesso ao Controle</div>
        <div style={{ color: C.cinza }} className="text-sm mt-2">Você não tem permissão para controlar a casa. Fale com um administrador.</div>
        <button onClick={onVoltar} style={{ marginTop: 20, background: C.pasto, color: "#fff", borderRadius: 12, padding: "12px 22px", fontWeight: 700 }}>Voltar ao app</button>
      </div>
    </div>
  );
}

/* ---- Peças visuais reutilizáveis ---- */
function PillToggle({ on, cor, onClick, disabled, pequeno }) {
  const w = pequeno ? 44 : 50, h = pequeno ? 26 : 30, k = h - 6;
  return (
    <button onClick={onClick} disabled={disabled} title={on ? "desligar" : "ligar"}
      role="switch" aria-checked={!!on}
      style={{ width: w, height: h, borderRadius: 999, background: on ? (cor || C.pasto) : alfa(C.cinzaClaro, 45), position: "relative", flexShrink: 0, border: "none", cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.45 : 1, transition: "background .2s" }}>
      <span style={{ position: "absolute", top: 3, left: on ? w - k - 3 : 3, width: k, height: k, borderRadius: 999, background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.28)", transition: "left .2s cubic-bezier(.25,1,.5,1)" }} />
    </button>
  );
}
function RoundBtn({ children, onClick, disabled }) {
  return (
    <button onClick={onClick} disabled={disabled}
      style={{ width: 46, height: 46, borderRadius: 999, border: `1px solid ${C.linha}`, background: disabled ? C.bg : C.card, color: C.terra, fontSize: 22, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.4 : 1, flexShrink: 0 }}>
      {children}
    </button>
  );
}
function CtrlChip({ ativo, onClick, children, cor }) {
  return (
    <button onClick={onClick}
      style={{ padding: "7px 12px", borderRadius: 999, fontSize: 12.5, fontWeight: 700, border: `1px solid ${ativo ? (cor || LAGO) : C.linha}`, background: ativo ? (cor || LAGO) : C.card, color: ativo ? "#fff" : C.cinza, cursor: "pointer" }}>
      {children}
    </button>
  );
}
function BotaoAcao({ icon: Icon, label, cor, onClick, disabled }) {
  const sec = cor === C.cinza; // cinza = ação secundária (fechar, parar...): fundo suave, legível nos dois temas
  return (
    <button onClick={onClick} disabled={disabled}
      style={{ flex: 1, background: disabled ? C.bg : sec ? alfa(C.cinza, 20) : cor, color: disabled ? C.cinzaClaro : sec ? C.terra : "#fff", borderRadius: 12, padding: "8px 6px", fontWeight: 700, fontSize: 13, border: "none", cursor: disabled ? "default" : "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
      {Icon && <Icon size={17} />}{label}
    </button>
  );
}

/* ---- Controle remoto da TV ----
   O cartão "TV Sala" (Chromecast da TV) comanda a Android TV de verdade: liga/desliga por ela e
   os botões vão pelo remote.send_command (teclas Android). Volume e mudo vão para o receiver Denon,
   por onde sai o som da sala. As mesmas ligações ficam liberadas no intermediário (controle-proxy). */
// A Hisense corta a rede no standby (fica "unavailable"): para LIGAR vai o infravermelho do Broadlink
// da sala (comando aprendido pelo técnico); para desligar, pela rede. Ligada = smarttv_4k_ffm "on".
const TV_SALA = { nome: "TV Sala", tv: "media_player.smarttv_4k_ffm", remote: "remote.smarttv_4k_ffm", som: "media_player.denon_avr_s770h",
  ir: { entity: "remote.broadlink_sala_tv", device: "liga_tv", command: "tv_on" } };
// Liga a TV: pelo IR quando existe (o IR costuma ser liga/desliga, então só se ela estiver desligada).
// Pela rede (Samsung): o 1º pedido às vezes só acorda a placa de rede; repete a cada 4 s (até 4 vezes)
// enquanto o HA não mostrar a TV ligada.
const _estadoHA = { atual: {} }; // estados reais do HA (o Controle atualiza)
// O IR de ligar é o mesmo botão de desligar, e a TV leva até ~30 s para aparecer ligada na rede:
// um 2º "Ligar" nesse tempo a desligava. Então, depois do 1º, novos "Ligar" ficam parados por 30 s.
const TV_LIGANDO_MS = 30000;
const _tvLigando = {}; // id da TV -> hora do último "Ligar"
const tvLigandoAgora = (cfg) => Date.now() - (_tvLigando[cfg.tv] || 0) < TV_LIGANDO_MS;
function ligarTv(cfg, ent, enviar) {
  if (tvLigada(ent) || tvLigandoAgora(cfg)) return;
  _tvLigando[cfg.tv] = Date.now();
  if (cfg.ir) { enviar("remote", "send_command", cfg.ir.entity, { device: cfg.ir.device, command: cfg.ir.command }); return; }
  const tentar = (n) => {
    if (n > 0 && tvLigada(_estadoHA.atual[cfg.tv])) return;
    enviar("media_player", "turn_on", cfg.tv);
    if (n < 3) setTimeout(() => tentar(n + 1), 4000);
  };
  tentar(0);
}
// TV Varanda (Samsung): teclas com nome Samsung; o modelo bloqueia abrir apps direto (sem atalhos);
// sem receiver, o volume é o da própria TV (− / +). Liga pela rede (turn_on).
// Liga pelo IR do Broadlink da Churrasqueira (o Wake-on-LAN não chega: o HA fica em outra rede);
// desliga pela rede.
const TV_VARANDA = { nome: "TV Varanda", tv: "media_player.tv_varanda", remote: "remote.tv_varanda", semApps: true, playPausaMedia: true,
  ir: { entity: "remote.broadlink_churrasqueira", device: "tv_power", command: "tv_powero_on" },
  teclas: { BACK: "KEY_RETURN", HOME: "KEY_HOME", DPAD_UP: "KEY_UP", DPAD_DOWN: "KEY_DOWN", DPAD_LEFT: "KEY_LEFT", DPAD_RIGHT: "KEY_RIGHT", DPAD_CENTER: "KEY_ENTER",
    MEDIA_REWIND: "KEY_REWIND", MEDIA_FAST_FORWARD: "KEY_FF", VOLUME_UP: "KEY_VOLUP", VOLUME_DOWN: "KEY_VOLDOWN" } };
// TV do Quarto Leo e Pri (Samsung, mesmo esquema da Varanda): liga pelo IR do Broadlink do quarto.
const TV_QUARTO_LP = { ...TV_VARANDA, nome: "TV Quarto", tv: "media_player.tv_quarto_leo_pri", remote: "remote.tv_quarto_leo_pri",
  ir: { entity: "remote.broadlink_quarto_leo_e_pri", device: "tv_power", command: "tv_power_on" } };
// TV do Quarto Visita (Samsung QN50Q8FA): mesmo esquema, liga pelo IR do Broadlink do quarto.
const TV_QUARTO_VISITA = { ...TV_VARANDA, nome: "TV Visitas", tv: "media_player.tv_quarto_visita", remote: "remote.tv_quarto_visita",
  ir: { entity: "remote.broadlink_quarto_visita", device: "tv_power", command: "tv_power_on" } };
const TV_CONTROLE = { "media_player.tv_sala": TV_SALA, "media_player.smarttv_4k_ffm": TV_SALA, "media_player.tv_varanda": TV_VARANDA, "media_player.tv_quarto_leo_pri": TV_QUARTO_LP,
  "media_player.tv_quarto_visita": TV_QUARTO_VISITA };
const TVS_COM_CONTROLE = [TV_SALA, TV_VARANDA, TV_QUARTO_LP, TV_QUARTO_VISITA];
const tvLigada = (v) => !!v && !["off", "standby", "unavailable", "unknown"].includes(v.state);
// Desenho de controle remoto (o lucide não tem): mesmo estilo de traço dos outros ícones.
function IconeControleRemoto({ size = 24, strokeWidth = 2, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="7" y="2" width="10" height="20" rx="3" />
      <circle cx="12" cy="7.5" r="2" />
      <path d="M10 13h.01M14 13h.01M10 16.5h.01M14 16.5h.01" />
    </svg>
  );
}
// Apps abertos direto na TV (media_player.play_media, tipo "app"): o Android TV Remote abre o app
// pelo link dele (o nome do pacote sozinho não abre).
const TV_APPS = [
  { nome: "Netflix", id: "https://www.netflix.com/title", marca: <span style={{ color: "#e50914", fontWeight: 900, fontSize: 22, fontFamily: "Arial Black, Arial, sans-serif" }}>N</span> },
  { nome: "YouTube", id: "https://www.youtube.com", marca: <svg width="28" height="20" viewBox="0 0 28 20"><rect width="28" height="20" rx="5" fill="#ff0000" /><path d="M11 5.5v9l8-4.5z" fill="#fff" /></svg> },
  { nome: "Disney+", id: "https://www.disneyplus.com", marca: <span style={{ color: "#2b5bd7", fontWeight: 900, fontSize: 17 }}>D+</span> },
  { nome: "Prime Video", id: "https://app.primevideo.com", marca: <span style={{ background: "#1fa0e3", color: "#fff", fontWeight: 900, fontSize: 14, borderRadius: 5, padding: "1px 6px" }}>P</span> },
];
// Volume do receiver da sala: no Denon 80% = 0 dB (referência); acima disso fica alto demais.
const TV_VOL_MAX = 0.8; // ajuste se quiser liberar mais
function TvControleModal({ cfg, ent, entSom, enviar, onFechar, topo }) {
  const ind = !ent || ["unavailable", "unknown"].includes(ent.state);
  // "Ligando…" enquanto a TV não aparece ligada (até 30 s depois do toque); redesenha quando acaba.
  const [, setTic] = useState(0);
  const ligando = !tvLigada(ent) && tvLigandoAgora(cfg);
  useEffect(() => { if (!ligando) return; const t = setTimeout(() => setTic((n) => n + 1), TV_LIGANDO_MS - (Date.now() - _tvLigando[cfg.tv]) + 50); return () => clearTimeout(t); }, [ligando]); // eslint-disable-line react-hooks/exhaustive-deps
  const toque = () => { try { navigator.vibrate?.(12); } catch { /* ok */ } };
  const tecla = (k) => {
    if (k === "MEDIA_PLAY_PAUSE" && cfg.playPausaMedia) { enviar("media_player", "media_play_pause", cfg.tv); return; }
    enviar("remote", "send_command", cfg.remote, { command: cfg.teclas?.[k] || k });
  };
  const app = (id) => enviar("media_player", "play_media", cfg.tv, { media_content_type: "app", media_content_id: id });
  const grande = topo != null;
  const seta = (k, Icone, rot) => (
    <button onClick={() => tecla(k)} aria-label={rot} style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", border: "none", background: "transparent", color: C.terra, cursor: "pointer" }}>
      <Icone size={grande ? 34 : 28} strokeWidth={2.4} />
    </button>
  );
  const linha = { display: "flex", gap: 8, flexShrink: 0 };
  const som = entSom ? { ...entSom, id: cfg.som, disponivel: !["unavailable", "unknown"].includes(entSom.state) } : null;
  const denonLigado = !!som && !["off", "standby", "unavailable", "unknown"].includes(som.state);
  return (
    <Sheet titulo={`Controle · ${cfg.nome}`} onFechar={onFechar} topo={topo}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, ...(grande ? { flex: 1, minHeight: 0, justifyContent: "space-evenly" } : {}) }}>
        <div style={linha}>
          {/* Mesmo botão liga e desliga: com a TV desligada ele liga (e o controle fica aberto). */}
          {tvLigada(ent)
            ? <BotaoAcao icon={Power} label="Desligar" cor={C.vermelho} onClick={() => { enviar("media_player", "turn_off", cfg.tv); onFechar(); }} />
            : <BotaoAcao icon={Power} label={ligando ? "Ligando…" : "Ligar"} cor={C.pasto} disabled={ligando || (ind && !cfg.ir)} onClick={() => { toque(); ligarTv(cfg, ent, enviar); setTic((n) => n + 1); }} />}
          <BotaoAcao icon={Undo2} label="Voltar" cor={C.cinza} onClick={() => tecla("BACK")} />
          <BotaoAcao icon={Home} label="Início" cor={C.cinza} onClick={() => tecla("HOME")} />
        </div>
        {/* Direcional: setas em volta do OK. */}
        <div style={{ alignSelf: "center", width: grande ? "min(70vw, 28dvh, 280px)" : 210, aspectRatio: "1 / 1", borderRadius: 999, background: C.card, border: `1px solid ${C.linha}`,
          boxShadow: "0 6px 18px #0001", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gridTemplateRows: "1fr 1fr 1fr", flexShrink: 0 }}>
          <div /> {seta("DPAD_UP", ChevronUp, "Para cima")} <div />
          {seta("DPAD_LEFT", ChevronLeft, "Para a esquerda")}
          <button onClick={() => tecla("DPAD_CENTER")} aria-label="OK" style={{ margin: "8%", borderRadius: 999, border: "none", background: C.pasto, color: "#fff", fontWeight: 800, fontSize: grande ? 20 : 17, cursor: "pointer" }}>OK</button>
          {seta("DPAD_RIGHT", ChevronRight, "Para a direita")}
          <div /> {seta("DPAD_DOWN", ChevronDown, "Para baixo")} <div />
        </div>
        {/* Volume: com o receiver Denon ligado, barra nele (arrasta e solta). Com ele desligado o som sai
            pela própria TV, que só aceita subir/descer de um em um: botões − / + no controle da TV. */}
        {!denonLigado && !ind && (() => {
          const volTv = typeof ent?.attributes?.volume_level === "number" ? Math.round(ent.attributes.volume_level * 100) : null;
          const mudoTv = ent?.attributes?.is_volume_muted === true;
          const bt = (Icone, rot, fn, cor = LAGO) => (
            <button onClick={() => { toque(); fn(); }} aria-label={rot}
              style={{ width: 46, height: 46, borderRadius: 14, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", border: "none", cursor: "pointer", background: alfa(cor, 16), color: cor }}>
              <Icone size={24} strokeWidth={2.4} />
            </button>
          );
          return (
            <div className="flex items-center gap-2" style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 16, padding: "6px 12px", flexShrink: 0 }}>
              {bt(mudoTv ? VolumeX : Volume2, mudoTv ? "Tirar do mudo" : "Deixar no mudo", () => enviar("media_player", "volume_mute", cfg.tv, { is_volume_muted: !mudoTv }), mudoTv ? C.cinzaClaro : LAGO)}
              <div className="flex-1 text-center" style={{ fontSize: 14, fontWeight: 700, color: C.terra }}>
                Volume da TV{volTv != null && <span style={{ color: C.cinza, fontWeight: 600 }}> · {mudoTv ? "mudo" : `${volTv}%`}</span>}
              </div>
              {bt(Minus, "Abaixar o volume", () => tecla("VOLUME_DOWN"))}
              {bt(Plus, "Aumentar o volume", () => tecla("VOLUME_UP"))}
            </div>
          );
        })()}
        {som && denonLigado && (
          <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 16, padding: "4px 12px", flexShrink: 0 }}>
            <BarraVolume e={som} enviar={enviar} onSoltar={(v) => { toque(); enviar("media_player", "volume_set", cfg.som, { volume_level: Math.min(TV_VOL_MAX, v) }); }} />
          </div>
        )}
        <div style={linha}>
          <BotaoAcao icon={Rewind} label="Retroceder" cor={C.cinza} onClick={() => tecla("MEDIA_REWIND")} />
          <BotaoAcao icon={Play} label="Play / Pausa" cor={LAGO} onClick={() => tecla("MEDIA_PLAY_PAUSE")} />
          <BotaoAcao icon={FastForward} label="Avançar" cor={C.cinza} onClick={() => tecla("MEDIA_FAST_FORWARD")} />
        </div>
        {!cfg.semApps && <div style={linha}>
          {TV_APPS.map((a) => (
            <button key={a.nome} onClick={() => app(a.id)} disabled={ind} aria-label={`Abrir ${a.nome}`}
              style={{ flex: 1, minWidth: 0, background: C.card, border: `1px solid ${C.linha}`, borderRadius: 12, padding: "8px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, cursor: "pointer", opacity: ind ? 0.5 : 1 }}>
              <span style={{ height: 24, display: "flex", alignItems: "center" }}>{a.marca}</span>
              <span className="truncate" style={{ fontSize: 12, fontWeight: 700, color: C.terra, maxWidth: "100%" }}>{a.nome}</span>
            </button>
          ))}
        </div>}
      </div>
    </Sheet>
  );
}

/* ---- Câmeras (menu ⋮ do Controle) ----
   Lista todas as câmeras do HA, separadas em Casa Alta (as G5) e Externas. Só abre a imagem ao vivo
   da câmera em que a pessoa tocar (uma por vez, para não pesar). Só na conexão direta (família). */
// Fora da lista: baixa resolução, mosaico do Frigate etc. Do DVR Intelbras saem o MainStream órfão do
// canal 9 e os canais 10–16 (a foto pelo DVR estoura o tempo; as mesmas câmeras ligadas direto,
// intelbras_chNN, respondem bem).
const CAMERAS_FORA = /demo|low_resolution|_package_|unvr|birdseye|mhdx_1116_mediaprofile_channel(?:9_mainstream|1[0-6]_)/i;
// Nome e ordem das câmeras da Casa Alta (número da G5 → nome), nesta ordem na tela.
const CAMERAS_CASA_ALTA = [
  [101, "Despensa"], [115, "Living"], [102, "Varanda"], [120, "Churrasqueira"], [103, "Área de Serviço 1"], [118, "Área de Serviço 2"],
  [104, "Cozinha"], [105, "Corredor Quartos 1"], [106, "Corredor Quartos 3"], [112, "Corredor Quartos 2"], [107, "Piscina 1"], [121, "Piscina 2"],
  [124, "Piscina 3"], [111, "Ofurô"], [108, "Porta Garagem"], [109, "Hall Entrada"], [110, "Escada e Elevador"], [113, "Brinquedoteca"],
  [114, "Santuário"], [116, "Ducha Externa"], [117, "Entrada"], [119, "Porta Entrada"], [122, "Pátio Casa Alta"], [123, "Lateral Casa Alta"],
];
const numeroG5 = (nome) => { const m = String(nome).match(/G5 Turret Ultra (\d+)/i); return m ? Number(m[1]) : null; };
// "G5 Turret Ultra 109 High resolution channel" → nome da lista (ou "Câmera 109"); "Cam07" → "Câmera 07".
const nomeCamera = (nome, id = "") => {
  const g = numeroG5(nome), dono = CAMERAS_CASA_ALTA.find(([n]) => n === g); if (dono) return dono[1];
  const canal = String(id).match(/mhdx_1116_mediaprofile_channel(\d+)|intelbras_ch(\d+)_/i); // DVR Intelbras
  if (canal) return `Canal ${canal[1] || canal[2]}`;
  const m = String(nome).match(/G5 Turret Ultra (\d+)/i) || String(nome).match(/^cam\s*(\d+)$/i); return m ? `Câmera ${m[1]}` : nome;
};
// Mapa das câmeras externas (imagem de satélite já girada 90° no sentido horário, 497 x 1045 px).
// Fica no Storage PRIVADO do Supabase (bucket "privado"), não no site: mostra onde estão as câmeras.
// Pontos azuis: número da câmera → posição (x, y) na imagem ORIGINAL (deitada, 1045 x 497), achados
// pela cor dos marcadores. Na imagem girada: left = (497 - y) / 497, top = x / 1045.
const MAPA_CAMERAS = { arquivo: "mapa-cameras.jpg", w: 1045, h: 497 };
const PONTOS_CAMERAS = {
  1: [210, 81], 2: [259, 106], 3: [320, 60], 4: [384, 52], 5: [466, 55], 6: [530, 61], 7: [617, 57], 8: [688, 56], 9: [767, 53],
  10: [837, 57], 11: [911, 59], 12: [991, 67], 13: [976, 109], 14: [944, 144], 15: [929, 181], 16: [929, 237], 17: [956, 293],
  18: [1024, 348], 19: [933, 356], 20: [852, 369], 21: [748, 379], 22: [667, 394], 26: [38, 138], 27: [73, 199], 28: [30, 404],
  29: [128, 387], 30: [176, 390], 31: [237, 388], 32: [144, 336], 33: [143, 279], 34: [118, 227], 37: [577, 405], 38: [506, 417],
  39: [347, 440], 40: [197, 232],
};
// Número da câmera externa (Frigate): "Camera 07", "Cam07", camera.camera_07…
const numeroCamExterna = (nome, id) => { const m = `${nome} ${id}`.match(/\bcam(?:era)?[\s_-]*0*(\d{1,2})\b/i); return m ? Number(m[1]) : null; };
const canalDvr = (id) => { const m = String(id).match(/mhdx_1116_mediaprofile_channel(\d+)|intelbras_ch(\d+)_/i); return m ? Number(m[1] || m[2]) : null; };
// deitado = com uma câmera aberta, o mapa volta à horizontal (gira 90° anti-horário) para caber melhor.
function MapaCameras({ cams, aberta, onEscolher, deitado }) {
  const [url, setUrl] = useState(null), [erro, setErro] = useState("");
  useEffect(() => {
    supabase.storage.from("privado").createSignedUrl(MAPA_CAMERAS.arquivo, 3600)
      .then(({ data, error }) => (error || !data?.signedUrl ? setErro("O mapa ainda não foi enviado ao Supabase (Storage > privado > mapa-cameras.jpg).") : setUrl(data.signedUrl)));
  }, []);
  if (erro) return <div style={{ color: C.cinza, fontSize: 13.5, marginBottom: 12 }}>{erro}</div>;
  if (!url) return <div style={{ color: C.cinza, fontSize: 13.5, marginBottom: 12 }}>Carregando o mapa…</div>;
  return (
    <div style={{ position: "relative", width: "100%", aspectRatio: deitado ? `${MAPA_CAMERAS.w} / ${MAPA_CAMERAS.h}` : `${MAPA_CAMERAS.h} / ${MAPA_CAMERAS.w}`, borderRadius: 14, overflow: "hidden", marginBottom: 14, background: "#000" }}>
      {deitado
        // A imagem guardada é a vertical: deitada, ela gira -90° dentro da caixa horizontal.
        ? <img src={url} alt="Mapa das câmeras externas" draggable={false} style={{ position: "absolute", left: "50%", top: "50%", width: `${(MAPA_CAMERAS.h / MAPA_CAMERAS.w) * 100}%`, height: `${(MAPA_CAMERAS.w / MAPA_CAMERAS.h) * 100}%`, transform: "translate(-50%, -50%) rotate(-90deg)", display: "block" }} />
        : <img src={url} alt="Mapa das câmeras externas" draggable={false} style={{ width: "100%", height: "100%", display: "block" }} />}
      {Object.entries(PONTOS_CAMERAS).map(([n, [x, y]]) => {
        const c = cams.find((k) => k.numero === Number(n));
        const sel = c && c.id === aberta;
        return (
          <button key={n} onClick={() => c && !c.fora && onEscolher(sel ? null : c.id)} aria-label={c ? `Câmera ${n}` : `Câmera ${n} (não encontrada)`}
            style={{ position: "absolute", left: deitado ? `${(x / MAPA_CAMERAS.w) * 100}%` : `${((MAPA_CAMERAS.h - y) / MAPA_CAMERAS.h) * 100}%`, top: deitado ? `${(y / MAPA_CAMERAS.h) * 100}%` : `${(x / MAPA_CAMERAS.w) * 100}%`, width: deitado ? 26 : 36, height: deitado ? 26 : 36, transform: "translate(-50%, -50%)",
              borderRadius: 999, border: sel ? "3px solid #ffd43b" : "none", background: sel ? alfa("#ffd43b", 30) : "transparent", cursor: c && !c.fora ? "pointer" : "default", padding: 0,
              boxShadow: sel ? "0 0 0 3px #0008" : "none" }}>
            {(!c || c.fora) && <span style={{ position: "absolute", right: 2, top: 2, width: 9, height: 9, borderRadius: 999, background: C.vermelho, border: "1.5px solid #fff" }} />}
          </button>
        );
      })}
    </div>
  );
}
/* ---- Acesso temporário às câmeras para o técnico (manutenção) ----
   O admin cria um link com prazo; o técnico abre (#cameras=…), sem login, e vê todas as câmeras
   (imagem atualizando ~1 vez por segundo, com zoom). A função pública confere código e prazo a cada
   imagem; quando o prazo acaba (ou o admin encerra), o link para de funcionar. */
const linkCamTec = (token) => `${window.location.origin}${window.location.pathname}#cameras=${token}`;
const fmtPrazo = (iso) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
function AcessoTecnicoSheet({ onFechar }) {
  const [nome, setNome] = useState(""), [horas, setHoras] = useState(4), [lista, setLista] = useState(null), [erro, setErro] = useState(""), [criado, setCriado] = useState(null), [ocupado, setOcupado] = useState(false);
  const carregar = () => supabase.from("acessos_cameras").select("*").order("criado_em", { ascending: false }).limit(30)
    .then(({ data, error }) => { if (error) setErro(/acessos_cameras/.test(error.message) ? "Falta rodar o SQL acessos-cameras.sql no Supabase." : error.message); setLista(data || []); });
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const criar = async () => {
    setOcupado(true); setErro("");
    const b = crypto.getRandomValues(new Uint8Array(24));
    const token = btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const ate = new Date(Date.now() + horas * 3600000).toISOString();
    const { data, error } = await supabase.from("acessos_cameras").insert({ token, nome: nome.trim() || null, ate }).select().single();
    setOcupado(false);
    if (error) { setErro(/acessos_cameras/.test(error.message) ? "Falta rodar o SQL acessos-cameras.sql no Supabase." : error.message); return; }
    setCriado(data); carregar();
  };
  const encerrar = async (a) => {
    if (!(await Dialog.confirm({ titulo: "Encerrar acesso", mensagem: `Encerrar agora o acesso${a.nome ? " de " + a.nome : ""}? O link para de funcionar.`, okLabel: "Encerrar", perigo: true }))) return;
    await supabase.from("acessos_cameras").update({ revogado_em: new Date().toISOString() }).eq("id", a.id);
    if (criado?.id === a.id) setCriado(null);
    carregar();
  };
  const texto = (a) => `Acesso às câmeras do Rancho Abdalla${a.nome ? " para " + a.nome : ""} (manutenção), válido até ${fmtPrazo(a.ate)}:\n${linkCamTec(a.token)}`;
  const verde = { width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 13, fontWeight: 700, fontSize: 15, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 };
  const campo = { border: `1px solid ${C.linha}`, borderRadius: 10, padding: "10px 12px", fontSize: 16, background: C.card, color: C.terra, width: "100%", boxSizing: "border-box" };
  return (
    <Sheet titulo="Acesso para técnico" onFechar={onFechar}>
      <div style={{ color: C.cinza, fontSize: 13.5, marginBottom: 10 }}>Gera um link para o técnico ver TODAS as câmeras pelo celular, sem login, por um tempo. Ele só vê as imagens (não mexe em nada da casa). Quando o prazo acaba, o link para de funcionar.</div>
      {erro && <div style={{ color: C.vermelho, fontSize: 13.5, marginBottom: 8 }}>{erro}</div>}
      {!criado ? (<>
        <label style={{ fontSize: 13, fontWeight: 700, color: C.cinza }}>Nome do técnico (opcional)<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: João (câmeras)" style={{ ...campo, marginTop: 4 }} /></label>
        <div style={{ fontSize: 13, fontWeight: 700, color: C.cinza, margin: "10px 0 6px" }}>Por quanto tempo</div>
        <div className="flex flex-wrap gap-2" style={{ marginBottom: 12 }}>
          {[[2, "2 horas"], [4, "4 horas"], [8, "8 horas"], [24, "1 dia"], [72, "3 dias"], [168, "7 dias"]].map(([h, t]) => (
            <button key={h} onClick={() => setHoras(h)} style={{ borderRadius: 999, padding: "7px 14px", fontSize: 14, fontWeight: 700, background: horas === h ? C.pasto : C.card, color: horas === h ? "#fff" : C.terra, border: `1px solid ${horas === h ? C.pasto : C.linha}` }}>{t}</button>
          ))}
        </div>
        <button onClick={criar} disabled={ocupado} style={{ ...verde, opacity: ocupado ? 0.6 : 1 }}>{ocupado ? "Criando…" : "Criar link"}</button>
      </>) : (
        <div className="flex flex-col" style={{ gap: 8 }}>
          <div style={{ background: C.pastoClaro, borderRadius: 12, padding: 12, fontSize: 14, color: C.terra, whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{texto(criado)}</div>
          <button onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(texto(criado))}`, "_blank")} style={verde}><MessageCircle size={18} /> Enviar pelo WhatsApp</button>
          <button onClick={() => { navigator.clipboard?.writeText(linkCamTec(criado.token)); }} style={{ color: C.cinza, fontWeight: 700, fontSize: 14, padding: 6 }}><Copy size={14} style={{ display: "inline", verticalAlign: -2 }} /> Copiar o link</button>
          <button onClick={() => setCriado(null)} style={{ color: C.pasto, fontWeight: 700, fontSize: 14, padding: 6 }}>Criar outro</button>
        </div>
      )}
      {lista && lista.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 12.5, fontWeight: 800, color: C.cinza, textTransform: "uppercase", marginBottom: 4 }}>Histórico de acessos</div>
          {lista.map((a) => {
            const valendo = !a.revogado_em && Date.parse(a.ate) > Date.now();
            const sit = valendo ? ["Valendo", C.pasto] : a.revogado_em ? [`Encerrado ${fmtPrazo(a.revogado_em)}`, C.vermelho] : ["Vencido", C.cinza];
            return (
              <div key={a.id} className="flex items-center gap-2" style={{ borderTop: `1px solid ${C.linha}`, padding: "8px 0", opacity: valendo ? 1 : 0.7 }}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2" style={{ fontSize: 14, fontWeight: 700, color: C.terra }}>
                    <span className="truncate">{a.nome || "Técnico"}</span>
                    <span style={{ fontSize: 11, fontWeight: 800, color: sit[1], flexShrink: 0 }}>{sit[0]}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: C.cinza }}>Criado {fmtPrazo(a.criado_em)} · vence {fmtPrazo(a.ate)}</div>
                </div>
                {valendo && <button onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(texto(a))}`, "_blank")} aria-label="Enviar de novo" style={{ padding: 6, color: C.pasto }}><MessageCircle size={17} /></button>}
                {valendo && <button onClick={() => encerrar(a)} aria-label="Encerrar acesso" style={{ padding: 6, color: C.vermelho }}><Trash2 size={17} /></button>}
              </div>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
// Tela do técnico (#cameras=…): lista todas as câmeras; tocar abre a imagem (~1 por segundo, com zoom).
export function CamerasTecnicoPage({ token }) {
  const [info, setInfo] = useState(null), [erro, setErro] = useState(""), [aberta, setAberta] = useState(null), [img, setImg] = useState(null), [aba, setAba] = useState("alta");
  const chamar = async (body) => {
    const { data, error } = await supabase.functions.invoke("dynamic-worker", { body: { token, ...body } });
    if (!error && !data?.error) return data;
    let msg = data?.error; if (!msg && error?.context) { try { msg = (await error.context.json())?.error; } catch { /* sem corpo */ } }
    throw new Error(msg || "Não deu para abrir as câmeras agora.");
  };
  useEffect(() => { chamar({ acao: "cam_lista" }).then(setInfo).catch((e) => setErro(e.message)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Imagem da câmera aberta: pede a próxima quando a anterior chega (cerca de 1 por segundo).
  useEffect(() => {
    if (!aberta) return; let vivo = true; setImg(null);
    const proxima = async () => {
      if (!vivo) return;
      try { const d = await chamar({ acao: "cam_foto", id: aberta, largura: 960 }); if (vivo) setImg(d.img); }
      catch (e) { if (vivo && /terminou/.test(e.message)) { setErro(e.message); return; } }
      if (vivo) setTimeout(proxima, 700);
    };
    proxima();
    return () => { vivo = false; };
  }, [aberta]); // eslint-disable-line react-hooks/exhaustive-deps
  const cams = (info?.cams || []).filter((c) => !CAMERAS_FORA.test(c.id)).map((c) => ({ ...c, nomeVis: nomeCamera(c.nome, c.id), g5: /g5/i.test(c.id + " " + c.nome), canal: canalDvr(c.id),
    ordem: (() => { const i = CAMERAS_CASA_ALTA.findIndex(([n]) => n === numeroG5(c.nome)); return i < 0 ? 999 : i; })() }))
    .sort((a, b) => a.ordem - b.ordem || a.nomeVis.localeCompare(b.nomeVis, "pt-BR", { numeric: true }));
  const grupos = { alta: cams.filter((c) => c.g5), baixa: cams.filter((c) => !c.g5 && c.canal != null && c.canal <= 9), externa: cams.filter((c) => !c.g5 && (c.canal == null || c.canal > 9)) };
  const cam = cams.find((c) => c.id === aberta);
  return (
    <div style={{ minHeight: "100dvh", background: C.bg, color: C.terra, fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <div className="mx-auto" style={{ maxWidth: 520, padding: "0 12px 30px" }}>
        <div style={{ background: C.cabecalho, color: "#fff", borderRadius: "0 0 20px 20px", padding: "18px 16px", margin: "0 -12px 12px" }}>
          <div style={{ fontSize: 18, fontWeight: 800 }}>Câmeras · Rancho Abdalla</div>
          <div style={{ fontSize: 12.5, opacity: 0.85 }}>Acesso de manutenção{info?.nome ? ` · ${info.nome}` : ""}{info?.ate ? ` · até ${fmtPrazo(info.ate)}` : ""}</div>
        </div>
        {erro && <div style={{ color: C.vermelho, fontWeight: 700, textAlign: "center", padding: 16 }}>{erro}</div>}
        {!info && !erro && <div style={{ color: C.cinza, textAlign: "center", padding: 16 }}>Carregando as câmeras…</div>}
        {cam && !erro && (
          <div style={{ position: "sticky", top: 0, zIndex: 3, background: C.bg, paddingBottom: 8 }}>
            <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", background: "#000", aspectRatio: "16 / 9" }}>
              {img ? <ZoomPinca><img src={img} alt={cam.nomeVis} draggable={false} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} /></ZoomPinca>
                : <div className="flex items-center justify-center" style={{ width: "100%", height: "100%", color: "#ffffffaa", fontSize: 13.5 }}>Carregando a câmera…</div>}
              <span style={{ position: "absolute", left: 10, top: 10, background: "#0009", color: "#fff", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 700 }}>{cam.nomeVis}</span>
            </div>
            <button onClick={() => setAberta(null)} style={{ width: "100%", marginTop: 6, color: C.cinza, fontWeight: 700, fontSize: 13.5, padding: 6 }}>Fechar a câmera</button>
          </div>
        )}
        {info && !erro && (<>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginBottom: 10 }}>
            {[["alta", "Casa Alta"], ["externa", "Área Externa"], ["baixa", "Casa Baixa"]].map(([k, t]) => (
              <button key={k} onClick={() => setAba(k)} style={{ borderRadius: 12, padding: "9px 4px", fontSize: 13, fontWeight: 800, background: aba === k ? C.pasto : C.card, color: aba === k ? "#fff" : C.terra, border: `1px solid ${aba === k ? C.pasto : C.linha}` }}>{t} ({grupos[k].length})</button>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {grupos[aba].map((c) => (
              <button key={c.id} onClick={() => setAberta(c.id === aberta ? null : c.id)} disabled={c.fora} className="flex items-center gap-2"
                style={{ minWidth: 0, textAlign: "left", background: c.id === aberta ? alfa(LAGO, 14) : C.card, border: `1px solid ${c.id === aberta ? LAGO : C.linha}`, borderRadius: 12, padding: 10, opacity: c.fora ? 0.5 : 1 }}>
                <Cctv size={18} style={{ color: c.id === aberta ? LAGO : C.cinza, flexShrink: 0 }} />
                <span className="flex-1 min-w-0 truncate" style={{ fontSize: 13.5, fontWeight: 700 }}>{c.nomeVis}</span>
                {c.fora && <span style={{ fontSize: 11, color: C.cinzaClaro }}>sem sinal</span>}
              </button>
            ))}
          </div>
        </>)}
      </div>
    </div>
  );
}
function CamerasModal({ pedirHA, assinarHA, baseUrl, direto, onFechar }) {
  const [tecnico, setTecnico] = useState(false);
  const [aba, setAba] = useState("alta"); // alta | externa | baixa | todas
  const [lista, setLista] = useState(null), [erro, setErro] = useState(""), [aberta, setAberta] = useState(null);
  const [live, setLive] = useState(false); // vídeo ao vivo (HLS) em vez das fotos a 3 por segundo
  const carregar = () => pedirHA({ type: "get_states" }).then((todos) => {
    setLista((todos || []).filter((x) => String(x.entity_id).startsWith("camera.") && !CAMERAS_FORA.test(x.entity_id))
      .map((x) => ({ id: x.entity_id, nome: nomeCamera(x.attributes?.friendly_name || x.entity_id, x.entity_id), ordem: (() => { const i = CAMERAS_CASA_ALTA.findIndex(([n]) => n === numeroG5(x.attributes?.friendly_name || "")); return i < 0 ? 999 : i; })(), tk: x.attributes?.access_token, fora: ["unavailable", "unknown"].includes(x.state),
        g5: /g5/i.test(x.entity_id + " " + (x.attributes?.friendly_name || "")), canal: canalDvr(x.entity_id), numero: numeroCamExterna(x.attributes?.friendly_name || "", x.entity_id) }))
      .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR", { numeric: true })));
  }).catch((e) => setErro(e.message));
  useEffect(() => { if (direto) carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // O token da câmera troca de tempos em tempos: com uma aberta, relê a cada 4 min.
  useEffect(() => { if (!aberta) return; const t = setInterval(carregar, 4 * 60000); return () => clearInterval(t); }, [aberta]); // eslint-disable-line react-hooks/exhaustive-deps
  const cam = aberta && lista?.find((c) => c.id === aberta);
  const grupo = (titulo, itens) => itens.length > 0 && (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 12.5, fontWeight: 800, color: C.cinza, textTransform: "uppercase", marginBottom: 6 }}>{titulo}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {itens.map((c) => {
          const sel = c.id === aberta;
          return (
            <button key={c.id} onClick={() => setAberta(sel ? null : c.id)} disabled={c.fora}
              className="flex items-center gap-2" style={{ minWidth: 0, textAlign: "left", background: sel ? alfa(LAGO, 14) : C.card, border: `1px solid ${sel ? LAGO : C.linha}`, borderRadius: 12, padding: "10px 10px", opacity: c.fora ? 0.5 : 1 }}>
              <Cctv size={18} style={{ color: sel ? LAGO : C.cinza, flexShrink: 0 }} />
              <span className="flex-1 min-w-0 truncate" style={{ fontSize: 13.5, fontWeight: 700, color: C.terra }}>{c.nome}</span>
              {c.fora && <span style={{ fontSize: 11, color: C.cinzaClaro, flexShrink: 0 }}>sem sinal</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
  return (
    <Sheet titulo="Câmeras" onFechar={onFechar} topo={0} acao={direto && (
      <button onClick={() => setTecnico(true)} aria-label="Acesso para técnico" title="Acesso para técnico" style={{ background: C.card, borderRadius: 999, padding: 7, border: `1px solid ${C.linha}`, color: C.terra }}><Wrench size={18} /></button>
    )}>
      {!direto && <div style={{ color: C.cinza, fontSize: 14 }}>As câmeras ficam disponíveis só para a família (conexão direta com a casa).</div>}
      {direto && erro && <div style={{ color: C.vermelho, fontSize: 13.5 }}>{erro}</div>}
      {direto && !lista && !erro && <div style={{ color: C.cinza, fontSize: 14 }}>Carregando as câmeras…</div>}
      {cam && (
        // Imagem ao vivo parada no alto enquanto a lista rola por baixo.
        <div style={{ position: "sticky", top: 0, zIndex: 3, background: C.bg, paddingBottom: 8, marginBottom: 4 }}>
          {live
            ? <CameraLive key={cam.id} cam={cam} pedirHA={pedirHA} assinarHA={assinarHA} baseUrl={baseUrl} />
            : <CameraAoVivo key={cam.id} cam={{ id: cam.id, nome: cam.nome, url: cam.tk ? `${baseUrl}/api/camera_proxy/${cam.id}?token=${cam.tk}&width=${cam.g5 ? 960 : 640}` : null, aviso: cam.tk ? null : "Câmera sem imagem agora." }} ms={333} />}
          <div className="flex items-center gap-2" style={{ marginTop: 6 }}>
            <div className="flex" style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 999, padding: 3 }}>
              {[[false, "3 fps"], [true, "Live"]].map(([v, t]) => (
                <button key={t} onClick={() => setLive(v)} style={{ borderRadius: 999, padding: "5px 12px", fontSize: 13, fontWeight: 700, background: live === v ? LAGO : "transparent", color: live === v ? "#fff" : C.cinza }}>{t}</button>
              ))}
            </div>
            <button onClick={() => setAberta(null)} className="flex-1" style={{ color: C.cinza, fontWeight: 700, fontSize: 13.5, padding: 6 }}>Fechar a câmera</button>
          </div>
        </div>
      )}
      {tecnico && <AcessoTecnicoSheet onFechar={() => setTecnico(false)} />}
      {lista && lista.length === 0 && <div style={{ color: C.cinza, fontSize: 14 }}>Nenhuma câmera encontrada no Home Assistant.</div>}
      {/* Abas: Casa Alta (G5), Área Externa (mapa + canais 10–16 do DVR), Casa Baixa (canais 1–9), Todas. */}
      {lista && lista.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginBottom: 12 }}>
          {[["alta", "Casa Alta"], ["externa", "Área Externa"], ["baixa", "Casa Baixa"], ["todas", "Todas Cam"]].map(([k, t]) => (
            <button key={k} onClick={() => setAba(k)} style={{ borderRadius: 12, padding: "9px 4px", fontSize: 12.5, fontWeight: 800, lineHeight: 1.15,
              background: aba === k ? C.pasto : C.card, color: aba === k ? "#fff" : C.terra, border: `1px solid ${aba === k ? C.pasto : C.linha}` }}>{t}</button>
          ))}
        </div>
      )}
      {lista && (() => {
        const alta = lista.filter((c) => c.g5);
        const baixa = lista.filter((c) => !c.g5 && c.canal != null && c.canal <= 9).sort((a, b) => a.canal - b.canal);
        const canaisFora = lista.filter((c) => !c.g5 && c.canal != null && c.canal > 9).sort((a, b) => a.canal - b.canal);
        const externas = lista.filter((c) => !c.g5 && c.canal == null);
        if (aba === "alta") return grupo("Casa Alta", alta);
        if (aba === "baixa") return grupo("Casa Baixa", baixa);
        if (aba === "externa") return (<>
          <MapaCameras cams={externas} aberta={aberta} onEscolher={setAberta} deitado={!!cam} />
          {grupo("Outras câmeras externas", canaisFora)}
        </>);
        return (<>{grupo("Casa Alta", alta)}{grupo("Casa Baixa", baixa)}{grupo("Área Externa", [...externas.sort((a, b) => (a.numero ?? 999) - (b.numero ?? 999)), ...canaisFora])}</>);
      })()}
    </Sheet>
  );
}

/* ---- Alarme (menu ⋮ do Controle) ---- */
const ESTADO_ALARME = {
  disarmed: ["Desarmado", "#2f7d4f"], armed_away: ["Armado", "#c8862a"], armed_home: ["Armado (em casa)", "#c8862a"], armed_night: ["Armado (noite)", "#c8862a"],
  arming: ["Armando…", "#c8862a"], pending: ["Disparando em instantes…", "#b34a3a"], disarming: ["Desarmando…", "#2f7d4f"], triggered: ["DISPARADO", "#b34a3a"],
};
// Número da zona no nome ("03-Esq Garagem", "AMT 4010 05 Entr SL Var") para casar com a memória de disparo.
const numeroZona = (id, nome) => { const m = String(nome || "").replace(/^AMT 4010\s*/i, "").match(/^(\d{1,2})/) || String(id).match(/_(\d{2})(?:_|$)/) || String(id).match(/sensor_(\d+)$/); return m ? String(Number(m[1])) : null; };
function lerAlarme(cfg, ents) {
  const painel = ents[cfg.painel];
  const zonas = Object.keys(ents).filter((id) => cfg.zona.test(id)).map((id) => {
    const v = ents[id]; const nome = String(v?.attributes?.friendly_name || id).replace(/^AMT 4010\s*/i, "");
    return { id, nome, num: numeroZona(id, v?.attributes?.friendly_name), aberta: v?.state === "on", fora: !v || ["unavailable", "unknown"].includes(v.state) };
  }).sort((a, b) => Number(a.num || 999) - Number(b.num || 999));
  const mem = (ents[cfg.memoria]?.attributes?.zones || []).map((z) => String(Number(String(z).replace(/\D/g, "")) || z));
  const disparadas = zonas.filter((z) => mem.includes(z.num));
  // Estado de verdade: o da central, ou o das partições/atributo partitions_armed (AMT 4010).
  const partes = (cfg.partes || []).map((id) => ents[id]?.state).filter(Boolean);
  let estado = painel?.state;
  const at = painel?.attributes || {};
  if (partes.includes("triggered") || (at.partitions_alarmed || []).length > 0) estado = "triggered";
  else if (!/^armed|arming|triggered|pending/.test(estado || "") && (partes.some((x) => /^armed/.test(x)) || at.armed_bit === true || (at.partitions_armed || []).length > 0)) estado = "armed_away";
  return { painel, estado, zonas, disparadas, memoria: mem, sirene: ents[cfg.sirene]?.state === "on" };
}
// Com a senha salva no servidor (tabela alarme_senha), armar/desarmar vai pelo intermediário, que
// põe a senha — o celular nunca a vê. Sem senha salva, o app pede a senha como antes.
function AlarmeModal({ ents, enviar, souAdmin, onFechar }) {
  const [comSenha, setComSenha] = useState(() => new Set());
  const [aviso, setAviso] = useState("");
  const lerSalvas = () => supabase.rpc("alarmes_com_senha").then(({ data }) => { if (Array.isArray(data)) setComSenha(new Set(data.map((x) => (typeof x === "string" ? x : x.alarmes_com_senha)))); });
  useEffect(() => { lerSalvas(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pedirSenha = async (cfg, armar) => {
    const code = await Dialog.prompt({ titulo: armar ? `Armar · ${cfg.nome}` : `Desarmar · ${cfg.nome}`, mensagem: "Digite a senha da central do alarme.", valor: "", inputType: "password", okLabel: armar ? "Armar" : "Desarmar" });
    if (code) enviar("alarm_control_panel", armar ? "alarm_arm_away" : "alarm_disarm", cfg.painel, { code: String(code).trim() });
  };
  const comando = async (cfg, armar) => {
    // Senha salva só vale para administrador; os demais digitam a senha da central.
    if (!souAdmin || !comSenha.has(cfg.painel)) { pedirSenha(cfg, armar); return; }
    if (!(await Dialog.confirm({ titulo: armar ? "Armar o alarme" : "Desarmar o alarme", mensagem: `${armar ? "Armar" : "Desarmar"} o alarme da ${cfg.nome}?`, okLabel: armar ? "Armar" : "Desarmar", perigo: !armar }))) return;
    setAviso("Enviando…");
    const { data, error } = await supabase.functions.invoke(PROXY_FN, { body: { acao: "alarme", painel: cfg.painel, armar } });
    if (!error && data?.ok) { setAviso(""); return; }
    setAviso("");
    pedirSenha(cfg, armar); // não deu pelo servidor (função antiga ou senha errada): pede a senha
  };
  const salvarSenha = async (cfg) => {
    const v = await Dialog.prompt({ titulo: `Senha · ${cfg.nome}`, mensagem: "Senha da central (fica guardada só no servidor; deixe em branco para apagar).", valor: "", inputType: "password", okLabel: "Salvar" });
    if (v === null) return;
    const { error } = await supabase.rpc("definir_senha_alarme", { p_painel: cfg.painel, p_senha: v });
    setAviso(error ? (/definir_senha_alarme/.test(error.message) ? "Falta rodar o SQL alarme-senha.sql no Supabase." : error.message) : "");
    lerSalvas();
  };
  return (
    <Sheet titulo="Alarme" onFechar={onFechar}>
      {aviso && <div style={{ color: aviso === "Enviando…" ? C.cinza : C.vermelho, fontSize: 13.5, marginBottom: 8 }}>{aviso}</div>}
      {ALARMES.map((cfg) => {
        const al = lerAlarme(cfg, ents);
        const [txt, cor] = ESTADO_ALARME[al.estado] || [al.painel ? haEstado(al.estado).texto : "Sem sinal da central", C.cinza];
        const armado = /^armed|arming|triggered|pending/.test(al.estado || "");
        const abertas = al.zonas.filter((z) => z.aberta);
        return (
          <div key={cfg.painel} style={{ background: C.card, border: `1px solid ${al.estado === "triggered" ? "#b34a3a" : C.linha}`, borderRadius: 14, padding: 12, marginBottom: 12 }}>
            <div className="flex items-center gap-2">
              <ShieldCheck size={20} style={{ color: cor, flexShrink: 0 }} />
              <span className="flex-1 font-bold" style={{ fontSize: 16 }}>{cfg.nome}</span>
              <span className={al.estado === "triggered" ? "ah-pisca" : ""} style={{ fontSize: 13, fontWeight: 800, color: cor }}>{txt}</span>
            </div>
            {al.estado === "triggered" && (
              <div style={{ marginTop: 8, background: alfa("#b34a3a", 12), borderRadius: 10, padding: "8px 10px", color: "#b34a3a", fontSize: 14, fontWeight: 700 }}>
                {al.disparadas.length ? `Disparou: ${al.disparadas.map((z) => z.nome).join(", ")}` : al.memoria.length ? `Disparou: zona ${al.memoria.join(", ")}` : "Disparou (zona não informada)"}
                {al.sirene && " · sirene tocando"}
              </div>
            )}
            <div className="flex gap-2" style={{ marginTop: 10 }}>
              <BotaoAcao icon={Lock} label="Armar" cor={C.ambar} disabled={!al.painel || armado} onClick={() => comando(cfg, true)} />
              <BotaoAcao icon={LockOpen} label="Desarmar" cor={C.pasto} disabled={!al.painel || !armado} onClick={() => comando(cfg, false)} />
            </div>
            {souAdmin && (
              <button onClick={() => salvarSenha(cfg)} className="flex items-center gap-1" style={{ marginTop: 8, fontSize: 12.5, fontWeight: 700, color: comSenha.has(cfg.painel) ? C.pasto : C.cinza }}>
                <KeyRound size={13} /> {comSenha.has(cfg.painel) ? "Senha salva (trocar)" : "Salvar a senha da central"}
              </button>
            )}
            <div style={{ marginTop: 10, fontSize: 12.5, fontWeight: 700, color: C.cinza }}>
              {abertas.length ? `Abertas agora (${abertas.length}): ${abertas.map((z) => z.nome).join(", ")}` : "Todas as zonas fechadas"}
            </div>
            {al.memoria.length > 0 && al.estado !== "triggered" && (
              <div style={{ marginTop: 4, fontSize: 12, color: C.cinzaClaro }}>Último disparo na memória: {al.disparadas.length ? al.disparadas.map((z) => z.nome).join(", ") : `zona ${al.memoria.join(", ")}`}</div>
            )}
          </div>
        );
      })}
    </Sheet>
  );
}

/* ---- CASCATA: depois de desligada, só liga de novo após 15 min ----
   Os canos levam ~15 min para esvaziar; ligar com água no cano dá tranco e queima o motor. Vale para
   todos (conta a partir da hora em que o HA registrou o desligamento). O intermediário confere também. */
const CASCATA_ID = "switch.piscina_rele_3";
const CASCATA_ESPERA_MS = 15 * 60000;
// Hora em que desligou, guardada pelo próprio HA (automação "Cascata trava de 15 min"; sobrevive a
// reinício). Sem ela, vale a hora da última mudança do interruptor.
const CASCATA_DESLIGOU = "input_datetime.cascata_desligou_em";
const ehCascata = (id, nome) => id === CASCATA_ID || /cascata/i.test(nome || "");
const faltaCascata = (v, desl) => {
  const t = Number(desl?.attributes?.timestamp) * 1000 || v?.mudou;
  return v?.state === "off" && t ? Math.max(0, t + CASCATA_ESPERA_MS - Date.now()) : 0;
};
// "faltam 14 min (libera às 14:05)" — nada de "14:40", que parece horário.
const faltaTexto = (ms) => { const min = Math.ceil(ms / 60000); const as = new Date(Date.now() + ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); return `${min === 1 ? "falta 1 minuto" : `faltam ${min} minutos`} (libera às ${as})`; };

/* ---- ROBÔS aspiradores (Xiaomi Vacuum 5 Pro, integração xiaomi_home) — menu ⋮ → Robôs ----
   Tudo do lado do HA foi montado pela sessão HOME ASSISTANT: botões de limpeza, sensores e os
   alertas (binary_sensor "on" = precisa de atenção). O app só lê e manda os comandos. */
const ROBOS = [
  { chave: "cozinha", nome: "Robô Cozinha", id: "vacuum.robo_cozinha", p: "xiaomi_us_1174134561_ov21gl",
    iniciar: ["input_button", "press", "input_button.robo_cozinha_limpar_cozinha_e_living"], iniciarTxt: "Limpar Cozinha e Living" },
  { chave: "varanda", nome: "Robô Varanda", id: "vacuum.robo_varanda", p: "xiaomi_us_1174138194_ov21gl",
    iniciar: ["vacuum", "start", "vacuum.robo_varanda"], iniciarTxt: "Limpar a Varanda" },
];
// [nome, sufixo do % de vida, sufixo do que falta, unidade do que falta, alerta (binary_sensor)]
const ROBO_PECAS = [
  ["Escova principal", "brush_life_level_p_12_1", "brush_left_time_p_12_2", "h", "trocar_escova_principal"],
  ["Escova lateral", "brush_life_level_p_13_1", "brush_left_time_p_13_2", "h", "trocar_escova_lateral"],
  ["Filtro", "filter_life_level_p_14_1", "filter_left_time_p_14_2", "h", "trocar_filtro"],
  ["Pano (mop)", "mop_life_level_p_9_1", "mop_left_time_p_9_2", "h", "trocar_pano_mop"],
  ["Saco de pó", "dust_bag_life_level_p_19_1", "dust_bag_left_time_p_19_2", "", "trocar_saco_de_po"],
  ["Detergente", "detergent_left_level_p_18_1", "detergent_left_time_p_18_4", "", "trocar_detergente"],
];
const ROBO_TANQUES = [["Água limpa", "water_tank_status_p_2_98", "Empty", "Vazio", "tanque_de_agua_limpa_vazio"], ["Água suja", "sewage_tank_status_p_2_97", "Full", "Cheio", "tanque_de_agua_suja_cheio"]];
const ROBO_NOTURNA = "automation.robos_limpeza_noturna_automatica";
const roboSensor = (r, suf) => `sensor.${r.p}_${suf}`;
const roboAlerta = (r, suf) => `binary_sensor.robo_${r.chave}_${suf}`;
const ROBO_STATUS = ["battery_level_p_3_1", "charging_state_p_3_2", "sweep_mop_status_p_2_96", "cleaning_progress_p_2_89", "fault_p_2_3"];
const ROBO_IDS = new Set([ROBO_NOTURNA, ...ROBOS.flatMap((r) => [r.id,
  ...ROBO_STATUS.map((x) => roboSensor(r, x)),
  ...ROBO_PECAS.flatMap(([, v, f, , a]) => [roboSensor(r, v), roboSensor(r, f), roboAlerta(r, a)]),
  ...ROBO_TANQUES.flatMap(([, x, , , a]) => [roboSensor(r, x), roboAlerta(r, a)]), roboAlerta(r, "com_erro")])]);
const ROBO_ESTADO = { docked: "Na base", cleaning: "Limpando", returning: "Voltando à base", paused: "Pausado", idle: "Parado", error: "Com erro" };
const ROBO_MODO = { Idle: "Parado", Sweeping: "Aspirando", Mopping: "Passando pano", "Sweeping and Mopping": "Aspirando e passando pano" };
const corVida = (pc) => (pc == null ? C.cinza : pc > 40 ? C.pasto : pc >= 15 ? C.ambar : C.vermelho);
const numHA = (v) => { const n = Number(v?.state); return v && Number.isFinite(n) ? n : null; };
// Alertas ligados agora: [{ id, robo, item, detalhe, mudou }]
function alertasRobos(ents) {
  const out = [];
  ROBOS.forEach((r) => {
    ROBO_PECAS.forEach(([nome, vida, , , a]) => { const v = ents[roboAlerta(r, a)]; if (v?.state === "on") { const pc = numHA(ents[roboSensor(r, vida)]); out.push({ id: roboAlerta(r, a), robo: r.nome, item: nome, detalhe: pc != null ? `${pc}% de vida` : "trocar", mudou: v.mudou }); } });
    ROBO_TANQUES.forEach(([nome, , , txt, a]) => { const v = ents[roboAlerta(r, a)]; if (v?.state === "on") out.push({ id: roboAlerta(r, a), robo: r.nome, item: `Tanque de ${nome.toLowerCase()}`, detalhe: txt.toLowerCase(), mudou: v.mudou }); });
    const e = ents[roboAlerta(r, "com_erro")]; if (e?.state === "on") out.push({ id: roboAlerta(r, "com_erro"), robo: r.nome, item: "Robô com erro", detalhe: `código ${ents[roboSensor(r, "fault_p_2_3")]?.state ?? "?"}`, mudou: e.mudou });
  });
  return out;
}

function BarraVida({ pc }) {
  return (
    <div style={{ height: 7, borderRadius: 99, background: alfa(C.cinzaClaro, 30), overflow: "hidden" }}>
      <div style={{ width: `${Math.max(0, Math.min(100, pc ?? 0))}%`, height: "100%", borderRadius: 99, background: corVida(pc), transition: "width .4s" }} />
    </div>
  );
}

function CartaoRobo({ r, ents, enviar }) {
  const v = ents[r.id], st = v?.state;
  const sen = (x) => ents[roboSensor(r, x)];
  const bat = numHA(sen("battery_level_p_3_1")), prog = numHA(sen("cleaning_progress_p_2_89"));
  // só erro de verdade (alerta do HA: fault + robô em "error"); o fault sozinho traz códigos de aviso (ex.: 210030)
  const fault = ents[roboAlerta(r, "com_erro")]?.state === "on" ? sen("fault_p_2_3")?.state : null;
  const limpando = st === "cleaning";
  const iniciar = async () => {
    if (!(await Dialog.confirm({ titulo: r.nome, mensagem: `${r.iniciarTxt} agora?`, okLabel: "Iniciar" }))) return;
    enviar(...r.iniciar);
  };
  const btn = (bg, cor) => ({ flex: 1, background: bg, color: cor, borderRadius: 12, padding: "11px 6px", fontWeight: 800, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 });
  return (
    <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 16, padding: 12, marginBottom: 12 }}>
      <div className="flex items-center gap-3">
        <div style={{ width: 44, height: 44, borderRadius: 12, background: alfa(LAGO, limpando ? 26 : 14), color: LAGO, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Bot size={24} /></div>
        <div className="flex-1 min-w-0">
          <div style={{ fontWeight: 800, fontSize: 16, color: C.terra }}>{r.nome}</div>
          <div style={{ fontSize: 13, fontWeight: 700, color: st === "error" ? C.vermelho : limpando ? LAGO : C.cinza }}>
            {!v ? "Sem sinal" : ROBO_ESTADO[st] || haEstado(st).texto}
            {limpando && prog != null ? ` · ${prog}%` : ""}
            {limpando && ROBO_MODO[sen("sweep_mop_status_p_2_96")?.state] ? ` · ${ROBO_MODO[sen("sweep_mop_status_p_2_96")?.state]}` : ""}
          </div>
        </div>
        {bat != null && <div style={{ fontSize: 14, fontWeight: 800, color: corVida(bat), fontVariantNumeric: "tabular-nums" }}>🔋 {bat}%</div>}
      </div>
      {fault && fault !== "0" && <div style={{ marginTop: 8, fontSize: 13, color: C.vermelho, fontWeight: 700 }}>Falha no robô (código {fault})</div>}
      <div className="flex gap-2" style={{ marginTop: 10 }}>
        <button onClick={iniciar} disabled={!v} style={btn(C.pasto, "#fff")}><Play size={16} /> Iniciar</button>
        <button onClick={() => enviar("vacuum", "stop", r.id)} disabled={!v} style={btn(alfa(C.cinza, 20), C.terra)}><Pause size={16} /> Parar</button>
        <button onClick={() => enviar("vacuum", "return_to_base", r.id)} disabled={!v} style={btn(alfa(LAGO, 16), LAGO)}><Home size={16} /> Base</button>
      </div>
      <div style={{ fontSize: 12, fontWeight: 800, color: C.cinza, textTransform: "uppercase", margin: "14px 0 6px" }}>Manutenção</div>
      {ROBO_PECAS.map(([nome, vida, falta, un]) => {
        const pc = numHA(sen(vida)), f = sen(falta)?.state;
        return (
          <div key={vida} style={{ marginBottom: 8 }}>
            <div className="flex items-center justify-between" style={{ fontSize: 13.5, marginBottom: 3 }}>
              <span style={{ fontWeight: 700, color: C.terra }}>{nome}</span>
              <span style={{ color: C.cinza, fontVariantNumeric: "tabular-nums" }}>
                <b style={{ color: corVida(pc) }}>{pc != null ? `${pc}%` : "—"}</b>
                {f != null && !["unknown", "unavailable"].includes(f) ? ` · falta ${f}${un ? " " + un : ""}` : ""}
              </span>
            </div>
            <BarraVida pc={pc} />
          </div>
        );
      })}
      <div className="flex gap-2" style={{ marginTop: 6 }}>
        {ROBO_TANQUES.map(([nome, x, ruim, txt]) => {
          const t = sen(x)?.state, mal = t === ruim;
          return (
            <div key={x} style={{ flex: 1, borderRadius: 10, padding: "7px 9px", background: mal ? alfa(C.vermelho, 14) : alfa(C.pasto, 10), fontSize: 13 }}>
              <div style={{ color: C.cinza, fontWeight: 700 }}>{nome}</div>
              <div style={{ fontWeight: 800, color: mal ? C.vermelho : C.pasto }}>{!t ? "—" : mal ? txt : "OK"}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RobosModal({ ents, enviar, onFechar }) {
  const aut = ents[ROBO_NOTURNA];
  return (
    <Sheet titulo="Robôs" onFechar={onFechar}>
      {aut && (
        <div className="flex items-center gap-3" style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14, padding: "10px 12px", marginBottom: 12 }}>
          <Moon size={20} style={{ color: C.lago, flexShrink: 0 }} />
          <div className="flex-1 min-w-0">
            <div style={{ fontWeight: 800, fontSize: 14.5, color: C.terra }}>Limpeza noturna automática</div>
            <div style={{ fontSize: 12.5, color: C.cinza }}>{aut.state === "on" ? "Ligada" : "Desligada"}</div>
          </div>
          <PillToggle on={aut.state === "on"} cor={LAGO} onClick={() => enviar("automation", aut.state === "on" ? "turn_off" : "turn_on", ROBO_NOTURNA)} />
        </div>
      )}
      {ROBOS.map((r) => <CartaoRobo key={r.id} r={r} ents={ents} enviar={enviar} />)}
    </Sheet>
  );
}

/* ---- Popup do PORTÃO (menu ⋮ do Controle) ---- */
const PORTAO_ID = "cover.portao_garagem";
// Câmeras do Frigate que mostram o portão, na ordem em que aparecem no popup (29 em cima, 28 embaixo).
const PORTAO_CAMERAS = [{ id: "camera.cam29", nome: "Câmera 29" }, { id: "camera.cam28", nome: "Câmera 28" }];
const PORTAO_MS = 6000; // tempo da animação de abrir/fechar
// Popup da PORTA DE ENTRADA: fechadura Yale da Porta da Frente + câmeras G5 do UniFi Protect
// (119 em cima, 109 embaixo). Só há o canal de alta resolução (2688×1512): a foto vem reduzida
// pelo HA (largura) para não pesar no celular.
const PORTA_ID = "lock.fechadura_porta_frente";
const PORTA_CAMERAS = [
  { id: "camera.g5_turret_ultra_high_resolution_channel_23", nome: "Câmera 119", largura: 960 },
  { id: "camera.g5_turret_ultra_high_resolution_channel_3", nome: "Câmera 109", largura: 960 },
];
// Desenho de um portão de correr: a folha desliza para a direita ao abrir e volta ao fechar.
// Mexe na hora em que o comando é enviado e depois acompanha o estado que o Home Assistant informa.
function PortaoModal({ ent, enviar, onFechar, cameras = [], topo }) {
  const st = ent?.state;
  // Último comando enviado. Vale até o Home Assistant informar um estado diferente do que havia
  // na hora do toque (se o sensor do portão não atualizar, o desenho não "volta" sozinho).
  const [cmd, setCmd] = useState(null); // { alvo: "aberto" | "fechado", st0 }
  const [animando, setAnimando] = useState(false);
  useEffect(() => { if (cmd && st !== cmd.st0) setCmd(null); }, [st, cmd]);
  useEffect(() => { if (!animando) return; const t = setTimeout(() => setAnimando(false), PORTAO_MS); return () => clearTimeout(t); }, [animando, cmd]);
  const doHA = st === "open" || st === "opening" ? "aberto" : st === "closed" || st === "closing" ? "fechado" : null;
  const alvo = cmd?.alvo || doHA || "fechado";
  const movendo = animando || st === "opening" || st === "closing";
  const ind = ent && ["unavailable", "unknown"].includes(st);
  const texto = movendo ? (alvo === "aberto" ? "Abrindo…" : "Fechando…")
    : cmd ? (cmd.alvo === "aberto" ? "Aberto" : "Fechado")
      : st === "open" ? "Aberto" : st === "closed" ? "Fechado" : ind ? "Sem resposta do portão" : !ent ? "Sem sinal do portão" : haEstado(st).texto;
  const acionar = (abrir) => { enviar("cover", abrir ? "open_cover" : "close_cover", PORTAO_ID); setCmd({ alvo: abrir ? "aberto" : "fechado", st0: st }); setAnimando(true); };
  const barras = Array.from({ length: 14 }, (_, i) => i);
  return (
    <Sheet titulo="Portão" onFechar={onFechar} topo={topo}>
      {/* Câmeras no tamanho original (16:9). Quem cresce para ocupar a tela é o desenho do portão. */}
      <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", gap: 8, marginBottom: 8 }}>
        {cameras.map((c) => <CameraAoVivo key={c.id} cam={c} topo={topo} />)}
      </div>
      <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 16, padding: "8px 10px 6px",
        ...(topo != null ? { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } : {}) }}>
        <svg viewBox="0 0 320 172" role="img" aria-label={`Portão: ${texto}`} style={{ width: "100%", display: "block", ...(topo != null ? { flex: 1, minHeight: 60, height: "100%" } : { height: 76 }) }}>
          <defs><clipPath id="vao-portao"><rect x="30" y="18" width="260" height="130" /></clipPath></defs>
          <rect x="0" y="146" width="320" height="26" rx="5" style={{ fill: alfa(C.cinzaClaro, 22) }} />
          <rect x="8" y="143" width="304" height="4" rx="2" style={{ fill: alfa(C.cinzaClaro, 70) }} />
          <g clipPath="url(#vao-portao)">
            <g style={{ transform: `translateX(${alvo === "aberto" ? 252 : 0}px)`, transition: `transform ${PORTAO_MS}ms cubic-bezier(.45,.05,.35,1)` }}>
              <rect x="30" y="32" width="260" height="9" rx="3" style={{ fill: C.pastoEsc }} />
              <rect x="30" y="128" width="260" height="9" rx="3" style={{ fill: C.pastoEsc }} />
              {barras.map((i) => <rect key={i} x={37 + i * 18.4} y="41" width="6" height="87" rx="2" style={{ fill: C.pasto }} />)}
              <circle cx="62" cy="141" r="4.5" style={{ fill: C.terra }} />
              <circle cx="258" cy="141" r="4.5" style={{ fill: C.terra }} />
            </g>
          </g>
          <rect x="14" y="16" width="16" height="131" rx="3" style={{ fill: C.cinza }} />
          <rect x="290" y="16" width="16" height="131" rx="3" style={{ fill: C.cinza }} />
          {/* luz de aviso: pisca em âmbar enquanto o portão se move */}
          <circle cx="22" cy="9" r="6" className={movendo ? "ah-pisca" : ""} style={{ fill: movendo ? C.ambar : alfa(C.cinzaClaro, 60) }} />
        </svg>
        <div className="text-center" style={{ marginTop: 2, flexShrink: 0, fontSize: topo != null ? 16 : 14, fontWeight: 800, color: movendo ? C.ambarTexto : alvo === "aberto" ? C.ambarTexto : C.terra }}>{texto}</div>
      </div>
      {/* Botões maiores no popup de tela cheia (crescem com a tela, de 56 a 84 px). */}
      <div className="flex gap-2" style={{ marginTop: 10, flexShrink: 0 }}>
        <button onClick={() => acionar(true)} className="flex items-center justify-center gap-2" style={{ flex: 1, background: C.pasto, color: "#fff", borderRadius: 16, padding: 12, fontWeight: 800, fontSize: topo != null ? 18 : 16, minHeight: topo != null ? "clamp(56px, 10dvh, 84px)" : undefined }}><DoorOpen size={topo != null ? 22 : 19} /> Abrir</button>
        <button onClick={() => acionar(false)} className="flex items-center justify-center gap-2" style={{ flex: 1, background: alfa(C.cinza, 20), color: C.terra, borderRadius: 16, padding: 12, fontWeight: 800, fontSize: topo != null ? 18 : 16, minHeight: topo != null ? "clamp(56px, 10dvh, 84px)" : undefined }}><DoorClosed size={topo != null ? 22 : 19} /> Fechar</button>
      </div>
    </Sheet>
  );
}

// Mesma lógica do portão: câmeras no alto e, embaixo, a porta com a fechadura e os botões.
// O toque já mostra "Destrancando…/Trancando…" até o Home Assistant informar outro estado.
function PortaModal({ ent, enviar, onFechar, cameras = [], topo }) {
  const st = ent?.state;
  const [cmd, setCmd] = useState(null); // { alvo: "unlocked" | "locked", st0 }
  useEffect(() => { if (cmd && st !== cmd.st0 && !["locking", "unlocking"].includes(st)) setCmd(null); }, [st, cmd]);
  useEffect(() => { if (!cmd) return; const t = setTimeout(() => setCmd(null), 15000); return () => clearTimeout(t); }, [cmd]); // sem resposta: volta ao estado do HA
  const ind = !ent || ["unavailable", "unknown"].includes(st);
  const movendo = !!cmd || st === "locking" || st === "unlocking";
  const aberta = cmd ? cmd.alvo === "unlocked" : st === "unlocked" || st === "unlocking";
  const texto = cmd ? (cmd.alvo === "unlocked" ? "Destrancando…" : "Trancando…")
    : st === "unlocking" ? "Destrancando…" : st === "locking" ? "Trancando…"
      : st === "locked" ? "Trancada" : st === "unlocked" ? "Destrancada" : st === "jammed" ? "Travou no meio — tente de novo"
        : !ent ? "Sem sinal da fechadura" : "Sem resposta da fechadura";
  const acionar = (abrir) => { enviar("lock", abrir ? "unlock" : "lock", PORTA_ID); setCmd({ alvo: abrir ? "unlocked" : "locked", st0: st }); };
  const cor = ind ? C.cinzaClaro : aberta ? C.ambar : C.pasto;
  const Icone = aberta ? LockOpen : Lock;
  const grande = topo != null;
  return (
    <Sheet titulo="Porta Entrada" onFechar={onFechar} topo={topo}>
      <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", gap: 8, marginBottom: 8 }}>
        {cameras.map((c) => <CameraAoVivo key={c.id} cam={c} topo={topo} />)}
      </div>
      <div className="flex flex-col items-center justify-center" style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 16, padding: "10px 12px", gap: 6,
        ...(grande ? { flex: 1, minHeight: 0 } : {}) }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: C.cinza }}>Porta da Frente</div>
        <div className={movendo ? "ah-pisca" : ""} style={{ width: grande ? "clamp(56px, 11dvh, 96px)" : 56, height: grande ? "clamp(56px, 11dvh, 96px)" : 56, borderRadius: 999,
          background: alfa(cor, 16), color: cor, display: "flex", alignItems: "center", justifyContent: "center", transition: "background .25s, color .25s" }}>
          <Icone size={grande ? 40 : 28} strokeWidth={2.2} />
        </div>
        <div className="text-center" style={{ fontSize: grande ? 16 : 14, fontWeight: 800, color: aberta && !ind ? C.ambarTexto : C.terra }}>{texto}</div>
      </div>
      <div className="flex gap-2" style={{ marginTop: 10, flexShrink: 0 }}>
        <button onClick={() => acionar(true)} disabled={ind} className="flex items-center justify-center gap-2" style={{ flex: 1, background: ind ? C.bg : C.pasto, color: ind ? C.cinzaClaro : "#fff", borderRadius: 16, padding: 12, fontWeight: 800, fontSize: grande ? 18 : 16, minHeight: grande ? "clamp(56px, 10dvh, 84px)" : undefined }}><LockOpen size={grande ? 22 : 19} /> Destrancar</button>
        <button onClick={() => acionar(false)} disabled={ind} className="flex items-center justify-center gap-2" style={{ flex: 1, background: ind ? C.bg : alfa(C.cinza, 20), color: ind ? C.cinzaClaro : C.terra, borderRadius: 16, padding: 12, fontWeight: 800, fontSize: grande ? 18 : 16, minHeight: grande ? "clamp(56px, 10dvh, 84px)" : undefined }}><Lock size={grande ? 22 : 19} /> Trancar</button>
      </div>
    </Sheet>
  );
}

// Pinçar para dar zoom (até 5x) na imagem da câmera; com zoom, um dedo arrasta; dois toques
// rápidos voltam ao normal. Sem zoom, um dedo continua rolando a tela.
function ZoomPinca({ children }) {
  const ref = useRef(null), alvo = useRef(null);
  useEffect(() => {
    const el = ref.current;
    let z = { s: 1, x: 0, y: 0 }, ini = null, ultimoToque = 0;
    const aplicar = () => { alvo.current.style.transform = `translate(${z.x}px, ${z.y}px) scale(${z.s})`; el.style.touchAction = z.s > 1 ? "none" : "pan-y"; };
    const limitar = () => {
      const mx = (el.clientWidth * (z.s - 1)) / 2, my = (el.clientHeight * (z.s - 1)) / 2;
      z.x = Math.max(-mx, Math.min(mx, z.x)); z.y = Math.max(-my, Math.min(my, z.y));
    };
    // Ponto do toque em relação ao centro da imagem.
    const rel = (x, y) => { const r = el.getBoundingClientRect(); return { x: x - r.left - r.width / 2, y: y - r.top - r.height / 2 }; };
    const doisDedos = (t) => ({ d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), m: rel((t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2) });
    const umDedo = (t) => ({ p: rel(t.clientX, t.clientY), x: z.x, y: z.y });
    const inicio = (ev) => {
      if (ev.touches.length === 2) { ev.preventDefault(); ini = { ...doisDedos(ev.touches), s: z.s, x: z.x, y: z.y }; return; }
      if (ev.touches.length !== 1) return;
      const agora = Date.now();
      if (agora - ultimoToque < 300 && z.s > 1) { z = { s: 1, x: 0, y: 0 }; aplicar(); ini = null; ultimoToque = 0; return; }
      ultimoToque = agora;
      ini = z.s > 1 ? umDedo(ev.touches[0]) : null;
    };
    const mover = (ev) => {
      if (!ini) return;
      if (ev.touches.length === 2 && ini.d) {
        ev.preventDefault();
        const { d, m } = doisDedos(ev.touches);
        const s2 = Math.max(1, Math.min(5, ini.s * (d / ini.d)));
        // O ponto entre os dedos fica parado na imagem enquanto o zoom muda.
        z = { s: s2, x: m.x - (s2 / ini.s) * (ini.m.x - ini.x), y: m.y - (s2 / ini.s) * (ini.m.y - ini.y) };
        limitar(); aplicar();
      } else if (ev.touches.length === 1 && ini.p) {
        ev.preventDefault();
        const p2 = rel(ev.touches[0].clientX, ev.touches[0].clientY);
        z.x = ini.x + p2.x - ini.p.x; z.y = ini.y + p2.y - ini.p.y;
        limitar(); aplicar();
      }
    };
    const fim = (ev) => {
      if (z.s < 1.05) { z = { s: 1, x: 0, y: 0 }; aplicar(); }
      ini = ev.touches.length === 1 && z.s > 1 ? umDedo(ev.touches[0]) : null; // tirou um dos dois dedos: segue arrastando
    };
    const op = { passive: false };
    el.addEventListener("touchstart", inicio, op); el.addEventListener("touchmove", mover, op);
    el.addEventListener("touchend", fim); el.addEventListener("touchcancel", fim);
    return () => { el.removeEventListener("touchstart", inicio, op); el.removeEventListener("touchmove", mover, op); el.removeEventListener("touchend", fim); el.removeEventListener("touchcancel", fim); };
  }, []);
  return (
    <div ref={ref} style={{ width: "100%", height: "100%", overflow: "hidden", touchAction: "pan-y" }}>
      <div ref={alvo} style={{ width: "100%", height: "100%", transformOrigin: "center center", willChange: "transform" }}>{children}</div>
    </div>
  );
}

// Câmera "ao vivo" leve para o celular: uma foto nova da câmera a cada ~1 s (camera_proxy).
// A foto seguinte só troca quando terminou de carregar (sem piscar); para quando o popup fecha
// ou o app vai para segundo plano. O token da câmera muda a cada ~5 min e a URL acompanha.
// No modo rápido (3 fps no popup Câmeras) pede uma foto a cada ~333 ms, com até 2 a caminho ao mesmo
// tempo; mostra sempre a mais nova que chegar. Foto que não chega em 15 s é abandonada (o DVR às
// vezes não responde e a câmera ficava presa em "Carregando").
const CAMERA_MS = 1000;
function CameraAoVivo({ cam, topo, ms = CAMERA_MS }) {
  const [src, setSrc] = useState(null);
  const [falhou, setFalhou] = useState(false);
  const urlRef = useRef(cam.url);
  urlRef.current = cam.url;
  useEffect(() => {
    if (!cam.url) return;
    let vivo = true, timer = null, erros = 0, voando = 0, ultima = 0;
    const max = ms < CAMERA_MS ? 2 : 1;
    const pedir = () => {
      const img = new Image(), t0 = Date.now();
      let fim = false;
      const acabou = (ok) => {
        if (fim) return; fim = true; voando--; clearTimeout(desiste);
        if (!vivo) return;
        if (!ok) { erros++; if (erros >= 3) setFalhou(true); return; }
        if (t0 < ultima) return;
        ultima = t0; erros = 0; setFalhou(false); setSrc(img.src);
      };
      const desiste = setTimeout(() => { img.src = ""; acabou(false); }, 15000);
      voando++;
      img.onload = () => acabou(true);
      img.onerror = () => acabou(false);
      img.src = `${urlRef.current}&t=${t0}`;
    };
    const tique = () => {
      if (!vivo) return;
      if (document.visibilityState === "visible" && voando < max) pedir();
      timer = setTimeout(tique, erros ? CAMERA_MS * 2 : ms);
    };
    tique();
    return () => { vivo = false; clearTimeout(timer); };
  }, [!!cam.url, ms]); // eslint-disable-line react-hooks/exhaustive-deps
  const ok = cam.url && src && !falhou;
  return (
    // Cada câmera fica em 16:9, mas nunca mais alta que metade do espaço que sobra na tela
    // (o resto do popup ocupa ~280 px): assim tudo cabe sem rolagem.
    // 16:9 sempre (sem cortar a imagem). Numa tela baixa demais a câmera fica menor e centralizada,
    // para sobrar ~240 px ao portão e aos botões.
    <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", background: "#000", aspectRatio: "16 / 9", alignSelf: "center",
      width: `min(100%, calc(${topo != null ? `(100dvh - ${topo}px - 300px)` : "(92dvh - 280px)"} / 2 * 16 / 9))` }}>
      {ok
        ? <ZoomPinca><img src={src} alt={cam.nome} draggable={false} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /></ZoomPinca>
        : <div className="flex items-center justify-center" style={{ width: "100%", height: "100%", color: "#ffffffaa", fontSize: 13.5, padding: 16, textAlign: "center" }}>{cam.aviso || (falhou ? "Câmera sem imagem agora." : "Carregando a câmera…")}</div>}
      <span style={{ position: "absolute", left: 10, top: 10, background: "#0009", color: "#fff", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
        {ok && <span className="ah-pisca" style={{ width: 7, height: 7, borderRadius: 999, background: "#e5484d" }} />}{cam.nome}
      </span>
    </div>
  );
}

// Vídeo ao vivo de verdade. 1º tenta WebRTC pelo go2rtc do HA (abre em 1–3 s); se não chegar
// imagem em 8 s (ex.: fora de casa sem TURN) ou der erro, cai para HLS (camera/stream), que leva
// 12–17 s para ficar pronto nas câmeras do DVR. HLS só no celular que toca HLS sozinho.
// ponytail: sem hls.js; se algum navegador precisar, adicionar o hls.js só para ele.
function CameraLive({ cam, pedirHA, assinarHA, baseUrl }) {
  const ref = useRef(null), tocandoRef = useRef(false);
  const [erro, setErro] = useState(""), [tocando, setTocando] = useState(false), [lento, setLento] = useState(false);
  useEffect(() => {
    const v = ref.current; let vivo = true, pc = null, cancelar = null, timer = null;
    const limparRTC = () => { clearTimeout(timer); cancelar?.(); cancelar = null; try { pc?.close(); } catch { /* ok */ } pc = null; };
    const hls = () => {
      if (!vivo || tocandoRef.current) return;
      limparRTC(); v.srcObject = null; setLento(true);
      if (!v.canPlayType("application/vnd.apple.mpegurl")) { setErro("Este aparelho não abre o Live. Use o 3 fps."); return; }
      pedirHA({ type: "camera/stream", entity_id: cam.id, format: "hls" }, 40000)
        .then((r) => { if (!vivo) return; v.src = baseUrl + r.url; v.play().catch(() => {}); })
        .catch(() => { if (vivo) setErro("Esta câmera não tem vídeo ao vivo agora. Use o 3 fps."); });
    };
    (async () => {
      try {
        if (!window.RTCPeerConnection || !assinarHA) throw new Error("sem WebRTC");
        const cfg = await pedirHA({ type: "camera/webrtc/get_client_config", entity_id: cam.id }).catch(() => ({}));
        if (!vivo) return;
        pc = new RTCPeerConnection(cfg?.configuration || {});
        if (cfg?.dataChannel) pc.createDataChannel(cfg.dataChannel);
        pc.addTransceiver("video", { direction: "recvonly" });
        pc.addTransceiver("audio", { direction: "recvonly" });
        pc.ontrack = (ev) => { if (ev.streams[0] && v.srcObject !== ev.streams[0]) { v.srcObject = ev.streams[0]; v.play().catch(() => {}); } };
        let sessao = null, remoto = false;
        const meus = [], deles = [];
        const mandar = (c) => pedirHA({ type: "camera/webrtc/candidate", entity_id: cam.id, session_id: sessao, candidate: c }).catch(() => {});
        pc.onicecandidate = (ev) => { if (!ev.candidate) return; const c = ev.candidate.toJSON(); if (sessao) mandar(c); else meus.push(c); };
        const oferta = await pc.createOffer();
        await pc.setLocalDescription(oferta);
        if (!vivo) return;
        cancelar = assinarHA({ type: "camera/webrtc/offer", entity_id: cam.id, offer: oferta.sdp }, async (e) => {
          if (!vivo || !pc) return;
          if (e?.type === "session") { sessao = e.session_id; meus.splice(0).forEach(mandar); }
          else if (e?.type === "answer") {
            await pc.setRemoteDescription({ type: "answer", sdp: e.answer }).catch(hls);
            remoto = true; deles.splice(0).forEach((c) => pc?.addIceCandidate(c).catch(() => {}));
          } else if (e?.type === "candidate") {
            const c = typeof e.candidate === "string" ? { candidate: e.candidate, sdpMLineIndex: 0 } : e.candidate;
            if (remoto) pc.addIceCandidate(c).catch(() => {}); else deles.push(c);
          } else if (e?.type === "error") hls();
        });
        if (!cancelar) throw new Error("sem conexão");
        timer = setTimeout(hls, 8000);
      } catch { hls(); }
    })();
    return () => { vivo = false; limparRTC(); v.srcObject = null; v.removeAttribute("src"); v.load(); };
  }, [cam.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ position: "relative", borderRadius: 14, overflow: "hidden", background: "#000", aspectRatio: "16 / 9", width: "100%" }}>
      <ZoomPinca>
        <video ref={ref} muted playsInline autoPlay onPlaying={() => { tocandoRef.current = true; setTocando(true); }}
          onError={() => setErro("Não deu para abrir o vídeo ao vivo. Use o 3 fps.")}
          style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
      </ZoomPinca>
      {!tocando && (
        <div className="flex items-center justify-center" style={{ position: "absolute", inset: 0, color: "#ffffffaa", fontSize: 13.5, padding: 16, textAlign: "center" }}>
          {erro || (lento ? "Conectando… esta câmera leva uns 15 segundos para abrir." : "Abrindo o vídeo ao vivo…")}
        </div>
      )}
      <span style={{ position: "absolute", left: 10, top: 10, background: "#0009", color: "#fff", borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
        {tocando && <span className="ah-pisca" style={{ width: 7, height: 7, borderRadius: 999, background: "#e5484d" }} />}{cam.nome} · Live
      </span>
    </div>
  );
}

/* ===================== TEMPO (estação Ecowitt GW3000C + Open-Meteo) =====================
   Os números vêm da estação do rancho no HA (direto da casa ou pelo intermediário); o
   desenho do céu (sol, nublado...) vem do Open-Meteo pela localização da casa. Chuva ou raio
   medidos pela estação têm prioridade sobre o Open-Meteo. */
const CLIMA_PAPEIS = [
  ["temp", /outdoor temp/], ["sensacao", /feels like/], ["umidade", /^gw3000c (outdoor )?humidity$/],
  ["rajadaMax", /max.*gust|gust.*max/], ["rajada", /gust/], ["vento", /wind speed/], ["direcao", /wind dir/],
  ["uv", /\buv\b/], ["lux", /lux|illuminance|light intensity/], ["radiacao", /solar rad/],
  ["chuvaTaxa", /rain rate/], ["chuvaHoje", /daily rain|rain daily|24h rain/], ["chuvaMes", /monthly rain/], ["chuvaAno", /yearly rain/],
  ["raios", /lightning (strikes|count)/], ["raioDist", /lightning dist/], ["raioHora", /last lightning|lightning (time|strike)$/],
];
// Procura pelo identificador (sensor.gw3000c_outdoor_temperature → "gw3000c outdoor temperature"),
// que não muda quando alguém renomeia o sensor no HA; o nome fica de reserva.
const textoSensor = (x) => String(x.id || "").replace(/^sensor\./, "").replace(/_/g, " ");
function lerClima(sensores) {
  const out = {}, usados = new Set();
  for (const [papel, re] of CLIMA_PAPEIS) {
    const ok = (x) => !usados.has(x.id) && !["unknown", "unavailable", ""].includes(x.state);
    const s = sensores.find((x) => ok(x) && re.test(textoSensor(x))) || sensores.find((x) => ok(x) && re.test(norm(x.nome)));
    if (s) { out[papel] = s; usados.add(s.id); }
  }
  return out;
}
const numC = (s) => { const n = Number(s?.state); return Number.isFinite(n) ? n : null; };
const fmtC = (s, casas = 1) => { const n = numC(s); return n == null ? "—" : n.toLocaleString("pt-BR", { maximumFractionDigits: casas }); };
const DIRECOES = ["N", "NE", "L", "SE", "S", "SO", "O", "NO"];
const direcaoTexto = (g) => (g == null ? "" : DIRECOES[Math.round(((g % 360) + 360) % 360 / 45) % 8]);

// Busca a estação a cada 60 s (só com o app na tela) e o céu do Open-Meteo a cada 15 min.
const serveClima = (x) => String(x.entity_id).startsWith("sensor.gw3000c_") || (String(x.entity_id).startsWith("sensor.") && /^gw3000c/i.test(String(x.attributes?.friendly_name || "")));
// No rancho, direto da casa (família); fora dele, ou para quem não tem o token, pelo intermediário.
async function buscarClima(eu) {
  try {
    const { estados, lat, lon } = await lerDaCasa(eu, "clima", serveClima, true);
    if (estados.length) return { lat, lon, sensores: estados.map((x) => ({ id: x.entity_id, nome: x.attributes?.friendly_name || x.entity_id, state: x.state, unidade: x.attributes?.unit_of_measurement || "", tipo: x.attributes?.device_class || "", mudou: x.last_changed })) };
  } catch { /* fora do rancho ou sem o token */ }
  const { data, error } = await supabase.functions.invoke(PROXY_FN, { body: { acao: "clima" } });
  return error ? null : data;
}
function useClima(eu) {
  const euRef = useRef(eu); euRef.current = eu;
  const [est, setEst] = useState(null);
  const [ceu, setCeu] = useState(null);
  useEffect(() => {
    let vivo = true, t;
    const buscar = async () => {
      if (document.visibilityState === "visible") {
        const data = await buscarClima(euRef.current);
        if (vivo && Array.isArray(data?.sensores) && data.sensores.length) setEst({ s: lerClima(data.sensores), lat: data.lat, lon: data.lon, em: Date.now() });
      }
      if (vivo) t = setTimeout(buscar, 60000);
    };
    buscar();
    const voltar = () => { if (document.visibilityState === "visible") { clearTimeout(t); buscar(); } };
    document.addEventListener("visibilitychange", voltar);
    return () => { vivo = false; clearTimeout(t); document.removeEventListener("visibilitychange", voltar); };
  }, []);
  useEffect(() => {
    if (est?.lat == null || est?.lon == null) return;
    let vivo = true, t;
    const buscar = async () => {
      try {
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${est.lat}&longitude=${est.lon}&current=weather_code,is_day,cloud_cover&daily=precipitation_probability_max&forecast_days=1&timezone=auto`);
        const j = await r.json();
        if (vivo && j?.current) setCeu({ ...j.current, chanceChuva: j.daily?.precipitation_probability_max?.[0] ?? null });
      } catch { /* sem internet: fica com a estação */ }
      if (vivo) t = setTimeout(buscar, 15 * 60000);
    };
    buscar();
    return () => { vivo = false; clearTimeout(t); };
  }, [est?.lat, est?.lon]);
  return est ? { ...est, ceu } : null;
}

const FUNDOS_TEMPO = {
  sol: "linear-gradient(160deg, #f7bb4f 0%, #e57a35 100%)",
  parcial: "linear-gradient(160deg, #4f9fd4 0%, #e8b25e 100%)",
  nublado: "linear-gradient(160deg, #8492a0 0%, #4c5a68 100%)",
  chuva: "linear-gradient(160deg, #3f72a3 0%, #213f5c 100%)",
  raio: "linear-gradient(160deg, #474b80 0%, #1b1d3a 100%)",
  neblina: "linear-gradient(160deg, #a2acb4 0%, #6a757e 100%)",
  noite: "linear-gradient(160deg, #26356a 0%, #0d1330 100%)",
  noiteNuvem: "linear-gradient(160deg, #3b4766 0%, #161c33 100%)",
};
function condicaoTempo(cl) {
  const s = cl.s, c = cl.ceu;
  const h = new Date().getHours();
  const dia = c ? c.is_day === 1 : h >= 6 && h < 18;
  const taxa = numC(s.chuvaTaxa);
  const ultimoRaio = s.raioHora ? Date.parse(s.raioHora.state) : NaN;
  if (Number.isFinite(ultimoRaio) && Date.now() - ultimoRaio < 30 * 60000) return { Icon: CloudLightning, texto: "Raios por perto", fundo: "raio" };
  if (taxa != null && taxa > 0) return taxa >= 10 ? { Icon: CloudRainWind, texto: "Chuva forte", fundo: "chuva" } : { Icon: CloudRain, texto: "Chovendo", fundo: "chuva" };
  const code = c?.weather_code;
  if (code != null) {
    if (code === 0) return dia ? { Icon: Sun, texto: "Céu limpo", fundo: "sol" } : { Icon: Moon, texto: "Céu limpo", fundo: "noite" };
    if (code <= 2) return dia ? { Icon: CloudSun, texto: code === 1 ? "Poucas nuvens" : "Parcialmente nublado", fundo: "parcial" } : { Icon: CloudMoon, texto: code === 1 ? "Poucas nuvens" : "Parcialmente nublado", fundo: "noiteNuvem" };
    if (code === 3) return { Icon: Cloudy, texto: "Nublado", fundo: dia ? "nublado" : "noiteNuvem" };
    if (code === 45 || code === 48) return { Icon: CloudFog, texto: "Neblina", fundo: "neblina" };
    if (code >= 51 && code <= 57) return { Icon: CloudDrizzle, texto: "Garoa", fundo: "chuva" };
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { Icon: CloudRain, texto: "Chuva", fundo: "chuva" };
    if (code >= 95) return { Icon: CloudLightning, texto: "Tempestade", fundo: "raio" };
    return { Icon: Cloud, texto: "Nublado", fundo: dia ? "nublado" : "noiteNuvem" };
  }
  // Sem o Open-Meteo: usa a luz medida pela estação.
  const lux = numC(s.lux);
  if (!dia) return { Icon: Moon, texto: "Noite", fundo: "noite" };
  if (lux != null && lux < 8000) return { Icon: Cloudy, texto: "Nublado", fundo: "nublado" };
  return { Icon: Sun, texto: "Sol", fundo: "sol" };
}

// Ilustração colorida do tempo (para o destaque do popup): sol amarelo, nuvem branca,
// gotas azuis, raio amarelo, lua dourada. Escolhida a partir do ícone da condição.
function ArteTempo({ Icon, size = 72 }) {
  const tipo = new Map([[Sun, "sol"], [Moon, "lua"], [CloudSun, "solNuvem"], [CloudMoon, "luaNuvem"], [Cloudy, "nuvens"], [Cloud, "nuvens"],
    [CloudFog, "neblina"], [CloudDrizzle, "garoa"], [CloudRain, "chuva"], [CloudRainWind, "chuvaForte"], [CloudLightning, "raio"]]).get(Icon) || "nuvens";
  const sol = (cx, cy, r) => (
    <g>
      {Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return <line key={i} x1={cx + Math.cos(a) * (r + 4)} y1={cy + Math.sin(a) * (r + 4)} x2={cx + Math.cos(a) * (r + 9)} y2={cy + Math.sin(a) * (r + 9)} stroke="#FFB52E" strokeWidth="3.2" strokeLinecap="round" />; })}
      <circle cx={cx} cy={cy} r={r} fill="url(#solG)" />
    </g>
  );
  const lua = (dx = 0, dy = 0, k = 1) => <path transform={`translate(${dx} ${dy}) scale(${k})`} d="M38 8a20 20 0 1 0 18 28A16 16 0 1 1 38 8z" fill="url(#luaG)" />;
  const nuvem = (dx = 0, dy = 0, k = 1, cor = "#FFFFFF", sombra = "#D7E2EC") => (
    <g transform={`translate(${dx} ${dy}) scale(${k})`}>
      <path d="M17 50h31a11 11 0 0 0 1-22 15 15 0 0 0-28.6-3.6A12.5 12.5 0 0 0 17 50z" fill={cor} />
      <path d="M17 50h31a11 11 0 0 0 10.6-8H6.5A12.5 12.5 0 0 0 17 50z" fill={sombra} opacity=".9" />
    </g>
  );
  const gotas = (n, forte) => Array.from({ length: n }, (_, i) => <line key={i} x1={20 + i * 10} y1={54} x2={(forte ? 15 : 17) + i * 10} y2={forte ? 63 : 61} stroke="#4FA8FF" strokeWidth="3.2" strokeLinecap="round" />);
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" style={{ flexShrink: 0, filter: "drop-shadow(0 6px 10px rgba(0,0,0,.25))" }}>
      <defs>
        <radialGradient id="solG" cx="40%" cy="35%" r="70%"><stop offset="0%" stopColor="#FFE680" /><stop offset="100%" stopColor="#FFA31A" /></radialGradient>
        <linearGradient id="luaG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#FFF4C2" /><stop offset="100%" stopColor="#F2C65B" /></linearGradient>
      </defs>
      {tipo === "sol" && sol(32, 32, 14)}
      {tipo === "lua" && lua(-4, 4)}
      {tipo === "solNuvem" && <>{sol(40, 22, 11)}{nuvem(-2, 6, 0.95)}</>}
      {tipo === "luaNuvem" && <>{lua(8, -2, 0.75)}{nuvem(-2, 6, 0.95)}</>}
      {tipo === "nuvens" && <>{nuvem(10, -6, 0.75, "#EEF3F8", "#C9D5E1")}{nuvem(-3, 4)}</>}
      {tipo === "neblina" && <>{nuvem(0, -6, 0.9)}{[48, 55, 62].map((y, i) => <line key={y} x1={10 + i * 3} y1={y - 4} x2={54 - i * 4} y2={y - 4} stroke="#EEF3F7" strokeWidth="3.2" strokeLinecap="round" />)}</>}
      {tipo === "garoa" && <>{nuvem(0, -6)}{gotas(3)}</>}
      {tipo === "chuva" && <>{nuvem(0, -6)}{gotas(4)}</>}
      {tipo === "chuvaForte" && <>{nuvem(0, -8, 1, "#E4EBF2", "#B9C7D5")}{gotas(4, true)}</>}
      {tipo === "raio" && <>{nuvem(0, -8, 1, "#DCE3EC", "#AEBCCB")}<path d="M33 40l-8 13h7l-4 11 12-15h-7l5-9z" fill="#FFD43B" stroke="#E8A400" strokeWidth="1.2" strokeLinejoin="round" /></>}
    </svg>
  );
}

// Botão do cabeçalho: ícone do céu + temperatura da estação.
function BotaoTempo({ eu }) {
  const cl = useClima(eu);
  const [aberto, setAberto] = useState(null); // null = fechado; número = onde o popup começa (logo abaixo do cabeçalho)
  if (!cl || !cl.s.temp) return null;
  const cond = condicaoTempo(cl);
  return (
    <>
      <button onClick={(ev) => setAberto(Math.round(ev.currentTarget.closest("header")?.getBoundingClientRect().bottom || 0) + 6)} title={`${cond.texto} · toque para ver o tempo`} aria-label={`Tempo: ${cond.texto}, ${fmtC(cl.s.temp, 0)} graus`}
        className="flex items-center" style={{ background: "#ffffff22", borderRadius: 10, padding: "6px 10px", gap: 6, color: "#fff", fontWeight: 800, fontSize: 15, fontVariantNumeric: "tabular-nums" }}>
        <cond.Icon size={19} /> {fmtC(cl.s.temp, 0)}°
      </button>
      {aberto != null && <TempoModal cl={cl} cond={cond} topo={aberto} onFechar={() => setAberto(null)} />}
    </>
  );
}

const nivelUV = (uv) => (uv == null ? null : uv < 3 ? ["Baixo", "#3aa35b"] : uv < 6 ? ["Moderado", "#d8a32a"] : uv < 8 ? ["Alto", "#e2732f"] : uv < 11 ? ["Muito alto", "#d4483b"] : ["Extremo", "#8b4bc4"]);

function TempoModal({ cl, cond, topo, onFechar }) {
  const s = cl.s;
  const graus = numC(s.direcao);
  const uv = numC(s.uv), nUV = nivelUV(uv);
  const chuvaHoje = numC(s.chuvaHoje), taxa = numC(s.chuvaTaxa);
  const raios = numC(s.raios);
  const chance = cl.ceu?.chanceChuva ?? null; // Open-Meteo: chance máxima de chuva hoje (%)
  const raioH = s.raioHora ? new Date(Date.parse(s.raioHora.state)) : null;
  const raioHoje = raioH && !isNaN(raioH) && raioH.toDateString() === new Date().toDateString();
  const un = (x, padrao) => x?.unidade || padrao;
  const atualizado = s.temp?.mudou ? Math.max(0, Math.round((Date.now() - Date.parse(s.temp.mudou)) / 60000)) : null;
  const Bloco = ({ Icon, titulo, children, largo, cor }) => (
    <div style={{ gridColumn: largo ? "1 / -1" : "auto", background: C.card, border: `1px solid ${C.linha}`, borderRadius: 16, padding: "11px 12px" }}>
      <div className="flex items-center gap-2" style={{ fontSize: 12, fontWeight: 700, color: C.cinza, marginBottom: 6 }}>
        <Icon size={15} style={{ color: cor || C.lago }} /> {titulo}
      </div>
      {children}
    </div>
  );
  const Grande = ({ v, u }) => (<div style={{ fontSize: 22, fontWeight: 800, color: C.terra, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" }}>{v}<span style={{ fontSize: 13, fontWeight: 700, color: C.cinza, marginLeft: 3 }}>{u}</span></div>);
  const Linha = ({ r, v }) => (<div className="flex items-center justify-between" style={{ fontSize: 13.5, padding: "3px 0" }}><span style={{ color: C.cinza }}>{r}</span><b style={{ color: C.terra, fontVariantNumeric: "tabular-nums" }}>{v}</b></div>);
  return (
    <Sheet titulo="Tempo no rancho" onFechar={onFechar} topo={topo}>
      {/* Destaque: céu, temperatura e sensação, com fundo na cor do tempo. */}
      <div style={{ background: FUNDOS_TEMPO[cond.fundo], color: "#fff", borderRadius: 20, padding: "16px 18px", marginBottom: 10, boxShadow: "0 14px 30px -18px rgba(0,0,0,.6)" }}>
        <div className="flex items-center gap-3">
          <ArteTempo Icon={cond.Icon} size={76} />
          <div className="flex-1 min-w-0">
            <div style={{ fontSize: 48, fontWeight: 800, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{fmtC(s.temp, 1)}°</div>
            <div style={{ fontSize: 15, fontWeight: 700, marginTop: 4 }}>{cond.texto}</div>
          </div>
        </div>
        <div className="flex items-center justify-between" style={{ marginTop: 10, fontSize: 13, opacity: 0.92 }}>
          {s.sensacao ? <span>Sensação térmica <b>{fmtC(s.sensacao, 1)}°</b></span> : <span />}
          {atualizado != null && <span>{atualizado < 1 ? "agora" : `há ${atualizado} min`}</span>}
        </div>
      </div>
      {/* Ordem: umidade e chance de chuva · luminosidade e UV · vento · chuva (histórico) · raios. */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {s.umidade && <Bloco Icon={Droplets} titulo="Umidade externa"><Grande v={fmtC(s.umidade, 0)} u="%" /></Bloco>}
        {chance != null && (
          <Bloco Icon={CloudRain} titulo="Chance de chuva hoje">
            <Grande v={Math.round(chance)} u="%" />
            <div style={{ height: 6, borderRadius: 999, background: alfa(C.lago, 16), marginTop: 6, overflow: "hidden" }}>
              <div style={{ width: `${Math.min(100, Math.max(0, chance))}%`, height: "100%", borderRadius: 999, background: C.lago }} />
            </div>
            <div style={{ fontSize: 12, color: C.cinza, marginTop: 4 }}>{chance < 20 ? "Pouco provável" : chance < 50 ? "Pode chover" : chance < 80 ? "Provável" : "Muito provável"}</div>
          </Bloco>
        )}
        {(s.lux || s.radiacao) && (
          <Bloco Icon={Sun} titulo="Luminosidade" cor={C.ambar}>
            {s.lux ? <Grande v={fmtC(s.lux, 0)} u={un(s.lux, "lx")} /> : <Grande v={fmtC(s.radiacao, 0)} u={un(s.radiacao, "W/m²")} />}
            {s.lux && s.radiacao && <div style={{ fontSize: 12.5, color: C.cinza, marginTop: 2 }}>{fmtC(s.radiacao, 0)} {un(s.radiacao, "W/m²")}</div>}
          </Bloco>
        )}
        {uv != null && (
          <Bloco Icon={SunMedium} titulo="Índice UV" cor={nUV[1]}>
            <Grande v={fmtC(s.uv, 1)} u="" />
            <div style={{ fontSize: 12.5, fontWeight: 800, color: nUV[1], marginTop: 2 }}>{nUV[0]}</div>
          </Bloco>
        )}
        {(s.vento || s.rajada || s.rajadaMax || graus != null) && (
          <Bloco Icon={Wind} titulo="Vento" largo>
            <div className="flex items-center gap-4">
              {graus != null && (
                // Rosa dos ventos: a seta aponta para onde o vento vai (vem de graus°).
                <svg viewBox="0 0 64 64" width="64" height="64" aria-label={`Vento de ${direcaoTexto(graus)}`} style={{ flexShrink: 0 }}>
                  <circle cx="32" cy="32" r="29" fill="none" stroke={C.linha} strokeWidth="2" />
                  {["N", "L", "S", "O"].map((d, i) => <text key={d} x={32 + 21 * Math.sin(i * Math.PI / 2)} y={32 - 21 * Math.cos(i * Math.PI / 2) + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill={C.cinza}>{d}</text>)}
                  <g transform={`rotate(${graus + 180} 32 32)`}><path d="M32 12 L38 34 L32 30 L26 34 Z" fill={C.lago} /></g>
                </svg>
              )}
              <div className="flex-1 min-w-0">
                {s.vento && <Grande v={fmtC(s.vento, 1)} u={un(s.vento, "km/h")} />}
                {graus != null && <div style={{ fontSize: 13, color: C.cinza, marginTop: 2 }}>Vindo de <b style={{ color: C.terra }}>{direcaoTexto(graus)}</b> ({fmtC(s.direcao, 0)}°)</div>}
                {s.rajada && <Linha r="Rajada agora" v={`${fmtC(s.rajada, 1)} ${un(s.rajada, "km/h")}`} />}
                {s.rajadaMax && <Linha r="Rajada máxima hoje" v={`${fmtC(s.rajadaMax, 1)} ${un(s.rajadaMax, "km/h")}`} />}
              </div>
            </div>
          </Bloco>
        )}
        {(s.chuvaHoje || s.chuvaMes || s.chuvaAno || s.chuvaTaxa) && (
          <Bloco Icon={Umbrella} titulo="Chuva" largo>
            {taxa != null && taxa > 0 && <div style={{ fontSize: 14, fontWeight: 800, color: C.lago, marginBottom: 4 }}>Chovendo agora · {fmtC(s.chuvaTaxa, 1)} {un(s.chuvaTaxa, "mm/h")}</div>}
            {s.chuvaHoje && <Linha r="Hoje" v={chuvaHoje > 0 ? `${fmtC(s.chuvaHoje, 1)} ${un(s.chuvaHoje, "mm")}` : "Ainda não choveu"} />}
            {s.chuvaMes && <Linha r="No mês" v={numC(s.chuvaMes) > 0 ? `${fmtC(s.chuvaMes, 1)} ${un(s.chuvaMes, "mm")}` : "Ainda não choveu"} />}
            {s.chuvaAno && <Linha r="No ano" v={numC(s.chuvaAno) > 0 ? `${fmtC(s.chuvaAno, 1)} ${un(s.chuvaAno, "mm")}` : "Ainda não choveu"} />}
          </Bloco>
        )}
        {((raios != null && raios > 0) || raioHoje) && (
          <Bloco Icon={Zap} titulo="Raios" largo cor="#8b4bc4">
            {raios != null && <Linha r="Hoje" v={`${fmtC(s.raios, 0)} ${raios === 1 ? "raio" : "raios"}`} />}
            {s.raioDist && <Linha r="Último a" v={`${fmtC(s.raioDist, 0)} ${un(s.raioDist, "km")}`} />}
            {raioHoje && <Linha r="Último às" v={raioH.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} />}
          </Bloco>
        )}
      </div>
      <div style={{ fontSize: 11.5, color: C.cinzaClaro, textAlign: "center", marginTop: 10 }}>Estação meteorológica do rancho · céu: Open-Meteo</div>
    </Sheet>
  );
}

/* ---- Menu ⋮ do cabeçalho (o mesmo no app de tarefas e no Controle) ---- */
function MenuPontinhos({ aberto, setAberto, itens }) {
  return (
    <div className="relative">
      <button onClick={() => setAberto((v) => !v)} title="Mais opções" aria-expanded={aberto} style={{ background: "#ffffff22", borderRadius: 10, padding: 8, display: "flex" }}><MoreVertical size={18} /></button>
      {aberto && (<>
        <div onClick={() => setAberto(false)} style={{ position: "fixed", inset: 0, zIndex: 44 }} />
        <div style={{ position: "absolute", top: 42, right: 0, background: C.card, color: C.terra, border: `1px solid ${C.linha}`, borderRadius: 12, boxShadow: "0 8px 22px #0003", zIndex: 45, minWidth: 210, overflow: "hidden" }}>
          {itens.map((it, i) => { const Ic = it.icon; return (
            <button key={it.key} onClick={() => { setAberto(false); it.on(); }} className="flex items-center gap-2" style={{ width: "100%", textAlign: "left", padding: "12px 14px", fontSize: 14, fontWeight: 600, color: it.cor === C.vermelho ? C.vermelho : C.terra, borderTop: i ? `1px solid ${C.linha}` : "none" }}><Ic size={16} style={{ color: it.cor }} /> {it.txt}</button>
          ); })}
        </div>
      </>)}
    </div>
  );
}

/* ---- Nomes das entradas do amplificador AAT (o comando continua usando "Entrada N") ---- */
// Só estas entradas aparecem na lista "Fonte" das zonas, nesta ordem e com estes nomes.
const FONTE_NOME_AAT = { "Entrada 1": "TV", "Entrada 2": "Som Térreo", "Entrada 4": "Som Subsolo", "Entrada 5": "Som Térreo 1" };
const ehZonaAAT = (id) => String(id || "").startsWith("media_player.aat_pmr7_zona_");
const nomeFonte = (e, f) => (ehZonaAAT(e?.id) && FONTE_NOME_AAT[f]) || f;
// Entradas do amplificador que vêm de um streamer AAT: com a zona nessa fonte, o controle do
// streamer aparece dentro do cartão da zona.
const STREAMER_DA_FONTE = { "Entrada 2": "media_player.som_terreo", "Entrada 4": "media_player.aat_audiocast_ac_1_aeab", "Entrada 5": "media_player.som_terreo_1" };
// Nome de cada streamer na lista de dispositivos do Spotify (Spotify Connect).
const STREAMER_CONNECT = { "media_player.som_terreo": "SOM TERREO", "media_player.aat_audiocast_ac_1_aeab": "SOM SUBSOLO", "media_player.som_terreo_1": "SOM TERREO 1" }; // WiiM Mini na Entrada 5
// Cada pessoa usa o próprio Spotify: no HA cada conta vira media_player.spotify_<nome da conta>
// ("Spotify Leo Abdalla"). Acha a da pessoa logada pelo nome do perfil no app.
// Nome igual, ou mesmo primeiro e último nome ("Carlos Abdalla" = "Carlos Maurício Abdalla").
const palavrasNome = (t) => norm(t).replace(/^spotify\s*/, "").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
function mesmaPessoa(perfil, conta) {
  const a = palavrasNome(perfil), b = palavrasNome(conta);
  if (!a.length || !b.length) return false;
  return a.join(" ") === b.join(" ") || (a.length > 1 && a[0] === b[0] && a[a.length - 1] === b[b.length - 1]);
}
function spotifyDaPessoa(ents, nome, fixo) {
  if (fixo && ents[fixo]) return fixo; // vínculo feito pelo gestor (Configuração → Spotify de cada pessoa)
  if (!palavrasNome(nome).length) return null;
  const ids = Object.keys(ents).filter((id) => id.startsWith("media_player.spotify_"));
  const exato = (t) => palavrasNome(t).join(" ") === palavrasNome(nome).join(" ");
  // Primeiro o nome exato; depois primeiro + último nome (pelo nome no HA ou pelo identificador).
  return ids.find((id) => exato(ents[id]?.attributes?.friendly_name || "")) || ids.find((id) => exato(id.slice("media_player.spotify_".length)))
    || ids.find((id) => mesmaPessoa(nome, ents[id]?.attributes?.friendly_name || "")) || ids.find((id) => mesmaPessoa(nome, id.slice("media_player.spotify_".length))) || null;
}

/* ---- Resposta imediata ao toque ----
   Algumas integrações (ex.: o amplificador AAT) demoram a avisar o novo estado. O app mostra o
   resultado esperado do comando na hora e mantém isso até o Home Assistant informar uma mudança
   (ou por até 20 s); aí vale o estado real. */
const OTIMISTA_MS = 20000;
const assinatura = (v) => JSON.stringify([v?.state, v?.attributes?.volume_level, v?.attributes?.is_volume_muted, v?.attributes?.source, v?.attributes?.temperature, v?.attributes?.fan_mode]);
function previsto(service, v, data = {}) {
  const a = v?.attributes || {};
  const vol = (d) => (typeof a.volume_level === "number" ? { attributes: { volume_level: Math.min(1, Math.max(0, Math.round((a.volume_level + d) * 100) / 100)) } } : null);
  switch (service) {
    case "toggle": return v ? { state: v.state === "on" ? "off" : "on" } : null;
    case "turn_on": {
      const at = {}; // brilho/temperatura da luz já aparecem antes de o HA confirmar
      if (data.brightness_pct != null) at.brightness = Math.round(data.brightness_pct * 2.55);
      if (data.color_temp_kelvin != null) at.color_temp_kelvin = data.color_temp_kelvin;
      return Object.keys(at).length ? { state: "on", attributes: at } : { state: "on" };
    }
    case "turn_off": return { state: "off" };
    case "set_value": return data.value != null ? { state: String(data.value) } : null; // number (agudo/grave/balanço)
    case "volume_mute": return { attributes: { is_volume_muted: !!data.is_volume_muted } };
    case "select_source": return { attributes: { source: data.source } };
    case "volume_up": return vol(0.05);
    case "volume_down": return vol(-0.05);
    case "volume_set": return { attributes: { volume_level: data.volume_level } };
    case "media_play_pause": return { state: v?.state === "playing" ? "paused" : "playing" };
    case "media_pause": return { state: "paused" };
    case "media_play": return { state: "playing" };
    case "set_temperature": return { ...(data.hvac_mode ? { state: data.hvac_mode } : {}), attributes: { temperature: data.temperature } };
    case "set_hvac_mode": return { state: data.hvac_mode };
    case "set_fan_mode": return { attributes: { fan_mode: data.fan_mode } };
    case "open_cover": return { state: "opening" };
    case "close_cover": return { state: "closing" };
    // Fechadura (lock/unlock) fica de fora de propósito: só mostra trancada/destrancada quando a
    // fechadura confirmar (o cartão e o popup mostram "Trancando…/Destrancando…" enquanto isso).
    default: return null;
  }
}

/* ---- Cômodo com mais de uma zona de som (ex.: Varanda = Varanda + Churrasqueira) ----
   Vira um cartão só: liga/desliga e a fonte valem para todas as zonas do cômodo. */
function juntarZonasDoComodo(itens) {
  const zonas = itens.filter((x) => ehZonaAAT(x.id));
  if (zonas.length < 2) return itens;
  const n = (id) => Number(String(id).split("_").pop()) || 0;
  const ord = zonas.slice().sort((x, y) => n(x.id) - n(y.id));
  const algumaLigada = ord.some((z) => z.state === "on");
  // O principal é a primeira zona ligada (ou a de menor número); dele vêm volume e fonte.
  const base = ord.find((z) => z.state === "on") || ord[0];
  // dbId fixo (o da 1ª zona) e a lista das zonas de dentro, para o arrasto mover todas juntas.
  const unico = { ...base, dbId: ord[0].dbId, tamanho: ord[0].tamanho, nome: "Som", state: algumaLigada ? "on" : base.state, zonasComodo: ord.map((z) => z.id), dbIdsZonas: ord.map((z) => z.dbId) };
  const pos = itens.findIndex((x) => ehZonaAAT(x.id));
  const fora = itens.filter((x) => !ehZonaAAT(x.id));
  fora.splice(pos, 0, unico);
  return fora;
}
// Liga/desliga todas as zonas do cômodo; ao ligar, deixa todas na fonte da principal.
// Se o cômodo tem fonte padrão (ex.: Térreo → Som Térreo), ela é escolhida a cada vez que liga.
// Receiver que também é o streamer (Denon da Sala de TV, HEOS embutido). O cartão "Som" liga o
// receiver já na entrada de música e conecta o Spotify; desligar volta para a TV e depois desliga.
// connect: nome do Denon no Spotify (quando souber, o app já conecta a música nele).
const RECEIVERS_SOM = {
  "media_player.denon_avr_s770h": { musica: "HEOS Music", tv: "TV Audio", connect: null, esperaMs: 4000, tvId: "media_player.smarttv_4k_ffm" },
};
function acionarReceiver(e, ligar, enviar) {
  const r = e.receiver;
  if (!ligar) {
    enviar("media_player", "select_source", e.id, { source: r.tv });
    // Com a TV ligada o receiver fica ligado (é por ele que sai o som da TV); senão desliga.
    if (!e.tvNaSala) setTimeout(() => enviar("media_player", "turn_off", e.id), 1500);
    return;
  }
  const jaLigado = !!e.state && !["off", "standby", "unavailable", "unknown"].includes(e.state);
  if (!jaLigado) enviar("media_player", "turn_on", e.id);
  // Logo depois de ligar o receiver ainda não aceita trocar de entrada: espera um pouco.
  setTimeout(() => {
    enviar("media_player", "select_source", e.id, { source: r.musica });
    if (r.connect && e.spotify) e.conectarSpotify?.(e.spotify, r.connect);
  }, jaLigado ? 0 : r.esperaMs);
}
function acionarZonas(e, ligar, enviar) {
  if (e.receiver) return acionarReceiver(e, ligar, enviar);
  if (e.controleTv && ligar) return ligarTv(e.controleTv, e, enviar);
  const ids = e.zonasComodo || [e.id];
  if (!ligar) {
    // Desliga também as zonas sincronizadas (ligadas tocando a mesma fonte deste cartão), menos as
    // que estão com outra pessoa.
    const fonte = e.attributes?.source;
    const juntas = fonte ? (e.zonas || []).filter((z) => !ids.includes(z.id) && !z.deOutro && z.state === "on" && z.attributes?.source === fonte).map((z) => z.id) : [];
    [...ids, ...juntas].forEach((id) => enviar("media_player", "turn_off", id));
    return;
  }
  ids.forEach((id) => enviar("media_player", "turn_on", id));
  const fonte = e.fontePadrao || e.attributes?.source;
  if (fonte && (e.fontePadrao || ids.length > 1)) setTimeout(() => ids.forEach((id) => enviar("media_player", "select_source", id, { source: fonte })), 900);
}
// Fonte que o som de cada pavimento usa ao ligar: no Térreo, o streamer Som Térreo (Entrada 2).
const FONTE_PADRAO_PAVIMENTO = { terreo: "Entrada 2" };
const comFontePadrao = (itens, pavNome) => {
  const f = FONTE_PADRAO_PAVIMENTO[norm(pavNome).replace(/[^a-z0-9]/g, "")];
  return f ? itens.map((x) => (ehZonaAAT(x.id) ? { ...x, fontePadrao: f } : x)) : itens;
};

// Som ligado (ou Alexa tocando) sobe para o 1º lugar do cômodo; desligado volta à posição salva (sort é estável).
const somLigado = (x) => (ehZonaAAT(x.id) && x.state === "on") || (x.tipo === "alexa" && ["playing", "paused"].includes(x.state))
  || (!!x.receiver && estadoMidia(x).ligado);
const somPrimeiro = (itens) => itens.slice().sort((x, y) => somLigado(y) - somLigado(x));

// Controles de música de um streamer: se o Spotify da pessoa está tocando nele, comanda o
// Spotify (que aceita anterior/próxima); senão, o próprio streamer (só tocar/pausar).
// Sem nada carregado, o "tocar" leva o Spotify da pessoa para o streamer (ou abre o app).
function acoesMusica(st, enviar) {
  if (!st || st.semSinal || !st.disponivel) return null;
  const sp = st.spotifyEnt;
  const spAqui = sp && (st.qualquerFonte || sp.attributes?.source === st.connect) && ["playing", "paused"].includes(sp.state);
  const a = st.attributes || {};
  const semMusica = !a.media_title && !["playing", "paused"].includes(st.state);
  const alvo = spAqui ? st.spotify : st.id;
  // Voltar/próxima aparecem sempre (tocando ou pausado). Vão para o Spotify da pessoa quando ela
  // tem um ligado ao HA (o Spotify comanda o aparelho em que está tocando); senão, para o streamer.
  const alvoPulo = spAqui || st.spotify ? st.spotify : st.id;
  return {
    tocando: (spAqui ? sp.state : st.state) === "playing",
    tocar: () => {
      if (!spAqui && semMusica) {
        if (!st.spotify || !st.connect) { abrirSpotify(); return; }
        st.conectarSpotify(st.spotify, st.connect, (v) => { if (v.state !== "playing") enviar("media_player", "media_play", st.spotify); });
        return;
      }
      enviar("media_player", "media_play_pause", alvo);
    },
    anterior: () => enviar("media_player", "media_previous_track", alvoPulo),
    proxima: () => enviar("media_player", "media_next_track", alvoPulo),
  };
}
// Do conjunto de aparelhos de um cômodo/pavimento, o 1º som ligado tocando um streamer.
const musicaDe = (itens, enviar) => {
  const som = itens.find((x) => somLigado(x) && !x.alheio && x.streamer && !x.streamer.semSinal);
  if (som) return acoesMusica(som.streamer, enviar);
  // Alexa tocando (ou pausada) o Spotify da pessoa: os botões comandam o Spotify.
  const alexa = itens.find((x) => x.tipo === "alexa" && x.spotify && !x.soArmado && !x.alheio && ["playing", "paused"].includes(x.state));
  if (!alexa) return null;
  const sp = (serv) => () => enviar("media_player", serv, alexa.spotify);
  return { tocando: alexa.state === "playing", tocar: sp("media_play_pause"), anterior: sp("media_previous_track"), proxima: sp("media_next_track") };
};

/* ---- Alexa pelo Spotify ----
   O HA não comanda a Alexa; o Spotify da pessoa, sim (Spotify Connect). O cartão "Alexa" toca e
   pausa a música do Spotify nela; a Alexa em si nunca é desligada. */
const ALEXAS = {}; // Alexa sozinha (sem chaves): id do cartão -> nome(s) dela no Spotify
// Spotify ligado às Echos na Alexa (conta ranchoabdalla). Quem tem um Spotify que não enxerga as
// Echos do cartão usa este para as chaves funcionarem. ponytail: é uma conta só — tocar por ela
// num cômodo para a música dela em outro; uma conta "da casa" própria resolveria.
const SPOTIFY_CASA = "media_player.spotify_leo_abdalla";
// Cartões com várias Alexas: uma chave por Alexa ([rótulo, nomes no Spotify]) e os grupos de música
// criados no app Alexa ([nomes do grupo no Spotify, quais Alexas]). O Spotify toca num aparelho por
// vez; cada grupo aparece para ele como mais um. Combinação sem grupo: o app pede para criar um.
const ALEXA_CARTOES = {
  "alexa.quarto_leo_e_pri": {
    alexas: [["Quarto", ["Quarto Leo e Pri Echo"]], ["Banheiro", ["Banheiro Leo e Pri Echo"]]],
    grupos: [[["Som quarto e banheiro Leo e Pri", "Quarto e Banheiro Leo e Pri"], [0, 1]]],
  },
  "alexa.quarto_lele_e_lala": {
    alexas: [["Quarto", ["Quarto Lele e Lala Echo"]], ["Banheiro", ["Banheiro Lele e Lala Echo"]]],
    grupos: [[["Som quarto e banheiro Lele e Lala"], [0, 1]]],
  },
  "alexa.quarto_carlos_e_sandra": {
    alexas: [["Quarto", ["Quarto Master Echo"]], ["Closet", ["Closet Master Echo"]], ["Sala", ["Sala Quarto Master Echo"]], ["Banheiro", ["Banheiro Master Echo"]]],
    grupos: [[["Som quarto closet sala e banheiro Master"], [0, 1, 2, 3]]],
  },
};
function acharConnect(sp, nomes) {
  const lista = sp?.attributes?.source_list || [];
  const alvo = (nomes || []).map((n) => norm(n));
  return lista.find((x) => alvo.includes(norm(x))) || lista.find((x) => alvo.some((n) => norm(x).startsWith(n))) || null;
}
// sel: quais Alexas devem tocar (índices). Nenhuma = pausa; uma = só ela; várias = o grupo com
// exatamente essas (ou o menor grupo que as tenha).
function escolherAlexas(e, sel, enviar) {
  if (!e.spotify) { abrirSpotify(); return; }
  if (!sel.length) { enviar("media_player", "media_pause", e.spotify); return; }
  let destino;
  if (sel.length === 1) destino = e.alexas[sel[0]]?.connect;
  else {
    const cabem = e.grupos.filter((g) => sel.every((i) => g.membros.includes(i))).sort((a, b) => a.membros.length - b.membros.length);
    if (!cabem.length) { e.avisar?.("Para tocar só nessas, crie um grupo com elas no app Alexa."); return; }
    destino = cabem[0].connect;
    // Sem um grupo com exatamente essas: toca no menor grupo que as tem e avisa.
    if (cabem[0].membros.length !== sel.length) e.avisar?.(`Tocando em ${cabem[0].membros.map((i) => e.alexas[i]?.rotulo).join(", ")}. Para tocar só nessas, crie um grupo com elas no app Alexa.`);
  }
  if (!destino) return;
  // Sair de um grupo: o multiambiente da Alexa ignora a transferência direta.
  const grupoAgora = e.grupos.find((g) => g.connect === e.fonteSp);
  if (grupoAgora && e.tocandoSp && destino !== grupoAgora.connect) { e.sairDoGrupo(e.spotify, destino, grupoAgora.connect); return; }
  e.conectarSpotify(e.spotify, destino, (v) => { if (v.state !== "playing") enviar("media_player", "media_play", e.spotify); });
}
// Chave do cartão: ligar só "arma" o cartão (música pausada, escolha Quarto/Banheiro para tocar);
// com uma Alexa só (sem grupo), ligar já toca nela. Desligar pausa.
function ligarAlexa(e, ligar, enviar) {
  if (!e.spotify) { abrirSpotify(); return; }
  e.marcarDesligada?.(!ligar);
  e.armar?.(ligar);
  if (!ligar) { if (e.tocandoSp && e.aquiFonte) enviar("media_player", "media_pause", e.spotify); return; }
  if (e.multi) return;
  if (!e.connect) return;
  e.conectarSpotify(e.spotify, e.connect, (v) => { if (v.state !== "playing") enviar("media_player", "media_play", e.spotify); });
}

/* ---- Grupo de persianas numeradas (ex.: Varanda: Persiana 1 … Persiana 11) ----
   Viram um cartão "Persianas" que abre mostrando todas para escolher qual usar. */
// "Persiana 3", "Persiana Sala TV 1", "Cortina 2"…: começa com persiana/cortina e termina no número.
const RE_PERSIANA_N = /^(?:persiana|cortina)\b.*?(\d+)$/i;
// Quem comanda todas juntas vira os botões do grupo: a "Todas" (grupo do HA) ou a de número 0
// (Varanda: 0 comanda as 1–11; Sala de TV: 0 comanda a 1 e a 2).
const ehPersianaTodas = (x) => x.tipo === "persiana" && /todas/i.test(`${x.nome || ""} ${x.id}`);
const ehPersianaZero = (x) => x.tipo === "persiana" && (/^(?:persiana|cortina)\b.*?\b0$/i.test(String(x.nome || "").trim()) || /_0$/.test(String(x.id)));
function agruparPersianas(itens, comodoId) {
  const todas = itens.find(ehPersianaTodas);
  // A 0 tem preferência (o Leonardo usa a 0 para abrir/fechar todas); a "Todas" do HA só sem a 0.
  const numeradas = itens.filter((x) => x.tipo === "persiana" && !ehPersianaTodas(x) && RE_PERSIANA_N.test(String(x.nome || "").trim()));
  const zero = itens.find(ehPersianaZero);
  const mestre = [zero, todas].find((x) => x && x.disponivel) || null;
  const membros = numeradas.filter((x) => x !== mestre && !ehPersianaZero(x));
  if (membros.length < (mestre ? 2 : 3)) return itens;
  const n = (x) => Number(String(x.nome).trim().match(RE_PERSIANA_N)[1]);
  const pos = itens.indexOf(membros[0]);
  const grupo = { dbId: "grupo-persianas-" + comodoId, id: "grupo.persianas_" + comodoId, tipo: "grupoPersianas", nome: "Persianas", rotulos: {},
    // Dentro do cartão "Persianas", cada uma aparece só pelo número (cabe numa linha).
    tamanho: "g", membros: membros.slice().sort((x, y) => n(x) - n(y)).map((m) => ({ ...m, nome: `Nº ${n(m)}` })), mestre,
    disponivel: membros.some((m) => m.disponivel) || !!mestre?.disponivel, state: "" };
  const resto = itens.filter((x) => !membros.includes(x) && x !== mestre && !ehPersianaTodas(x));
  resto.splice(Math.min(pos, resto.length), 0, grupo);
  return resto;
}

/* ---- Grupo de luzes pelo começo do nome (ex.: Varanda: as 6 luzes "Banheiro …") ---- */
// tipos: o que entra no grupo (padrão só luzes); icone: desenho do cartão (padrão lâmpada).
const GRUPOS_LUZES = [
  { re: /^banheiro\b/i, nome: "Banheiros" },
  { re: /brinquedoteca/i, nome: "Brinquedoteca", tipos: ["interruptor", "ar"], icone: ToyBrick, min: 2 },
];
function agruparLuzes(itens, comodoId) {
  let lista = itens;
  GRUPOS_LUZES.forEach((g, gi) => {
    const membros = lista.filter((x) => (g.tipos || ["interruptor"]).includes(x.tipo)
      && g.re.test(`${String(x.nome || "").trim()} ${x.attributes?.friendly_name || ""} ${x.id}`));
    if (membros.length < (g.min || 3)) return;
    const pos = lista.indexOf(membros[0]);
    const grupo = { dbId: `grupo-luzes-${gi}-${comodoId}`, id: `grupo.luzes_${gi}_${comodoId}`, tipo: "grupoLuzes", nome: g.nome, icone: g.icone, rotulos: {},
      // Tamanho escolhido pelo gestor fica gravado nas luzes do grupo; dentro do grupo elas são pequenas.
      tamanho: membros[0].tamanho === "g" ? "g" : "p", membros: membros.map((m) => ({ ...m, tamanho: "p" })),
      disponivel: membros.some((m) => m.disponivel), state: membros.some(estaLigado) ? "on" : "off" };
    const resto = lista.filter((x) => !membros.includes(x));
    resto.splice(Math.min(pos, resto.length), 0, grupo);
    lista = resto;
  });
  return lista;
}

/* ---- Botões do HA do mesmo aparelho viram um cartão (ex.: input_button.coifa_* → "Coifa") ---- */
const chaveBotao = (x) => (String(x.id).match(/^input_button\.([a-z0-9]+)_/) || [])[1];
function agruparBotoes(itens, comodoId) {
  let lista = itens;
  const chaves = [...new Set(itens.filter((x) => x.tipo === "botao").map(chaveBotao).filter(Boolean))];
  chaves.forEach((k) => {
    const membros = lista.filter((x) => x.tipo === "botao" && chaveBotao(x) === k);
    if (membros.length < 2) return;
    const pos = lista.indexOf(membros[0]);
    const grupo = { dbId: `grupo-botoes-${k}-${comodoId}`, id: `grupo.botoes_${k}_${comodoId}`, tipo: "grupoBotoes", nome: k[0].toUpperCase() + k.slice(1), rotulos: {},
      tamanho: "g", membros: membros.slice().sort((a, b) => acaoBotao(a).ordem - acaoBotao(b).ordem), disponivel: membros.some((m) => m.disponivel), state: "" };
    const resto = lista.filter((x) => !membros.includes(x));
    resto.splice(Math.min(pos, resto.length), 0, grupo);
    lista = resto;
  });
  return lista;
}
// Nome curto e ícone de cada botão, pelo que ele faz.
function acaoBotao(m) {
  const t = norm(`${m.nome} ${m.id}`);
  if (/luz/.test(t)) return { label: "Luz", Icon: Lightbulb, ordem: 0 };
  if (/diminu|menos/.test(t)) return { label: "Velocidade −", Icon: Minus, ordem: 1 };
  if (/aument|mais/.test(t)) return { label: "Velocidade +", Icon: Plus, ordem: 2 };
  return { label: m.nome, Icon: CircleDot, ordem: 3 };
}

/* ---- Contagem "ligados/total" e "Desligar tudo" ---- */
// Só entra o que liga/desliga: persiana/portão, fechadura e sensor ficam de fora.
const ehDesligavel = (e) => !["persiana", "fechadura", "sensor", "grupoPersianas", "grupoLuzes", "botao", "grupoBotoes"].includes(e.tipo);
const estaLigado = (e) => {
  if (!e.disponivel) return false;
  if (e.tipo === "ar") return e.state !== "off";
  if (e.receiver) return estadoMidia(e).ligado;
  if (e.tipo === "tv") return midiaRecursos(e).liga ? !["off", "idle", "standby"].includes(e.state) : e.state === "playing";
  if (e.tipo === "alexa") return ["playing", "paused"].includes(e.state);
  return e.state === "on";
};
// O que um media_player aceita (supported_features do HA). Sem a informação, supõe tudo.
// Ex.: as zonas do amplificador AAT não têm play/pausa; os streamers AAT não têm liga/desliga.
const midiaRecursos = (e) => {
  const f = Number(e?.attributes?.supported_features) || 0;
  const tem = (bits) => f === 0 || (f & bits) !== 0;
  const lista = Array.isArray(e?.attributes?.source_list) ? e.attributes.source_list : [];
  // Zonas do AAT: só as entradas usadas (a que estiver tocando também aparece, para a lista não mentir).
  const fontes = ehZonaAAT(e?.id) ? Object.keys(FONTE_NOME_AAT).filter((f) => lista.includes(f) || f === e.attributes?.source)
    .concat(e.attributes?.source && !FONTE_NOME_AAT[e.attributes.source] ? [e.attributes.source] : []) : lista;
  return { liga: tem(128 | 256), play: tem(1 | 16384), volSet: tem(4), fonte: (f & 2048) !== 0 && fontes.length > 0, fontes };
};
const servicoDesligar = (e) => (e.tipo === "ar" ? ["climate", "turn_off"]
  : e.tipo === "tv" ? (midiaRecursos(e).liga ? ["media_player", "turn_off"] : ["media_player", "media_pause"])
    : ["homeassistant", "turn_off"]);
// Grupos de luzes contam (e desligam) cada luz de dentro.
const achatar = (itens) => itens.flatMap((x) => (x.tipo === "grupoLuzes" ? x.membros : [x]));
const contarLigados = (itens) => { const d = achatar(itens).filter(ehDesligavel); return { on: d.filter(estaLigado).length, total: d.length }; };

// Cabeçalho de pavimento/cômodo: [⏻ desligar tudo] · nome · ligados/total ⌄ (tocar abre/fecha).
function CabecalhoNivel({ nome, sub, grande, aberto, onAlternar, itens, onDesligarTudo, musica, iconeAmb, atalhos, temperatura, presenca }) {
  const { on, total } = contarLigados(itens);
  const aceso = on > 0;
  // Cômodo fechado com atalhos: cartão com o dobro da altura, nome em até 2 linhas e atalhos em 2 fileiras.
  const duplo = !grande && !aberto && atalhos?.length > 0;
  // Cômodo ABERTO com atalhos: em cima só nome, temperatura e presença; embaixo atalhos e ligados/total.
  const duasLinhas = !grande && aberto && atalhos?.length > 0;
  const toque = { background: "none", border: "none", cursor: "pointer", padding: 0, minHeight: grande ? 52 : duplo ? 88 : 44 };
  // Botão ⏻ "Desligar tudo": fica no lugar do ícone do pavimento / do pontinho do cômodo.
  // Aceso (âmbar, com brilho) = tem algo ligado; apagado (cinza) = nada ligado, não faz nada.
  const tam = grande ? 34 : 30;
  // No pavimento (grande) o fundo é verde: textos com as cores do nível (branco no modo claro).
  const corNome = grande ? "var(--c-nivelTexto)" : C.terra, corSub = grande ? "var(--c-nivelSub)" : C.cinza;
  const corAceso = grande ? "var(--c-nivelAceso)" : C.ambarTexto, corApagado = grande ? "var(--c-nivelSub)" : C.cinzaClaro;
  const iconeEl = total > 0 ? (
        <button onClick={() => aceso && onDesligarTudo(itens)} disabled={!aceso} aria-label={aceso ? `Desligar tudo em ${nome}` : `Nada ligado em ${nome}`}
          style={{ width: tam, height: tam, borderRadius: grande ? 11 : 999, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", border: "none",
            cursor: aceso ? "pointer" : "default", background: aceso ? alfa(C.ambar, 22) : alfa(C.cinzaClaro, 16), color: aceso ? (grande ? corAceso : C.ambar) : iconeAmb ? C.terra : corApagado,
            boxShadow: aceso ? `0 0 0 1px ${alfa(C.ambar, 35)}, 0 6px 18px -6px ${alfa(C.ambar, 75)}` : "none", transition: "background .25s, color .25s, box-shadow .25s" }}>
          {iconeAmb ? <iconeAmb.Icon size={16} strokeWidth={2.2} /> : <Power size={grande ? 18 : 15} strokeWidth={2.5} />}
        </button>
      ) : iconeAmb ? (
        <span aria-hidden="true" style={{ width: tam, height: tam, borderRadius: 999, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: alfa(C.cinzaClaro, 16), color: C.terra }}><iconeAmb.Icon size={16} strokeWidth={2.2} /></span>
      ) : grande ? (
        <span aria-hidden="true" style={{ width: tam, height: tam, borderRadius: 11, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: alfa(C.cinzaClaro, 16), color: corApagado }}><Layers size={17} /></span>
      ) : null;
  const info = (
    <span className="flex items-center" style={{ gap: 3, fontSize: 12.5, fontWeight: 600, color: corSub, marginTop: duasLinhas ? 0 : 3, fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
      {temperatura != null && <><Thermometer size={14} />{Number(temperatura).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} °C</>}
      {presenca != null && <PersonStanding size={15} strokeWidth={2.4} aria-label={presenca ? "Tem gente no ambiente" : "Ninguém no ambiente"}
        style={{ marginLeft: temperatura != null ? 8 : 0, color: presenca ? C.pasto : C.cinzaClaro }} />}
    </span>
  );
  const contador = (
    <button onClick={onAlternar} aria-label={aberto ? "Fechar" : "Abrir"} className="flex items-center justify-end" style={{ ...toque, flexShrink: 0, width: 54, gap: 4 }}>
      {total > 0 && (
        <span style={{ fontSize: 13, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
          <b style={{ color: aceso ? corAceso : corSub, fontWeight: 800 }}>{on}</b><span style={{ color: corApagado, fontWeight: 600 }}>/{total}</span>
        </span>
      )}
      <ChevronDown size={18} style={{ color: corSub, flexShrink: 0, transform: aberto ? "none" : "rotate(-90deg)", transition: "transform .22s cubic-bezier(.25,1,.5,1)" }} />
    </button>
  );
  if (duasLinhas) return (
    <div className="flex flex-col" style={{ gap: 6 }}>
      <div className="flex items-center" style={{ gap: 10 }}>
        {iconeEl}
        <button onClick={onAlternar} aria-expanded={aberto} className="flex-1 min-w-0 flex items-center text-left" style={{ ...toque, gap: 10 }}>
          <span className="truncate" style={{ fontWeight: 650, fontSize: 15, color: corNome, lineHeight: 1.2 }}>{nome}</span>
          {(temperatura != null || presenca != null) && info}
        </button>
      </div>
      <div className="flex items-center" style={{ gap: 6, paddingLeft: tam + 10 }}>
        <div className="flex flex-wrap items-center justify-end flex-1 min-w-0" style={{ gap: 4 }}>
          {atalhos.map((a) => <BolinhaArea key={a.key} tam={34} Icon={a.Icon} cor={a.cor} aceso={a.aceso} preenche={a.preenche} rot={a.rot} onClick={a.onClick} />)}
        </div>
        {contador}
      </div>
    </div>
  );
  return (
    <div className="flex items-center" style={{ gap: grande ? 9 : 10 }}>
      {iconeEl}
      <button onClick={onAlternar} aria-expanded={aberto} className="flex-1 min-w-0 flex flex-col justify-center text-left" style={toque}>
        <span className={duplo ? "" : "truncate"} style={{ fontWeight: grande ? 800 : 650, fontSize: grande ? 16.5 : 15, color: corNome, letterSpacing: grande ? "-0.01em" : 0, lineHeight: 1.2,
          ...(duplo ? { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "break-word" } : {}) }}>{nome}</span>
        {(temperatura != null || presenca != null) && !duasLinhas && info}
        {sub && (
          <span className="truncate" style={{ fontSize: 12, color: corSub, marginTop: 2 }}>
            {aceso ? <b style={{ color: corAceso, fontWeight: 700 }}>{on} {on === 1 ? "ligado" : "ligados"}</b> : sub}
          </span>
        )}
      </button>
      {atalhos?.length > 0 && (duplo && atalhos.length > 1 ? (
        // 2 fileiras, preenchendo da direita para a esquerda: a luz fica no canto de cima, à direita.
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.ceil(atalhos.length / 2)}, 34px)`, gap: 4, flexShrink: 0, direction: "rtl" }}>
          {[...atalhos].reverse().map((a) => <BolinhaArea key={a.key} tam={34} Icon={a.Icon} cor={a.cor} aceso={a.aceso} preenche={a.preenche} rot={a.rot} onClick={a.onClick} />)}
        </div>
      ) : (
        <div className="flex items-center" style={{ gap: 4, flexShrink: 0 }}>
          {atalhos.map((a) => <BolinhaArea key={a.key} tam={34} Icon={a.Icon} cor={a.cor} aceso={a.aceso} preenche={a.preenche} rot={a.rot} onClick={a.onClick} />)}
        </div>
      ))}
      {musica && (
        // Trocar a música sem abrir o cômodo.
        <div className="flex items-center" style={{ gap: 3, flexShrink: 0 }}>
          {musica.anterior && <BotaoMini Ic={SkipBack} rot="Música anterior" onClick={musica.anterior} sobreNivel={grande} />}
          <BotaoMini Ic={musica.tocando ? Pause : Play} rot={musica.tocando ? "Pausar" : "Tocar"} onClick={musica.tocar} cheio />
          {musica.proxima && <BotaoMini Ic={SkipForward} rot="Próxima música" onClick={musica.proxima} sobreNivel={grande} />}
        </div>
      )}
      {contador}
    </div>
  );
}

function BotaoMini({ Ic, rot, onClick, cheio, sobreNivel }) {
  return (
    <button onClick={onClick} aria-label={rot} title={rot}
      style={{ width: 30, height: 30, borderRadius: 999, border: "none", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
        // sobreNivel: no título do pavimento (fundo verde), os botões de voltar/próxima ficam visíveis.
        background: cheio ? LAGO : sobreNivel ? "color-mix(in srgb, var(--c-nivelTexto) 18%, transparent)" : alfa(LAGO, 14), color: cheio ? "#fff" : sobreNivel ? "var(--c-nivelTexto)" : LAGO }}>
      <Ic size={cheio ? 15 : 14} strokeWidth={2.4} />
    </button>
  );
}

// Aparência de cada aparelho: ícone do tipo e a cor quando está "ativo"
// (ligado, aberto, destrancado...). Desligado = ícone apagado.
// Cascata: não existe no lucide; desenhada no mesmo estilo (traço, 24×24, cor do texto).
function IconeCascata({ size = 24, strokeWidth = 2, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M3 4h12v3H3z" />
      <path d="M7 7c0 3.5.6 6.5.6 10" />
      <path d="M10.5 7c0 3.5.8 6.5.8 10" />
      <path d="M14 7c0 3.5 1 6.5 1 10" />
      <path d="M2 20c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0" />
    </svg>
  );
}
// Chafariz: também não existe no lucide. Bacia embaixo, coluna, taça em cima e o jato de água.
function IconeChafariz({ size = 24, strokeWidth = 2, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M12 10V3" />
      <path d="M12 3C9.5 3 7.5 4.8 7 8M12 3c2.5 0 4.5 1.8 5 5" />
      <path d="M6 10h12c0 2-2.7 3.5-6 3.5S6 12 6 10z" />
      <path d="M12 13.5V17M7.5 14.5v1.5M16.5 14.5v1.5" />
      <path d="M3 17h18c0 2.5-2 4-4.5 4h-9C5 21 3 19.5 3 17z" />
    </svg>
  );
}
// Ícone pela finalidade, a partir do nome (vale em qualquer cômodo).
const ICONE_POR_NOME = [
  [/borda/, WavesLadder, "lago"], [/cascata/, IconeCascata, "lago"], [/filtro/, Funnel, "lago"],
  [/hidro/, Bubbles, "lago"], [/aquec/, Flame, "ambar"], [/coifa/, AirVent, "lago"], [/chafariz/, IconeChafariz, "lago"], [/abajur/, LampDesk, "ambar", true],
];

// Ícone de cada cômodo (no lugar do ⏻ do título).
const ICONE_COMODO = [
  [/\btv\b|cinema/, Tv, "#e8912d"], [/living/, Sofa, "#e5484d"], [/lavabo|banheiro|\bwc\b/, Bath, "#3fb7c9"],
  [/brinquedo/, ToyBrick, "#9b6bd6"], [/cozinha|gourmet/, CookingPot, "#e0b43a"], [/despensa/, Refrigerator, "#c47e4a"],
  [/servico|lavanderia/, WashingMachine, "#2bb3a3"], [/churras/, Flame, "#e8912d"], [/varanda|deck|sacada/, Armchair, "#e8912d"], [/adega/, Wine, "#a0445a"],
  [/piscina|ofuro|hidro/, WavesLadder, "#3b9bd8"], [/garagem/, Warehouse, "#8a8f98"], [/suite|quarto|master/, BedDouble, "#e46aa6"],
  [/escrit/, Briefcase, "#8a8f98"], [/hall|entrada|porta/, DoorOpen, "#5b8def"], [/extern|jardim|quintal|campo|lago/, Trees, "#3fae5c"],
  [/sala/, Sofa, "#e5484d"],
];
const iconeComodo = (nome) => { const n = norm(nome); const a = ICONE_COMODO.find(([re]) => re.test(n)); return a ? { Icon: a[1], cor: a[2] } : { Icon: Home, cor: "#8a8f98" }; };
// Tipo do atalho pelo MESMO ícone que o cartão mostra: lâmpada/abajur = luz; borda, cascata,
// filtro, hidro e aquecedor = piscina. Assim todo cartão com um desses ícones entra no atalho.
const ICONES_PISCINA = new Set([WavesLadder, IconeCascata, Funnel, Bubbles, Flame]);
function categoriaAtalho(x) {
  // Aquecedor da piscina é um "ar" no HA (climate), mas o cartão mostra a chama: vai para Piscina.
  if (["ar", "interruptor"].includes(x.tipo) && ICONES_PISCINA.has(visualEquip(x).Icon)) return "piscina";
  if (x.tipo === "ar") return "ar";
  if (x.tipo === "lareira") return "lareira";
  if (ehCoifa(x)) return "coifa";
  if (x.tipo === "grupoPersianas") return "persiana";
  if (x.tipo === "persiana") return ehPortao(x) ? null : ehInvertido(x) ? "flap" : "persiana";
  if (x.tipo === "alexa" || x.tipo === "tv") return !ehMidiaLiga(x) ? null : ehTvCartao(x) ? "tv" : "som";
  if (x.tipo !== "interruptor") return null;
  const v = visualEquip(x);
  return v.Icon === IconeChafariz ? "chafariz" : ICONES_PISCINA.has(v.Icon) ? "piscina" : v.luz ? "luz" : null;
}
// Título do cômodo: o nome dos quartos sem "Quarto" e um atalho por tipo de aparelho do cômodo.
const semQuarto = (nome) => String(nome || "").replace(/^quarto\s+/i, "");
const ehPortao = (x) => /port[aã]o|gate/i.test(`${x.nome} ${x.id}`);
const ehCoifa = (x) => x.tipo === "grupoBotoes" && /coifa/.test(norm(`${x.nome} ${x.id}`));
const ehMidiaLiga = (x) => x.tipo === "alexa" || (x.tipo === "tv" && estadoMidia(x).r.liga);
const ehTvCartao = (x) => ehMidiaLiga(x) && x.tipo === "tv" && !x.receiver && !x.zonasComodo && visualEquip(x).Icon === Tv;
const coifaEstado = (e) => { try { return { luz: false, vel: 0, ...JSON.parse(localStorage.getItem("botoesEstado:" + e.dbId) || "{}") }; } catch { return { luz: false, vel: 0 }; } };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
// Coifa (infravermelho, sem estado no HA): ligar = luz + velocidade 1; desligar = apaga a luz e desce a velocidade até 0.
async function alternarCoifa(e, enviar) {
  let st = coifaEstado(e);
  const seq = st.luz || st.vel > 0 ? [...(st.luz ? [0] : []), ...Array(st.vel).fill(1)] : [0, 2];
  for (let i = 0; i < seq.length; i++) {
    const b = e.membros.find((m) => acaoBotao(m).ordem === seq[i]); if (!b) continue;
    enviar("input_button", "press", b.id);
    st = proximoBotao(st, seq[i]);
    try { localStorage.setItem("botoesEstado:" + e.dbId, JSON.stringify(st)); } catch { /* ok */ }
    window.dispatchEvent(new Event("botoesEstado"));
    if (i < seq.length - 1) await esperar(400);
  }
}
function BolinhaArea({ Icon, cor, aceso, cheio, rot, onClick, preenche, tam = 34 }) {
  return (
    <button onClick={(ev) => { ev.stopPropagation(); onClick(); }} aria-label={rot} title={rot}
      style={{ width: tam, height: tam, borderRadius: 999, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", border: "none", cursor: "pointer",
        background: cheio ? cor : aceso ? alfa(cor, 22) : alfa(C.cinzaClaro, 16), color: cheio ? "#fff" : aceso ? cor : C.cinza,
        boxShadow: aceso && !cheio ? `0 0 0 1px ${alfa(cor, 35)}` : "none", transition: "background .25s, color .25s" }}>
      <Icon size={Math.round(tam / 2)} strokeWidth={2.2} fill={aceso && preenche ? alfa(cor, 40) : "none"} />
    </button>
  );
}

function visualEquip(e) {
  const v = visualPorTipo(e);
  const alvo = norm((e.nome || "") + " " + e.id);
  const achou = ICONE_POR_NOME.find(([re]) => re.test(alvo));
  return achou ? { ...v, Icon: achou[1], cor: C[achou[2]], luz: !!achou[3] } : v;
}
function visualPorTipo(e) {
  if (e.tipo === "grupoPersianas") return { Icon: Blinds, ativo: e.membros.some((m) => visualPorTipo(m).ativo), cor: C.ambar };
  if (e.tipo === "grupoLuzes") return { Icon: e.icone || Lightbulb, ativo: e.membros.some(estaLigado), cor: C.ambar, luz: true };
  if (e.tipo === "botao" || e.tipo === "grupoBotoes") return { Icon: CircleDot, ativo: false, cor: C.lago };
  if (e.tipo === "alexa") return { Icon: Speaker, ativo: ["playing", "paused"].includes(e.state), cor: C.lago };
  const dom = String(e.id).split(".")[0];
  const alvo = ((e.nome || "") + " " + e.id).toLowerCase();
  if (e.tipo === "persiana") {
    const inv = ehInvertido(e);
    const aberto = e.disponivel && ((inv ? e.state === "closed" : e.state === "open") || ["opening", "closing"].includes(e.state));
    const portao = /port[aã]o|gate/.test(alvo);
    return { Icon: portao ? (aberto ? DoorOpen : DoorClosed) : Blinds, ativo: aberto, cor: C.ambar };
  }
  if (e.tipo === "ar") return { Icon: Snowflake, ativo: estaLigado(e), cor: AZUL_AR };
  if (e.tipo === "tv") return { Icon: ["speaker", "receiver"].includes(e.attributes?.device_class) ? Speaker : Tv, ativo: estaLigado(e), cor: C.lago };
  if (e.tipo === "lareira") return { Icon: Flame, ativo: e.state === "on", cor: C.ambar };
  if (e.tipo === "irrigacao") return { Icon: Droplets, ativo: estaLigado(e), cor: C.lago };
  if (e.tipo === "fechadura") { const aberta = e.disponivel && e.state === "unlocked"; return { Icon: aberta ? LockOpen : Lock, ativo: aberta, cor: C.ambar }; }
  if (e.tipo === "sensor") return { Icon: Gauge, ativo: e.disponivel, cor: C.lago };
  return { Icon: dom === "fan" ? Fan : Lightbulb, ativo: estaLigado(e), cor: C.ambar, luz: dom !== "fan" };
}
function IconeEquip({ v, disponivel }) {
  const { Icon, ativo, cor, luz } = v;
  return (
    <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 13, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
      background: ativo ? alfa(cor, 20) : alfa(C.cinzaClaro, 16), color: ativo ? cor : C.cinzaClaro, opacity: disponivel ? 1 : 0.55,
      boxShadow: ativo ? `0 0 0 1px ${alfa(cor, 32)}, 0 6px 18px -6px ${alfa(cor, 70)}` : "none",
      transition: "background .25s, color .25s, box-shadow .25s" }}>
      <Icon size={21} strokeWidth={2} fill={ativo && luz ? alfa(cor, 40) : "none"} />
    </span>
  );
}

/* ---- Controles por tipo de aparelho ---- */
function CtrlLareira({ e, enviar }) {
  const on = e.state === "on", ind = !e.disponivel, L = e.lareira || {};
  const [ajustes, setAjustes] = useState(false);
  const opcoes = (x) => (x?.attributes?.options || []).slice().sort((a, b) => String(a).localeCompare(String(b), "pt-BR", { numeric: true }));
  const escolher = (id, op) => enviar("select", "select_option", id, { option: op });
  const t = Number(L.temp?.state), tMin = Number(L.temp?.attributes?.min ?? 18), tMax = Number(L.temp?.attributes?.max ?? 28), passo = Number(L.temp?.attributes?.step ?? 1);
  const mudarTemp = (d) => { if (!Number.isFinite(t)) return; const v = Math.min(tMax, Math.max(tMin, t + d * passo)); enviar("number", "set_value", LAREIRA.temp, { value: v }); };
  const linhaChips = (titulo, ent, id, rotulo = (o) => o) => ent && (
    <div style={{ marginTop: 10 }}>
      <div style={{ fontSize: 11, color: C.cinzaClaro, marginBottom: 5 }}>{titulo}</div>
      <div className="flex flex-wrap gap-2">{opcoes(ent).map((o) => <CtrlChip key={o} ativo={ent.state === o} cor={C.ambar} onClick={() => escolher(id, o)}>{rotulo(o)}</CtrlChip>)}</div>
    </div>
  );
  return (
    <div onPointerDown={(ev) => ev.stopPropagation()}>
      <div className="flex items-center gap-3">
        <div className="flex-1 text-sm" style={{ color: ind ? C.cinzaClaro : on ? C.terra : C.cinza, fontWeight: 600 }}>{ind ? "Indisponível" : on ? "Ligada" : "Desligada"}</div>
        <PillToggle on={on} cor={C.ambar} disabled={ind} onClick={() => enviar("homeassistant", "toggle", e.id)} />
      </div>
      {on && !ind && (<>
        {linhaChips("Aquecimento", L.aquec, LAREIRA.aquec)}
        {L.temp && Number.isFinite(t) && (
          <div className="flex items-center justify-center gap-4" style={{ marginTop: 12 }}>
            <RoundBtn onClick={() => mudarTemp(-1)} disabled={t <= tMin}>−</RoundBtn>
            <div style={{ minWidth: 92, textAlign: "center" }}>
              <div style={{ fontSize: 30, fontWeight: 800, color: C.terra, lineHeight: 1 }}>{t}°</div>
              <div style={{ fontSize: 11, color: C.cinzaClaro }}>temperatura</div>
            </div>
            <RoundBtn onClick={() => mudarTemp(1)} disabled={t >= tMax}>+</RoundBtn>
          </div>
        )}
        <button onClick={() => setAjustes((x) => !x)} aria-expanded={ajustes} className="flex items-center gap-2" style={{ marginTop: 12, fontSize: 13.5, fontWeight: 700, color: C.ambarTexto }}>
          <Flame size={15} /> Ajustes da chama <ChevronDown size={16} style={{ transform: ajustes ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
        </button>
        {ajustes && (<>
          {linhaChips("Intensidade da chama", L.chama, LAREIRA.chama)}
          {linhaChips("Cor da chama", L.corChama, LAREIRA.corChama, (o) => String(o).replace(/^cor\s*/i, ""))}
          {linhaChips("Cor do carvão", L.corCarvao, LAREIRA.corCarvao, (o) => String(o).replace(/^cor\s*/i, ""))}
          {linhaChips("Brilho do carvão", L.brilhoCarvao, LAREIRA.brilhoCarvao)}
        </>)}
      </>)}
    </div>
  );
}
function CtrlInterruptor({ e, enviar, cardClicavel }) {
  const on = e.state === "on"; const ind = !e.disponivel;
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 text-sm" style={{ color: ind ? C.cinzaClaro : (on ? C.terra : C.cinza), fontWeight: 600 }}>{ind ? "Indisponível" : (on ? "Ligado" : "Desligado")}</div>
      {/* Quando o quadro inteiro já é clicável, a chave é só um indicador visual. */}
      <PillToggle on={on} cor={visualEquip(e).cor} disabled={ind} onClick={cardClicavel ? undefined : () => enviar("homeassistant", "toggle", e.id)} />
    </div>
  );
}
// Luz com brilho (e às vezes temperatura de cor): o cartão ganha um cantinho que abre os ajustes.
const luzAjustavel = (e) => e.tipo === "interruptor" && String(e.id).startsWith("light.")
  && (e.attributes?.supported_color_modes || []).some((m) => m !== "onoff");
// Barra que só manda o valor ao soltar (não inunda o Zigbee a cada passo).
function BarraLuz({ valor, min, max, step, rotulo, Icone, etiqueta, trilha, fmt, onSoltar }) {
  const ref = useRef(null), [local, setLocal] = useState(null);
  const soltarRef = useRef(onSoltar); soltarRef.current = onSoltar;
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const soltar = () => { soltarRef.current(Number(el.value)); setLocal(null); };
    el.addEventListener("change", soltar);
    return () => el.removeEventListener("change", soltar);
  }, []);
  const v = local ?? valor, pct = ((v - min) / (max - min)) * 100;
  return (
    <div className="flex items-center gap-2">
      {etiqueta ? <span style={{ width: 74, flexShrink: 0, fontSize: 13, fontWeight: 700, color: C.cinza }}>{etiqueta}</span> : <Icone size={20} style={{ color: C.cinza, flexShrink: 0 }} />}
      <input ref={ref} type="range" min={min} max={max} step={step} value={v} aria-label={rotulo} className="ah-vol"
        onInput={(ev) => setLocal(Number(ev.target.value))} onChange={(ev) => setLocal(Number(ev.target.value))}
        style={{ flex: 1, minWidth: 0, "--cor": etiqueta ? LAGO : C.ambar, "--trilha": trilha(pct) }} />
      <span style={{ width: 52, textAlign: "right", fontSize: 14, fontWeight: 800, color: C.terra, fontVariantNumeric: "tabular-nums" }}>{fmt(v)}</span>
    </div>
  );
}
function CtrlLuzAjuste({ e, enviar }) {
  const a = e.attributes || {}, on = e.state === "on";
  const temTemp = (a.supported_color_modes || []).includes("color_temp");
  const kMin = a.min_color_temp_kelvin || 2000, kMax = a.max_color_temp_kelvin || 6500;
  const brilho = on && a.brightness != null ? Math.max(1, Math.round(a.brightness / 2.55)) : 1;
  const kelvin = a.color_temp_kelvin ?? Math.round((kMin + kMax) / 2);
  const cinza = alfa(C.cinzaClaro, 30);
  return (
    <div className="flex flex-col" style={{ gap: 4 }} onClick={(ev) => ev.stopPropagation()} onPointerDown={(ev) => ev.stopPropagation()}>
      <BarraLuz valor={brilho} min={1} max={100} step={1} rotulo="Brilho" Icone={Sun} fmt={(v) => `${v}%`}
        trilha={(pct) => `linear-gradient(to right, ${C.ambar} ${pct}%, ${cinza} ${pct}%)`}
        onSoltar={(v) => enviar("light", "turn_on", e.id, { brightness_pct: v })} />
      {temTemp && <BarraLuz valor={kelvin} min={kMin} max={kMax} step={50} rotulo="Temperatura da luz" Icone={Thermometer}
        fmt={(v) => (v < 3300 ? "Quente" : v < 5000 ? "Neutra" : "Fria")}
        trilha={() => "linear-gradient(to right, #ffa94d, #fff1d6, #cfe4ff)"}
        onSoltar={(v) => enviar("light", "turn_on", e.id, { color_temp_kelvin: v })} />}
    </div>
  );
}

// Flap: cobertura com o comando físico invertido (abrir/fechar trocados no HA).
// Regra: qualquer equipamento cujo nome contenha "flap" segue essa inversão.
const HA_INVERTER = ["flap"];
function ehInvertido(e) {
  const alvo = ((e?.nome || "") + " " + (e?.id || "")).toLowerCase();
  return HA_INVERTER.some((n) => alvo.includes(n));
}
// Estado da persiana como a pessoa vê (desfaz a inversão do flap). O texto vai no topo do cartão.
function estadoPersiana(e) {
  if (!e.disponivel) return { texto: "Indisponível", cor: C.cinzaClaro };
  const troca = { open: "closed", closed: "open", opening: "closing", closing: "opening" }; // flap: HA informa ao contrário
  return haEstado(ehInvertido(e) ? (troca[e.state] || e.state) : e.state, e.attributes);
}
// Cortina com motor que informa a posição (nome "cortina" ou tipo "curtain" no HA): fechada mostra só
// Abrir/Fechar; aberta (cartão ampliado) mostra o desenho da cortina para arrastar até o ponto certo.
// Vale para toda cortina assim que for cadastrada (ex.: Cortina Visitas, Cortina da entrada).
const aceitaPosicao = (e) => typeof e?.attributes?.current_position === "number" && ((Number(e.attributes?.supported_features) || 0) & 4) !== 0;
const ehCortinaPosicao = (e) => e?.tipo === "persiana" && aceitaPosicao(e) && (e.attributes?.device_class === "curtain" || /cortina|curtain/i.test(`${e.nome} ${e.id}`));
const PAISAGEM_JANELA = "url(\"data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 130" preserveAspectRatio="xMidYMid slice">'
  + '<defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd0ff"/><stop offset="1" stop-color="#e8f6ff"/></linearGradient>'
  + '<linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fa8d3"/><stop offset="1" stop-color="#2f7d9c"/></linearGradient></defs>'
  + '<rect width="400" height="130" fill="url(#c)"/><circle cx="318" cy="30" r="14" fill="#ffd66b"/>'
  + '<path d="M0 78 Q60 52 120 70 T250 62 T400 72 V130 H0Z" fill="#7fb26a"/>'
  + '<path d="M0 88 Q90 70 190 84 T400 82 V130 H0Z" fill="#5c9a4f"/>'
  + '<rect y="96" width="400" height="34" fill="url(#l)"/><path d="M30 104h60M140 112h80M260 106h70" stroke="#d6efff" stroke-width="2" opacity=".6"/>'
  + '<g fill="#2f6b3a"><circle cx="58" cy="78" r="11"/><circle cx="74" cy="82" r="8"/><circle cx="300" cy="74" r="12"/><circle cx="318" cy="80" r="8"/></g>'
  + '<g fill="#5b4a33"><rect x="56" y="86" width="3" height="10"/><rect x="298" y="84" width="3" height="12"/></g></svg>') + "\")";
function CortinaArrastar({ e, enviar }) {
  const ref = useRef(null), [local, setLocal] = useState(null), arrasto = useRef(false);
  const atual = e.attributes?.current_position ?? 0;
  const pos = local ?? atual; // 0 = fechada, 100 = aberta
  const MIN = 0.08, MAX = 0.5; // largura de cada metade da cortina (fração da janela): aberta / fechada
  const metade = MAX - (MAX - MIN) * (pos / 100);
  const lerPos = (ev) => {
    const r = ref.current.getBoundingClientRect();
    const d = Math.abs(ev.clientX - (r.left + r.width / 2)) / r.width; // distância do meio (0–0,5)
    const fracFechada = (0.5 - d - MIN) / (MAX - MIN);
    return Math.round(Math.max(0, Math.min(100, (1 - fracFechada) * 100)) / 5) * 5;
  };
  const inicio = (ev) => { ev.stopPropagation(); arrasto.current = true; ref.current.setPointerCapture?.(ev.pointerId); setLocal(lerPos(ev)); };
  const mover = (ev) => { if (arrasto.current) setLocal(lerPos(ev)); };
  const soltar = () => { if (!arrasto.current) return; arrasto.current = false; if (local != null) enviar("cover", "set_cover_position", e.id, { position: local }); setTimeout(() => setLocal(null), 1500); };
  const movendo = ["opening", "closing"].includes(e.state) && local == null;
  const tecido = "repeating-linear-gradient(90deg, #c8862a 0 7px, #dba253 7px 14px)"; // tecido opaco (não deixa ver a paisagem)
  return (
    <div onPointerDown={(ev) => ev.stopPropagation()} onClick={(ev) => ev.stopPropagation()}>
      <div ref={ref} onPointerDown={inicio} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} role="slider" aria-label="Arraste para abrir ou fechar a cortina" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pos}
        style={{ position: "relative", height: 130, borderRadius: 12, overflow: "hidden", touchAction: "none", cursor: "ew-resize", userSelect: "none",
          backgroundColor: "#bfe3ff", backgroundImage: PAISAGEM_JANELA, backgroundSize: "cover", backgroundPosition: "center", border: `1px solid ${C.linha}` }}>
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${metade * 100}%`, background: tecido, boxShadow: "4px 0 10px -6px #0008", transition: arrasto.current ? "none" : "width .4s" }} />
        <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: `${metade * 100}%`, background: tecido, boxShadow: "-4px 0 10px -6px #0008", transition: arrasto.current ? "none" : "width .4s" }} />
        <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", background: "#000a", color: "#fff", borderRadius: 999, padding: "4px 12px", fontSize: 13, fontWeight: 800, pointerEvents: "none", whiteSpace: "nowrap" }}>
          {movendo ? (e.state === "opening" ? "Abrindo…" : "Fechando…") : pos === 0 ? "Fechada" : pos === 100 ? "Aberta" : `Aberta ${pos}%`}
        </div>
      </div>
      <div style={{ fontSize: 11.5, color: C.cinzaClaro, textAlign: "center", marginTop: 4 }}>Arraste a cortina para abrir ou fechar</div>
    </div>
  );
}
function CtrlPersiana({ e, enviar, verCortina }) {
  const ind = !e.disponivel;
  const inv = ehInvertido(e);
  const cortina = ehCortinaPosicao(e);
  return (
    <div>
      <div className="flex gap-2">
        {/* Flap: setas trocadas também (abrir ↓ / fechar ↑), acompanhando os comandos invertidos. */}
        <BotaoAcao icon={inv ? ArrowDownToLine : ArrowUpFromLine} label={rotulo(e, "abrir", "Abrir")} cor={C.pasto} disabled={ind} onClick={() => enviar("cover", inv ? "close_cover" : "open_cover", e.id)} />
        <BotaoAcao icon={X} label={rotulo(e, "parar", "Parar")} cor={C.ambar} disabled={ind} onClick={() => enviar("cover", "stop_cover", e.id)} />
        <BotaoAcao icon={inv ? ArrowUpFromLine : ArrowDownToLine} label={rotulo(e, "fechar", "Fechar")} cor={C.cinza} disabled={ind} onClick={() => enviar("cover", inv ? "open_cover" : "close_cover", e.id)} />
      </div>
      {!ind && !inv && !cortina && <BarraPosicao e={e} enviar={enviar} />}
      {!ind && cortina && verCortina && <div style={{ marginTop: 10 }}><CortinaArrastar e={e} enviar={enviar} /></div>}
    </div>
  );
}
// Cortina com motor que informa a posição (ex.: Cortina Visitas): barra 0–100% (0 = fechada).
// Só aparece se o HA disser que ela aceita posição (supported_features bit 4) e mandar current_position.
function BarraPosicao({ e, enviar }) {
  const atual = e.attributes?.current_position;
  const aceita = typeof atual === "number" && ((Number(e.attributes?.supported_features) || 0) & 4) !== 0;
  const [local, setLocal] = useState(null);
  if (!aceita) return null;
  const v = local ?? atual;
  const soltar = () => { if (local != null) { enviar("cover", "set_cover_position", e.id, { position: local }); setLocal(null); } };
  return (
    <div className="flex items-center gap-3" style={{ marginTop: 10 }} onPointerDown={(ev) => ev.stopPropagation()}>
      <span style={{ fontSize: 12.5, fontWeight: 700, color: C.cinza, flexShrink: 0, width: 92 }}>{v === 0 ? "Fechada" : v === 100 ? "Aberta" : `Aberta ${v}%`}</span>
      <input type="range" min="0" max="100" step="5" value={v} aria-label="Posição da cortina" className="ah-vol"
        style={{ flex: 1, minWidth: 0, "--cor": C.ambar, "--trilha": `linear-gradient(to right, ${C.ambar} ${v}%, ${alfa(C.cinzaClaro, 30)} ${v}%)` }}
        onChange={(ev) => setLocal(Number(ev.target.value))} onPointerUp={soltar} onTouchEnd={soltar} onKeyUp={soltar} />
    </div>
  );
}
// Ligar o ar sempre no padrão da casa: frio, 22° e vento automático (vale para todos os ares).
const AR_PADRAO = { modo: "cool", temperatura: 22 };
// Aquecedor da piscina (climate no HA): liga sempre em quente, 40°; o modo não aparece na tela.
const AQUECEDOR_PADRAO = { modo: "heat", temperatura: 40 };
const ehAquecedor = (e) => /aquec/.test(norm((e.nome || "") + " " + e.id));
// Comandos atrasados de cada ar (sequência de desligar, vento): um toque novo cancela os anteriores,
// senão "desligar e religar logo" terminava com o ar desligado.
const _arTimers = {}, _arVez = {};
const novoToqueAr = (id) => { (_arTimers[id] || []).forEach(clearTimeout); _arTimers[id] = []; return (_arVez[id] = (_arVez[id] || 0) + 1); };
function ligarAr(e, enviar) {
  const vez = novoToqueAr(e.id);
  const a = e.attributes || {};
  const padrao = ehAquecedor(e) ? AQUECEDOR_PADRAO : AR_PADRAO;
  const modo = (a.hvac_modes || []).includes(padrao.modo) ? { hvac_mode: padrao.modo } : {};
  enviar("climate", "set_temperature", e.id, { temperature: padrao.temperatura, ...modo });
  if (!modo.hvac_mode) enviar("climate", "turn_on", e.id);
  // Living: demora a obedecer; o comando de vento chegava antes de ele ligar e o desligava. Fica no vento que estava.
  const auto = e.id !== "climate.ac_living_ac" && (a.fan_modes || []).find((f) => /^auto/i.test(f));
  // O vento só vai depois que o HA confirmar o ar LIGADO: alguns (Midea) mandam o estado inteiro
  // a cada comando — com o HA ainda achando "desligado", o comando de vento desligava o ar.
  if (auto) {
    const vento = () => { if (_arVez[e.id] === vez) enviar("climate", "set_fan_mode", e.id, { fan_mode: auto }); }; // outro toque depois: não manda
    if (e.quandoLigado) e.quandoLigado(vento); else _arTimers[e.id].push(setTimeout(vento, 1200));
  }
}
// Ares que às vezes não desligam de primeira (Living, K7 da Churrasqueira e Varanda): ao desligar
// pelo app, desliga → espera → liga → espera → desliga de novo. A espera (ms) é de cada ar: o do
// Living demora mais para obedecer, então espera 2,5 s entre os comandos.
// Do Subsolo, igual ao Living: Bar, Estande de Tiro e Lareira (o da Pescaria não).
const AR_DESLIGA_DUPLO = new Map([["climate.ac_living_ac", 2500], ["climate.midea_ac_150633095934489", 1000], ["climate.midea_ac_150633095631273", 1000],
  ["climate.151732607838797_climate", 2500], ["climate.151732607838801_climate", 2500], ["climate.150633096214609_climate", 2500]]);
function desligarAr(e, enviar) {
  novoToqueAr(e.id);
  enviar("climate", "turn_off", e.id);
  const espera = AR_DESLIGA_DUPLO.get(e.id);
  if (!espera) return;
  _arTimers[e.id].push(setTimeout(() => enviar("climate", "turn_on", e.id), espera));
  _arTimers[e.id].push(setTimeout(() => enviar("climate", "turn_off", e.id), espera * 2));
}
// LED do painel do ar (para dormir). Midea pela integração midea_ac: chave switch.<ar>_display (estado
// lido). Midea pela midea_ac_lan: serviço set_attribute "screen_display"; o estado vem num atributo e
// vem invertido nos Q18/Q1E, então é "provável". Carrier (SmartIR, infravermelho) não tem LED pelo HA.
// Ares cujo LED vai por uma chave própria do HA (infravermelho do Broadlink): o do Quarto Visita (Q11),
// que pela rede não obedecia. switch.led_ar_visitas: ligar = acender, desligar = apagar.
const LED_POR_CHAVE = { "climate.151732607255748_climate": "switch.led_ar_visitas" };
function ledDoAr(id, attrs, ents) {
  const sw = LED_POR_CHAVE[id] || id.replace(/^climate\./, "switch.") + "_display";
  if (ents[sw]) return { tipo: "switch", id: sw, aceso: ents[sw].state === "on" };
  const lan = id.match(/^climate\.(\d+)_climate$/);
  if (lan && attrs && ("screen_display" in attrs || "screen_display_alternate" in attrs)) {
    const v = attrs.screen_display_alternate ?? attrs.screen_display;
    // Testado no quarto (Leo e Pri): o atributo vem ao contrário (true = LED apagado) e nem sempre
    // atualiza depois do comando; por isso vale o último toque feito neste celular (até 12 h).
    const ult = ledUltimo()[lan[1]];
    const aceso = ult && Date.now() - ult.em < 12 * 3600000 ? ult.aceso : v === false;
    return { tipo: "lan", device: Number(lan[1]), aceso, provavel: true };
  }
  return null;
}
const ledUltimo = () => { try { return JSON.parse(localStorage.getItem("ledAr") || "{}"); } catch { return {}; } };
function alternarLedAr(e, enviar) {
  const l = e.led; if (!l) return;
  if (l.tipo === "switch") { enviar("switch", l.aceso ? "turn_off" : "turn_on", l.id); return; }
  // value true = LED aceso (conferido no Quarto Leo e Pri); guarda o que foi mandado.
  const acender = !l.aceso;
  try { localStorage.setItem("ledAr", JSON.stringify({ ...ledUltimo(), [l.device]: { aceso: acender, em: Date.now() } })); } catch { /* ok */ }
  enviar("midea_ac_lan", "set_attribute", e.id, { device_id: l.device, attribute: "screen_display", value: acender });
}
function CtrlAr({ e, enviar }) {
  const ind = !e.disponivel; const a = e.attributes || {};
  const ligado = !!e.state && e.state !== "off" && !ind;
  const alvo = a.temperature; const atual = a.current_temperature;
  const passo = a.target_temp_step || 1;
  const min = a.min_temp != null ? a.min_temp : 16, max = a.max_temp != null ? a.max_temp : 30;
  const modos = ehAquecedor(e) ? [] : (a.hvac_modes || []).filter((m) => m !== "off");
  const ventos = a.fan_modes || [];
  const setTemp = (delta) => {
    if (alvo == null) return;
    let v = Math.round((alvo + delta) * 10) / 10;
    v = Math.min(max, Math.max(min, v));
    enviar("climate", "set_temperature", e.id, { temperature: v });
  };
  // Swing (aba oscilando): liga no vertical (ou o 1º modo que não seja "off") e desliga em "off".
  const swings = a.swing_modes || [];
  const swingDisponivel = swings.length > 1 && swings.some((m) => /^off$/i.test(m));
  const swingLigado = !!a.swing_mode && !/^off$/i.test(a.swing_mode);
  const alternarSwing = () => {
    const ligar = swings.find((m) => /^vertical$/i.test(m)) || swings.find((m) => !/^off$/i.test(m));
    enviar("climate", "set_swing_mode", e.id, { swing_mode: swingLigado ? swings.find((m) => /^off$/i.test(m)) : ligar });
  };
  // Brisa indireta (vento que não bate direto): atributo da integração midea_ac_lan.
  const brisaAttr = ["indirect_wind", "breeze_away", "breezeless"].find((k) => typeof a[k] === "boolean");
  const brisaNum = String(e.id).match(/^climate\.(\d+)_climate$/)?.[1];
  const brisa = brisaAttr && brisaNum ? { attr: brisaAttr, on: a[brisaAttr] === true } : null;
  const alternarBrisa = () => enviar("midea_ac_lan", "set_attribute", e.id, { device_id: Number(brisaNum), attribute: brisa.attr, value: !brisa.on });
  return (
    <div>
      <div className="flex items-center gap-3 mb-3">
        <div className="flex-1 text-sm" style={{ color: ind ? C.cinzaClaro : (ligado ? LAGO : C.cinza), fontWeight: 600 }}>
          {ind ? "Indisponível" : (ligado ? `Ligado · ${AR_MODO_NOME[e.state] || e.state}` : "Desligado")}
          {atual != null && <span style={{ color: C.cinzaClaro }}> · ambiente {Math.round(atual)}°</span>}
        </div>
        <PillToggle on={ligado} cor={visualEquip(e).cor} disabled={ind} onClick={() => (ligado ? desligarAr(e, enviar) : ligarAr(e, enviar))} />
      </div>
      {ligado && (
        <>
          <div className="flex items-center justify-center gap-4 mb-3">
            <RoundBtn onClick={() => setTemp(-passo)} disabled={alvo == null}>−</RoundBtn>
            <div style={{ minWidth: 92, textAlign: "center" }}>
              <div style={{ fontSize: 32, fontWeight: 800, color: C.terra, lineHeight: 1 }}>{alvo != null ? `${alvo}°` : "—"}</div>
              <div style={{ fontSize: 11, color: C.cinzaClaro }}>temperatura</div>
            </div>
            <RoundBtn onClick={() => setTemp(passo)} disabled={alvo == null}>+</RoundBtn>
          </div>
          {modos.length > 0 && (
            <div className="mb-2">
              <div style={{ fontSize: 11, color: C.cinzaClaro, marginBottom: 5 }}>Modo</div>
              <div className="flex flex-wrap gap-2">{modos.map((m) => <CtrlChip key={m} ativo={e.state === m} cor={LAGO} onClick={() => enviar("climate", "set_hvac_mode", e.id, { hvac_mode: m })}>{AR_MODO_NOME[m] || m}</CtrlChip>)}</div>
            </div>
          )}
          {ventos.length > 0 && (
            <div>
              <div style={{ fontSize: 11, color: C.cinzaClaro, marginBottom: 5 }}>Vento</div>
              <div className="flex flex-wrap gap-2">{ventos.map((f) => <CtrlChip key={f} ativo={a.fan_mode === f} cor={C.pasto} onClick={() => enviar("climate", "set_fan_mode", e.id, { fan_mode: f })}>{AR_VENTO_NOME[f] || f}</CtrlChip>)}</div>
            </div>
          )}
          {(e.led || swingDisponivel || brisa) && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 11, color: C.cinzaClaro, marginBottom: 5 }}>Opções</div>
              <div className="flex flex-wrap gap-2">
                {swingDisponivel && <CtrlChip ativo={swingLigado} cor={LAGO} onClick={alternarSwing}>{swingLigado ? "Swing ON" : "Swing OFF"}</CtrlChip>}
                {brisa && <CtrlChip ativo={brisa.on} cor={LAGO} onClick={alternarBrisa}>{brisa.on ? "Brisa indireta ON" : "Brisa indireta OFF"}</CtrlChip>}
                {e.led && <CtrlChip ativo={e.led.aceso} cor={C.ambar} onClick={() => alternarLedAr(e, enviar)}>{e.led.aceso ? "Led ON" : "Led OFF"}</CtrlChip>}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
// Estado de um aparelho de mídia, usado no topo do cartão (texto + chave) e nos controles.
function estadoMidia(e) {
  const r = midiaRecursos(e), ind = !e.disponivel;
  if (e.receiver) {
    const aceso = !ind && !["off", "standby"].includes(e.state);
    const ligado = aceso && e.attributes?.source !== e.receiver.tv;
    return { r, ind, ligado, texto: ind ? "Indisponível" : ligado ? "Ligado" : aceso ? "Na TV" : "Desligado" };
  }
  // Sem liga/desliga (streamer): considerado sempre "ativo" para mostrar os controles.
  const ligado = r.liga ? (!["off", "idle", "standby"].includes(e.state) && !ind) : !ind;
  const texto = ind ? "Indisponível" : r.liga ? (ligado ? "Ligado" : "Desligado") : haEstado(e.state, e.attributes).texto;
  return { r, ind, ligado, texto };
}

// Barra de volume: arrasta e vê o número mudar; o comando (volume_set) vai uma vez só, ao soltar.
// O alto-falante no começo liga/desliga o mudo: colorido = com som, cinza = mudo.
function BarraVolume({ e, enviar, compacto, onSoltar, semMudo }) {
  const atual = typeof e.attributes?.volume_level === "number" ? Math.round(e.attributes.volume_level * 100) : 0;
  const mudo = e.attributes?.is_volume_muted === true;
  const [local, setLocal] = useState(null); // valor enquanto o dedo está na barra
  const ref = useRef(null), enviarRef = useRef(enviar), onSoltarRef = useRef(onSoltar);
  enviarRef.current = enviar; onSoltarRef.current = onSoltar;
  useEffect(() => {
    const el = ref.current; if (!el) return;
    // "change" do navegador só dispara quando solta a barra (o "input" dispara a cada passo).
    const soltar = () => {
      const v = Number(el.value) / 100;
      if (onSoltarRef.current) onSoltarRef.current(v); else enviarRef.current("media_player", "volume_set", e.id, { volume_level: v });
      setLocal(null);
    };
    el.addEventListener("change", soltar);
    return () => el.removeEventListener("change", soltar);
  }, [e.id]);
  const v = local ?? atual;
  const cor = mudo ? C.cinzaClaro : LAGO;
  const Icone = mudo ? VolumeX : Volume2;
  return (
    <div className="flex items-center gap-2" onPointerDown={(ev) => ev.stopPropagation()}>
      <button onClick={() => !semMudo && enviar("media_player", "volume_mute", e.id, { is_volume_muted: !mudo })} disabled={semMudo} aria-label={mudo ? "Tirar do mudo" : "Deixar no mudo"} aria-pressed={mudo}
        style={{ width: compacto ? 38 : 46, height: compacto ? 38 : 46, borderRadius: compacto ? 12 : 14, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", border: "none", cursor: "pointer",
          background: mudo ? alfa(C.cinzaClaro, 18) : alfa(LAGO, 16), color: cor, transition: "background .2s, color .2s" }}>
        <Icone size={compacto ? 21 : 26} strokeWidth={2.2} />
      </button>
      <input ref={ref} type="range" min="0" max="100" step="1" value={v} aria-label="Volume" className="ah-vol"
        onInput={(ev) => setLocal(Number(ev.target.value))} onChange={(ev) => setLocal(Number(ev.target.value))}
        style={{ flex: 1, minWidth: 0, "--cor": cor, "--trilha": `linear-gradient(to right, ${cor} ${v}%, ${alfa(C.cinzaClaro, 30)} ${v}%)` }} />
      <span style={{ width: compacto ? 40 : 46, textAlign: "right", fontSize: compacto ? 14 : 16, fontWeight: 800, color: mudo ? C.cinzaClaro : local != null ? LAGO : C.terra, fontVariantNumeric: "tabular-nums" }}>{v}%</span>
    </div>
  );
}

// Lista as playlists do Spotify da pessoa (pelo "navegar mídia" do HA) e toca a escolhida no streamer.
function PlaylistsSpotify({ st, enviar, onFechar }) {
  const [lista, setLista] = useState(null), [erro, setErro] = useState("");
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        // A raiz do Spotify traz a pasta "Playlists"; dela vêm as playlists da conta.
        const raiz = await st.pedirHA({ type: "media_player/browse_media", entity_id: st.spotify });
        const pasta = (raiz?.children || []).find((c) => /playlist/i.test(c.media_content_type || "") || /playlist/i.test(c.title || ""));
        if (!pasta) throw new Error("Não achei as playlists desta conta.");
        const r = await st.pedirHA({ type: "media_player/browse_media", entity_id: st.spotify, media_content_id: pasta.media_content_id, media_content_type: pasta.media_content_type });
        if (vivo) setLista((r?.children || []).filter((c) => c.can_play));
      } catch (e) { if (vivo) setErro(e.message || String(e)); }
    })();
    return () => { vivo = false; };
  }, [st.spotify]); // eslint-disable-line react-hooks/exhaustive-deps
  const tocar = (pl) => {
    // Leva o Spotify para este aparelho e, quando ele confirmar, toca a playlist.
    st.conectarSpotify(st.spotify, st.connect, () => enviar("media_player", "play_media", st.spotify, { media_content_id: pl.media_content_id, media_content_type: pl.media_content_type }));
    onFechar();
  };
  return (
    <Sheet titulo={`Playlists · ${st.nome}`} onFechar={onFechar}>
      {!lista && !erro && <div className="text-center py-10" style={{ color: C.cinza }}>Buscando suas playlists…</div>}
      {erro && <div style={{ background: C.vermelhoClaro, color: C.vermelho, borderRadius: 12, fontSize: 14 }} className="p-3">{erro}</div>}
      {lista && lista.length === 0 && <div className="text-center py-10" style={{ color: C.cinza }}>Nenhuma playlist nesta conta.</div>}
      {lista && lista.map((pl) => (
        <button key={pl.media_content_id} onClick={() => tocar(pl)} className="flex items-center gap-3" style={{ width: "100%", textAlign: "left", background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14, padding: 8, marginBottom: 8, cursor: "pointer" }}>
          {pl.thumbnail
            ? <img src={pl.thumbnail} alt="" style={{ width: 52, height: 52, borderRadius: 10, objectFit: "cover", flexShrink: 0 }} />
            : <span style={{ width: 52, height: 52, borderRadius: 10, background: alfa(LAGO, 14), flexShrink: 0 }} />}
          <span className="flex-1 min-w-0 truncate" style={{ fontWeight: 700, fontSize: 15, color: C.terra }}>{pl.title}</span>
          <Play size={18} style={{ color: LAGO, flexShrink: 0 }} />
        </button>
      ))}
    </Sheet>
  );
}

// Controle do streamer (Som Térreo / Audiocast) que está tocando nesta zona. Sem escolha de
// fonte do streamer: fica sempre no Wifi (Bluetooth/USB não alcançam de onde se usa o app).
// Abre o app do Spotify (para escolher a música e o streamer em "Dispositivos").
// Android: intent com volta para o site se o app não estiver instalado. iPhone: esquema spotify:.
function abrirSpotify() {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) { window.location.href = "intent://open.spotify.com/#Intent;scheme=https;package=com.spotify.music;S.browser_fallback_url=https%3A%2F%2Fopen.spotify.com%2F;end"; return; }
  if (/iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) {
    window.location.href = "spotify:";
    setTimeout(() => { if (document.visibilityState === "visible") window.open("https://open.spotify.com/", "_blank"); }, 1500); // sem o app: abre o site
    return;
  }
  window.open("https://open.spotify.com/", "_blank");
}

// Entrada de música do receiver: Bluetooth (celular).
function EntradasReceiver({ e, enviar }) {
  const fonte = e.attributes?.source;
  const opcoes = [["Bluetooth", "Bluetooth"]];
  const escolher = (f) => { if (fonte !== f) enviar("media_player", "select_source", e.id, { source: f }); };
  return (
    <div className="flex gap-2" style={{ marginBottom: 10 }}>
      {opcoes.map(([rot, f]) => {
        const sel = fonte === f;
        return (
          <button key={f} onClick={() => escolher(f)} aria-pressed={sel}
            style={{ flex: 1, borderRadius: 12, padding: "9px 6px", fontWeight: 700, fontSize: 13.5, cursor: "pointer", border: `1px solid ${sel ? LAGO : C.linha}`, background: sel ? LAGO : C.card, color: sel ? "#fff" : C.terra }}>{rot}</button>
        );
      })}
    </div>
  );
}
function PainelStreamer({ s: st, enviar }) {
  const a = st.attributes || {};
  const f = Number(a.supported_features) || 0;
  const tem = (b) => f === 0 || (f & b) !== 0;
  const tocando = st.state === "playing";
  const faixa = [a.media_title, a.media_artist].filter(Boolean).join(" · ");
  // Nada carregado no streamer: o Play não teria o que tocar. Aí ele abre o Spotify.
  const semMusica = !a.media_title && !["playing", "paused"].includes(st.state);
  const [verPlaylists, setVerPlaylists] = useState(false);
  // O Spotify da pessoa está tocando NESTE streamer? (a fonte dele é o nome Connect do streamer)
  const spE = st.spotifyEnt;
  const sp = spE && (st.qualquerFonte || spE.attributes?.source === st.connect) && ["playing", "paused"].includes(spE.state) ? spE.attributes : null;
  const pic = sp?.entity_picture;
  const capa = pic ? (pic.startsWith("http") ? pic : (st.baseUrl || "") + pic) : null;
  // Leva o Spotify da pessoa para este streamer (Spotify Connect) e dá play na última música/playlist.
  const tocarSpotify = () => {
    if (!st.spotify || !st.connect) { abrirSpotify(); return; }
    st.conectarSpotify(st.spotify, st.connect, (v) => { if (v.state !== "playing") enviar("media_player", "media_play", st.spotify); });
  };
  const bt = (on, Ic, rot, grande) => (
    <button onClick={on} disabled={!st.disponivel} aria-label={rot} style={{ width: grande ? 52 : 42, height: grande ? 52 : 42, borderRadius: 999, border: "none", flexShrink: 0,
      display: "flex", alignItems: "center", justifyContent: "center", cursor: st.disponivel ? "pointer" : "default", opacity: st.disponivel ? 1 : 0.45,
      background: grande ? LAGO : alfa(LAGO, 14), color: grande ? "#fff" : LAGO }}><Ic size={grande ? 24 : 19} /></button>
  );
  return (
    <div style={{ marginTop: 12, borderRadius: 14, padding: "10px 12px", background: alfa(LAGO, 8), border: `1px solid ${alfa(LAGO, 22)}` }}>
      <div className="flex items-center gap-2">
        <Radio size={16} style={{ color: LAGO, flexShrink: 0 }} />
        <span className="flex-1 truncate" style={{ fontWeight: 700, fontSize: 13.5, color: C.terra }}>{st.nome}</span>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: st.disponivel ? (tocando ? LAGO : C.cinza) : C.cinzaClaro }}>
          {st.semSinal ? "Sem sinal do streamer" : !st.disponivel ? "Indisponível" : semMusica ? "Nada tocando" : haEstado(st.state, a).texto}
        </span>
      </div>
      {sp ? (
        // Tocando pelo Spotify da pessoa neste streamer: capa, música, artista e a playlist.
        <div className="flex items-center gap-3" style={{ marginTop: 8 }}>
          {capa ? <img src={capa} alt="" style={{ width: 58, height: 58, borderRadius: 10, objectFit: "cover", flexShrink: 0, boxShadow: "0 6px 16px -8px rgba(0,0,0,.5)" }} />
            : <span style={{ width: 58, height: 58, borderRadius: 10, background: alfa(LAGO, 14), flexShrink: 0 }} />}
          <div className="min-w-0 flex-1">
            <div className="truncate" style={{ fontWeight: 700, fontSize: 14.5, color: C.terra }}>{sp.media_title || "—"}</div>
            {sp.media_artist && <div className="truncate" style={{ fontSize: 12.5, color: C.cinza }}>{sp.media_artist}</div>}
            {sp.media_playlist && <div className="truncate" style={{ fontSize: 12, color: LAGO, fontWeight: 700, marginTop: 2 }}>Playlist: {sp.media_playlist}</div>}
          </div>
        </div>
      ) : faixa && <div className="truncate" style={{ fontSize: 12.5, color: C.cinza, marginTop: 4 }}>{faixa}</div>}
      {st.spotify && !st.semSinal && (
        <div className="flex items-center gap-4" style={{ marginTop: 8 }}>
          {st.pedirHA && (
            <button onClick={() => setVerPlaylists(true)} className="flex items-center gap-1" style={{ background: "none", border: "none", padding: 0, fontSize: 12.5, fontWeight: 700, color: LAGO, cursor: "pointer" }}>
              Minhas playlists <ChevronRight size={14} />
            </button>
          )}
          <button onClick={abrirSpotify} className="flex items-center gap-1" style={{ background: "none", border: "none", padding: 0, fontSize: 12.5, fontWeight: 700, color: C.cinza, cursor: "pointer" }}>
            Abrir o Spotify <ChevronRight size={14} />
          </button>
        </div>
      )}
      {verPlaylists && <PlaylistsSpotify st={st} enviar={enviar} onFechar={() => setVerPlaylists(false)} />}
      {!st.semSinal && (
        <div className="flex items-center justify-center gap-3" style={{ marginTop: 10 }}>
          {tem(16) && bt(() => enviar("media_player", "media_previous_track", st.id), SkipBack, "Faixa anterior")}
          {tem(1 | 16384) && bt(() => (semMusica ? tocarSpotify() : enviar("media_player", "media_play_pause", st.id)), tocando ? Pause : Play, semMusica ? "Abrir o Spotify" : tocando ? "Pausar" : "Tocar", true)}
          {tem(32) && bt(() => enviar("media_player", "media_next_track", st.id), SkipForward, "Próxima faixa")}
        </div>
      )}
    </div>
  );
}

// Ajustes de som de cada zona do AAT (abre tocando no ícone do cartão): Agudo e Grave de −7 a +7
// (no aparelho 0–14, 7 = neutro) e Balanço de esquerda a direita (0–20, 10 = centro).
// Entram as zonas do cartão e as que estão tocando junto (sincronizadas).
const TONS_AAT = [
  ["agudos", "Agudo", 14, (v) => (v === 7 ? "0" : v > 7 ? `+${v - 7}` : `−${7 - v}`)],
  ["graves", "Grave", 14, (v) => (v === 7 ? "0" : v > 7 ? `+${v - 7}` : `−${7 - v}`)],
  ["balanco", "Balanço", 20, (v) => (v === 10 ? "Centro" : v < 10 ? `E ${10 - v}` : `D ${v - 10}`)],
];
function PainelTomAAT({ e, enviar }) {
  const ids = e.zonasComodo || [e.id];
  const juntas = (e.zonas || []).filter((z) => !ids.includes(z.id) && z.state === "on" && e.attributes?.source && z.attributes?.source === e.attributes.source).map((z) => z.id);
  const nomeDe = (id) => (e.zonas || []).find((z) => z.id === id)?.nome || id;
  const cinza = alfa(C.cinzaClaro, 30);
  return (
    <div onClick={(ev) => ev.stopPropagation()} onPointerDown={(ev) => ev.stopPropagation()} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {[...ids, ...juntas].map((zid) => {
        const n = String(zid).split("_").pop();
        return (
          <div key={zid} style={{ background: alfa(LAGO, 8), border: `1px solid ${alfa(LAGO, 22)}`, borderRadius: 14, padding: "8px 12px" }}>
            <div className="truncate" style={{ fontSize: 13.5, fontWeight: 800, color: C.terra, marginBottom: 2 }}>{nomeDe(zid)}</div>
            {TONS_AAT.map(([chave, rot, max, fmt]) => {
              const id = `number.aat_pmr7_zona_${n}_${chave}`, ent = e.tons?.[id];
              if (!ent) return null;
              const meio = max / 2;
              return (
                <BarraLuz key={chave} valor={Number(ent.state) || 0} min={0} max={max} step={1} rotulo={`${rot} · ${nomeDe(zid)}`} etiqueta={rot} fmt={fmt}
                  // trilha cheia do centro até o valor (neutro = sem cor)
                  trilha={(pct) => { const c = (meio / max) * 100, a = Math.min(c, pct), b = Math.max(c, pct);
                    return `linear-gradient(to right, ${cinza} ${a}%, ${LAGO} ${a}%, ${LAGO} ${b}%, ${cinza} ${b}%)`; }}
                  onSoltar={(v) => enviar("number", "set_value", id, { value: v })} />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function ajustarMesa(e, novaFonte, enviar) {
  const m = e.mesa; if (!m) return;
  const ids = e.zonasComodo || [e.id];
  const outrasNaTv = (e.zonas || []).some((z) => !ids.includes(z.id) && z.state === "on" && z.attributes?.source === m.cfg.fonte);
  const precisa = novaFonte === m.cfg.fonte || outrasNaTv;
  const ligado = m.ents[m.cfg.plug]?.state === "on";
  if (precisa && !ligado) enviar("switch", "turn_on", m.cfg.plug);
  // Desligar a mesa: por enquanto só manual (o automático foi tirado; ver ControleApp).
}
// Canais 1 e 4 e o Main da mesa, dentro do cartão quando a fonte é TV. Enquanto a mesa liga
// (uns 20–40 s depois do plug), mostra "Ligando a mesa…".
function PainelMesa({ e, enviar }) {
  const { cfg, ents } = e.mesa;
  const plug = ents[cfg.plug];
  const disp = (id) => ents[id] && !["unavailable", "unknown"].includes(ents[id].state);
  const pronta = plug?.state === "on" && cfg.canais.every((c) => disp(c.fader));
  const cinza = alfa(C.cinzaClaro, 30);
  return (
    <div style={{ marginTop: 10, borderRadius: 14, padding: "8px 12px", background: alfa(LAGO, 8), border: `1px solid ${alfa(LAGO, 22)}` }}>
      <div className="flex items-center gap-2" style={{ marginBottom: pronta ? 2 : 0 }}>
        <span className="flex-1" style={{ fontSize: 13.5, fontWeight: 800, color: C.terra }}>Mesa de som</span>
        {!pronta && (
          <span className={plug?.state === "on" ? "ah-pisca" : ""} style={{ fontSize: 12.5, fontWeight: 700, color: C.cinza }}>
            {!plug ? "Sem sinal do plug" : plug.state === "on" ? "Ligando a mesa…" : "Mesa desligada"}
          </span>
        )}
        {!pronta && plug && plug.state !== "on" && <button onClick={() => enviar("switch", "turn_on", cfg.plug)} style={{ background: LAGO, color: "#fff", border: "none", borderRadius: 10, padding: "5px 10px", fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>Ligar</button>}
      </div>
      {pronta && cfg.canais.map((c) => {
        const ativo = ents[c.on]?.state === "on";
        const nivel = Math.round((Number(ents[c.fader]?.state) || 0) * 100);
        return (
          <div key={c.fader} className="flex items-center gap-2">
            <button onClick={() => enviar("switch", ativo ? "turn_off" : "turn_on", c.on)} aria-pressed={!ativo} aria-label={ativo ? `Mutar ${c.nome}` : `Tirar ${c.nome} do mudo`}
              style={{ width: 36, height: 36, borderRadius: 11, flexShrink: 0, border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
                background: ativo ? alfa(LAGO, 16) : alfa(C.cinzaClaro, 18), color: ativo ? LAGO : C.cinzaClaro }}>
              {ativo ? <Volume2 size={19} /> : <VolumeX size={19} />}
            </button>
            <div className="flex-1 min-w-0">
              <BarraLuz valor={nivel} min={0} max={100} step={1} rotulo={c.nome} etiqueta={c.nome} fmt={(v) => `${v}%`}
                trilha={(pct) => `linear-gradient(to right, ${ativo ? LAGO : C.cinzaClaro} ${pct}%, ${cinza} ${pct}%)`}
                onSoltar={(v) => enviar("number", "set_value", c.fader, { value: v / 100 })} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Escolher outras zonas do amplificador para tocar a mesma fonte desta zona.
// Marcar = liga a zona e põe na mesma fonte; desmarcar uma que tocava junto = desliga.
function SincronizarZonas({ e, zonas, enviar, onFechar }) {
  const fonte = e.attributes?.source;
  const juntas = zonas.filter((z) => z.id !== e.id && z.state === "on" && z.attributes?.source === fonte).map((z) => z.id);
  const [marcadas, setMarcadas] = useState(() => new Set(juntas));
  const alternar = (id) => setMarcadas((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const salvar = () => {
    zonas.forEach((z) => {
      if (z.id === e.id) return;
      const estava = juntas.includes(z.id), fica = marcadas.has(z.id);
      if (fica && !estava) {
        if (z.state !== "on") enviar("media_player", "turn_on", z.id);
        setTimeout(() => enviar("media_player", "select_source", z.id, { source: fonte }), z.state !== "on" ? 900 : 0);
      } else if (!fica && estava) enviar("media_player", "turn_off", z.id);
    });
    onFechar();
  };
  return (
    <Sheet titulo="Sincronizar ambientes" onFechar={onFechar}>
      <div style={{ fontSize: 13.5, color: C.cinza }} className="mb-3">Tocar <b style={{ color: C.terra }}>{nomeFonte(e, fonte)}</b> também em:</div>
      {zonas.filter((z) => z.id !== e.id).map((z) => {
        const on = marcadas.has(z.id);
        return (
          <button key={z.id} onClick={() => alternar(z.id)} disabled={!z.disponivel} className="flex items-center gap-3"
            style={{ width: "100%", textAlign: "left", background: on ? alfa(LAGO, 10) : C.card, border: `1px solid ${on ? alfa(LAGO, 45) : C.linha}`, borderRadius: 14, padding: "12px 14px", marginBottom: 8, cursor: "pointer", opacity: z.disponivel ? 1 : 0.5 }}>
            <span style={{ width: 24, height: 24, borderRadius: 7, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", border: `2px solid ${on ? LAGO : C.cinzaClaro}`, background: on ? LAGO : "transparent" }}>
              {on && <Check size={15} color="#fff" strokeWidth={3} />}
            </span>
            <span className="flex-1 min-w-0">
              <span className="block truncate" style={{ fontWeight: 700, fontSize: 15, color: C.terra }}>{z.nome}</span>
              <span className="block truncate" style={{ fontSize: 12, color: C.cinza }}>{z.state === "on" ? `Ligado · ${nomeFonte(z, z.attributes?.source) || "sem fonte"}` : z.disponivel ? "Desligado" : "Indisponível"}</span>
            </span>
          </button>
        );
      })}
      <button onClick={salvar} style={{ width: "100%", marginTop: 6, background: LAGO, color: "#fff", borderRadius: 14, padding: 14, fontWeight: 800, fontSize: 16 }}>Salvar</button>
    </Sheet>
  );
}

function CtrlTv({ e, enviar }) {
  const { r, ligado } = estadoMidia(e);
  const a = e.attributes || {};
  const mudo = a.is_volume_muted === true;
  const [sincronizar, setSincronizar] = useState(false);
  const chaveTrava = "volTravado:" + e.id;
  const [travado, setTravado] = useState(() => { try { return localStorage.getItem(chaveTrava) === "1"; } catch { return false; } });
  const alternarTrava = () => { const n = !travado; setTravado(n); try { localStorage.setItem(chaveTrava, n ? "1" : "0"); } catch { /* ok */ } };
  if (!ligado) return null; // o estado e a chave liga/desliga ficam no topo do cartão
  // Outras zonas do amplificador ligadas na mesma fonte = tocando junto com esta.
  const juntas = (e.zonas || []).filter((z) => z.id !== e.id && z.state === "on" && a.source && z.attributes?.source === a.source);
  // Trava ligada: o volume escolhido vai para esta zona e para todas as que tocam junto.
  const volumeEmTodas = (v) => [e, ...juntas].forEach((z) => enviar("media_player", "volume_set", z.id, { volume_level: v }));
  // Volume do streamer desta fonte: é o mesmo volume que o Spotify mostra para o aparelho.
  const sm = e.streamer;
  const volStreamer = sm && !sm.semSinal && sm.disponivel && typeof sm.attributes?.volume_level === "number" && (
    <div style={{ marginBottom: 10 }}>
      <div className="truncate" style={{ fontSize: 13.5, fontWeight: 700, color: C.terra, marginBottom: 2 }}>Volume do Spotify <span style={{ color: C.cinzaClaro, fontWeight: 600 }}>· {sm.nome}</span></div>
      <BarraVolume e={sm} enviar={enviar} compacto />
    </div>
  );
  return (
    // Segurar aqui dentro não "pega" o cartão para arrastar (só pelo título).
    <div onPointerDown={(ev) => ev.stopPropagation()}>
      {(!r.volSet || r.play) && !e.receiver && (
        <div className="flex gap-2" style={{ marginBottom: 2 }}>
          {!r.volSet && <BotaoAcao label="Vol −" cor={C.cinza} onClick={() => enviar("media_player", "volume_down", e.id)} />}
          {!r.volSet && <BotaoAcao label="Vol +" cor={C.pasto} onClick={() => enviar("media_player", "volume_up", e.id)} />}
          {!r.volSet && <BotaoAcao label={mudo ? "Som" : "Mudo"} cor={C.ambar} onClick={() => enviar("media_player", "volume_mute", e.id, { is_volume_muted: !mudo })} />}
          {r.play && <BotaoAcao label="Play/Pausa" cor={LAGO} onClick={() => enviar("media_player", "media_play_pause", e.id)} />}
        </div>
      )}
      {r.fonte && !e.receiver && (
        // Fonte em lista: mostra a escolhida; tocando, abre as opções do celular.
        <div className="flex items-center gap-3" style={{ marginTop: (!r.volSet || r.play) ? 12 : 0 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: C.cinza, flexShrink: 0 }}>Fonte</span>
          <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
            <select value={a.source || ""} onChange={(ev) => { const f = ev.target.value; if (!f) return; (e.zonasComodo || [e.id]).forEach((id) => enviar("media_player", "select_source", id, { source: f })); ajustarMesa(e, f, enviar); }} aria-label="Fonte"
              style={{ width: "100%", appearance: "none", WebkitAppearance: "none", background: C.card, border: `1px solid ${C.linha}`, borderRadius: 12, padding: "11px 40px 11px 14px", fontSize: 15, fontWeight: 700, color: C.terra, cursor: "pointer", fontFamily: "inherit" }}>
              {!a.source && <option value="">Escolha a fonte</option>}
              {r.fontes.map((f) => <option key={f} value={f}>{nomeFonte(e, f)}</option>)}
            </select>
            <ChevronDown size={18} style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: C.cinza, pointerEvents: "none" }} />
          </div>
        </div>
      )}
      {e.mesa && a.source === e.mesa.cfg.fonte && <PainelMesa e={e} enviar={enviar} />}
      {e.streamer && <PainelStreamer s={e.streamer} enviar={enviar} />}
      {/* Volume deste ambiente: embaixo, logo acima de "Sincronizar ambientes". */}
      {r.volSet && !((e.zonas || []).length > 1 && a.source) && <div style={{ marginTop: 12 }}>{e.receiver && <EntradasReceiver e={e} enviar={enviar} />}{volStreamer}<BarraVolume e={e} enviar={enviar} compacto
        onSoltar={e.receiver ? (v) => enviar("media_player", "volume_set", e.id, { volume_level: Math.min(TV_VOL_MAX, v) }) : undefined} /></div>}
      {(e.zonas || []).length > 1 && a.source && (
        <div style={{ marginTop: 12 }}>
          <div style={{ borderTop: `1px solid ${C.linha}`, paddingTop: 10 }}>
            {/* 1º: volume do Spotify (nunca entra na trava). */}
            {volStreamer}
            {juntas.length > 0 && (
              <div className="flex items-center gap-2" style={{ marginBottom: 6 }}>
                <span className="flex-1" style={{ fontSize: 12, fontWeight: 700, color: C.cinza }}>Volume das zonas</span>
                {/* Cadeado: travado = mexer numa zona coloca todas as zonas do cartão no mesmo volume. */}
                <button onClick={alternarTrava} aria-pressed={travado} className="flex items-center gap-1"
                  style={{ border: `1px solid ${travado ? LAGO : C.linha}`, background: travado ? LAGO : "transparent", color: travado ? "#fff" : C.cinza, borderRadius: 999, padding: "5px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                  {travado ? <Lock size={13} /> : <LockOpen size={13} />} {travado ? "Travados" : "Travar"}
                </button>
              </div>
            )}
            {/* Sempre na ordem das zonas do amplificador (zona 1, 2, 3...), com a zona deste cartão no seu lugar. */}
            {e.zonas.filter((z) => z.id === e.id ? r.volSet : juntas.some((j) => j.id === z.id)).map((z) => {
              const esta = z.id === e.id;
              return (
                <div key={z.id} style={{ marginBottom: esta ? 10 : 8 }}>
                  {(juntas.length > 0 || volStreamer) && <div className="truncate" style={{ fontSize: 13.5, fontWeight: 700, color: C.terra, marginBottom: 2 }}>{z.nome}</div>}
                  <BarraVolume e={esta ? e : z} enviar={enviar} compacto onSoltar={travado && juntas.length ? volumeEmTodas : undefined} />
                </div>
              );
            })}
          </div>
          <button onClick={() => setSincronizar(true)} className="flex items-center justify-center gap-2"
            style={{ width: "100%", marginTop: 4, background: "transparent", border: `1px dashed ${alfa(LAGO, 55)}`, color: LAGO, borderRadius: 12, padding: 11, fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
            <Link2 size={17} /> Sincronizar ambientes
          </button>
        </div>
      )}
      {sincronizar && <SincronizarZonas e={e} zonas={e.zonas} enviar={enviar} onFechar={() => setSincronizar(false)} />}
    </div>
  );
}
function CtrlAlexa({ e, enviar }) {
  const [verPlaylists, setVerPlaylists] = useState(false);
  if (!e.spotify || !e.connect) return null;
  const a = e.attributes || {};
  const ativo = ["playing", "paused"].includes(e.state) && !e.soArmado;
  const pic = a.entity_picture, capa = pic ? (pic.startsWith("http") ? pic : (e.baseUrl || "") + pic) : null;
  const m = { tocando: e.state === "playing" };
  const sp = (serv) => () => enviar("media_player", serv, e.spotify);
  return (
    <div onPointerDown={(ev) => ev.stopPropagation()}>
      {ativo && (
        <div className="flex items-center gap-3">
          {capa ? <img src={capa} alt="" style={{ width: 58, height: 58, borderRadius: 10, objectFit: "cover", flexShrink: 0, boxShadow: "0 6px 16px -8px rgba(0,0,0,.5)" }} />
            : <span style={{ width: 58, height: 58, borderRadius: 10, background: alfa(LAGO, 14), flexShrink: 0 }} />}
          <div className="min-w-0 flex-1">
            <div className="truncate" style={{ fontWeight: 700, fontSize: 14.5, color: C.terra }}>{a.media_title || "—"}</div>
            {a.media_artist && <div className="truncate" style={{ fontSize: 12.5, color: C.cinza }}>{a.media_artist}</div>}
            {a.media_playlist && <div className="truncate" style={{ fontSize: 12, color: LAGO, fontWeight: 700, marginTop: 2 }}>Playlist: {a.media_playlist}</div>}
          </div>
        </div>
      )}
      {ativo && (
        <div className="flex items-center justify-center gap-3" style={{ marginTop: 10 }}>
          <BotaoMini Ic={SkipBack} rot="Música anterior" onClick={sp("media_previous_track")} />
          <BotaoMini Ic={m.tocando ? Pause : Play} rot={m.tocando ? "Pausar" : "Tocar"} onClick={sp("media_play_pause")} cheio />
          <BotaoMini Ic={SkipForward} rot="Próxima música" onClick={sp("media_next_track")} />
        </div>
      )}
      {ativo && typeof a.volume_level === "number" && (
        <div style={{ marginTop: 10 }}><BarraVolume e={{ id: e.spotify, attributes: a }} enviar={enviar} compacto semMudo /></div>
      )}
      {(ativo || e.soArmado) && e.pelaCasa && <div style={{ fontSize: 12, color: C.cinzaClaro, marginTop: 6 }}>Tocando pelo Spotify da casa</div>}
      {(ativo || e.soArmado) && e.multi && (
        <div style={{ marginTop: ativo ? 10 : 0, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {e.chaves.map((c, i) => {
            const fn = () => { const atuais = e.chaves.map((x, j) => (x.on ? j : -1)).filter((j) => j >= 0); escolherAlexas(e, c.on ? atuais.filter((j) => j !== i) : [...atuais, i], enviar); };
            return (
              <div key={c.rotulo} className="flex items-center gap-2" style={{ minWidth: 0, background: c.on ? alfa(LAGO, 10) : "transparent", border: `1px solid ${c.on ? alfa(LAGO, 40) : C.linha}`, borderRadius: 12, padding: "8px 10px", opacity: c.disponivel ? 1 : 0.5 }}>
                <span className="flex-1 truncate" style={{ fontSize: 13.5, fontWeight: 700, color: C.terra }}>{c.rotulo}</span>
                <PillToggle pequeno on={c.on} cor={LAGO} disabled={!c.disponivel} onClick={fn} />
              </div>
            );
          })}
        </div>
      )}
      <div className="flex items-center gap-4" style={{ marginTop: ativo ? 8 : 0 }}>
        {e.pedirHA && (
          <button onClick={() => setVerPlaylists(true)} className="flex items-center gap-1" style={{ background: "none", border: "none", padding: 0, fontSize: 12.5, fontWeight: 700, color: LAGO, cursor: "pointer" }}>
            Minhas playlists <ChevronRight size={14} />
          </button>
        )}
        <button onClick={abrirSpotify} className="flex items-center gap-1" style={{ background: "none", border: "none", padding: 0, fontSize: 12.5, fontWeight: 700, color: C.cinza, cursor: "pointer" }}>
          Abrir o Spotify <ChevronRight size={14} />
        </button>
      </div>
      {verPlaylists && <PlaylistsSpotify st={{ spotify: e.spotify, connect: e.aquiFonte ? e.fonteSp : e.connect, nome: e.nome, pedirHA: e.pedirHA, conectarSpotify: e.conectarSpotify }} enviar={enviar} onFechar={() => setVerPlaylists(false)} />}
    </div>
  );
}

function CtrlIrrigacao({ e, enviar }) {
  const ind = !e.disponivel; const ativo = e.state === "on";
  return (
    <div>
      <div className="text-sm mb-2" style={{ color: ind ? C.cinzaClaro : (ativo ? LAGO : C.cinza), fontWeight: 700 }}>{ind ? "Indisponível" : (ativo ? "Irrigando…" : "Parada")}</div>
      <div className="flex gap-2">
        <BotaoAcao label="Iniciar" cor={C.pasto} disabled={ind} onClick={() => enviar("homeassistant", "turn_on", e.id)} />
        <BotaoAcao label="Parar" cor={C.cinza} disabled={ind} onClick={() => enviar("homeassistant", "turn_off", e.id)} />
      </div>
    </div>
  );
}
// Fechadura: destrancar pede confirmação; depois do toque mostra "Destrancando…" até o HA confirmar
// (ou 15 s sem resposta), como o popup da Porta Entrada. Nunca supõe que destrancou.
function CtrlFechadura({ e, enviar }) {
  const st = e.state, ind = !e.disponivel, trancado = st === "locked";
  const [cmd, setCmd] = useState(null); // { alvo: "locked" | "unlocked", st0 }
  useEffect(() => { if (cmd && st !== cmd.st0 && !["locking", "unlocking"].includes(st)) setCmd(null); }, [st, cmd]);
  useEffect(() => { if (!cmd) return; const t = setTimeout(() => setCmd(null), 15000); return () => clearTimeout(t); }, [cmd]);
  const movendo = !!cmd || st === "locking" || st === "unlocking";
  const texto = ind ? "Indisponível" : cmd ? (cmd.alvo === "unlocked" ? "Destrancando…" : "Trancando…")
    : st === "unlocking" ? "Destrancando…" : st === "locking" ? "Trancando…"
      : trancado ? "Trancado" : st === "unlocked" ? "Destrancado" : st === "jammed" ? "Travou — tente de novo" : haEstado(st).texto;
  const acionar = async () => {
    const destrancar = trancado;
    if (destrancar && !(await Dialog.confirm({ titulo: "Destrancar", mensagem: `Destrancar ${e.nome}?`, okLabel: "Destrancar", perigo: true }))) return;
    enviar("lock", destrancar ? "unlock" : "lock", e.id);
    setCmd({ alvo: destrancar ? "unlocked" : "locked", st0: st });
  };
  return (
    <div className="flex items-center gap-3">
      <div className={movendo ? "flex-1 text-sm ah-pisca" : "flex-1 text-sm"} style={{ color: ind ? C.cinzaClaro : (trancado ? C.pasto : C.ambar), fontWeight: 700 }}>{texto}</div>
      <BotaoAcao icon={trancado ? LockOpen : Lock} label={trancado ? "Destrancar" : "Trancar"} cor={trancado ? C.ambar : C.pasto} disabled={ind || movendo} onClick={acionar} />
    </div>
  );
}
function CtrlSensor({ e }) {
  const st = haEstado(e.state, e.attributes);
  return <div className="text-right"><span style={{ color: e.disponivel ? st.cor : C.cinzaClaro, fontWeight: 700, fontSize: 15 }}>{e.disponivel ? st.texto : "Indisponível"}</span></div>;
}
function EquipControle({ e, enviar, cardClicavel, verCortina }) {
  if (e.tipo === "persiana") return <CtrlPersiana e={e} enviar={enviar} verCortina={verCortina} />;
  if (e.tipo === "lareira") return <CtrlLareira e={e} enviar={enviar} />;
  if (e.tipo === "ar") return <CtrlAr e={e} enviar={enviar} />;
  if (e.tipo === "tv" && e.controleTv) return estadoMidia(e).ligado ? <BotaoAcao icon={IconeControleRemoto} label="Controle remoto" cor={LAGO} onClick={e.abrirControle} /> : null;
  if (e.tipo === "tv") return <CtrlTv e={e} enviar={enviar} />;
  if (e.tipo === "irrigacao") return <CtrlIrrigacao e={e} enviar={enviar} />;
  if (e.tipo === "fechadura") return <CtrlFechadura e={e} enviar={enviar} />;
  if (e.tipo === "sensor") return <CtrlSensor e={e} />;
  if (e.tipo === "alexa") return <CtrlAlexa e={e} enviar={enviar} />;
  if (e.tipo === "botao") return <BotaoAcao icon={acaoBotao(e).Icon} label="Apertar" cor={C.lago} disabled={!e.disponivel} onClick={() => enviar("input_button", "press", e.id)} />;
  return <CtrlInterruptor e={e} enviar={enviar} cardClicavel={cardClicavel} />;
}
// Controle compacto do ar (quando o card está encolhido): liga/desliga + temperatura.
function CtrlArCompacto({ e, enviar }) {
  const ind = !e.disponivel; const a = e.attributes || {};
  const ligado = !!e.state && e.state !== "off" && !ind;
  const alvo = a.temperature;
  const min = a.min_temp != null ? a.min_temp : 16, max = a.max_temp != null ? a.max_temp : 30;
  const passo = a.target_temp_step || 1;
  const setTemp = (ev, delta) => { ev.stopPropagation(); if (alvo == null) return; let v = Math.round((alvo + delta * passo) * 10) / 10; v = Math.min(max, Math.max(min, v)); enviar("climate", "set_temperature", e.id, { temperature: v }); };
  const mini = { width: 26, height: 26, borderRadius: 8, border: `1px solid ${C.linha}`, background: C.card, color: C.terra, fontWeight: 700, fontSize: 15, lineHeight: "1", flexShrink: 0 };
  return (
    <div className="flex items-center" style={{ gap: 6 }}>
      {ligado && alvo != null ? (
        <div className="flex items-center" style={{ gap: 2 }}>
          <button onClick={(ev) => setTemp(ev, -1)} aria-label="Diminuir temperatura" style={mini}>−</button>
          <span style={{ fontWeight: 800, fontSize: 14, minWidth: 28, textAlign: "center", color: C.terra, fontVariantNumeric: "tabular-nums" }}>{Math.round(alvo)}°</span>
          <button onClick={(ev) => setTemp(ev, 1)} aria-label="Aumentar temperatura" style={mini}>+</button>
        </div>
      ) : (
        <div className="flex-1 text-sm" style={{ color: ind ? C.cinzaClaro : C.cinza, fontWeight: 600 }}>{ind ? "Indisponível" : "Desligado"}</div>
      )}
      <span style={{ marginLeft: "auto" }}><PillToggle pequeno on={ligado} cor={visualEquip(e).cor} disabled={ind} onClick={(ev) => { ev.stopPropagation(); if (ligado) desligarAr(e, enviar); else ligarAr(e, enviar); }} /></span>
    </div>
  );
}
// Controle compacto de persiana/flap (encolhido): dois botões ↑ abrir / ↓ fechar.
function CtrlPersianaCompacto({ e, enviar }) {
  const ind = !e.disponivel; const inv = ehInvertido(e);
  const st = estadoPersiana(e);
  const abrir = (ev) => { ev.stopPropagation(); enviar("cover", inv ? "close_cover" : "open_cover", e.id); };
  const fechar = (ev) => { ev.stopPropagation(); enviar("cover", inv ? "open_cover" : "close_cover", e.id); };
  const bt = { width: 34, height: 30, borderRadius: 9, border: "none", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, cursor: ind ? "default" : "pointer", opacity: ind ? 0.5 : 1 };
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 text-xs truncate" style={{ color: ind ? C.cinzaClaro : st.cor, fontWeight: 600 }}>{ind ? "Indisponível" : st.texto}</div>
      <button onClick={abrir} disabled={ind} title={rotulo(e, "abrir", "Abrir")} style={{ ...bt, background: C.pasto }}>{inv ? <ArrowDownToLine size={16} /> : <ArrowUpFromLine size={16} />}</button>
      <button onClick={fechar} disabled={ind} title={rotulo(e, "fechar", "Fechar")} style={{ ...bt, background: alfa(C.cinza, 20), color: C.terra }}>{inv ? <ArrowUpFromLine size={16} /> : <ArrowDownToLine size={16} />}</button>
    </div>
  );
}
// Cartão "Persianas": fechado mostra o resumo; aberto mostra todas (e abrir/fechar todas).
function CartaoGrupoPersianas({ e, enviar, aberto, onAlternar, editando }) {
  const [exp, setExp] = useState(() => new Set());
  const alternarMembro = (id) => setExp((s0) => { const n = new Set(s0); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const v = visualPorTipo(e);
  const abertas = e.membros.filter((m) => visualPorTipo(m).ativo).length;
  const vezRef = useRef(0); // um toque novo interrompe o "uma por vez" que ainda está mandando
  // acao: "abrir" | "parar" | "fechar". Com a Persiana 0, um comando só move todas juntas; depois o
  // mesmo comando vai também para cada uma (1, 2, 3…): elas não avisam o HA quando a 0 as move, e aí
  // os outros celulares viam o estado antigo. Assim o HA fica certo para todos. Sem a 0, uma por vez.
  const acionar = async (acao) => {
    const svc = (m) => (acao === "parar" ? "stop_cover" : (acao === "abrir") !== ehInvertido(m) ? "open_cover" : "close_cover");
    if (e.mestre) {
      enviar("cover", svc(e.mestre), e.mestre.id);
      if (acao !== "parar") e.preverEstados?.(e.membros.map((m) => [m.id, svc(m) === "open_cover" ? "opening" : "closing", svc(m) === "open_cover" ? "open" : "closed"]));
      await new Promise((r) => setTimeout(r, 300));
    }
    const vez = ++vezRef.current;
    const lista = e.membros.filter((m) => m.disponivel);
    const pausa = acao === "parar" ? 150 : 400; // parar precisa chegar rápido em todas
    for (let i = 0; i < lista.length; i++) {
      if (vez !== vezRef.current) return; // tocou em outro botão: este para de mandar
      enviar("cover", svc(lista[i]), lista[i].id);
      if (i < lista.length - 1) await new Promise((r) => setTimeout(r, pausa));
    }
  };
  return (
    <div style={{ background: v.ativo ? `color-mix(in srgb, ${v.cor} 10%, ${C.card})` : C.bg, border: `1px solid ${v.ativo ? alfa(v.cor, 38) : "transparent"}`,
      borderRadius: 16, padding: 12, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 10, transition: "background .25s, border-color .25s" }}>
      <div className="flex items-center" onClick={editando ? undefined : onAlternar} role="button" style={{ gap: 8, cursor: editando ? "default" : "pointer" }}>
        <IconeEquip v={v} disponivel={e.disponivel} />
        <div className="flex-1 min-w-0" style={{ fontSize: 14, fontWeight: 650, color: C.terra }}>{e.nome} <span style={{ color: C.cinzaClaro, fontWeight: 600 }}>({e.membros.length})</span></div>
        <span style={{ flexShrink: 0, fontSize: 13, fontWeight: 700, color: abertas ? C.ambarTexto : C.cinza }}>{abertas ? `${abertas} ${abertas === 1 ? "aberta" : "abertas"}` : "Todas fechadas"}</span>
        <ChevronDown size={16} style={{ color: C.cinzaClaro, flexShrink: 0, transform: aberto ? "none" : "rotate(-90deg)", transition: "transform .22s cubic-bezier(.25,1,.5,1)" }} />
      </div>
      {/* Botões sempre à vista (cartão aberto ou fechado). */}
      <div className="flex gap-2" onPointerDown={(ev) => ev.stopPropagation()}>
        <BotaoAcao icon={ArrowUpFromLine} label={e.mestre ? "Abrir" : "Abrir todas"} cor={C.pasto} disabled={!e.disponivel} onClick={() => acionar("abrir")} />
        <BotaoAcao icon={X} label={e.mestre ? "Parar" : "Parar todas"} cor={C.ambar} disabled={e.mestre ? !e.mestre.disponivel : !e.disponivel} onClick={() => acionar("parar")} />
        <BotaoAcao icon={ArrowDownToLine} label={e.mestre ? "Fechar" : "Fechar todas"} cor={C.cinza} disabled={!e.disponivel} onClick={() => acionar("fechar")} />
      </div>
      {aberto && (
        <div onPointerDown={(ev) => ev.stopPropagation()}>
          <GradeEquip itens={e.membros} enviar={enviar} expandidos={exp} toggleExpand={alternarMembro} podeArrastar={false} />
        </div>
      )}
    </div>
  );
}

// Cartão de grupo de luzes: resumo + chave (alguma acesa → apaga todas; todas apagadas →
// acende todas, uma por vez). Tocar no título abre as luzes de dentro.
// Cartão de botões (ex.: Coifa): cada toque aperta o botão no HA. Não há como saber se está
// ligado (o comando vai por infravermelho), então não mostra estado.
// A coifa não informa nada (o comando vai por infravermelho): o app começa considerando tudo
// desligado e acompanha os toques — "Luz" inverte; "Velocidade +/−" sobe/desce de 0 (motor
// parado) até COIFA_VEL_MAX. ponytail: guardado só neste aparelho; toques pela Alexa ou por
// outro celular não entram — para valer para todos, precisaria de ajudantes no HA.
const COIFA_VEL_MAX = 3; // quantas velocidades a coifa tem (ajuste se for diferente)
function proximoBotao(st, ordem) {
  if (ordem === 0) return { ...st, luz: !st.luz };
  if (ordem === 1) return { ...st, vel: Math.max(0, st.vel - 1) };
  if (ordem === 2) return { ...st, vel: Math.min(COIFA_VEL_MAX, st.vel + 1) };
  return st;
}
function CartaoGrupoBotoes({ e, enviar }) {
  const chave = "botoesEstado:" + e.dbId;
  const [st, setSt] = useState(() => coifaEstado(e));
  useEffect(() => { const f = () => setSt(coifaEstado(e)); window.addEventListener("botoesEstado", f); return () => window.removeEventListener("botoesEstado", f); }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps
  const apertar = (m) => {
    enviar("input_button", "press", m.id);
    const n = proximoBotao(st, acaoBotao(m).ordem); setSt(n);
    try { localStorage.setItem(chave, JSON.stringify(n)); } catch { /* ok */ }
    window.dispatchEvent(new Event("botoesEstado"));
  };
  // Aceso: Luz quando a luz está ligada; Velocidade −/+ quando o motor está ligado.
  const aceso = (m) => { const o = acaoBotao(m).ordem; return o === 0 ? st.luz : o === 1 || o === 2 ? st.vel > 0 : false; };
  const algo = e.membros.some(aceso);
  const texto = [st.luz && "Luz acesa", st.vel > 0 && `Velocidade ${st.vel}`].filter(Boolean).join(" · ") || "Desligada";
  const v = { ...visualEquip(e), ativo: algo, cor: C.ambar, luz: true };
  return (
    <div style={{ background: algo ? `color-mix(in srgb, ${C.ambar} 10%, ${C.card})` : C.bg, border: `1px solid ${algo ? alfa(C.ambar, 38) : "transparent"}`,
      borderRadius: 16, padding: 12, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 10, transition: "background .25s, border-color .25s" }}>
      <div className="flex items-center" style={{ gap: 8 }}>
        <IconeEquip v={v} disponivel={e.disponivel} />
        <div className="flex-1 min-w-0" style={{ fontSize: 14, fontWeight: 650, color: C.terra }}>{e.nome}</div>
        <span style={{ flexShrink: 0, fontSize: 13, fontWeight: 700, color: algo ? C.ambarTexto : C.cinza }}>{texto}</span>
      </div>
      <div className="flex gap-2" onPointerDown={(ev) => ev.stopPropagation()}>
        {e.membros.map((m) => { const a = acaoBotao(m); return (
          <BotaoAcao key={m.id} icon={a.Icon} label={a.label} cor={aceso(m) ? C.ambar : C.cinza} disabled={!m.disponivel} onClick={() => apertar(m)} />
        ); })}
      </div>
    </div>
  );
}

function CartaoGrupoLuzes({ e, enviar, aberto, onAlternar, editando }) {
  const [exp, setExp] = useState(() => new Set());
  const alternarMembro = (id) => setExp((s0) => { const n = new Set(s0); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const v = visualPorTipo(e);
  const acesas = e.membros.filter(estaLigado).length;
  const soLuzes = e.membros.every((m) => m.tipo === "interruptor");
  const alternarTodas = async () => {
    const ligar = acesas === 0;
    const lista = e.membros.filter((m) => m.disponivel && estaLigado(m) !== ligar);
    for (let i = 0; i < lista.length; i++) {
      if (lista[i].tipo === "ar") (ligar ? ligarAr : desligarAr)(lista[i], enviar);
      else enviar("homeassistant", ligar ? "turn_on" : "turn_off", lista[i].id);
      if (i < lista.length - 1) await new Promise((r) => setTimeout(r, 300));
    }
  };
  return (
    // Mesmo formato dos outros cartões: título em cima; resumo e chave embaixo. Cabe pequeno.
    <div style={{ ...fundoCartao(e, v, v.ativo), borderRadius: 16, padding: 12, height: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 10, transition: "background .25s, border-color .25s" }}>
      <div className="flex items-center" onClick={editando ? undefined : onAlternar} role="button" style={{ gap: 8, cursor: editando ? "default" : "pointer" }}>
        <IconeEquip v={v} disponivel={e.disponivel} />
        <div className="flex-1 min-w-0" style={{ fontSize: 14, fontWeight: 650, color: C.terra, lineHeight: 1.25, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "break-word" }}>
          {e.nome} <span style={{ color: C.cinzaClaro, fontWeight: 600 }}>({e.membros.length})</span>
        </div>
        <ChevronDown size={16} style={{ color: C.cinzaClaro, flexShrink: 0, transform: aberto ? "none" : "rotate(-90deg)", transition: "transform .22s cubic-bezier(.25,1,.5,1)" }} />
      </div>
      <div className="flex items-center gap-3">
        <div className="flex-1 text-sm" style={{ fontWeight: 600, color: acesas ? C.terra : C.cinza }}>{soLuzes ? (acesas ? `${acesas} ${acesas === 1 ? "ligada" : "ligadas"}` : "Desligadas") : (acesas ? `${acesas} ${acesas === 1 ? "ligado" : "ligados"}` : "Desligados")}</div>
        <span onPointerDown={(ev) => ev.stopPropagation()} style={{ flexShrink: 0, display: "flex" }}>
          <PillToggle on={acesas > 0} cor={C.ambar} disabled={!e.disponivel} onClick={alternarTodas} />
        </span>
      </div>
      {aberto && (
        <div onPointerDown={(ev) => ev.stopPropagation()}>
          <GradeEquip itens={e.membros} enviar={enviar} expandidos={exp} toggleExpand={alternarMembro} podeArrastar={false} />
        </div>
      )}
    </div>
  );
}

// Cartão de som/TV que outra pessoa ligou: a chave pergunta se quer dividir. Quem dividiu e
// desliga só sai (o aparelho continua para quem ligou). Quem ligou: liga/desliga de verdade.
function alternarUso(e, ligar, agir) {
  if (!e.uso) { agir(); return; }
  if (e.alheio) { e.uso.dividir(); return; }
  if (!ligar && e.ehParticipante) { e.uso.sair(); return; }
  agir();
  if (ligar) e.uso.registrar(); else e.uso.encerrar();
}
function DividirSheet({ e, temSpotify, onDividir, onMeuSpotify, onFechar }) {
  const tv = !!e.controleTv;
  const quem = e.usoDe || "Outra pessoa";
  const bt = (txt, fn, cheio) => (
    <button onClick={fn} style={{ width: "100%", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 15.5, marginBottom: 8, background: cheio ? C.pasto : C.card, color: cheio ? "#fff" : C.terra, border: cheio ? "none" : `1px solid ${C.linha}` }}>{txt}</button>
  );
  return (
    <Sheet titulo={tv ? "Dividir a TV?" : "Dividir o som?"} onFechar={onFechar}>
      <div className="text-center" style={{ color: C.cinza, fontSize: 14.5, marginBottom: 14 }}>{e.usoDe ? `${quem} está usando ${tv ? "a TV" : "o som"} de ${e.nome}.` : `${tv ? "A TV" : "O som"} de ${e.nome} foi ligad${tv ? "a" : "o"} fora do app (controle remoto ou voz).`}</div>
      {bt(tv ? "Sim, dividir a TV" : "Só dividir o som", onDividir, true)}
      {!tv && temSpotify && bt("Mudar para o meu Spotify", onMeuSpotify)}
      <button onClick={onFechar} style={{ width: "100%", color: C.cinza, padding: 12, fontWeight: 600 }}>Cancelar</button>
    </Sheet>
  );
}
// Cor do cartão por tipo: desligado = bem clarinho (só se destaca do fundo do cômodo); ligado = vivo.
// Tipos com cor própria (ex.: ar = azul) ganham um toque da cor também desligados.
const AZUL_AR = "#3b7dd8";
const COR_TIPO = { ar: AZUL_AR };
function fundoCartao(e, v, ativo) {
  const cor = COR_TIPO[e.tipo];
  if (ativo) return { background: `color-mix(in srgb, ${v.cor} ${cor ? 22 : 10}%, ${C.card})`, border: `1px solid ${alfa(v.cor, cor ? 60 : 38)}` };
  return { background: cor ? `color-mix(in srgb, ${cor} 13%, var(--c-cartaoOff, ${C.card}))` : `var(--c-cartaoOff, ${C.card})`, border: `1px solid ${cor ? alfa(cor, 18) : "transparent"}` };
}
function EquipCard({ e, enviar, expandido, onExpandir, editando }) {
  const [tomAberto, setTomAberto] = useState(false); // ajustes de som (zonas do AAT)
  const [verCortina, setVerCortina] = useState(false); // cortina com posição: desenho para arrastar
  if (e.tipo === "grupoBotoes") return <CartaoGrupoBotoes e={e} enviar={enviar} />;
  if (e.tipo === "grupoLuzes") return <CartaoGrupoLuzes e={e} enviar={enviar} aberto={expandido} onAlternar={onExpandir} editando={editando} />;
  if (e.tipo === "grupoPersianas") return <CartaoGrupoPersianas e={e} enviar={enviar} aberto={expandido} onAlternar={onExpandir} editando={editando} />;
  const v = visualEquip(e);
  const ativo = v.ativo && e.disponivel;
  const compactavel = CTRL_COMPACTAVEL.includes(e.tipo);
  const grande = e.tamanho === "g"; // ocupa 2 colunas e mostra o controle completo
  const compacto = compactavel && !expandido && !grande;
  // Luz/tomada: tocar no quadro liga/desliga. Ar/persiana encolhidos: tocar amplia.
  const cardClick = editando ? undefined
    : e.tipo === "interruptor" && e.disponivel ? () => enviar("homeassistant", "toggle", e.id)
      : compacto ? onExpandir : undefined;
  return (
    // Ligado = o quadro "acende" na cor do aparelho; desligado = fundo rebaixado e ícone apagado.
    <div onClick={cardClick} role={cardClick ? "button" : undefined}
      style={{ ...fundoCartao(e, v, ativo),
        borderRadius: 16, height: "100%", padding: 12, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 10,
        cursor: cardClick ? "pointer" : "default", transition: "background .25s, border-color .25s" }}>
      <div className="flex items-center" onClick={!editando && compactavel && expandido ? (ev) => { ev.stopPropagation(); onExpandir(); } : undefined} style={{ gap: 8, cursor: compactavel && !editando ? "pointer" : "default" }}>
        {ehZonaAAT(e.id) && e.tons && !editando && !e.alheio
          ? <button onClick={(ev) => { ev.stopPropagation(); setTomAberto((x) => !x); }} onPointerDown={(ev) => ev.stopPropagation()} aria-label={tomAberto ? "Fechar ajustes de som" : "Ajustes de som (agudo, grave e balanço)"} aria-expanded={tomAberto}
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex", flexShrink: 0, borderRadius: 12, outline: tomAberto ? `2px solid ${LAGO}` : "none", outlineOffset: 2 }}><IconeEquip v={v} disponivel={e.disponivel} /></button>
          : <IconeEquip v={v} disponivel={e.disponivel} />}
        <div className="flex-1 min-w-0" style={{ fontSize: 14, fontWeight: 650, color: C.terra, lineHeight: 1.25, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "break-word" }}>{e.nome}</div>
        {e.tipo === "alexa" && (() => {
          const tocando = e.state === "playing", ligada = ["playing", "paused"].includes(e.state);
          // Sem o Spotify da pessoa no HA: a chave abre o Spotify do celular dela para escolher a Alexa.
          const txt = e.alheio ? (e.usoDe ? `Com ${e.usoDe}` : "Ligado fora do app") : !e.spotify ? "Pelo seu Spotify" : !e.connect ? "Alexa não encontrada" : tocando ? "Tocando" : e.soArmado ? "Escolha onde tocar" : ligada ? "Pausado" : "Desligado";
          return (<>
            <span style={{ flexShrink: 0, fontSize: 13, fontWeight: 700, color: ligada ? LAGO : C.cinza }}>{txt}</span>
            {!e.spotify && <span onClick={(ev) => ev.stopPropagation()} onPointerDown={(ev) => ev.stopPropagation()} style={{ flexShrink: 0, display: "flex" }}>
              <PillToggle on={false} cor={LAGO} onClick={abrirSpotify} />
            </span>}
            {e.spotify && e.connect && <span onClick={(ev) => ev.stopPropagation()} onPointerDown={(ev) => ev.stopPropagation()} style={{ flexShrink: 0, display: "flex" }}>
              <PillToggle on={ligada && !e.alheio} cor={LAGO} onClick={() => alternarUso(e, !ligada, () => ligarAlexa(e, !ligada, enviar))} />
            </span>}
          </>);
        })()}
        {e.tipo === "tv" && (() => {
          const m = estadoMidia(e);
          return (<>
            <span style={{ flexShrink: 0, fontSize: 13, fontWeight: 700, color: m.ind ? C.cinzaClaro : m.ligado ? LAGO : C.cinza }}>{e.alheio ? (e.usoDe ? `Com ${e.usoDe}` : "Ligado fora do app") : m.texto}</span>
            {m.r.liga && <span onClick={(ev) => ev.stopPropagation()} onPointerDown={(ev) => ev.stopPropagation()} style={{ flexShrink: 0, display: "flex" }}>
              <PillToggle on={m.ligado && !e.alheio} cor={LAGO} disabled={m.ind} onClick={() => alternarUso(e, !m.ligado, () => { acionarZonas(e, !m.ligado, enviar); if (!m.ligado) e.abrirControle?.(); })} />
            </span>}
          </>);
        })()}
        {e.tipo === "persiana" && !compacto && (() => { const st = estadoPersiana(e); return <span style={{ flexShrink: 0, fontSize: 13, fontWeight: 700, color: st.cor }}>{st.texto}</span>; })()}
        {/* Cortina com posição: a setinha abre o desenho para arrastar. */}
        {ehCortinaPosicao(e) && !compacto && e.disponivel && !editando && (
          <button onClick={(ev) => { ev.stopPropagation(); setVerCortina((x) => !x); }} onPointerDown={(ev) => ev.stopPropagation()} aria-label={verCortina ? "Fechar o desenho da cortina" : "Abrir o desenho da cortina"} aria-expanded={verCortina}
            style={{ flexShrink: 0, width: 28, height: 28, margin: "-4px -6px 0 0", display: "flex", alignItems: "center", justifyContent: "center", border: "none", borderRadius: 9, background: "transparent", color: C.cinza, cursor: "pointer" }}>
            <ChevronDown size={18} style={{ transform: verCortina ? "rotate(180deg)" : "none", transition: "transform .22s cubic-bezier(.25,1,.5,1)" }} />
          </button>
        )}
        {luzAjustavel(e) && !editando && (
          <button onClick={(ev) => { ev.stopPropagation(); onExpandir(); }} onPointerDown={(ev) => ev.stopPropagation()} aria-label={expandido ? "Fechar ajustes da luz" : "Ajustar brilho e cor"} aria-expanded={expandido}
            style={{ flexShrink: 0, width: 30, height: 30, margin: "-6px -6px 0 0", alignSelf: "flex-start", display: "flex", alignItems: "center", justifyContent: "center", border: "none", borderRadius: 10, background: "transparent", color: C.cinza, cursor: "pointer" }}>
            <ChevronDown size={18} style={{ transform: expandido ? "rotate(180deg)" : "none", transition: "transform .22s cubic-bezier(.25,1,.5,1)" }} />
          </button>
        )}
        {compactavel && !grande && !editando && <ChevronDown size={16} style={{ color: C.cinzaClaro, flexShrink: 0, transform: expandido ? "none" : "rotate(-90deg)", transition: "transform .22s cubic-bezier(.25,1,.5,1)" }} />}
      </div>
      {/* Ajustes de som logo abaixo do título (abre/fecha pelo ícone). */}
      {tomAberto && ehZonaAAT(e.id) && <PainelTomAAT e={e} enviar={enviar} />}
      {compacto
        ? (e.tipo === "ar" ? <CtrlArCompacto e={e} enviar={enviar} /> : <CtrlPersianaCompacto e={e} enviar={enviar} />)
        : e.alheio ? null : <EquipControle e={e} enviar={enviar} cardClicavel={e.tipo === "interruptor" && !!cardClick} verCortina={verCortina} />}
      {luzAjustavel(e) && expandido && <CtrlLuzAjuste e={e} enviar={enviar} />}
    </div>
  );
}

/* ---- Modo GERENCIAR (só gestor) ---- */
// Busca de aparelho novo: só os equipamentos da lista do painel LAB (src/catalogoLab.json),
// agrupados pelo cômodo sugerido — o grupo do cômodo que está sendo montado vem primeiro.
// Cada item já traz o nome e o tipo de controle da lista.
function SeletorAparelho({ ents, areas, usados, comodo, ambId, onEscolher, onTrazer, onFechar }) {
  const [busca, setBusca] = useState("");
  const [todos, setTodos] = useState(false); // também os aparelhos do HA que não estão na lista
  const q = norm(busca);
  const aqui = norm(comodo || "");
  const naLista = new Set(CATALOGO_LAB.map((x) => x.id));
  const outros = todos ? Object.entries(ents)
    .filter(([id]) => HA_ESCOLHIVEIS.includes(id.split(".")[0]) && !naLista.has(id))
    .map(([id, v]) => ({ id, nome: v.attributes?.friendly_name || id, tipo: tipoSugerido(id), grupo: "Fora da lista", ambiente: `Outros do Home Assistant${areas?.[id] ? " · " + areas[id] : ""}` })) : [];
  const itens = [...CATALOGO_LAB, ...outros]
    .filter((x) => !usados.has(x.id))
    // Busca por palavras, em qualquer ordem ("persiana churrasqueira" acha "Persiana · Churrasqueira"),
    // e também pelo identificador do HA como está escrito ("int_subsolo" acha switch.int_subsolo_l1).
    .filter((x) => { if (!q) return true; const alvo = norm(`${x.nome} ${x.id} ${x.id.replace(/[._]/g, " ")} ${x.ambiente} ${x.grupo}`); return q.split(/\s+/).filter(Boolean).every((w) => alvo.includes(w)); });
  const grupos = {};
  itens.forEach((x) => { (grupos[x.ambiente || ""] ||= []).push(x); });
  const fora = (n) => n.startsWith("Outros do Home Assistant");
  const nomes = Object.keys(grupos).sort((a, b) =>
    (norm(b) === aqui) - (norm(a) === aqui) || fora(a) - fora(b) || (a === "") - (b === "") || a.localeCompare(b, "pt-BR"));
  const restam = CATALOGO_LAB.filter((x) => !usados.has(x.id)).length;
  // Já cadastrados em OUTRO cômodo (só com algo digitado): dá para trazer para este.
  const jaCadastrados = q && usados instanceof Map ? [...usados.entries()]
    .filter(([id, u]) => u.ambId !== ambId && q.split(/\s+/).filter(Boolean).every((w) => norm(`${u.nome} ${id} ${id.replace(/[._]/g, " ")} ${u.ambNome}`).includes(w)))
    .slice(0, 20) : [];
  return (
    <div style={{ border: `1px dashed ${LAGO}66`, borderRadius: 12, background: C.lagoClaro, padding: 10, marginTop: 8 }}>
      <div className="flex items-center gap-2 mb-2">
        <Search size={16} style={{ color: C.cinza }} />
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar por nome ou cômodo…" style={{ ...inpControle, background: C.card }} autoFocus />
        <button onClick={onFechar} aria-label="Fechar" style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 10, padding: 8 }}><X size={16} /></button>
      </div>
      <div className="flex items-center gap-2 mb-2" style={{ background: todos ? C.card : "transparent", border: `1px solid ${todos ? alfa(LAGO, 40) : C.linha}`, borderRadius: 10, padding: "7px 10px", fontSize: 12.5, fontWeight: 700, color: LAGO_ESC }}>
        <Search size={13} /> <span className="flex-1">{todos ? "Mostrando também os outros aparelhos do Home Assistant" : "Mostrar outros aparelhos do Home Assistant"}</span>
        <Toggle on={todos} onToggle={() => setTodos((v) => !v)} />
      </div>
      {todos && Object.keys(ents).length === 0 && <div style={{ color: C.cinza, fontSize: 12.5 }} className="pb-2 text-center">Os outros aparelhos só aparecem com o Controle conectado ao Home Assistant.</div>}
      {restam === 0 && <div style={{ color: C.cinza, fontSize: 13 }} className="py-2 text-center">Todos os aparelhos da lista já foram adicionados.</div>}
      {restam > 0 && itens.length === 0 && jaCadastrados.length === 0 && <div style={{ color: C.cinza, fontSize: 13 }} className="py-2 text-center">Nada encontrado com “{busca}”.</div>}
      {jaCadastrados.length > 0 && (
        <div className="mb-2">
          <div style={{ padding: "4px 2px", fontSize: 12.5, fontWeight: 800, color: LAGO_ESC }}>Já cadastrados em outro cômodo</div>
          {jaCadastrados.map(([id, u]) => (
            <button key={id} onClick={() => onTrazer?.(u.rowId)} style={{ width: "100%", textAlign: "left", background: C.card, border: `1px solid ${C.linha}`, borderRadius: 10, padding: "8px 11px", marginBottom: 6, cursor: "pointer" }}>
              <div className="flex items-center gap-2">
                <ArrowLeftRight size={15} style={{ color: C.ambar, flexShrink: 0 }} />
                <div className="min-w-0" style={{ flex: 1 }}>
                  <div className="truncate" style={{ fontWeight: 600, fontSize: 14, color: C.terra }}>{u.nome}</div>
                  <div className="truncate" style={{ fontSize: 11, color: C.cinzaClaro }}>Está em {u.ambNome} · toque para trazer para cá · {id}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
      <div style={{ maxHeight: 380, overflowY: "auto" }}>
        {nomes.map((nomeG) => (
          <div key={nomeG || "_"} className="mb-2">
            <div className="flex items-center gap-2" style={{ position: "sticky", top: 0, zIndex: 1, background: C.lagoClaro, padding: "4px 2px", fontSize: 12.5, fontWeight: 800, color: LAGO_ESC }}>
              <MapPin size={12} /><span className="flex-1 truncate">{nomeG || "Sem cômodo definido"}</span>
              <span style={{ fontWeight: 700, color: C.cinza }}>{grupos[nomeG].length}</span>
            </div>
            {grupos[nomeG].map((x) => {
              const live = ents[x.id];
              const ind = live && ["unavailable", "unknown"].includes(live.state);
              return (
                <button key={x.id} onClick={() => onEscolher(x)} style={{ width: "100%", textAlign: "left", background: C.card, border: `1px solid ${C.linha}`, borderRadius: 10, padding: "8px 11px", marginBottom: 6, cursor: "pointer" }}>
                  <div className="flex items-center gap-2">
                    <Plus size={15} style={{ color: C.pasto, flexShrink: 0 }} />
                    <div className="min-w-0" style={{ flex: 1 }}>
                      <div className="flex items-center gap-2">
                        <span className="truncate" style={{ fontWeight: 600, fontSize: 14, color: C.terra, flex: 1 }}>{x.nome}</span>
                        <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 700, color: C.cinza, border: `1px solid ${C.linha}`, borderRadius: 999, padding: "1px 8px" }}>{x.grupo}</span>
                      </div>
                      <div className="truncate" style={{ fontSize: 11, color: C.cinzaClaro }}>{CTRL_TIPO_NOME[x.tipo] || x.tipo}{ind ? " · sem estado no HA" : ""} · {x.id}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
// Gerenciar: tocar no ícone de uma tecla liga/desliga, para achar qual luz é antes de dar o nome.
const ALTERNAVEL = ["switch", "light", "input_boolean", "fan"];
function AmbienteGerenciar({ amb, pavimentos, itens, ents, areas, usados, onRenomearAmb, onExcluirAmb, onMoverAmb, onVisitanteAmb, onAddEquip, onTipoEquip, onNomeEquip, onDelEquip, onRotulo, onMoverEquip, onAlternar }) {
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(amb.nome);
  const [abrindoSel, setAbrindoSel] = useState(false);
  const [aberto, setAberto] = useState(false);
  return (
    <div style={{ background: C.bg, border: `1px solid ${C.linha}`, borderRadius: 12, padding: 11, marginBottom: 10 }}>
      <div className="flex items-center gap-2">
        {editando ? (
          <>
            <input value={nome} onChange={(e) => setNome(e.target.value)} style={inpControle} autoFocus />
            <button onClick={() => { if (nome.trim()) onRenomearAmb(amb.id, nome.trim()); setEditando(false); }} style={{ background: C.pasto, color: "#fff", borderRadius: 10, padding: 9 }}><Check size={16} /></button>
          </>
        ) : (
          <>
            <button onClick={() => setAberto((v) => !v)} className="flex items-center gap-2 flex-1 min-w-0" style={{ background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left" }}>
              <span style={{ color: C.cinza, fontSize: 13, flexShrink: 0 }}>{aberto ? "▾" : "▸"}</span>
              <span className="font-bold truncate" style={{ fontSize: 15, color: C.terra }}>{amb.nome}</span>
              <span style={{ fontSize: 11, color: C.cinza, border: `1px solid ${C.linha}`, borderRadius: 999, padding: "1px 8px", flexShrink: 0 }}>{itens.length}</span>
            </button>
            {pavimentos.length > 0 && (
              <select value={amb.pavimento_id || ""} onChange={(e) => onMoverAmb(amb.id, e.target.value || null)} title="Mudar de pavimento" style={{ border: `1px solid ${C.linha}`, borderRadius: 9, padding: "6px 8px", fontSize: 12, background: C.card, color: C.cinza }}>
                {pavimentos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
            )}
            <button onClick={() => { setNome(amb.nome); setEditando(true); }} title="Renomear" style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 9, padding: 8 }}><Pencil size={14} style={{ color: C.cinza }} /></button>
            <button onClick={() => { if (window.confirm(`Excluir o cômodo "${amb.nome}"?`)) onExcluirAmb(amb.id); }} title="Excluir cômodo" style={{ background: C.vermelhoClaro, border: `1px solid ${alfa(C.vermelho, 27)}`, borderRadius: 9, padding: 8 }}><Trash2 size={14} style={{ color: C.vermelho }} /></button>
          </>
        )}
      </div>
      {!editando && (
        <div className="flex items-center gap-2 mt-2" style={{ fontSize: 12.5, color: C.cinza }}>
          <Clock size={13} style={{ flexShrink: 0 }} /><span className="flex-1">Visitantes podem usar</span>
          <Toggle on={amb.visitante !== false} onToggle={() => onVisitanteAmb(amb.id, amb.visitante === false)} />
        </div>
      )}

      {aberto && (<div className="mt-3">
        {itens.length === 0 && <div style={{ color: C.cinzaClaro, fontSize: 12.5 }} className="mb-2">Nenhum aparelho ainda neste cômodo.</div>}
        {itens.map((q) => {
          const live = ents[q.entity_id];
          const original = live?.attributes?.friendly_name || q.entity_id; // nome de referência (vem do HA)
          return (
            <div key={q.id} style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 10, padding: 10, marginBottom: 7 }}>
              <div className="flex items-start gap-2 mb-2">
                {ALTERNAVEL.includes(q.entity_id.split(".")[0]) && onAlternar ? (() => {
                  const on = live?.state === "on", ind = !live || ["unavailable", "unknown"].includes(live.state);
                  return (
                    <button onClick={() => onAlternar(q.entity_id)} disabled={ind} title={ind ? "Sem estado no Home Assistant" : on ? "Ligado: toque para desligar" : "Desligado: toque para ligar"} aria-label={`${on ? "Desligar" : "Ligar"} ${q.nome || original}`}
                      style={{ flexShrink: 0, width: 40, height: 40, borderRadius: 10, fontSize: 18, display: "flex", alignItems: "center", justifyContent: "center", background: on ? alfa(C.ambar, 22) : C.bg, border: `2px solid ${on ? C.ambar : C.linha}`, opacity: ind ? 0.45 : 1 }}>
                      {CTRL_EMOJI[q.tipo] || "●"}
                    </button>
                  );
                })() : <span style={{ fontSize: 16, lineHeight: "18px" }}>{CTRL_EMOJI[q.tipo] || "●"}</span>}
                <div className="flex-1 min-w-0">
                  <div className="truncate" style={{ fontWeight: 600, fontSize: 13.5, color: C.terra }}>{q.nome || original}</div>
                  <div className="truncate" style={{ fontSize: 10.5, color: C.cinzaClaro }}>{q.entity_id}{ALTERNAVEL.includes(q.entity_id.split(".")[0]) && live && !["unavailable", "unknown"].includes(live.state) ? (live.state === "on" ? " · ligado" : " · desligado") : ""}</div>
                </div>
                <button onClick={() => onDelEquip(q.id)} title="Remover do cômodo" style={{ background: C.vermelhoClaro, borderRadius: 9, padding: 7, flexShrink: 0 }}><Trash2 size={14} style={{ color: C.vermelho }} /></button>
              </div>
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 11, color: C.cinzaClaro, marginBottom: 3 }}>Nome que aparece no controle</div>
                <input defaultValue={q.nome || ""} onBlur={(e) => { const v = e.target.value.trim(); if (v !== (q.nome || "")) onNomeEquip(q.id, v); }} placeholder={original} style={{ ...inpControle, width: "100%" }} />
              </div>
              <div>
                <div style={{ fontSize: 11, color: C.cinzaClaro, marginBottom: 3 }}>Como controla</div>
                <select value={q.tipo} onChange={(e) => onTipoEquip(q.id, e.target.value)} style={{ ...inpControle, width: "100%" }}>
                  {CTRL_TIPOS.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                </select>
              </div>
              {ROTULOS_POR_TIPO[q.tipo] && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 11, color: C.cinzaClaro, marginBottom: 4 }}>Nomes dos botões (aparecem no controle)</div>
                  <div className="flex gap-2">
                    {ROTULOS_POR_TIPO[q.tipo].map(([chave, padrao]) => (
                      <div key={chave} style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 10, color: C.cinzaClaro, marginBottom: 2 }}>{padrao}</div>
                        <input defaultValue={(q.rotulos && q.rotulos[chave]) || ""} onBlur={(ev) => { const v = ev.target.value.trim(); if (v !== ((q.rotulos && q.rotulos[chave]) || "")) onRotulo(q.id, chave, v); }} placeholder={padrao} style={{ ...inpControle, width: "100%", boxSizing: "border-box" }} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {abrindoSel
          ? <SeletorAparelho ents={ents} areas={areas} usados={usados} comodo={amb.nome} ambId={amb.id} onEscolher={(x) => { onAddEquip(amb.id, x.id, { nome: x.nome, tipo: x.tipo }); }} onTrazer={(rowId) => onMoverEquip?.(rowId, amb.id)} onFechar={() => setAbrindoSel(false)} />
          : <button onClick={() => setAbrindoSel(true)} style={{ marginTop: 2, background: C.pastoClaro, color: C.pastoEsc, border: `1px solid ${alfa(C.pasto, 20)}`, borderRadius: 10, padding: "8px 12px", fontWeight: 700, fontSize: 12.5, display: "inline-flex", alignItems: "center", gap: 6 }}><Plus size={15} /> Adicionar aparelho</button>}
      </div>)}
    </div>
  );
}
function PavimentoGerenciar({ pav, pavimentos, ambientes, equipamentos, ents, areas, usados, cbs }) {
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(pav.nome);
  const [novoAmb, setNovoAmb] = useState("");
  const [aberto, setAberto] = useState(false);
  const meus = ambientes.filter((a) => a.pavimento_id === pav.id).sort((a, b) => a.ordem - b.ordem);
  const nDisp = equipamentos.filter((q) => meus.some((a) => a.id === q.ambiente_id)).length;
  return (
    <div style={{ border: `1px solid ${C.linha}`, borderRadius: 16, background: C.card, padding: 12, marginBottom: 14 }}>
      <div className="flex items-center gap-2">
        {editando ? (
          <>
            <input value={nome} onChange={(e) => setNome(e.target.value)} style={inpControle} autoFocus />
            <button onClick={() => { if (nome.trim()) cbs.onRenomearPav(pav.id, nome.trim()); setEditando(false); }} style={{ background: C.pasto, color: "#fff", borderRadius: 10, padding: 9 }}><Check size={16} /></button>
          </>
        ) : (
          <>
            <button onClick={() => setAberto((v) => !v)} className="flex items-center gap-2 flex-1 min-w-0" style={{ background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left" }}>
              <span style={{ color: C.cinza, fontSize: 15, flexShrink: 0 }}>{aberto ? "▾" : "▸"}</span>
              <span className="font-bold truncate" style={{ fontSize: 17, color: C.terra }}>🏢 {pav.nome}</span>
              <span style={{ fontSize: 11.5, color: C.cinza, border: `1px solid ${C.linha}`, borderRadius: 999, padding: "1px 9px", flexShrink: 0 }}>{nDisp}</span>
            </button>
            <button onClick={() => { setNome(pav.nome); setEditando(true); }} title="Renomear pavimento" style={{ background: C.bg, border: `1px solid ${C.linha}`, borderRadius: 9, padding: 8 }}><Pencil size={15} style={{ color: C.cinza }} /></button>
            <button onClick={() => { if (window.confirm(`Excluir o pavimento "${pav.nome}"? Os cômodos dele ficam "sem pavimento".`)) cbs.onExcluirPav(pav.id); }} title="Excluir pavimento" style={{ background: C.vermelhoClaro, border: `1px solid ${alfa(C.vermelho, 27)}`, borderRadius: 9, padding: 8 }}><Trash2 size={15} style={{ color: C.vermelho }} /></button>
          </>
        )}
      </div>
      {aberto && (<div className="mt-3">
        {meus.length === 0 && <div style={{ color: C.cinzaClaro, fontSize: 13 }} className="mb-2">Nenhum cômodo neste pavimento ainda.</div>}
        {meus.map((a) => (
          <AmbienteGerenciar key={a.id} amb={a} pavimentos={pavimentos} ents={ents} areas={areas} usados={usados}
            itens={equipamentos.filter((q) => q.ambiente_id === a.id).sort((x, y) => x.ordem - y.ordem)}
            onRenomearAmb={cbs.onRenomearAmb} onExcluirAmb={cbs.onExcluirAmb} onMoverAmb={cbs.onMoverAmb} onVisitanteAmb={cbs.onVisitanteAmb}
            onAddEquip={cbs.onAddEquip} onTipoEquip={cbs.onTipoEquip} onNomeEquip={cbs.onNomeEquip} onDelEquip={cbs.onDelEquip} onRotulo={cbs.onRotulo} onMoverEquip={cbs.onMoverEquip} onAlternar={cbs.onAlternar} />
        ))}
        <div className="flex gap-2 mt-1">
          <input value={novoAmb} onChange={(e) => setNovoAmb(e.target.value)} placeholder="Novo cômodo (ex.: Sala TV)" style={inpControle} />
          <button onClick={() => { if (novoAmb.trim()) { cbs.onCriarAmb(pav.id, novoAmb.trim()); setNovoAmb(""); } }} style={{ background: C.pasto, color: "#fff", borderRadius: 10, padding: "0 16px", fontWeight: 700 }}>Criar</button>
        </div>
      </div>)}
    </div>
  );
}
// Liga cada pessoa do app ao Spotify dela que está no Home Assistant (quando o nome não bate
// sozinho, ex.: "calinoandrade", "Priscila Neri"). Fica gravado no perfil (perfis.spotify_entity).
/* ---- Programações (Configuração): por horário ou por sensor ----
   Cada programação vira uma automação do Home Assistant (feita pela função controle-proxy), então
   roda mesmo com o app fechado. Aqui só se monta a descrição simples: quando + o que fazer. */
const DIAS_SEMANA = [["sun", "Dom"], ["mon", "Seg"], ["tue", "Ter"], ["wed", "Qua"], ["thu", "Qui"], ["fri", "Sex"], ["sat", "Sáb"]];
const ACOES_PROG = { interruptor: [["ligar", "Ligar"], ["desligar", "Desligar"]], ar: [["ligar", "Ligar (22° frio)"], ["desligar", "Desligar"]], persiana: [["abrir", "Abrir"], ["fechar", "Fechar"]] };
const numBR = (v) => Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
function descreverQuando(g) {
  if (!g) return "";
  if (g.tipo === "horario") return `${g.dias?.length && g.dias.length < 7 ? DIAS_SEMANA.filter(([k]) => g.dias.includes(k)).map(([, t]) => t).join(", ") : "Todos os dias"} às ${g.hora}`;
  return `Quando ${g.nome_sensor || g.entity_id} ${g.comparacao === "abaixo" ? "ficar abaixo de" : "passar de"} ${numBR(g.valor)}${g.unidade ? " " + g.unidade : ""}`;
}
const descreverAcoes = (acoes) => (acoes || []).map((a) => `${(ACOES_PROG[a.tipo] || []).find(([k]) => k === a.acao)?.[1]?.replace(/ \(.*\)/, "") || a.acao} ${a.nome || a.entity_id}`).join(" · ");
// Última vez que a programação rodou (o HA guarda): "Rodou hoje às 18:42" / "Rodou em 30/10 às 07:00".
function rodouEm(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || isNaN(d)) return "Ainda não rodou";
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
  if (d.toDateString() === new Date().toDateString()) return `Rodou hoje às ${hora}`;
  if (d.toDateString() === ontem.toDateString()) return `Rodou ontem às ${hora}`;
  return `Rodou em ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} às ${hora}`;
}
async function chamarProgramacao(body) {
  const { data, error } = await supabase.functions.invoke(PROXY_FN, { body: { acao: "programacao", ...body } });
  if (!error && !data?.error) return data;
  let msg = data?.error;
  if (!msg && error?.context) { try { msg = (await error.context.json())?.error; } catch { /* sem corpo */ } }
  throw new Error(msg || "A casa não respondeu agora. Tente de novo em instantes.");
}
function Programacoes({ equipamentos, ambientes, ents, pedirHA }) {
  const [aberto, setAberto] = useState(false), [lista, setLista] = useState(null), [erro, setErro] = useState("");
  const [form, setForm] = useState(null), [salvando, setSalvando] = useState(false);
  const [sensores, setSensores] = useState(null), [busca, setBusca] = useState("");
  const aparelhos = equipamentos.filter((q) => ACOES_PROG[q.tipo]).map((q) => ({
    id: q.entity_id, tipo: q.tipo, nome: q.nome || ents[q.entity_id]?.attributes?.friendly_name || q.entity_id,
    amb: ambientes.find((a) => a.id === q.ambiente_id)?.nome || "Outros" }));
  const ambsComAparelho = [...new Set(aparelhos.map((x) => x.amb))];
  // Listar e ligar/desligar: pela conexão do Controle (no rancho, local). Salvar e apagar o Home Assistant só aceita
  // pelo endereço dele, que o navegador não deixa chamar daqui: vão pelo intermediário.
  const listar = async () => {
    try {
      const minhas = (await pedirHA({ type: "get_states" })).filter((x) => x.entity_id.startsWith("automation.") && /^abdalla_app_[a-z0-9]{6,32}$/.test(String(x.attributes?.id || "")));
      return { lista: await Promise.all(minhas.map(async (x) => ({ id: x.attributes.id, entity_id: x.entity_id, ativo: x.state === "on", ultima: x.attributes.last_triggered || null, nome: x.attributes.friendly_name || "",
        spec: (await pedirHA({ type: "automation/config", entity_id: x.entity_id })).config?.variables?.app_spec || null }))) };
    } catch { return chamarProgramacao({ op: "listar" }); }
  };
  const carregar = () => listar().then((d) => { setLista((d.lista || []).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))); setErro(""); }).catch((e) => { setLista([]); setErro(e.message); });
  useEffect(() => { if (aberto && !lista) carregar(); }, [aberto]); // eslint-disable-line react-hooks/exhaustive-deps
  // Sensores com número (luminosidade, temperatura, umidade…), lidos direto do HA ao escolher "Sensor".
  const carregarSensores = () => { if (sensores) return; pedirHA({ type: "get_states" }).then((todos) => setSensores((todos || [])
    .filter((x) => String(x.entity_id).startsWith("sensor.") && x.state !== "" && !isNaN(Number(x.state)))
    .map((x) => ({ id: x.entity_id, nome: x.attributes?.friendly_name || x.entity_id, valor: x.state, unidade: x.attributes?.unit_of_measurement || "" }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")))).catch(() => setSensores([])); };
  const novo = () => setForm({ nome: "", gatilho: { tipo: "horario", hora: "19:00", dias: [] }, acoes: [] });
  const editar = (x) => { setForm(JSON.parse(JSON.stringify(x.spec))); if (x.spec?.gatilho?.tipo === "sensor") carregarSensores(); };
  const mudarG = (patch) => setForm((f) => ({ ...f, gatilho: { ...f.gatilho, ...patch } }));
  const mudarA = (i, patch) => setForm((f) => ({ ...f, acoes: f.acoes.map((a, j) => (j === i ? { ...a, ...patch } : a)) }));
  const salvar = async () => {
    setSalvando(true); setErro("");
    try {
      const acoes = form.acoes.filter((a) => a.entity_id).map((a) => { const ap = aparelhos.find((x) => x.id === a.entity_id); return { ...a, nome: ap?.nome, tipo: ap?.tipo, inverter: ehInvertido({ nome: ap?.nome, id: a.entity_id }) }; });
      await chamarProgramacao({ op: "salvar", spec: { ...form, acoes } });
      setForm(null); await carregar();
    } catch (e) { setErro(e.message); }
    setSalvando(false);
  };
  const apagar = async (x) => {
    if (!(await Dialog.confirm({ titulo: "Apagar programação", mensagem: `Apagar "${x.nome.replace(/^App · /, "")}"?`, okLabel: "Apagar", perigo: true }))) return;
    chamarProgramacao({ op: "apagar", id: x.id }).then(carregar).catch((e) => setErro(e.message));
  };
  const ativar = (x) => { setLista((l) => l.map((y) => (y.id === x.id ? { ...y, ativo: !x.ativo } : y))); pedirHA({ type: "call_service", domain: "automation", service: x.ativo ? "turn_off" : "turn_on", target: { entity_id: x.entity_id } })
    .catch(() => chamarProgramacao({ op: "ativar", entity_id: x.entity_id, ativo: !x.ativo })).catch((e) => { setErro(e.message); carregar(); }); };
  const campo = { border: `1px solid ${C.linha}`, borderRadius: 9, padding: "8px 10px", fontSize: 14, background: C.card, color: C.terra, width: "100%", boxSizing: "border-box" };
  const pilula = (ativo) => ({ borderRadius: 999, padding: "6px 12px", fontSize: 13, fontWeight: 700, background: ativo ? C.pasto : C.bg, color: ativo ? "#fff" : C.cinza, border: `1px solid ${ativo ? C.pasto : C.linha}` });
  const g = form?.gatilho;
  const sensorEscolhido = g?.tipo === "sensor" && (sensores || []).find((x) => x.id === g.entity_id);
  const sensoresVis = (sensores || []).filter((x) => !busca || norm(x.nome + " " + x.id).includes(norm(busca)) || x.id === g?.entity_id).slice(0, 80);
  return (
    <div className="mb-4" style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14, padding: 12 }}>
      <button onClick={() => setAberto((v) => !v)} aria-expanded={aberto} className="flex items-center gap-2" style={{ width: "100%", textAlign: "left" }}>
        <Clock size={16} style={{ color: C.pasto }} /><span className="flex-1 font-bold" style={{ fontSize: 15 }}>Programações</span>
        <ChevronDown size={18} style={{ color: C.cinza, transform: aberto ? "none" : "rotate(-90deg)", transition: "transform .22s cubic-bezier(.25,1,.5,1)" }} />
      </button>
      {aberto && erro && <div style={{ color: C.vermelho, fontSize: 13, margin: "8px 0" }}>{erro}</div>}
      {aberto && !form && (<>
        <div style={{ color: C.cinza, fontSize: 12.5, margin: "6px 0 8px" }}>Por horário (ex.: toda segunda às 19h ligar um ar) ou por sensor (ex.: luz passar de 60.000 lx fechar as persianas). Rodam no Home Assistant, mesmo com o app fechado.</div>
        {!lista ? <div style={{ color: C.cinza, fontSize: 13 }}>Carregando…</div> : lista.length === 0 ? <div style={{ color: C.cinza, fontSize: 13 }}>Nenhuma programação ainda.</div> : lista.map((x) => (
          <div key={x.id} className="flex items-center gap-2" style={{ borderTop: `1px solid ${C.linha}`, padding: "8px 0" }}>
            <div className="flex-1 min-w-0">
              <div style={{ fontSize: 14, fontWeight: 700, color: x.ativo ? C.terra : C.cinza }}>{x.spec?.nome || x.nome.replace(/^App · /, "")}</div>
              <div style={{ fontSize: 12.5, color: C.cinza }}>{descreverQuando(x.spec?.gatilho)}</div>
              <div style={{ fontSize: 12.5, color: C.cinza }}>{descreverAcoes(x.spec?.acoes)}</div>
              <div style={{ fontSize: 12, color: x.ultima ? C.lago : C.cinzaClaro, fontWeight: 600 }}>{rodouEm(x.ultima)}</div>
            </div>
            <PillToggle on={x.ativo} cor={C.pasto} pequeno onClick={() => ativar(x)} />
            {x.spec && <button onClick={() => editar(x)} aria-label="Editar" style={{ padding: 6, color: C.cinza }}><Pencil size={16} /></button>}
            <button onClick={() => apagar(x)} aria-label="Apagar" style={{ padding: 6, color: C.vermelho }}><Trash2 size={16} /></button>
          </div>
        ))}
        <button onClick={novo} className="flex items-center justify-center gap-2" style={{ width: "100%", marginTop: 8, background: C.pasto, color: "#fff", borderRadius: 10, padding: 10, fontWeight: 700, fontSize: 14 }}><Plus size={16} /> Nova programação</button>
      </>)}
      {aberto && form && (
        <div className="flex flex-col" style={{ gap: 10, marginTop: 10 }}>
          <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Nome (ex.: Ar do Living às segundas)" style={campo} />
          <div style={{ fontSize: 13, fontWeight: 700, color: C.cinza }}>Quando</div>
          <div className="flex gap-2">
            <button onClick={() => mudarG({ tipo: "horario", hora: g.hora || "19:00", dias: g.dias || [] })} style={pilula(g.tipo === "horario")}>Horário</button>
            <button onClick={() => { mudarG({ tipo: "sensor", comparacao: g.comparacao || "acima" }); carregarSensores(); }} style={pilula(g.tipo === "sensor")}>Sensor</button>
          </div>
          {g.tipo === "horario" && (<>
            <input type="time" value={g.hora} onChange={(e) => mudarG({ hora: e.target.value })} style={{ ...campo, width: 140 }} />
            <div className="flex flex-wrap gap-1">
              {DIAS_SEMANA.map(([k, t]) => { const on = (g.dias || []).includes(k); return (
                <button key={k} onClick={() => mudarG({ dias: on ? g.dias.filter((d) => d !== k) : [...(g.dias || []), k] })} style={{ ...pilula(on), padding: "6px 10px" }}>{t}</button>
              ); })}
            </div>
            <div style={{ fontSize: 12, color: C.cinza }}>{g.dias?.length ? "" : "Nenhum dia marcado = todos os dias."}</div>
          </>)}
          {g.tipo === "sensor" && (<>
            {!sensores ? <div style={{ color: C.cinza, fontSize: 13 }}>Carregando os sensores…</div> : (<>
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procurar sensor (ex.: lux, temperatura)" style={campo} />
              <select value={g.entity_id || ""} onChange={(e) => { const x = sensores.find((y) => y.id === e.target.value); mudarG({ entity_id: e.target.value, nome_sensor: x?.nome, unidade: x?.unidade }); }} style={campo}>
                <option value="">Escolha o sensor…</option>
                {sensoresVis.map((x) => <option key={x.id} value={x.id}>{x.nome} ({numBR(x.valor)} {x.unidade})</option>)}
              </select>
            </>)}
            <div className="flex items-center gap-2">
              <select value={g.comparacao || "acima"} onChange={(e) => mudarG({ comparacao: e.target.value })} style={{ ...campo, width: "auto" }}>
                <option value="acima">passar de</option><option value="abaixo">ficar abaixo de</option>
              </select>
              <input type="number" inputMode="decimal" value={g.valor ?? ""} onChange={(e) => mudarG({ valor: e.target.value === "" ? "" : Number(e.target.value) })} placeholder="60000" style={{ ...campo, width: 120 }} />
              <span style={{ fontSize: 13, color: C.cinza }}>{sensorEscolhido?.unidade || g.unidade || ""}</span>
            </div>
            <div style={{ fontSize: 12, color: C.cinza }}>Dispara quando o valor fica além do limite por 2 minutos seguidos, no máximo 1 vez por hora.</div>
          </>)}
          <div style={{ fontSize: 13, fontWeight: 700, color: C.cinza }}>O que fazer</div>
          {form.acoes.map((a, i) => { const ap = aparelhos.find((x) => x.id === a.entity_id); return (
            <div key={i} className="flex items-center gap-2">
              <select value={a.entity_id} onChange={(e) => { const t = aparelhos.find((x) => x.id === e.target.value)?.tipo; mudarA(i, { entity_id: e.target.value, acao: ACOES_PROG[t]?.[0][0] }); }} style={{ ...campo, flex: 1, minWidth: 0 }}>
                <option value="">Aparelho…</option>
                {ambsComAparelho.map((amb) => <optgroup key={amb} label={amb}>{aparelhos.filter((x) => x.amb === amb).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</optgroup>)}
              </select>
              {ap && <select value={a.acao} onChange={(e) => mudarA(i, { acao: e.target.value })} style={{ ...campo, width: "auto", flexShrink: 0 }}>
                {ACOES_PROG[ap.tipo].map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select>}
              <button onClick={() => setForm((f) => ({ ...f, acoes: f.acoes.filter((_, j) => j !== i) }))} aria-label="Tirar" style={{ padding: 6, color: C.cinza, flexShrink: 0 }}><X size={16} /></button>
            </div>
          ); })}
          <button onClick={() => setForm((f) => ({ ...f, acoes: [...f.acoes, { entity_id: "", acao: "" }] }))} className="flex items-center gap-2" style={{ color: C.pasto, fontWeight: 700, fontSize: 14, padding: "4px 0" }}><Plus size={16} /> Adicionar aparelho</button>
          <div className="flex gap-2" style={{ marginTop: 4 }}>
            <button onClick={() => { setForm(null); setErro(""); }} style={{ flex: 1, borderRadius: 10, padding: 10, fontWeight: 700, background: C.bg, color: C.terra, border: `1px solid ${C.linha}` }}>Cancelar</button>
            <button onClick={salvar} disabled={salvando} style={{ flex: 1, borderRadius: 10, padding: 10, fontWeight: 700, background: C.pasto, color: "#fff", opacity: salvando ? 0.6 : 1 }}>{salvando ? "Salvando…" : "Salvar"}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function SpotifyPessoas({ ents }) {
  const [pessoas, setPessoas] = useState(null), [erro, setErro] = useState("");
  const [aberto, setAberto] = useState(false); // começa recolhido; toca no título para configurar
  const contas = Object.keys(ents).filter((id) => id.startsWith("media_player.spotify_"))
    .map((id) => ({ id, nome: String(ents[id]?.attributes?.friendly_name || id).replace(/^Spotify\s*/i, "") }));
  const carregar = () => supabase.from("perfis").select("*").eq("ativo", true).order("nome").then(({ data, error }) => {
    if (error) { setErro(error.message); return; }
    setPessoas((data || []).filter((x) => x.papel !== "visitante"));
  });
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const salvar = async (id, valor) => {
    const { error } = await supabase.from("perfis").update({ spotify_entity: valor || null }).eq("id", id);
    if (error) { setErro(/spotify_entity/.test(error.message) ? "Falta rodar o SQL spotify-pessoa.sql no Supabase." : error.message); return; }
    setErro(""); carregar();
  };
  return (
    <div className="mb-4" style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14, padding: 12 }}>
      <button onClick={() => setAberto((v) => !v)} aria-expanded={aberto} className="flex items-center gap-2" style={{ width: "100%", textAlign: "left" }}>
        <Music size={16} style={{ color: C.pasto }} /><span className="flex-1 font-bold" style={{ fontSize: 15 }}>Spotify de cada pessoa</span>
        <ChevronDown size={18} style={{ color: C.cinza, transform: aberto ? "none" : "rotate(-90deg)", transition: "transform .22s cubic-bezier(.25,1,.5,1)" }} />
      </button>
      {aberto && erro && <div style={{ color: C.vermelho, fontSize: 13, margin: "8px 0" }}>{erro}</div>}
      {!aberto ? null : !pessoas ? <div style={{ color: C.cinza, fontSize: 13, marginTop: 8 }}>Carregando…</div> : pessoas.map((x) => {
        const auto = spotifyDaPessoa(ents, x.nome);
        return (
          <div key={x.id} className="flex items-center gap-2" style={{ borderTop: `1px solid ${C.linha}`, padding: "8px 0" }}>
            <span className="flex-1 min-w-0 truncate" style={{ fontSize: 14, fontWeight: 600 }}>{x.nome}</span>
            <select value={x.spotify_entity || ""} onChange={(e) => salvar(x.id, e.target.value)}
              style={{ flexShrink: 0, maxWidth: "55%", border: `1px solid ${C.linha}`, borderRadius: 9, padding: "6px 8px", fontSize: 13, background: C.card, color: C.terra }}>
              <option value="">{auto ? `Automático (${contas.find((c) => c.id === auto)?.nome || auto})` : "Sem Spotify"}</option>
              {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
        );
      })}
    </div>
  );
}
function GerenciarView({ pavimentos, ambientes, equipamentos, ents, areas, cbs }) {
  const [novoPav, setNovoPav] = useState("");
  // Aparelho já cadastrado -> em qual cômodo está (a busca oferece "trazer para cá").
  const usados = new Map(equipamentos.map((q) => [q.entity_id, { rowId: q.id, ambId: q.ambiente_id, ambNome: ambientes.find((a) => a.id === q.ambiente_id)?.nome || "outro cômodo",
    nome: q.nome || ents[q.entity_id]?.attributes?.friendly_name || q.entity_id }]));
  const orfaos = ambientes.filter((a) => !a.pavimento_id || !pavimentos.some((p) => p.id === a.pavimento_id));
  return (
    <div>
      <div className="mb-3" style={{ background: C.lagoClaro, border: `1px solid ${LAGO}33`, borderRadius: 12, padding: "10px 12px", fontSize: 12.5, color: LAGO_ESC }}>
        Organize a casa: dentro de cada pavimento crie os cômodos e escolha quais aparelhos aparecem. Só você (gestor) vê esta tela.
      </div>
      <div className="flex gap-2 mb-4">
        <input value={novoPav} onChange={(e) => setNovoPav(e.target.value)} placeholder="Novo pavimento (ex.: Térreo)" style={inpControle} />
        <button onClick={() => { if (novoPav.trim()) { cbs.onCriarPav(novoPav.trim()); setNovoPav(""); } }} style={{ background: LAGO, color: "#fff", borderRadius: 10, padding: "0 16px", fontWeight: 700 }}>Criar</button>
      </div>
      {pavimentos.length === 0 && orfaos.length === 0 && <div className="text-center py-10" style={{ color: C.cinza }}>Nenhum pavimento ainda. Crie o primeiro acima. 🏢</div>}
      {pavimentos.map((pav) => (
        <PavimentoGerenciar key={pav.id} pav={pav} pavimentos={pavimentos} ambientes={ambientes} equipamentos={equipamentos} ents={ents} areas={areas} usados={usados} cbs={cbs} />
      ))}
      {orfaos.length > 0 && (
        <div style={{ border: `1px dashed ${C.linha}`, borderRadius: 16, padding: 12, marginBottom: 14 }}>
          <div className="font-bold mb-3" style={{ fontSize: 15, color: C.cinza }}>Sem pavimento</div>
          {orfaos.map((a) => (
            <AmbienteGerenciar key={a.id} amb={a} pavimentos={pavimentos} ents={ents} areas={areas} usados={usados}
              itens={equipamentos.filter((q) => q.ambiente_id === a.id).sort((x, y) => x.ordem - y.ordem)}
              onRenomearAmb={cbs.onRenomearAmb} onExcluirAmb={cbs.onExcluirAmb} onMoverAmb={cbs.onMoverAmb} onVisitanteAmb={cbs.onVisitanteAmb}
              onAddEquip={cbs.onAddEquip} onTipoEquip={cbs.onTipoEquip} onNomeEquip={cbs.onNomeEquip} onDelEquip={cbs.onDelEquip} onRotulo={cbs.onRotulo} onMoverEquip={cbs.onMoverEquip} onAlternar={cbs.onAlternar} />
          ))}
        </div>
      )}
    </div>
  );
}

// Grade de aparelhos de um cômodo, com "segurar para arrastar" (igual ao app Vitá):
// segura 3s → o card flutua seguindo o dedo, os outros tremem e abrem vaga; solta e salva.
function GradeEquip({ itens, enviar, expandidos, toggleExpand, podeArrastar, onReordenar, editando, setEditando, onTamanho, onSegurar }) {
  const [ordem, setOrdem] = useState(() => itens.map((e) => e.dbId));
  const [arrastando, setArrastando] = useState(null);
  const [pos, setPos] = useState(null);
  const pressTimer = useRef(null), press = useRef(null), longPressed = useRef(false);
  const pega = useRef(null), itemRefs = useRef({}), arrastou = useRef(false), gradeRef = useRef(null);
  const ESPERA_MS = 500, TOL = 10; // igual ao Vitá: casa com a vibração do toque longo

  // Re-sincroniza com o banco (tempo real) quando não está arrastando.
  useEffect(() => { if (arrastando == null) setOrdem((o) => { const n = itens.map((e) => e.dbId); return n.join() === o.join() ? o : n; }); }, [itens, arrastando]);
  useEffect(() => () => clearTimeout(pressTimer.current), []); // não "pega" card depois de sair da tela
  // Enquanto arrasta, barra a rolagem da tela na unha.
  useEffect(() => {
    const el = gradeRef.current; if (!el || arrastando == null) return;
    const barrar = (ev) => ev.preventDefault();
    el.addEventListener("touchmove", barrar, { passive: false });
    return () => el.removeEventListener("touchmove", barrar);
  }, [arrastando]);

  // Arrastando perto da borda de baixo (ou logo abaixo do cabeçalho), a tela rola sozinha — assim
  // dá para levar um cartão até o fim de um cômodo comprido.
  const ultimoPonto = useRef(null), reordenarRef = useRef(null);
  useEffect(() => {
    if (arrastando == null) return;
    const passo = () => {
      const p = ultimoPonto.current;
      if (p) {
        const borda = 90, alto = window.innerHeight;
        const topoLivre = document.querySelector("header")?.getBoundingClientRect().bottom || 0;
        const v = p.y > alto - borda ? Math.min(18, (p.y - (alto - borda)) / 4) : p.y < topoLivre + borda ? -Math.min(18, (topoLivre + borda - p.y) / 4) : 0;
        if (v) { window.scrollBy(0, v); reordenarRef.current?.(p.x, p.y); }
      }
    };
    const iv = setInterval(passo, 16);
    return () => clearInterval(iv);
  }, [arrastando]);

  const byId = Object.fromEntries(itens.map((e) => [e.dbId, e]));
  const ordenados = ordem.map((id) => byId[id]).filter(Boolean);
  const largoDe = (e) => e.tamanho === "g" || (CTRL_LARGO.includes(e.tipo) && (!CTRL_COMPACTAVEL.includes(e.tipo) || expandidos.has(e.dbId)))
    || (luzAjustavel(e) && expandidos.has(e.dbId));

  function pegar() {
    const p = press.current; if (!p || arrastando != null) return;
    press.current = null; clearTimeout(pressTimer.current);
    longPressed.current = true;
    const r = p.el.getBoundingClientRect();
    pega.current = { offX: p.x - r.left, offY: p.y - r.top, w: r.width, h: r.height };
    try { p.el.setPointerCapture?.(p.pid); } catch { /* ok */ }
    arrastou.current = false; setPos({ x: p.x, y: p.y }); setArrastando(p.id); setEditando?.(true);
  }
  function aoPressionar(e, id) {
    if (!podeArrastar && !onSegurar) return;
    longPressed.current = false;
    press.current = { id, pid: e.pointerId, el: e.currentTarget, x: e.clientX, y: e.clientY };
    clearTimeout(pressTimer.current);
    // Painel pessoal: segurar abre as opções do aparelho (em vez de arrastar).
    pressTimer.current = setTimeout(onSegurar ? () => { const it = itens.find((x) => x.dbId === id); press.current = null; longPressed.current = true; if (it) onSegurar(it); } : pegar, ESPERA_MS);
  }
  function aoMover(e) {
    if (arrastando == null) {
      const p = press.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > TOL) { clearTimeout(pressTimer.current); press.current = null; }
      return;
    }
    arrastou.current = true; ultimoPonto.current = { x: e.clientX, y: e.clientY }; setPos({ x: e.clientX, y: e.clientY }); reordenar(e.clientX, e.clientY);
  }
  reordenarRef.current = reordenar;
  function aoSoltar() {
    clearTimeout(pressTimer.current); press.current = null; ultimoPonto.current = null;
    if (arrastando != null) {
      const ids = ordem.slice();
      setArrastando(null); setPos(null); pega.current = null;
      onReordenar?.(ids);
      setTimeout(() => { arrastou.current = false; longPressed.current = false; }, 0);
    }
  }
  function reordenar(x, y) {
    const outros = ordem.filter((id) => id !== arrastando);
    let alvo = 0;
    for (const id of outros) {
      const el = itemRefs.current[id]; if (!el) continue;
      const r = el.getBoundingClientRect();
      if (y > r.bottom || (y > r.top && x > r.left + r.width / 2)) alvo++;
    }
    // Dedo no fim da grade (ou abaixo dela): vai para o último lugar.
    const g = gradeRef.current?.getBoundingClientRect();
    if (g && y > g.bottom - 24) alvo = outros.length;
    const nova = outros.slice(); nova.splice(alvo, 0, arrastando);
    if (nova.join() !== ordem.join()) setOrdem(nova);
  }

  return (
    <div ref={gradeRef} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 9, touchAction: arrastando != null ? "none" : "auto" }}>
      {ordenados.map((e) => {
        const largo = largoDe(e); const naMao = arrastando === e.dbId;
        return (
          <React.Fragment key={e.dbId}>
            {naMao && <div style={{ gridColumn: largo ? "1 / -1" : "auto", height: pega.current?.h || 90, borderRadius: 16, border: `2px dashed ${C.cinzaClaro}`, background: "#00000008" }} />}
            <div
              ref={(el) => { itemRefs.current[e.dbId] = el; }}
              className={editando && !naMao ? "ah-jiggle" : ""}
              onPointerDown={(ev) => aoPressionar(ev, e.dbId)}
              onPointerMove={aoMover}
              onPointerUp={aoSoltar}
              onPointerCancel={aoSoltar}
              onContextMenu={(ev) => { ev.preventDefault(); if (!onSegurar) pegar(); }}
              onClickCapture={(ev) => { if (longPressed.current || arrastou.current) { ev.stopPropagation(); ev.preventDefault(); } }}
              style={{
                userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none",
                ...(naMao && pega.current && pos
                  ? { position: "fixed", left: pos.x - pega.current.offX, top: pos.y - pega.current.offY, width: pega.current.w, height: pega.current.h, zIndex: 999, transform: "scale(1.04)", boxShadow: "0 22px 44px -16px rgba(0,0,0,0.5)", minWidth: 0 }
                  : { gridColumn: largo ? "1 / -1" : "auto", minWidth: 0, position: "relative" }),
              }}
            >
              {editando && !naMao && (
                <button onPointerDown={(ev) => ev.stopPropagation()} onClick={(ev) => { ev.stopPropagation(); onTamanho?.(e.dbId, e.tamanho === "g" ? "p" : "g"); }} title={e.tamanho === "g" ? "Deixar pequeno" : "Deixar grande"} style={{ position: "absolute", top: -7, right: -7, zIndex: 6, width: 30, height: 30, borderRadius: 999, background: LAGO, color: "#fff", border: `2px solid ${C.card}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, lineHeight: 1 }}>{e.tamanho === "g" ? "⤡" : "⤢"}</button>
              )}
              <div style={{ pointerEvents: editando ? "none" : "auto", height: "100%" }}>
                <EquipCard e={e} enviar={enviar} expandido={expandidos.has(e.dbId)} onExpandir={() => toggleExpand(e.dbId)} editando={editando} />
              </div>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

/* ---- Painel pessoal do Controle ----
   Quem tem a chave "Pode montar o próprio painel" (e o gestor) cria painéis com nome, guardados SÓ
   neste celular. No painel pessoal, segurar um nível, cômodo ou aparelho abre as opções: ocultar
   (mostrando ou não o que tem dentro) e mudar o aparelho de cômodo. O "Padrão" é o que o gestor
   monta para todos: não dá para apagar, e voltar para ele desfaz tudo na hora. */
function PaineisSheet({ paineis, ativo, ocultos, podeCriar, onEscolher, onCriar, onRenomear, onExcluir, onMostrar, onFechar }) {
  const linha = (id, nome, apagavel, nota = "de todos") => {
    const sel = ativo === id;
    return (
      <div key={id} className="flex items-center gap-2" style={{ background: sel ? C.pastoClaro : C.card, border: `1px solid ${sel ? C.pasto : C.linha}`, borderRadius: 12, padding: "10px 12px", marginBottom: 8 }}>
        <button onClick={() => onEscolher(id)} className="flex items-center gap-2 flex-1 min-w-0" style={{ textAlign: "left" }}>
          {sel ? <CheckCircle2 size={18} style={{ color: C.pasto, flexShrink: 0 }} /> : <span style={{ width: 18, height: 18, borderRadius: 999, border: `2px solid ${C.cinzaClaro}`, flexShrink: 0 }} />}
          <span className="truncate" style={{ fontWeight: 700, color: C.terra }}>{nome}</span>
          {!apagavel && <span style={{ fontSize: 11.5, color: C.cinzaClaro, fontWeight: 600, flexShrink: 0 }}>· {nota}</span>}
        </button>
        {apagavel && <button onClick={() => onRenomear(id)} title="Renomear" style={{ color: C.cinza, padding: 4 }}><Pencil size={16} /></button>}
        {apagavel && <button onClick={() => onExcluir(id)} title="Excluir" style={{ color: C.vermelho, padding: 4 }}><Trash2 size={16} /></button>}
      </div>
    );
  };
  return (
    <Sheet titulo="Dashboard" onFechar={onFechar}>
      {linha("padrao", "Padrão", false)}
      {linha("infantil", "Castelo Encantado", false, "infantil")}
      {paineis.map((x) => linha(x.id, x.nome, true))}
      {podeCriar && <button onClick={onCriar} className="flex items-center justify-center gap-2" style={{ width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 13, fontWeight: 700, marginTop: 4 }}><Plus size={18} /> Novo painel</button>}
      {ativo !== "padrao" && ocultos.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 12.5, fontWeight: 800, color: C.cinza, textTransform: "uppercase", marginBottom: 6 }}>Escondido neste painel</div>
          {ocultos.map((o) => (
            <div key={o.chave} className="flex items-center gap-2" style={{ borderTop: `1px solid ${C.linha}`, padding: "8px 0" }}>
              <span className="flex-1 min-w-0 truncate" style={{ fontSize: 14, color: C.terra }}>{o.rotulo}</span>
              <button onClick={() => onMostrar(o)} style={{ flexShrink: 0, background: C.pastoClaro, color: C.pastoEsc, borderRadius: 999, padding: "5px 12px", fontSize: 12.5, fontWeight: 700 }}>{o.desfazer || "Mostrar"}</button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}
function MenuPainelSheet({ alvo, comodos, onAcao, onFechar }) {
  const [mover, setMover] = useState(false);
  const bt = (txt, Ic, fn, perigo) => (
    <button onClick={fn} className="flex items-center gap-3" style={{ width: "100%", textAlign: "left", background: C.card, border: `1px solid ${C.linha}`, borderRadius: 12, padding: "12px 14px", marginBottom: 8, fontWeight: 700, color: perigo ? C.vermelho : C.terra }}>
      <Ic size={18} style={{ flexShrink: 0, color: perigo ? C.vermelho : C.cinza }} /> {txt}
    </button>
  );
  return (
    <Sheet titulo={alvo.nome} onFechar={onFechar}>
      {alvo.tipo === "pav" && (<>
        {bt("Esconder o nível e mostrar os cômodos", EyeOff, () => onAcao("expor"))}
        {bt("Esconder o nível e tudo o que tem nele", EyeOff, () => onAcao("tudo"), true)}
      </>)}
      {alvo.tipo === "amb" && (<>
        {bt("Esconder o cômodo e mostrar os aparelhos", EyeOff, () => onAcao("expor"))}
        {bt("Esconder o cômodo e os aparelhos", EyeOff, () => onAcao("tudo"), true)}
      </>)}
      {alvo.tipo === "eq" && !mover && (<>
        {bt("Mudar de cômodo", ArrowLeftRight, () => setMover(true))}
        {bt("Esconder este aparelho", EyeOff, () => onAcao("ocultar"), true)}
      </>)}
      {alvo.tipo === "eq" && mover && comodos.map((c) => (
        <button key={c.id} onClick={() => onAcao("mover", c.id)} disabled={c.id === alvo.ambId} className="flex items-center gap-2"
          style={{ width: "100%", textAlign: "left", background: c.id === alvo.ambId ? C.pastoClaro : C.card, border: `1px solid ${C.linha}`, borderRadius: 12, padding: "11px 14px", marginBottom: 6 }}>
          <span className="flex-1 truncate" style={{ fontWeight: 700, color: C.terra }}>{c.nome}</span>
          <span style={{ fontSize: 12, color: C.cinzaClaro, flexShrink: 0 }}>{c.id === alvo.ambId ? "aqui agora" : c.pavNome}</span>
        </button>
      ))}
    </Sheet>
  );
}

// Linha da ha_config (do Supabase ou da cópia do aparelho) -> o que a conexão usa. null = incompleta.
function montarCfgHA(linha) {
  const enderecos = listarEnderecos(linha);
  if (!linha?.token || !enderecos.length) return null;
  const { token, base_url, url_local, url_externa } = linha;
  return { token, enderecos, bruto: { token, base_url, url_local, url_externa } };
}

// Leitura avulsa direto da casa, fora do Controle (tempo, "Rancho Abdalla"). Só a família, que já recebe o token.
// soLocal: só pelo Wi-Fi do rancho; senão tenta também a nuvem. Falhou: rejeita, e quem chamou usa o intermediário.
const _leitura = { uid: null, cfg: null, ids: {}, lugar: null };
async function lerDaCasa(eu, chave, serve, soLocal) {
  if (!podeSemInternet(eu)) throw new Error("só a família");
  if (_leitura.uid !== eu.id) Object.assign(_leitura, { uid: eu.id, cfg: null });
  if (!_leitura.cfg) {
    const linha = lerCopia(eu.id)?.ha || (await supabase.from("ha_config").select("*").eq("id", "default").maybeSingle()).data;
    _leitura.cfg = montarCfgHA(linha);
    if (!_leitura.cfg) throw new Error("sem configuração");
  }
  const enderecos = _leitura.cfg.enderecos.filter((e) => !soLocal || e.onde === "Local");
  // Quem ainda não respondeu à pergunta do Chrome responde no Controle; aqui não se pergunta nada.
  if (soLocal && (!enderecos.length || (await permissaoRedeLocal()) !== "granted")) throw new Error("fora do rancho");
  let ws;
  try { ({ ws } = await conectarEmOrdem(enderecos, _leitura.cfg.token)); } catch (e) { if (e.tokenRecusado) _leitura.cfg = null; throw e; }
  let relogio;
  try {
    return await new Promise((ok, falha) => {
      const ids = _leitura.ids[chave]; // da 2ª vez em diante pede só os sensores que interessam
      let estados = null;
      const pronto = () => { if (estados && _leitura.lugar) ok({ estados, ...(_leitura.lugar) }); };
      relogio = setTimeout(() => falha(new Error("demorou")), 10000);
      ws.onclose = () => falha(new Error("caiu"));
      ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.type === "result" && !m.success) { delete _leitura.ids[chave]; falha(new Error("recusado")); return; }
        if (m.id === 1 && m.type === "result" && !ids) { estados = m.result.filter(serve); _leitura.ids[chave] = estados.map((x) => x.entity_id); }
        if (m.id === 1 && m.type === "event") estados = Object.entries(m.event.a || {}).map(([entity_id, v]) => ({ entity_id, state: v.s, attributes: v.a || {}, last_changed: v.lc ? new Date(v.lc * 1000).toISOString() : null }));
        if (m.id === 2) _leitura.lugar = { lat: m.result.latitude ?? null, lon: m.result.longitude ?? null };
        pronto();
      };
      ws.send(JSON.stringify(ids?.length ? { id: 1, type: "subscribe_entities", entity_ids: ids } : { id: 1, type: "get_states" }));
      if (!_leitura.lugar) ws.send(JSON.stringify({ id: 2, type: "get_config" }));
    });
  } finally { clearTimeout(relogio); ws.onclose = ws.onmessage = null; ws.close(); }
}

// Liga e desliga "Usar sem internet neste celular" e mostra se está tudo pronto para isso.
function SemInternetModal({ copia, pronto, onMudar, onFechar }) {
  const [app, setApp] = useState(null), [rede, setRede] = useState(null);
  useEffect(() => {
    let vivo = true;
    const ver = async () => {
      const a = !!(await window.caches?.match(new URL("index.html", document.baseURI).href).catch(() => null));
      const p = await permissaoRedeLocal();
      if (vivo) { setApp(a); setRede(p); }
    };
    ver(); const t = setInterval(ver, 2000);
    return () => { vivo = false; clearInterval(t); };
  }, []);
  const linha = (ok, texto) => (
    <div className="flex items-start gap-2 text-sm" style={{ padding: "7px 0" }}>
      {ok ? <CheckCircle2 size={18} style={{ color: C.pasto, flexShrink: 0 }} /> : <Clock size={18} style={{ color: C.ambar, flexShrink: 0 }} />}<div>{texto}</div>
    </div>
  );
  return (
    <Sheet titulo="Usar sem internet" onFechar={onFechar}>
      <div className="flex items-center gap-3" style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14, padding: 14 }}>
        <div className="flex-1"><div className="font-bold">Neste celular</div><div className="text-sm" style={{ color: C.cinza }}>Abre o Controle e comanda a casa pelo Wi-Fi do rancho, mesmo com a internet fora.</div></div>
        <button role="switch" aria-checked={!!copia} aria-label="Usar sem internet neste celular" disabled={!copia && !pronto} onClick={() => onMudar(!copia)}
          style={{ width: 52, height: 30, borderRadius: 999, background: copia ? C.pasto : C.cinzaClaro, position: "relative", flexShrink: 0, opacity: !copia && !pronto ? 0.5 : 1 }}>
          <span style={{ position: "absolute", top: 3, left: copia ? 25 : 3, width: 24, height: 24, borderRadius: 999, background: "#fff" }} /></button>
      </div>
      {!copia && !pronto && <div className="text-sm mt-2" style={{ color: C.ambarTexto }}>Para ligar, é preciso estar com internet e conectado à casa.</div>}
      {copia && <div className="mt-2">
        {linha(app, app ? "App guardado neste celular." : "O app ainda não terminou de se guardar. Feche e abra uma vez com internet.")}
        {linha(rede === "granted", rede === "granted" ? "Rede local liberada." : rede === "denied" ? "Rede local bloqueada neste navegador. Libere nas configurações do site." : "No Wi-Fi do rancho, toque em Permitir quando o celular perguntar sobre a rede local.")}
        {linha(true, "Sem prazo para vencer. Fica ligado até você desligar aqui ou sair da conta. Atualiza sozinho sempre que o app abre com internet.")}
      </div>}
      <div className="mt-3 text-sm" style={{ background: C.ambarClaro, borderRadius: 12, padding: 12, lineHeight: 1.45 }}>
        <b>Atenção:</b> a chave da casa fica guardada neste celular. Quem usar o celular desbloqueado consegue comandar a casa. Se perder o aparelho, avise logo: a chave precisa ser trocada, porque tirar a pessoa do app não basta. Ao desligar aqui ou sair da conta, ela é apagada.
      </div>
    </Sheet>
  );
}

function ControleApp({ eu, semNet, onVoltar, onSair, onEquipe, podeSobre }) {
  const [histAberto, setHistAberto] = useState(false); // "Quem ligou e desligou"
  const [sobreAberto, setSobreAberto] = useState(false); // abre por cima do Controle: ao fechar, continua nele
  const [copia, setCopia] = useState(() => lerCopia(eu?.id)); // "Usar sem internet neste celular"
  const [semNetAberto, setSemNetAberto] = useState(false);
  const semNetRef = useRef(false); semNetRef.current = semNet;
  const [status, setStatus] = useState("carregando"); // carregando | ok | erro
  const [erro, setErro] = useState("");
  // Cards ampliados (ar/persiana). Começa vazio → ao abrir/recarregar o app, todos encolhidos.
  const [expandidos, setExpandidos] = useState(() => new Set());
  const toggleExpand = (id) => setExpandidos((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const [editando, setEditando] = useState(false);
  // Último estado conhecido fica guardado no aparelho: a tela abre na hora com ele (marcado
  // "Atualizando…") enquanto o Home Assistant responde, em vez de ficar parada em "Conectando…".
  const [ents, setEnts] = useState(() => { try { return JSON.parse(localStorage.getItem("controleEnts") || "null") || {}; } catch { return {}; } });
  const [temCache] = useState(() => Object.keys(ents).length > 0);
  const telaOk = status === "ok" || (status === "carregando" && temCache);
  const guardarEnts = (map) => { try { localStorage.setItem("controleEnts", JSON.stringify(map)); } catch { /* sem espaço: segue sem */ } };
  useEffect(() => { for (const [id, v] of Object.entries(ents)) if (v?.attributes?.friendly_name) NOMES_HA[id] = v.attributes.friendly_name; }, [ents]);
  const [otim, setOtim] = useState({}); // entity_id -> { patch, base (assinatura antes do toque), ate }
  const [areas, setAreas] = useState(null); // entity_id -> nome da área no Home Assistant
  const [tentativa, setTentativa] = useState(0);
  // Todos os entity_id do HA (só os nomes), guardados no aparelho: servem para saber quem pedir.
  const [idsHA, setIdsHA] = useState(() => { try { return JSON.parse(localStorage.getItem("controleIdsHA") || "null"); } catch { return null; } });
  const guardarIdsHA = (map) => { const ids = Object.keys(map); setIdsHA(ids); try { localStorage.setItem("controleIdsHA", JSON.stringify(ids)); localStorage.setItem("controleIdsHAem", String(Date.now())); } catch { /* ok */ } };
  const [wsPronto, setWsPronto] = useState(0); // muda a cada conexão direta autenticada (ou volta ao app)
  const [configOk, setConfigOk] = useState(!!copia?.config); // aparelhos do Supabase já lidos
  const [entsTodos, setEntsTodos] = useState(null); // lista completa do HA (só no Gerenciar)
  const [aviso, setAviso] = useState(null);
  // Erro some sozinho depois de 6 s (os avisos comuns já somem em 2 s).
  useEffect(() => { if (!aviso?.erro) return; const t = setTimeout(() => setAviso((a) => (a === aviso ? null : a)), 6000); return () => clearTimeout(t); }, [aviso]);
  const [avisoBateria, setAvisoBateria] = useState(null); // % da bateria da porta, quando baixa
  const [avisoAgua, setAvisoAgua] = useState(null); // % da caixa d'água, quando baixa
  const [pavimentos, setPavimentos] = useState(copia?.config?.pavimentos || []);
  const [ambientes, setAmbientes] = useState(copia?.config?.ambientes || []);
  const [equipamentos, setEquipamentos] = useState(copia?.config?.equipamentos || []);
  const [sessoes, setSessoes] = useState({}); // id do cartão de som/TV -> { dono, dono_nome, participantes }
  const [usoAtivo, setUsoAtivo] = useState(false); // a tabela controle_uso existe (SQL rodado)
  const [dividir, setDividir] = useState(null); // cartão em que a pessoa tocou para dividir
  const [modo, setModo] = useState("usar"); // usar | gerenciar
  const [menuAberto, setMenuAberto] = useState(false);
  const [portaoAberto, setPortaoAberto] = useState(false);
  const [robosAberto, setRobosAberto] = useState(false);
  // Alerta dos robôs: aparece 1x por ocorrência (id + hora em que o alerta ligou), guardado no aparelho.
  const [robosVistos, setRobosVistos] = useState(() => { try { return JSON.parse(localStorage.getItem("robosAvisoVisto") || "[]"); } catch { return []; } });
  const [portaAberta, setPortaAberta] = useState(false); // popup da Porta Entrada
  const [tvAberta, setTvAberta] = useState(null); // TV com o controle remoto aberto
  const [alarmeAberto, setAlarmeAberto] = useState(false);
  const [camerasAberto, setCamerasAberto] = useState(false);
  const cabRef = useRef(null), [topoPortao, setTopoPortao] = useState(null);
  const gruposRef = useRef({}); // id do cartão de grupo -> ids reais dos aparelhos dentro dele
  const [tema, setTema] = useState(() => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"));
  // O que está aberto: pavimentos abertos + UM cômodo por vez. Começa tudo fechado e
  // volta a fechar depois de 8h sem uso (guardado no aparelho para valer entre aberturas).
  const [abertos, setAbertos] = useState(() => {
    try {
      const uso = Number(localStorage.getItem("controleUso")) || 0;
      const s = JSON.parse(localStorage.getItem("controleAbertos") || "null");
      if (s && Date.now() - uso < ABERTOS_TTL) return { pavs: s.pavs || [], amb: s.amb || null };
    } catch { /* sem storage */ }
    return { pavs: [], amb: null };
  });
  const [, setTicCoifa] = useState(0); // redesenha os atalhos quando a coifa muda
  useEffect(() => { const f = () => setTicCoifa((t) => t + 1); window.addEventListener("botoesEstado", f); return () => window.removeEventListener("botoesEstado", f); }, []);
  const usoRef = useRef(Date.now());
  const wsRef = useRef(null);
  const pedidosRef = useRef({}); // id -> resolve (pedidos que esperam resposta do HA)
  const assinaturasRef = useRef({}); // id -> função que recebe os eventos de uma assinatura
  const comandosRef = useRef({}); // id do comando -> entity_id (para desfazer a previsão se o HA recusar)
  const baseUrlRef = useRef(""); // endereço do HA que conectou (câmeras e capas: /api/media_player_proxy/...)
  // { token, enderecos, bruto }: na memória; com a opção "Usar sem internet" ligada, também guardado no aparelho.
  const cfgHaRef = useRef(undefined);
  if (cfgHaRef.current === undefined) cfgHaRef.current = montarCfgHA(copia?.ha);
  const conectandoRef = useRef(0); // hora em que começou a tentar os endereços (0 = não está tentando)
  const localOkRef = useRef(false); // o endereço local já respondeu neste aparelho (não depende mais da pergunta do Chrome)
  const sondaRef = useRef(null); // procura do local em andamento
  const [onde, setOnde] = useState(""); // "Local" | "Nuvem" (conexão direta ativa)
  const idRef = useRef(1);
  // Família (administrador com controle) fala direto com o Home Assistant: rápido e ao vivo.
  // Os demais (colaborador, criança, visitante) passam pelo intermediário "controle-proxy",
  // que guarda o token no servidor e só libera os aparelhos cadastrados.
  const [usarProxy, setUsarProxy] = useState(() => !(eu?.papel === "admin" && (eu?.podeControle || eu?.podeGerirControle)));
  const proxyRefresh = useRef(null);
  const souGestor = eu?.podeGerirControle === true;
  const pavAberto = (id) => abertos.pavs.includes(id);
  // Painéis pessoais (deste celular, desta pessoa).
  const podePessoal = eu?.podePersonalizar === true || eu?.podeGerirControle === true;
  const chavePaineis = "paineis:" + (eu?.id || "");
  const [paineis, setPaineisSt] = useState(() => { try { return JSON.parse(localStorage.getItem(chavePaineis) || "null") || { ativo: "padrao", lista: [] }; } catch { return { ativo: "padrao", lista: [] }; } });
  const setPaineis = (fn) => setPaineisSt((p0) => { const n = fn(p0); try { localStorage.setItem(chavePaineis, JSON.stringify(n)); } catch { /* ok */ } return n; });
  const painel = podePessoal ? paineis.lista.find((x) => x.id === paineis.ativo) || null : null;
  const cfgP = painel?.cfg || {};
  const infantil = paineis.ativo === "infantil"; // modelo "Castelo Encantado" (qualquer pessoa pode escolher)
  const mudarCfg = (fn) => setPaineis((p0) => ({ ...p0, lista: p0.lista.map((x) => (x.id === p0.ativo ? { ...x, cfg: fn({ ocultoPav: {}, ocultoAmb: {}, ocultoEq: {}, mover: {}, ...(x.cfg || {}) }) } : x)) }));
  const [paineisAberto, setPaineisAberto] = useState(false);
  const [menuPainel, setMenuPainel] = useState(null); // { tipo: "pav"|"amb"|"eq", id, nome, ambId?, dbIds? }
  // No Padrão o gestor continua arrastando para todos; no painel pessoal (ou quem não é gestor), segurar abre as opções.
  const usarPessoal = podePessoal && (!!painel || eu?.podeGerirControle !== true);
  const criarPainel = async () => {
    const nome = await Dialog.prompt({ titulo: "Novo painel", mensagem: "Dê um nome ao seu painel (fica só neste celular).", valor: "Meu painel", okLabel: "Criar" });
    if (!nome || !nome.trim()) return false;
    const id = "p" + Date.now();
    setPaineis((p0) => ({ ativo: id, lista: [...p0.lista, { id, nome: nome.trim(), cfg: {} }] }));
    return true;
  };
  const segurarPainel = async (alvo) => {
    try { navigator.vibrate?.(15); } catch { /* ok */ }
    if (!painel && !(await criarPainel())) return;
    setMenuPainel(alvo);
  };
  const acaoPainel = (acao, extra) => {
    const a = menuPainel; setMenuPainel(null); if (!a) return;
    mudarCfg((c) => {
      if (a.tipo === "pav") return { ...c, ocultoPav: { ...c.ocultoPav, [a.id]: acao } };
      if (a.tipo === "amb") return { ...c, ocultoAmb: { ...c.ocultoAmb, [a.id]: acao } };
      const ids = a.dbIds;
      if (acao === "ocultar") return { ...c, ocultoEq: { ...c.ocultoEq, ...Object.fromEntries(ids.map((i) => [i, true])) } };
      const mover = { ...c.mover };
      ids.forEach((i) => { const orig = equipamentos.find((q) => q.id === i)?.ambiente_id; if (extra === orig) delete mover[i]; else mover[i] = extra; });
      return { ...c, mover };
    });
  };
  // Toque longo nos títulos (nível/cômodo) no modo pessoal.
  const menuPress = useRef(null), menuLongo = useRef(false);
  const pressMenu = (ev, alvo) => {
    menuLongo.current = false;
    const x = ev.clientX, y = ev.clientY;
    const t = setTimeout(() => { menuLongo.current = true; menuPress.current = null; segurarPainel(alvo); }, 500);
    menuPress.current = { t, x, y };
  };
  const moverMenu = (ev) => { const m = menuPress.current; if (m && Math.hypot(ev.clientX - m.x, ev.clientY - m.y) > 10) { clearTimeout(m.t); menuPress.current = null; } };
  const soltarMenu = () => { const m = menuPress.current; if (m) clearTimeout(m.t); menuPress.current = null; setTimeout(() => { menuLongo.current = false; }, 0); };
  // Fechar o pavimento fecha também o cômodo aberto dentro dele.
  // Um pavimento aberto por vez: abrir um recolhe os outros (e o cômodo que estava aberto neles).
  const alternarPav = (id, comodoIds) => setAbertos((a) => a.pavs.includes(id)
    ? { pavs: a.pavs.filter((x) => x !== id), amb: comodoIds.includes(a.amb) ? null : a.amb }
    : { pavs: [id], amb: comodoIds.includes(a.amb) ? a.amb : null });
  // Abrir um cômodo fecha o anterior e deixa aberto só o pavimento dele.
  const alternarAmb = (id, pavId) => setAbertos((a) => {
    if (a.amb === id) return { ...a, amb: null };
    rolarPara.current = id;
    return { pavs: [pavId], amb: id };
  });
  // Ao abrir um cômodo, a tela rola até o título dele ficar logo abaixo do cabeçalho verde (fixo).
  const rolarPara = useRef(null);
  useEffect(() => {
    const id = rolarPara.current; rolarPara.current = null;
    if (!id || abertos.amb !== id) return;
    // Espera o cômodo anterior fechar (as posições mudam) antes de medir.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.querySelector(`[data-comodo="${id}"]`); if (!el) return;
      const topoCab = cabRef.current ? cabRef.current.getBoundingClientRect().bottom : 0;
      window.scrollTo({ top: Math.max(0, window.scrollY + el.getBoundingClientRect().top - topoCab - 8), behavior: "smooth" });
    }));
  }, [abertos.amb]);

  useEffect(() => { try { localStorage.setItem("controleAbertos", JSON.stringify(abertos)); } catch { /* ok */ } }, [abertos]);
  // Marca o uso (toque na tela) e fecha tudo se passar 8h parado — aberto na tela ou não.
  useEffect(() => {
    const gravar = () => { try { localStorage.setItem("controleUso", String(usoRef.current)); } catch { /* ok */ } };
    let ultimaGravacao = 0;
    const usou = () => { usoRef.current = Date.now(); if (usoRef.current - ultimaGravacao > 60000) { ultimaGravacao = usoRef.current; gravar(); } };
    const conferir = () => { if (Date.now() - usoRef.current >= ABERTOS_TTL) { setAbertos({ pavs: [], amb: null }); usoRef.current = Date.now(); gravar(); } };
    const aoMudarVisib = () => { if (document.visibilityState === "hidden") gravar(); else conferir(); };
    gravar();
    document.addEventListener("pointerdown", usou, true);
    document.addEventListener("visibilitychange", aoMudarVisib);
    const t = setInterval(conferir, 5 * 60000);
    return () => { document.removeEventListener("pointerdown", usou, true); document.removeEventListener("visibilitychange", aoMudarVisib); clearInterval(t); gravar(); };
  }, []);

  // ---- Carrega pavimentos/ambientes/equipamentos do Supabase (+ tempo real) ----
  const carregarConfig = useCallback(async () => {
    const [p, a, e] = await Promise.all([
      supabase.from("pavimentos").select("*").order("ordem"),
      supabase.from("ambientes").select("*").order("ordem"),
      supabase.from("controle_equipamentos").select("*").order("ordem"),
    ]);
    // Quem está usando cada som/TV (tabela controle_uso; sem ela, tudo segue como antes).
    const u = await supabase.from("controle_uso").select("*");
    if (!u.error) { setSessoes(Object.fromEntries((u.data || []).map((r) => [r.chave, r]))); setUsoAtivo(true); }
    if (!p.error) setPavimentos(p.data || []);
    if (!a.error) setAmbientes(a.data || []);
    if (!e.error) { setEquipamentos(e.data || []); setConfigOk(true); }
    if (!p.error && !a.error && !e.error) atualizarCopia(eu?.id, { config: { pavimentos: p.data || [], ambientes: a.data || [], equipamentos: e.data || [] } });
  }, [eu?.id]);

  useEffect(() => {
    carregarConfig();
    const canal = supabase.channel("controle-config")
      .on("postgres_changes", { event: "*", schema: "public", table: "pavimentos" }, carregarConfig)
      .on("postgres_changes", { event: "*", schema: "public", table: "ambientes" }, carregarConfig)
      .on("postgres_changes", { event: "*", schema: "public", table: "controle_equipamentos" }, carregarConfig)
      .on("postgres_changes", { event: "*", schema: "public", table: "controle_uso" }, carregarConfig)
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [carregarConfig]);

  // Lê endereços e token no Supabase. Devolve true (ok), false (não deu para ler) ou "sem" (não há, ou perdeu a permissão).
  const lerCfgHA = async () => {
    // "*": as colunas url_local e url_externa são opcionais (sem elas, usa só o base_url).
    const { data, error } = await supabase.from("ha_config").select("*").eq("id", "default").maybeSingle();
    if (error) return false;
    const cfg = montarCfgHA(data);
    cfgHaRef.current = cfg; atualizarCopia(eu?.id, { ha: cfg?.bruto || null });
    return cfg ? true : "sem";
  };
  // Abriu com a cópia do aparelho, ou a internet voltou: confere por trás se algo mudou.
  const conferirRef = useRef(!!copia?.ha);
  useEffect(() => {
    if (semNet) { conferirRef.current = true; return; }
    if (!conferirRef.current || usarProxy) return;
    conferirRef.current = false;
    carregarConfig();
    lerCfgHA().then((ok) => { if (ok === true && !conectandoRef.current && wsRef.current?.readyState !== 1) setTentativa((t) => t + 1); }); // estava parado no erro: tenta já
  }, [semNet, usarProxy]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Conexão ao vivo com o Home Assistant (WebSocket) ----
  useEffect(() => {
    let ativo = true, ws;
    setStatus((s) => (s === "ok" ? "ok" : "carregando")); setErro(""); // reconexão mantém a tela
    if (usarProxy) {
      // Modo intermediário: pergunta os estados a cada 3 s (só com o app na tela).
      let timer = null, renovou = false;
      const buscar = async () => {
        const { data, error } = await pedirControle(eu, { acao: "estados" });
        if (!ativo) return;
        if (error) {
          const st = error?.context?.status;
          if (st === 404 && !soNoRancho(eu)) { setUsarProxy(false); return; } // intermediário ainda não publicado: conexão direta
          // Login vencido: renova uma vez e tenta de novo antes de mostrar erro.
          if (st === 401 && !renovou) {
            renovou = true;
            const { error: eR } = await supabase.auth.refreshSession();
            if (!ativo) return;
            if (!eR) return buscar();
            console.warn("controle-proxy: não renovou a sessão", eR);
            setErro("O acesso deste aparelho foi encerrado. Saia e entre de novo (visitante: leia o QR Code de novo)."); setStatus("erro"); return;
          }
          let msg = ""; try { msg = (await error.context.json())?.error || ""; } catch { /* sem corpo */ }
          setErro(msg || error.naPonte || "Não consegui falar com o controle da casa."); setStatus("erro"); return;
        }
        renovou = false;
        const map = {};
        (data?.estados || []).forEach((s) => { if (acompanhar(s.entity_id, s.attributes)) map[s.entity_id] = { state: s.state, attributes: s.attributes || {}, mudou: Date.parse(s.last_changed) || null }; });
        setEnts(map); setStatus("ok"); setErro(""); guardarEnts(map);
      };
      const ciclo = async () => { if (!ativo) return; if (document.visibilityState === "visible") await buscar(); if (ativo) timer = setTimeout(ciclo, 3000); };
      proxyRefresh.current = buscar;
      ciclo();
      return () => { ativo = false; clearTimeout(timer); proxyRefresh.current = null; };
    }
    const pend = {}; // id da requisição -> tipo (para saber qual resposta é qual)
    const parar = new AbortController();
    const falhou = (msg) => { conectandoRef.current = 0; setErro(msg); setStatus("erro"); };
    conectandoRef.current = Date.now(); comandosRef.current = {};
    (async () => {
      const guardada = cfgHaRef.current;
      // Com a configuração guardada (memória ou aparelho) tenta a casa já, sem esperar o Supabase.
      if (!guardada || (guardada.reler && !semNetRef.current)) {
        const lido = await (guardada ? Promise.race([lerCfgHA(), esperar(4000).then(() => false)]) : lerCfgHA());
        if (!ativo) return;
        // Rancho sem internet: o Supabase não responde, mas a configuração já lida ainda serve para o endereço local.
        if (lido === "sem") { falhou("Falta o endereço (com https) ou o token do Home Assistant no Supabase."); return; }
        if (!cfgHaRef.current) { falhou(lerCopia(eu?.id) ? "A chave da casa guardada neste celular não vale mais: ela foi trocada. Abra o app uma vez com internet para receber a nova."
          : "Sem internet para buscar a configuração da casa. Para abrir assim mesmo no Wi-Fi do rancho, ligue antes, com internet, a opção \"Usar sem internet\" no menu ⋮."); return; }
      }
      const cfg = cfgHaRef.current, { token, enderecos } = cfg;
      // Enquanto a pessoa não responde à pergunta do Chrome (rede local), entra pela nuvem e pergunta depois.
      const temLocal = enderecos.length > 1 && enderecos[0].onde === "Local";
      const perm = temLocal ? await permissaoRedeLocal() : "granted";
      if (!ativo) return;
      const pular = temLocal && (perm === "denied" || (perm === "prompt" && !localOkRef.current));
      let con;
      // Pergunta pendente: se a nuvem não atender, tenta o local assim mesmo e espera a pessoa responder.
      const ordem = !pular ? enderecos : [...enderecos.slice(1), ...(perm === "prompt" ? [{ ...enderecos[0], limite: 60000 }] : [])];
      if (pular && perm === "prompt" && semNetRef.current) ordem.reverse(); // sem internet a nuvem não adianta
      try { con = await conectarEmOrdem(ordem, token, parar.signal); }
      catch (e) {
        if (!ativo) return;
        if (!e.tokenRecusado) cfgHaRef.current = { ...cfgHaRef.current, reler: true }; // a próxima tentativa relê endereços e token
        else {
          if (cfgHaRef.current === cfg) { cfgHaRef.current = null; atualizarCopia(eu?.id, { ha: null }); } // a conferência por trás pode já ter trazido o novo
          if (cfg === guardada) { setTentativa((t) => t + 1); return; } // token trocado: busca o novo
        }
        falhou(e.tokenRecusado ? "O token foi recusado pelo Home Assistant. Gere um novo e atualize no Supabase."
          : semNetRef.current ? (perm === "denied" ? "Sem internet, e este aparelho não tem permissão para a rede local. Libere em: configurações do site > Rede local."
            : "Sem internet, e a casa não respondeu pela rede do rancho. Confira se está no Wi-Fi do rancho, com os dados móveis desligados.")
          : "Não consegui falar com a casa" + (temLocal ? " nem pela rede do rancho nem pela nuvem" : "") + ". Confira a internet deste aparelho; se ela estiver boa, a casa pode estar sem internet ou sem energia.");
        return;
      }
      if (!ativo) { try { con.ws.close(); } catch { /* ok */ } return; }
      ws = con.ws; wsRef.current = ws; baseUrlRef.current = con.base; conectandoRef.current = 0; setOnde(con.onde);
      const send = (o) => { const id = idRef.current++; const tipo = o.tipo; delete o.tipo; if (tipo) pend[id] = tipo; ws.send(JSON.stringify({ id, ...o })); };
      ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.type === "event" && assinaturasRef.current[m.id]) { assinaturasRef.current[m.id](m.event); return; }
        if (m.type === "pong" && pedidosRef.current[m.id]) { const resp = pedidosRef.current[m.id]; delete pedidosRef.current[m.id]; resp(m); return; }
        if (m.type === "result") {
          if (pedidosRef.current[m.id]) { const resp = pedidosRef.current[m.id]; delete pedidosRef.current[m.id]; resp(m); return; }
          const tipo = pend[m.id]; delete pend[m.id];
          const alvoCmd = comandosRef.current[m.id]; delete comandosRef.current[m.id];
          if (m.success === false) {
            if (tipo === "states") { setErro("Falha ao ler estados: " + (m.error?.message || "")); setStatus("erro"); }
            else if (ativo && !["areas", "devices", "entities"].includes(tipo)) {
              // Comando recusado: o cartão volta na hora ao estado real (sem a previsão do toque).
              if (alvoCmd) setOtim((o) => { const n = { ...o }; delete n[alvoCmd]; return n; });
              setAviso({ erro: true, texto: "Não consegui executar: " + (m.error?.message || "erro do Home Assistant") });
            }
            return;
          }
          if (tipo === "states") {
            const map = {};
            (m.result || []).forEach((s) => { if (acompanhar(s.entity_id, s.attributes)) map[s.entity_id] = { state: s.state, attributes: s.attributes || {}, mudou: Date.parse(s.last_changed) || null }; });
            if (ativo) { setEnts(map); setStatus("ok"); guardarEnts(map); guardarIdsHA(map); }
            return;
          }
          return;
        }
        if (m.type === "event" && m.event?.event_type === "state_changed") {
          const d = m.event.data;
          const dom = d?.entity_id ? d.entity_id.split(".")[0] : "";
          if (d?.entity_id && d.new_state && acompanhar(d.entity_id, d.new_state.attributes)) setEnts((p) => ({ ...p, [d.entity_id]: { state: d.new_state.state, attributes: d.new_state.attributes || {} } }));
        }
      };
      // Caiu (celular dormiu, trocou de rede...): reconecta sozinho, recomeçando pelo local.
      ws.onclose = () => { if (!ativo) return; setOnde(""); setTimeout(() => { if (ativo) setTentativa((t) => t + 1); }, 1500); };
      // 1ª vez neste aparelho: lista completa uma vez (para saber os nomes). Depois, só os usados.
      let temIds = false; try { temIds = !!localStorage.getItem("controleIdsHA"); } catch { /* ok */ }
      if (!temIds) send({ tipo: "states", type: "get_states" });
      setWsPronto((n) => n + 1);
      if (pular && perm === "prompt") procurarLocal(); // já entrou pela nuvem: agora o Chrome pode perguntar
    })();
    return () => { ativo = false; conectandoRef.current = 0; setOnde(""); parar.abort(); sondaRef.current?.abort(); try { ws && ws.close(); } catch { /* ok */ } };
  }, [tentativa, usarProxy]); // eslint-disable-line react-hooks/exhaustive-deps

  // Está na nuvem: o endereço do rancho responde? Então troca. A conferência abre e fecha sem mandar o token,
  // e a conexão boa só é trocada quando nada está em andamento (comando, pedido ou câmera ao vivo).
  const procurarLocal = async () => {
    const ws = wsRef.current, local = cfgHaRef.current?.enderecos.find((e) => e.onde === "Local");
    if (!local || sondaRef.current || baseUrlRef.current === local.base) return;
    const parar = new AbortController(); sondaRef.current = parar;
    try {
      if (!(await localResponde(local.base, parar.signal))) return;
      localOkRef.current = true;
      for (let i = 0; i < 10 && !parar.signal.aborted; i++) {
        const ocupado = Object.keys(comandosRef.current).length || Object.keys(pedidosRef.current).length || Object.keys(assinaturasRef.current).length > 1;
        if (!ocupado) { if (ws === wsRef.current && ws.readyState === 1) setTentativa((t) => t + 1); return; }
        await esperar(300);
      }
    } finally { if (sondaRef.current === parar) sondaRef.current = null; }
  };

  // Ao voltar para o app: atualiza na hora (intermediário) ou confere a conexão direta. Com o celular
  // em segundo plano a conexão pode "morrer calada" (parece aberta, mas não chega mais nada): aí o que
  // outra pessoa mudou (ex.: fechou a persiana) não aparecia. Agora: "ping" no HA; respondeu → relê
  // todos os estados; não respondeu em 4 s → reconecta. Também confere a cada 45 s com o app na tela.
  useEffect(() => {
    const conferir = (reler, trocouRede) => {
      if (document.visibilityState !== "visible") return;
      if (usarProxy) { if (reler) proxyRefresh.current?.(); return; }
      // Já está tentando os endereços: deixa terminar (a não ser que a rede tenha mudado no meio, ou travado).
      if (conectandoRef.current && !trocouRede && Date.now() - conectandoRef.current < 50000) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState > 1) { setTentativa((t) => t + 1); return; }
      if (ws.readyState !== 1) return; // ainda conectando
      pedirHA({ type: "ping" }, 4000)
        .then(() => { if (reler) { setWsPronto((n) => n + 1); procurarLocal(); } })
        .catch(() => setTentativa((t) => t + 1)); // a troca de "tentativa" fecha a conexão velha e abre outra
    };
    const aoVoltar = () => conferir(true);
    document.addEventListener("visibilitychange", aoVoltar);
    const t = setInterval(() => conferir(false), 45000);
    // Trocou de rede (chegou ou saiu do rancho). O "change" também dispara quando só muda a velocidade: aí ignora.
    const redeCel = navigator.connection; let tipoRede = redeCel?.type, tRede = null;
    const aoTrocarRede = () => { clearTimeout(tRede); tRede = setTimeout(() => conferir(true, true), 1500); }; // dá tempo de a rede nova firmar
    const aoMudarSinal = () => { if (redeCel.type !== tipoRede) { tipoRede = redeCel.type; if (tipoRede !== "none") aoTrocarRede(); } };
    window.addEventListener("online", aoTrocarRede); redeCel?.addEventListener?.("change", aoMudarSinal);
    return () => {
      document.removeEventListener("visibilitychange", aoVoltar); clearInterval(t); clearTimeout(tRede);
      window.removeEventListener("online", aoTrocarRede); redeCel?.removeEventListener?.("change", aoMudarSinal);
    };
  }, [usarProxy]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Só os aparelhos do app: subscribe_entities com a lista (estado inicial + mudanças) ----
  const usadosSet = new Set(equipamentos.map((q) => q.entity_id));
  const [naBarra] = useNaBarra();
  const idsPedir = configOk && idsHA ? [...new Set([...idsHA, ...usadosSet, CASCATA_DESLIGOU, ...ROBO_IDS, ...naBarra.map((x) => x.id)])].filter((id) => precisaDoHA(id, usadosSet)).sort() : null;
  const chavePedir = idsPedir ? idsPedir.join(",") : "";
  useEffect(() => {
    if (usarProxy || !wsPronto || !chavePedir) return;
    let base = null; // estado dos usados (formato do app)
    const cancelar = assinarHA({ type: "subscribe_entities", entity_ids: chavePedir.split(",") }, (ev) => {
      if (ev?.type === "error") { setErro("Falha ao ler estados: " + (ev.message || "")); setStatus("erro"); return; }
      const n = base ? { ...base } : {};
      Object.entries(ev?.a || {}).forEach(([id, v]) => { if (acompanhar(id, v.a)) n[id] = { state: v.s, attributes: v.a || {}, mudou: v.lc ? v.lc * 1000 : null }; });
      Object.entries(ev?.c || {}).forEach(([id, d]) => {
        const v = n[id]; if (!v) return;
        const at = { ...v.attributes, ...(d["+"]?.a || {}) }; (d["-"]?.a || []).forEach((k) => { delete at[k]; });
        n[id] = { state: d["+"]?.s ?? v.state, attributes: at, mudou: d["+"]?.lc ? d["+"].lc * 1000 : v.mudou };
      });
      (ev?.r || []).forEach((id) => { delete n[id]; });
      const primeiro = !base; base = n;
      setEnts(n);
      if (primeiro) { setStatus("ok"); setErro(""); guardarEnts(n); }
    });
    return () => { cancelar?.(); };
  }, [wsPronto, chavePedir, usarProxy]); // eslint-disable-line react-hooks/exhaustive-deps
  // Lista completa do HA: no Gerenciar (para vincular aparelho novo, com as áreas) e, por trás, 1x por dia
  // (para conhecer aparelhos novos do HA). Nunca trava a abertura da tela.
  useEffect(() => {
    if (usarProxy || !wsPronto || status !== "ok") return;
    let em = 0; try { em = Number(localStorage.getItem("controleIdsHAem")) || 0; } catch { /* ok */ }
    const gerenciar = modo === "gerenciar";
    if (!gerenciar && Date.now() - em < 24 * 3600e3) return;
    if (gerenciar && entsTodos && areas) return;
    let ativo = true;
    if (!gerenciar || !entsTodos) pedirHA({ type: "get_states" }, 60000).then((todos) => {
      if (!ativo) return;
      const map = {};
      (todos || []).forEach((st) => { if (acompanhar(st.entity_id, st.attributes)) map[st.entity_id] = { state: st.state, attributes: st.attributes || {} }; });
      guardarIdsHA(map);
      if (gerenciar) setEntsTodos(map);
    }).catch(() => { /* tenta de novo na próxima */ });
    if (gerenciar && !areas) Promise.all(["config/area_registry/list", "config/device_registry/list", "config/entity_registry/list"].map((type) => pedirHA({ type }, 60000)))
      .then(([ar, dv, en]) => {
        if (!ativo) return;
        const areaNome = {}; (ar || []).forEach((a) => { areaNome[a.area_id] = a.name; });
        const devArea = {}; (dv || []).forEach((d) => { if (d.area_id) devArea[d.id] = d.area_id; });
        const map = {};
        (en || []).forEach((x) => { const aid = x.area_id || (x.device_id ? devArea[x.device_id] : null); if (aid && areaNome[aid]) map[x.entity_id] = areaNome[aid]; });
        setAreas(map);
      }).catch(() => { /* sem áreas: a lista aparece sem o nome do cômodo */ });
    return () => { ativo = false; };
  }, [modo, wsPronto, status, usarProxy]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Segurar e arrastar PAVIMENTOS para mudar a ordem (só gestor) ----
  // Segura ~0,5 s (até vibrar) no título do pavimento → ele flutua seguindo o dedo; os outros
  // abrem vaga. Enquanto arrasta, todos ficam recolhidos (só os títulos) para caber na tela.
  const [arrPav, setArrPav] = useState(null); // { id, ordem, y, offY, left, w, h }
  const pavPress = useRef(null), pavTimer = useRef(null), pavLongo = useRef(false), pavRefs = useRef({});
  const pegarPav = () => {
    const p = pavPress.current; if (!p || arrPav) return;
    pavPress.current = null; clearTimeout(pavTimer.current); pavLongo.current = true;
    const r = p.el.getBoundingClientRect(); // título
    const cx = pavRefs.current[p.id]?.getBoundingClientRect() || r; // caixa do pavimento
    try { p.el.setPointerCapture?.(p.pid); } catch { /* ok */ }
    setArrPav({ id: p.id, ordem: pavimentos.map((x) => x.id), y: p.y, offY: p.y - cx.top, left: cx.left, w: cx.width, h: r.height + 14 });
  };
  const aoPressionarPav = (e, id) => {
    if (!souGestor || id === "__sem__" || arrPav) return;
    pavLongo.current = false;
    pavPress.current = { id, pid: e.pointerId, el: e.currentTarget, x: e.clientX, y: e.clientY };
    clearTimeout(pavTimer.current); pavTimer.current = setTimeout(pegarPav, 500);
  };
  const aoMoverPav = (e) => {
    if (!arrPav) {
      const p = pavPress.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) { clearTimeout(pavTimer.current); pavPress.current = null; } // era rolagem
      return;
    }
    const y = e.clientY;
    setArrPav((a) => {
      if (!a) return a;
      const outros = a.ordem.filter((id) => id !== a.id);
      let alvo = 0;
      for (const id of outros) { const el = pavRefs.current[id]; if (el) { const r = el.getBoundingClientRect(); if (y > r.top + r.height / 2) alvo++; } }
      const nova = outros.slice(); nova.splice(alvo, 0, a.id);
      return { ...a, y, ordem: nova.join() === a.ordem.join() ? a.ordem : nova };
    });
  };
  const aoSoltarPav = async () => {
    clearTimeout(pavTimer.current); pavPress.current = null;
    const a = arrPav; if (!a) return;
    setArrPav(null);
    setTimeout(() => { pavLongo.current = false; }, 0);
    if (a.ordem.join() === pavimentos.map((x) => x.id).join()) return;
    setPavimentos((lista) => a.ordem.map((id, i) => ({ ...lista.find((x) => x.id === id), ordem: i })).filter((x) => x.id)); // já mostra na nova ordem
    const res = await Promise.all(a.ordem.map((id, i) => supabase.from("pavimentos").update({ ordem: i }).eq("id", id)));
    if (res.some((r) => r.error)) setAviso({ erro: true, texto: "Não consegui salvar a nova ordem dos pavimentos." });
    carregarConfig();
  };
  useEffect(() => () => clearTimeout(pavTimer.current), []);
  // Enquanto arrasta, a tela não rola junto com o dedo.
  useEffect(() => {
    if (!arrPav) return;
    const barrar = (ev) => ev.preventDefault();
    document.addEventListener("touchmove", barrar, { passive: false });
    return () => document.removeEventListener("touchmove", barrar);
  }, [!!arrPav]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Segurar e arrastar CÔMODOS dentro do pavimento (só gestor) ----
  // Mesmo jeito dos pavimentos: segura ~0,5 s no título do cômodo, ele flutua e os outros abrem vaga.
  // Enquanto arrasta, os cômodos ficam recolhidos (só os títulos).
  const [arrAmb, setArrAmb] = useState(null); // { id, pavId, ordem, y, offY, left, w, h }
  const ambPress = useRef(null), ambTimer = useRef(null), ambLongo = useRef(false), ambRefs = useRef({});
  const pegarAmb = () => {
    const p = ambPress.current; if (!p || arrAmb) return;
    ambPress.current = null; clearTimeout(ambTimer.current); ambLongo.current = true;
    const r = ambRefs.current[p.id]?.getBoundingClientRect() || p.el.getBoundingClientRect(); // caixa do cômodo
    try { p.el.setPointerCapture?.(p.pid); } catch { /* ok */ }
    setArrAmb({ id: p.id, pavId: p.pavId, ordem: p.ordem, y: p.y, offY: p.y - r.top, left: r.left, w: r.width, h: r.height });
  };
  const aoPressionarAmb = (e, id, pavId, ordem) => {
    if (!souGestor || arrAmb || arrPav) return;
    e.stopPropagation(); // não deixa o pavimento "pegar" junto
    ambLongo.current = false;
    ambPress.current = { id, pavId, ordem, pid: e.pointerId, el: e.currentTarget, x: e.clientX, y: e.clientY };
    clearTimeout(ambTimer.current); ambTimer.current = setTimeout(pegarAmb, 500);
  };
  const aoMoverAmb = (e) => {
    if (!arrAmb) {
      const p = ambPress.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) { clearTimeout(ambTimer.current); ambPress.current = null; } // era rolagem
      return;
    }
    const y = e.clientY;
    setArrAmb((a) => {
      if (!a) return a;
      const outros = a.ordem.filter((id) => id !== a.id);
      let alvo = 0;
      for (const id of outros) { const el = ambRefs.current[id]; if (el) { const r = el.getBoundingClientRect(); if (y > r.top + r.height / 2) alvo++; } }
      const nova = outros.slice(); nova.splice(alvo, 0, a.id);
      return { ...a, y, ordem: nova.join() === a.ordem.join() ? a.ordem : nova };
    });
  };
  const aoSoltarAmb = async () => {
    clearTimeout(ambTimer.current); ambPress.current = null;
    const a = arrAmb; if (!a) return;
    setArrAmb(null);
    setTimeout(() => { ambLongo.current = false; }, 0);
    const antes = ambientes.filter((x) => x.pavimento_id === (a.pavId === "__sem__" ? null : a.pavId)).sort((x, y) => x.ordem - y.ordem).map((x) => x.id);
    if (a.ordem.join() === antes.join()) return;
    setAmbientes((lista) => lista.map((x) => (a.ordem.includes(x.id) ? { ...x, ordem: a.ordem.indexOf(x.id) } : x))); // já mostra na nova ordem
    const res = await Promise.all(a.ordem.map((id, i) => supabase.from("ambientes").update({ ordem: i }).eq("id", id)));
    if (res.some((r) => r.error)) setAviso({ erro: true, texto: "Não consegui salvar a nova ordem dos cômodos." });
    carregarConfig();
  };
  useEffect(() => () => clearTimeout(ambTimer.current), []);
  useEffect(() => {
    if (!arrAmb) return;
    const barrar = (ev) => ev.preventDefault();
    document.addEventListener("touchmove", barrar, { passive: false });
    return () => document.removeEventListener("touchmove", barrar);
  }, [!!arrAmb]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Desligar tudo de um pavimento/cômodo: um aparelho por vez, 600 ms entre cada ----
  const desligarTudo = async (itens, nivel) => {
    const alvo = achatar(itens).filter((e) => ehDesligavel(e) && estaLigado(e) && !e.alheio); // som/TV de outra pessoa fica
    if (!alvo.length) return;
    const ok = await Dialog.confirm({ titulo: "Desligar tudo", mensagem: `Tem certeza que quer desligar tudo em ${nivel}? (${alvo.length} ${alvo.length === 1 ? "aparelho ligado" : "aparelhos ligados"})`, okLabel: "Desligar tudo", perigo: true });
    if (!ok) return;
    for (let i = 0; i < alvo.length; i++) {
      if (alvo[i].tipo === "alexa") ligarAlexa(alvo[i], false, enviar);
      else if (alvo[i].zonasComodo || alvo[i].receiver) acionarZonas(alvo[i], false, enviar);
      else if (alvo[i].tipo === "ar") desligarAr(alvo[i], enviar);
      else { const [dom, serv] = servicoDesligar(alvo[i]); enviar(dom, serv, alvo[i].id); }
      if (i < alvo.length - 1) await new Promise((r) => setTimeout(r, 600));
    }
  };

  // Estado mostrado = real + o que o toque prevê, enquanto o HA não informar mudança.
  const entsVis = React.useMemo(() => {
    const ids = Object.keys(otim); if (!ids.length) return ents;
    const agora = Date.now(); const out = { ...ents };
    ids.forEach((id) => {
      const o = otim[id], v = ents[id];
      if (!v || agora > o.ate || assinatura(v) !== o.base) return;
      out[id] = { ...v, ...(o.patch.state != null ? { state: o.patch.state } : {}), attributes: { ...v.attributes, ...(o.patch.attributes || {}) } };
    });
    return out;
  }, [ents, otim]);
  // Limpa previsões vencidas ou já confirmadas/substituídas pelo HA.
  useEffect(() => {
    const ids = Object.keys(otim); if (!ids.length) return;
    const agora = Date.now();
    const vivos = ids.filter((id) => ents[id] && agora <= otim[id].ate && assinatura(ents[id]) === otim[id].base);
    if (vivos.length !== ids.length) { setOtim((o) => Object.fromEntries(Object.entries(o).filter(([id]) => vivos.includes(id)))); return; }
    const prox = Math.min(...vivos.map((id) => otim[id].ate)) - agora;
    const t = setTimeout(() => setOtim((o) => ({ ...o })), Math.max(50, prox + 10));
    return () => clearTimeout(t);
  }, [ents, otim]);
  const preverToque = (service, entityId, data) => {
    const v = entsVis[entityId]; const patch = previsto(service, v, data || {});
    if (!patch || !ents[entityId]) return;
    // Encadeia toques rápidos (ex.: Vol + várias vezes) sobre a última previsão.
    const atual = otim[entityId];
    const base = atual && assinatura(ents[entityId]) === atual.base ? atual.base : assinatura(ents[entityId]);
    const junto = atual && base === atual.base
      ? { state: patch.state ?? atual.patch.state, attributes: { ...(atual.patch.attributes || {}), ...(patch.attributes || {}) } }
      : patch;
    setOtim((o) => ({ ...o, [entityId]: { patch: junto, base, ate: Date.now() + OTIMISTA_MS } }));
  };

  // As persianas 1–11 nem sempre avisam o HA quando a Persiana 0 move todas: o app mostra
  // "abrindo/fechando" e, depois de ~25 s, "aberta/fechada", e guarda isso por até 10 min
  // (ou até o HA informar outro estado para aquela persiana).
  const preverEstados = (lista) => {
    const agora = Date.now();
    setOtim((o) => {
      const n = { ...o };
      lista.forEach(([id, mov]) => { if (ents[id]) n[id] = { patch: { state: mov }, base: assinatura(ents[id]), ate: agora + 25000 }; });
      return n;
    });
    setTimeout(() => setOtim((o) => {
      const n = { ...o };
      lista.forEach(([id, , fim]) => { if (ents[id] && n[id] && n[id].patch.state !== fim) n[id] = { patch: { state: fim }, base: n[id].base, ate: Date.now() + 10 * 60000 }; });
      return n;
    }), 25000);
  };

  // ---- Guarda quem tocou (só o que liga, desliga, abre ou fecha), para "Quem ligou e desligou" ----
  // Sem internet, ou sem a tabela no banco, o comando vale do mesmo jeito: só fica sem o nome.
  const registrarToque = (domain, service, entityId, data) => {
    let ligou = null; // null = não dá para saber daqui (posição da cortina, troca de fonte, infravermelho)
    if (domain === "remote") { entityId = TVS_COM_CONTROLE.find((t) => t.ir?.entity === entityId)?.tv; if (!entityId) return; } // TV que liga pelo infravermelho
    else {
      if (!temHistorico(entityId)) return;
      const v = entsVis[entityId];
      ligou = service === "unlock" ? true : service === "lock" ? false : ligado(entityId, previsto(service, v, data || {})?.state);
      if (ligou == null ? !/^(set_cover_position|select_source|play_media)$/.test(service) : ligou === ligado(entityId, v?.state)) return; // volume, pausa… não ligam nada
    }
    supabase.rpc("registrar_acionamento", { p_entity: entityId, p_ligou: ligou }).then(() => {}, () => {});
  };

  // ---- Envia um comando ao Home Assistant ----
  const enviar = (domain, service, entityId, serviceData) => {
    const eq = equipamentos.find((q) => q.entity_id === entityId);
    if ((service === "turn_on" || service === "toggle") && ehCascata(entityId, eq?.nome || ents[entityId]?.attributes?.friendly_name)) {
      const falta = faltaCascata(ents[entityId], ents[CASCATA_DESLIGOU]);
      if (falta > 0) { setAviso({ erro: true, texto: `A cascata foi desligada há pouco e os canos ainda estão esvaziando. Para ligar de novo, ${faltaTexto(falta)}.` }); return; }
    }
    preverToque(service, entityId, serviceData);
    if (usarProxy) {
      setAviso({ texto: "Comando enviado…" });
      pedirControle(eu, { acao: "servico", domain, service, entity_id: entityId, data: serviceData || {} }).then(async ({ error }) => {
        if (error) {
          setOtim((o) => { const n = { ...o }; delete n[entityId]; return n; }); // não deu: volta a mostrar o estado real
          let msg = ""; try { msg = (await error.context.json())?.error || ""; } catch { /* sem corpo */ } setAviso({ erro: true, texto: "Não consegui executar: " + (msg || error.naPonte || error.message) }); return;
        }
        registrarToque(domain, service, entityId, serviceData);
        setTimeout(() => proxyRefresh.current?.(), 400);  // mostra o novo estado logo
        setTimeout(() => proxyRefresh.current?.(), 1800); // e de novo (persiana e ar demoram)
      });
      setTimeout(() => setAviso((a) => (a && !a.erro ? null : a)), 2000);
      return;
    }
    const ws = wsRef.current;
    if (!ws || ws.readyState !== 1) {
      setOtim((o) => { const n = { ...o }; delete n[entityId]; return n; }); // não foi: mostra o estado real
      setAviso({ erro: true, texto: status === "carregando" ? "Ainda conectando à casa… toque de novo em alguns segundos." : "A conexão com a casa caiu. Reconectando… toque de novo em alguns segundos." });
      if (status !== "carregando" && !conectandoRef.current && (!ws || ws.readyState > 1)) setTentativa((t) => t + 1);
      return;
    }
    const idCmd = idRef.current++;
    comandosRef.current[idCmd] = entityId;
    // midea_ac_lan.set_attribute (LED do ar) recusa entity_id: vai só com os dados (device_id).
    ws.send(JSON.stringify({ id: idCmd, type: "call_service", domain, service, ...(domain === "midea_ac_lan" ? {} : { target: { entity_id: entityId } }), service_data: serviceData || {} }));
    registrarToque(domain, service, entityId, serviceData);
    setAviso({ texto: "Comando enviado…" });
    setTimeout(() => setAviso((a) => (a && !a.erro ? null : a)), 2000);
  };

  // ---- Grava configuração (só gestor; o banco também exige a permissão) ----
  const salvar = async (p, okTxt) => {
    const { error } = await p;
    if (error) { setAviso({ erro: true, texto: "Não consegui salvar: " + error.message }); return; }
    await carregarConfig();
    if (okTxt) { setAviso({ texto: okTxt }); setTimeout(() => setAviso((a) => (a && !a.erro ? null : a)), 2200); }
  };
  const cbs = {
    onAlternar: (id) => enviar("homeassistant", "toggle", id),
    onCriarPav: (nome) => salvar(supabase.from("pavimentos").insert({ nome, ordem: pavimentos.length }), "Pavimento criado"),
    onRenomearPav: (id, nome) => salvar(supabase.from("pavimentos").update({ nome }).eq("id", id)),
    onExcluirPav: (id) => salvar(supabase.from("pavimentos").delete().eq("id", id), "Pavimento excluído"),
    onCriarAmb: (pavimentoId, nome) => salvar(supabase.from("ambientes").insert({ nome, pavimento_id: pavimentoId, ordem: ambientes.filter((a) => a.pavimento_id === pavimentoId).length }), "Cômodo criado"),
    onRenomearAmb: (id, nome) => salvar(supabase.from("ambientes").update({ nome }).eq("id", id)),
    onExcluirAmb: (id) => salvar(supabase.from("ambientes").delete().eq("id", id), "Cômodo excluído"),
    onMoverAmb: (id, pavimentoId) => salvar(supabase.from("ambientes").update({ pavimento_id: pavimentoId }).eq("id", id)),
    onVisitanteAmb: (id, liberar) => salvar(supabase.from("ambientes").update({ visitante: liberar }).eq("id", id), liberar ? "Liberado para visitantes" : "Escondido dos visitantes"),
    onAddEquip: (ambienteId, entityId, sug) => salvar(supabase.from("controle_equipamentos").insert({ ambiente_id: ambienteId, entity_id: entityId, tipo: sug?.tipo || tipoSugerido(entityId), nome: sug?.nome || null, ordem: equipamentos.filter((q) => q.ambiente_id === ambienteId).length }), "Aparelho adicionado"),
    onTipoEquip: (id, tipo) => salvar(supabase.from("controle_equipamentos").update({ tipo }).eq("id", id)),
    onNomeEquip: (id, nome) => salvar(supabase.from("controle_equipamentos").update({ nome: nome || null }).eq("id", id)),
    onDelEquip: (id) => salvar(supabase.from("controle_equipamentos").delete().eq("id", id)),
    onMoverEquip: (id, ambienteId) => salvar(supabase.from("controle_equipamentos").update({ ambiente_id: ambienteId }).eq("id", id), "Aparelho trazido para este cômodo"),
    onReordenar: async (idsTela0) => {
      const expandir = (lista) => lista.flatMap((id) => gruposRef.current[id] || [id]);
      const idsTela = expandir(idsTela0);
      // O som ligado aparece em 1º só enquanto toca: ao salvar, ele volta para a posição que tinha.
      const prim = expandir(idsTela0.slice(0, 1));
      const somOn = prim.some((id) => { const q = equipamentos.find((x) => x.id === id); return q && ehZonaAAT(q.entity_id) && entsVis[q.entity_id]?.state === "on"; });
      const ids = somOn ? (() => {
        const resto = expandir(idsTela0.slice(1));
        const antes = equipamentos.filter((x) => resto.includes(x.id) || prim.includes(x.id)).sort((x, y) => x.ordem - y.ordem).map((x) => x.id);
        const pos = Math.min(antes.findIndex((id) => prim.includes(id)), resto.length); resto.splice(pos, 0, ...prim); return resto;
      })() : idsTela;
      try { await Promise.all(ids.map((id, i) => supabase.from("controle_equipamentos").update({ ordem: i }).eq("id", id))); }
      catch { setAviso({ erro: true, texto: "Não consegui salvar a nova ordem." }); }
      await carregarConfig();
    },
    // Cartão de grupo (id inventado): grava o tamanho nos aparelhos de dentro.
    onTamanho: (id, tam) => salvar(supabase.from("controle_equipamentos").update({ tamanho: tam === "g" ? "g" : "p" }).in("id", gruposRef.current[id] || [id])),
    onRotulo: (id, chave, valor) => {
      const q = equipamentos.find((x) => x.id === id);
      const rot = { ...(q?.rotulos || {}) };
      if (valor && valor.trim()) rot[chave] = valor.trim(); else delete rot[chave];
      return salvar(supabase.from("controle_equipamentos").update({ rotulos: rot }).eq("id", id));
    },
  };

  // ---- Monta a lista para o modo "usar" (pavimento -> cômodo -> aparelhos) ----
  const meuSpotify = spotifyDaPessoa(entsVis, eu?.nome, eu?.spotifyEntity);
  // Alexa desligada pela chave: a música fica pausada e o cartão desligado até ligar de novo
  // (ou até a música voltar a tocar por outro caminho).
  const [alexaOff, setAlexaOff] = useState(() => { try { return JSON.parse(localStorage.getItem("alexaDesligada") || "[]"); } catch { return []; } });
  const marcarAlexa = (id, off) => setAlexaOff((l) => {
    const n = off ? [...new Set([...l, id])] : l.filter((x) => x !== id);
    try { localStorage.setItem("alexaDesligada", JSON.stringify(n)); } catch { /* ok */ }
    return n;
  });
  const [alexaArmada, setAlexaArmada] = useState([]); // cartões ligados esperando escolher Quarto/Banheiro
  const spState = meuSpotify ? entsVis[meuSpotify]?.state : null;
  useEffect(() => { if (spState === "playing" && alexaOff.length) { setAlexaOff([]); try { localStorage.setItem("alexaDesligada", "[]"); } catch { /* ok */ } } }, [spState]); // eslint-disable-line react-hooks/exhaustive-deps
  // Com o Spotify parado, o HA só aceita "escolher o aparelho"; tocar/play_media só depois que o
  // Spotify conecta nele. Então: escolhe o aparelho, espera o estado mostrar a conexão e segue.
  // Estado real do HA (sem a previsão do toque): para esperar o ar ligar de verdade.
  const entsReaisRef = useRef(ents); entsReaisRef.current = ents; _estadoHA.atual = ents;
  const quandoLigado = (id, fn) => {
    const t0 = Date.now();
    const ver = () => { const st = entsReaisRef.current[id]?.state; if (st && !["off", "unavailable", "unknown"].includes(st)) { fn(); return; } if (Date.now() - t0 < 25000) setTimeout(ver, 1000); };
    setTimeout(ver, 1500);
  };
  const entsRef = useRef(entsVis);
  entsRef.current = entsVis;
  const bat = entsVis[BATERIA_PORTA.sensor]?.state;
  const nivelPorta = bat != null && bat !== "" && !isNaN(Number(bat)) ? Number(bat) : null; // "unknown"/"unavailable" = sem leitura
  const agua = entsVis[CAIXA_AGUA.sensor]?.state;
  const nivelAgua = agua != null && agua !== "" && !isNaN(Number(agua)) ? Number(agua) : null; // sem leitura = não avisa
  const ocorrenciaAgua = useRef(null); // id da ocorrência que está sendo mostrada
  // Só com leitura ao vivo: o nível guardado de outro dia encerraria (ou abriria) o aviso de todo mundo.
  const faixaAgua = status !== "ok" || nivelAgua == null ? null : nivelAgua < CAIXA_AGUA.limite ? "baixa" : nivelAgua > CAIXA_AGUA.recupera ? "ok" : "meio";
  useEffect(() => {
    if (faixaAgua === "ok") { supabase.rpc("fechar_ocorrencia", { p_tipo: "caixa_agua" }).then(() => {}); setAvisoAgua(null); return; } // sem o .then o Supabase NÃO envia o pedido
    if (faixaAgua !== "baixa" || !eu?.id) return;
    (async () => {
      const { data: id, error } = await supabase.rpc("abrir_ocorrencia", { p_tipo: "caixa_agua" });
      if (error || !id) return; // sem a tabela (SQL não rodado): não avisa
      const { data: vi } = await supabase.from("avisos_dispensa").select("ocorrencia").eq("ocorrencia", id).eq("user_id", eu.id).maybeSingle();
      if (!vi) { ocorrenciaAgua.current = id; setAvisoAgua(nivelAgua); }
    })();
  }, [faixaAgua]); // eslint-disable-line react-hooks/exhaustive-deps
  const fecharAvisoAgua = () => {
    const id = ocorrenciaAgua.current; setAvisoAgua(null);
    if (id && eu?.id) supabase.from("avisos_dispensa").insert({ ocorrencia: id, user_id: eu.id }).then(() => {});
  };
  const tarefaPilhas = useRef(false);
  useEffect(() => {
    if (nivelPorta == null) return;
    const chave = "bateriaPortaAvisoDia";
    if (nivelPorta > BATERIA_PORTA.recupera) { try { localStorage.removeItem(chave); } catch { /* ok */ } return; }
    if (nivelPorta > BATERIA_PORTA.limite) return;
    let dia = null; try { dia = localStorage.getItem(chave); } catch { /* ok */ }
    if (dia !== hojeISO()) { setAvisoBateria(nivelPorta); try { localStorage.setItem(chave, hojeISO()); } catch { /* ok */ } }
    if (tarefaPilhas.current) return;
    tarefaPilhas.current = true;
    (async () => {
      const { data: abertas } = await supabase.from("tarefas").select("id").eq("titulo", BATERIA_PORTA.titulo).neq("status", "concluida").limit(1);
      if (!abertas || abertas.length) return; // já existe (ou não deu para conferir)
      const { data: pessoas } = await supabase.from("perfis").select("id, nome").eq("ativo", true);
      const resp = (pessoas || []).find((x) => norm(x.nome).startsWith(BATERIA_PORTA.responsavel));
      await supabase.from("tarefas").insert({
        titulo: BATERIA_PORTA.titulo, descricao: `A bateria da fechadura da Porta da Frente está em ${nivelPorta}%. Comprar 4 pilhas AA e trocar.`,
        responsavel_id: resp?.id || null, criado_por_id: eu?.id || null, tipo: "unica", data: hojeISO(), status: "pendente",
        intervalo_semanas: 1, dias: [], imagens: [], eh_compra: false, dar_entrada: true,
      });
    })();
  }, [nivelPorta]); // eslint-disable-line react-hooks/exhaustive-deps
  // Mesa XR18: o app NÃO mexe mais nela sozinho (reconectar a integração e desligar depois de
  // 30 min foram tirados: estavam derrubando a conexão da mesa). Só liga o plug ao escolher a TV.
  const conectarSpotify = (spId, connect, depois) => {
    if (!spId || !connect) return;
    enviar("media_player", "select_source", spId, { source: connect });
    setAviso({ texto: "Conectando o Spotify…" });
    const t0 = Date.now();
    const checar = () => {
      const v = entsRef.current[spId];
      const f = Number(v?.attributes?.supported_features) || 0;
      const pronto = v && v.attributes?.source === connect && (["playing", "paused"].includes(v.state) || (f & (1 | 512 | 16384)) !== 0);
      if (pronto) { setAviso(null); depois(v); return; }
      if (Date.now() - t0 > 25000) { setAviso(null); abrirSpotify(); return; } // não conectou: abre o Spotify para escolher o aparelho
      setTimeout(checar, 700);
    };
    setTimeout(checar, 700);
  };
  // Tira o Spotify do grupo de Alexas e deixa só numa. O multiambiente da Alexa "segura" a música no
  // grupo (e às vezes a puxa de volta segundos depois), então: pausa → passa por um degrau fora do
  // grupo (streamer do Térreo) → vai para a Alexa → toca. Depois vigia por 40 s; se o grupo voltar,
  // refaz uma vez. Enquanto isso a chave do cartão fica desligada (não pisca).
  const [saindoGrupo, setSaindoGrupo] = useState(null); // destino escolhido, enquanto sai do grupo
  const sairDoGrupo = (spId, membro, grupo) => {
    const espera = (ms) => new Promise((r) => setTimeout(r, ms));
    const fonte = () => entsRef.current[spId]?.attributes?.source;
    const passo = async () => {
      enviar("media_player", "media_pause", spId); await espera(1500);
      const degrau = (entsRef.current[spId]?.attributes?.source_list || []).find((x) => norm(x) === "som terreo");
      if (degrau) { enviar("media_player", "select_source", spId, { source: degrau }); await espera(1500); }
      enviar("media_player", "select_source", spId, { source: membro }); await espera(2500);
      if (entsRef.current[spId]?.state !== "playing") enviar("media_player", "media_play", spId); // escolheu onde tocar: toca
    };
    setSaindoGrupo(membro);
    setAviso({ texto: "Mudando onde a música toca…" });
    (async () => {
      await passo();
      setAviso(null);
      let refez = false;
      for (let i = 0; i < 8; i++) {
        await espera(5000);
        if (fonte() !== grupo) continue;
        if (refez) { setAviso({ erro: true, texto: "A Alexa voltou para o grupo sozinha. Escolha a Alexa no app do Spotify." }); break; }
        refez = true; await passo();
      }
      setSaindoGrupo(null);
    })();
  };
  // As 6 zonas do amplificador AAT (nome = cômodo, como estão no HA), para "Sincronizar ambientes".
  const nZona = (id) => Number(String(id).split("_").pop()) || 0;
  const tonsAAT = Object.fromEntries(Object.entries(entsVis).filter(([id]) => ehTomAAT(id)));
  // Zonas que estão com outra pessoa (cartão do cômodo com dono que não sou eu): desligar o meu
  // som não desliga essas, mesmo tocando a mesma fonte (no Térreo todas ligam no Som Térreo).
  const zonasDeOutros = new Set();
  [...new Set(equipamentos.filter((q) => ehZonaAAT(q.entity_id)).map((q) => q.ambiente_id))].forEach((amb) => {
    const linhas = equipamentos.filter((q) => q.ambiente_id === amb && ehZonaAAT(q.entity_id));
    const ses = linhas.map((q) => sessoes[q.id]).find(Boolean); // cômodo com 2 zonas: a sessão fica na 1ª
    if (ses && !(ses.participantes || []).includes(eu?.id)) linhas.forEach((q) => zonasDeOutros.add(q.entity_id));
  });
  const zonasAAT = Object.keys(entsVis).filter(ehZonaAAT).sort((x, y) => nZona(x) - nZona(y)).map((id) => {
    const v = entsVis[id], st = v?.state;
    return { id, tipo: "tv", nome: v?.attributes?.friendly_name || id, state: st, attributes: v?.attributes || {}, disponivel: st != null && !["unavailable", "unknown"].includes(st), deOutro: zonasDeOutros.has(id) };
  });
  // Pergunta algo ao HA e espera a resposta (só na conexão direta da família).
  // Assinatura no HA (vários eventos com o mesmo id, ex.: WebRTC da câmera). Devolve a função de cancelar.
  const assinarHA = (msg, onEvento) => {
    const ws = wsRef.current;
    if (usarProxy || !ws || ws.readyState !== 1) return null;
    const id = idRef.current++;
    assinaturasRef.current[id] = onEvento;
    pedidosRef.current[id] = (m) => { if (m.success === false) { delete assinaturasRef.current[id]; onEvento({ type: "error", message: m.error?.message }); } };
    ws.send(JSON.stringify({ id, ...msg }));
    return () => {
      delete assinaturasRef.current[id]; delete pedidosRef.current[id];
      try { if (ws.readyState === 1) ws.send(JSON.stringify({ id: idRef.current++, type: "unsubscribe_events", subscription: id })); } catch { /* ok */ }
    };
  };
  const pedirHA = (msg, espera = 12000) => new Promise((resolve, reject) => {
    const ws = wsRef.current;
    if (usarProxy || !ws || ws.readyState !== 1) { reject(new Error("Sem conexão direta com a casa.")); return; }
    const id = idRef.current++;
    pedidosRef.current[id] = (m) => (m.success === false ? reject(new Error(m.error?.message || "erro do Home Assistant")) : resolve(m.result));
    ws.send(JSON.stringify({ id, ...msg }));
    setTimeout(() => { if (pedidosRef.current[id]) { delete pedidosRef.current[id]; reject(new Error("O Home Assistant demorou para responder.")); } }, espera);
  });
  const mkEquip = (row) => {
    if (row.tipo === "alexa") {
      // Qual Spotify comanda este cartão: o da pessoa, se enxerga as Echos dele; senão o da casa.
      const cfgA0 = ALEXA_CARTOES[row.entity_id];
      const nomesCartao = [...(cfgA0?.alexas || []).flatMap(([, n]) => n), ...(cfgA0?.grupos || []).flatMap(([n]) => n), ...(ALEXAS[row.entity_id] || [row.nome])];
      const enxerga = (id) => { const lista = (entsVis[id]?.attributes?.source_list || []).map(norm); return nomesCartao.filter((n) => lista.includes(norm(n))).length; };
      const spId = meuSpotify && (!entsVis[SPOTIFY_CASA] || enxerga(meuSpotify) >= enxerga(SPOTIFY_CASA)) ? meuSpotify : (entsVis[SPOTIFY_CASA] ? SPOTIFY_CASA : meuSpotify);
      const sp = spId ? entsVis[spId] : null;
      const cfgA = ALEXA_CARTOES[row.entity_id];
      const alexas = (cfgA?.alexas || [["Aqui", ALEXAS[row.entity_id] || [row.nome]]]).map(([rotulo, nomes]) => ({ rotulo, connect: acharConnect(sp, nomes) }));
      const grupos = (cfgA?.grupos || []).map(([nomes, membros]) => ({ connect: acharConnect(sp, nomes), membros })).filter((x) => x.connect);
      // Cada conta do Spotify enxerga Alexas diferentes: vale a 1ª que aparecer (ou um grupo).
      const connect = alexas.find((x) => x.connect)?.connect || grupos[0]?.connect || null;
      // Saindo do grupo, vale o destino escolhido (o Spotify demora a informar).
      const fonte = saindoGrupo || sp?.attributes?.source;
      const tocandoSp = !!sp && ["playing", "paused"].includes(sp.state);
      const iSo = alexas.findIndex((x) => x.connect && x.connect === fonte);
      const ativos = iSo >= 0 ? [iSo] : (grupos.find((x) => x.connect === fonte)?.membros || []);
      const aquiFonte = ativos.length > 0;
      const aqui = tocandoSp && aquiFonte && !(sp.state === "paused" && alexaOff.includes(row.entity_id));
      const armado = alexaArmada.includes(row.entity_id) && !alexaOff.includes(row.entity_id);
      const tocandoAqui = aqui && (sp.state === "playing" || !!saindoGrupo);
      return { dbId: row.id, id: row.entity_id, tipo: "alexa", nome: row.nome || "Alexa", rotulos: row.rotulos || {}, tamanho: "g",
        state: aqui ? sp.state : armado ? "paused" : "idle", attributes: aqui ? sp.attributes : {}, disponivel: true, soArmado: !aqui && armado,
        spotify: spId, pelaCasa: !!spId && spId !== meuSpotify, connect, alexas, grupos, multi: alexas.length > 1, fonteSp: sp?.attributes?.source, tocandoSp, aquiFonte, conectarSpotify, sairDoGrupo,
        chaves: alexas.map((x, i) => ({ rotulo: x.rotulo, disponivel: !!x.connect, on: tocandoAqui && ativos.includes(i) })),
        avisar: (texto) => setAviso({ erro: true, texto }),
        armar: (on) => setAlexaArmada((l) => (on ? [...new Set([...l, row.entity_id])] : l.filter((x) => x !== row.entity_id))),
        marcarDesligada: (off) => marcarAlexa(row.entity_id, off),
        pedirHA: usarProxy ? null : pedirHA, baseUrl: baseUrlRef.current };
    }
    const tvc = TV_CONTROLE[row.entity_id];
    const live = entsVis[tvc ? tvc.tv : row.entity_id];
    const state = tvc && (!live || ["unavailable", "unknown"].includes(live.state)) ? "off" : live?.state; // TV sem rede = desligada
    return {
      // Visitante: fechadura e portão aparecem só para ver (o intermediário também barra).
      dbId: row.id, id: tvc ? tvc.tv : row.entity_id,
      tipo: row.entity_id === LAREIRA.sw ? "lareira" : eu?.papel === "visitante" && (row.tipo === "fechadura" || row.entity_id === PORTAO_ID) ? "sensor" : row.tipo,
      ...(row.entity_id === LAREIRA.sw ? { lareira: Object.fromEntries(Object.entries(LAREIRA).map(([k, id]) => [k, entsVis[id]])) } : {}),
      ...(tvc ? { controleTv: tvc, abrirControle: () => { topoDoCabecalho(); setTvAberta(tvc); } } : {}),
      ...(RECEIVERS_SOM[row.entity_id] ? { receiver: RECEIVERS_SOM[row.entity_id], spotify: meuSpotify, conectarSpotify, tvNaSala: tvLigada(entsVis[RECEIVERS_SOM[row.entity_id].tvId]) } : {}),
      nome: row.nome || live?.attributes?.friendly_name || row.entity_id,
      state, attributes: live?.attributes || {}, rotulos: row.rotulos || {}, tamanho: row.tamanho === "g" ? "g" : "p",
      // Persiana por RF (só comando, sem retorno): o HA mostra o estado como "unknown",
      // mas ela É controlável. Então fica disponível desde que o aparelho exista no HA e
      // não esteja offline ("unavailable") — não exige um estado aberto/fechado conhecido.
      disponivel: row.tipo === "botao" ? state != null && state !== "unavailable"
        : row.tipo === "persiana" ? !!live && state !== "unavailable"
        : state != null && !["unavailable", "unknown", "none", ""].includes(state),
      streamer: ehZonaAAT(row.entity_id) ? vincularStreamer(live) : RECEIVERS_SOM[row.entity_id] ? streamerSpotify(RECEIVERS_SOM[row.entity_id]) : null,
      zonas: ehZonaAAT(row.entity_id) ? zonasAAT : null,
      ...(row.tipo === "ar" ? { quandoLigado: (fn) => quandoLigado(row.entity_id, fn), led: ledDoAr(row.entity_id, live?.attributes, entsVis) } : {}),
      tons: ehZonaAAT(row.entity_id) ? tonsAAT : null,
      mesa: ehZonaAAT(row.entity_id) ? { cfg: MESA_TV, ents: Object.fromEntries(MESA_IDS.map((id) => [id, entsVis[id]])) } : null,
    };
  };
  // Receiver com HEOS/Bluetooth: a música que aparece e os botões vêm do Spotify da pessoa
  // (o Spotify comanda o aparelho em que estiver tocando, inclusive o celular no Bluetooth).
  function streamerSpotify(cfg) {
    if (!meuSpotify) return null;
    const v = entsVis[meuSpotify];
    return { id: meuSpotify, tipo: "tv", nome: "Spotify", state: v?.state, attributes: v?.attributes || {},
      disponivel: !!v && !["unavailable", "unknown"].includes(v.state), semSinal: !v,
      spotify: meuSpotify, connect: cfg.connect, spotifyEnt: v, conectarSpotify, pedirHA: usarProxy ? null : pedirHA, baseUrl: baseUrlRef.current,
      qualquerFonte: true };
  }
  function vincularStreamer(zona) {
    const fonte = zona?.attributes?.source, sid = STREAMER_DA_FONTE[fonte];
    if (!sid) return null;
    const v = entsVis[sid], st = v?.state;
    return { id: sid, tipo: "tv", nome: FONTE_NOME_AAT[fonte] || sid, state: st, attributes: v?.attributes || {},
      disponivel: st != null && !["unavailable", "unknown", "none", ""].includes(st), semSinal: !v,
      spotify: meuSpotify, connect: STREAMER_CONNECT[sid], spotifyEnt: meuSpotify ? entsVis[meuSpotify] : null, conectarSpotify,
      pedirHA: usarProxy ? null : pedirHA, baseUrl: baseUrlRef.current };
  }
  // Cartões de grupo (persianas): recebem a previsão e anotam os aparelhos de dentro, para o
  // arrasto mover o grupo inteiro.
  const comGrupos = (itens) => itens.map((x) => {
    if (x.dbIdsZonas) { gruposRef.current[x.dbId] = x.dbIdsZonas; return x; }
    if (x.tipo === "grupoLuzes" || x.tipo === "grupoBotoes") { gruposRef.current[x.dbId] = x.membros.map((m) => m.dbId); return x; }
    if (x.tipo !== "grupoPersianas") return x;
    gruposRef.current[x.dbId] = [...(x.mestre ? [x.mestre.dbId] : []), ...x.membros.map((m) => m.dbId)];
    return { ...x, preverEstados };
  });
  // ---- Som/TV: quem ligou "é dono"; os outros veem aceso, mas recolhido, até aceitarem dividir ----
  const meId = eu?.id;
  const primeiroNome = String(eu?.nome || "").split(" ")[0];
  const gravarUso = (chave, dados) => supabase.from("controle_uso").upsert({ chave, ...dados }).then(() => carregarConfig());
  const registrarUso = (chave) => {
    if (!meId) return;
    const linha = { dono: meId, dono_nome: primeiroNome, participantes: [meId], desde: new Date().toISOString() };
    setSessoes((s0) => ({ ...s0, [chave]: { chave, ...linha } })); // já mostra como meu (sem piscar)
    gravarUso(chave, linha);
  };
  const encerrarUso = (chave) => sessoes[chave] && supabase.from("controle_uso").delete().eq("chave", chave).then(() => carregarConfig());
  const sairUso = (chave) => { const ses = sessoes[chave]; if (ses) gravarUso(chave, { ...ses, participantes: (ses.participantes || []).filter((x) => x !== meId) }); };
  const entrarUso = (chave, virarDono) => {
    const ses = sessoes[chave]; if (!meId) return;
    if (!ses) { registrarUso(chave); return; } // ligado por fora do app: quem aceitar passa a ser o dono
    const part = [...new Set([...(ses.participantes || []), meId])];
    gravarUso(chave, virarDono ? { ...ses, dono: meId, dono_nome: primeiroNome, participantes: part } : { ...ses, participantes: part });
  };
  const midiaLigada = (x) => (x.tipo === "alexa" ? ["playing", "paused"].includes(x.state) && !x.soArmado : estadoMidia(x).ligado);
  const marcarUso = (itens) => itens.map((x) => {
    if (!["tv", "alexa"].includes(x.tipo) || (x.tipo === "tv" && !midiaRecursos(x).liga)) return x;
    const ses = sessoes[x.dbId];
    const dentro = !!ses && (ses.participantes || []).includes(meId);
    // Sem dono no app (ligado pelo controle remoto, voz…): conta como ligado, mas fica recolhido.
    return { ...x, alheio: usoAtivo && midiaLigada(x) && !dentro, usoDe: ses?.dono_nome || null, ehParticipante: dentro && ses.dono !== meId,
      uso: { registrar: () => registrarUso(x.dbId), encerrar: () => encerrarUso(x.dbId), sair: () => sairUso(x.dbId), dividir: () => setDividir(x) } };
  });
  const semPav = { id: "__sem__", nome: "Outros", ordem: 99999 };
  // Painel pessoal: aparelhos mudados de cômodo e escondidos.
  const equipamentosVis = painel
    ? equipamentos.map((q) => (cfgP.mover?.[q.id] ? { ...q, ambiente_id: cfgP.mover[q.id] } : q)).filter((q) => !cfgP.ocultoEq?.[q.id])
    : equipamentos;
  const listaPavBase = [...pavimentos, semPav].map((p) => ({
    id: p.id, nome: p.nome, ordem: p.ordem,
    // Visitante só vê os cômodos liberados para ele (o banco e o intermediário também barram).
    comodos: ambientes.filter((a) => (a.pavimento_id || "__sem__") === p.id && (eu?.papel !== "visitante" || a.visitante !== false)).sort((a, b) => a.ordem - b.ordem).map((a) => ({
      id: a.id, nome: a.nome,
      itens: marcarUso(comGrupos(somPrimeiro(comFontePadrao(agruparBotoes(agruparLuzes(agruparPersianas(juntarZonasDoComodo(equipamentosVis.filter((q) => q.ambiente_id === a.id && podeUsarEquip(eu, q)).sort((x, y) => x.ordem - y.ordem).map(mkEquip)), a.id), a.id), a.id), p.nome)))),
    })).filter((c) => c.itens.length > 0),
  })).filter((p) => p.comodos.length > 0).sort((a, b) => a.ordem - b.ordem);
  // Painel pessoal: cômodo escondido "mostrando os aparelhos" põe os aparelhos soltos no nível;
  // nível escondido "mostrando os cômodos" tira a caixa do nível.
  const listaPav = listaPavBase.flatMap((p) => {
    if (!painel) return [{ ...p, soltos: [] }];
    const oP = cfgP.ocultoPav?.[p.id];
    if (oP === "tudo") return [];
    const soltos = [], comodos = [];
    p.comodos.forEach((c) => { const oA = cfgP.ocultoAmb?.[c.id]; if (!oA) comodos.push(c); else if (oA === "expor") soltos.push(...c.itens); });
    if (!comodos.length && !soltos.length) return [];
    return [{ ...p, comodos, soltos, semCaixa: oP === "expor" }];
  });
  const ambientePorEq = Object.fromEntries(equipamentosVis.map((q) => [q.id, q.ambiente_id]));
  const midiasNaTela = listaPavBase.flatMap((p) => p.comodos.flatMap((c) => c.itens)).filter((x) => x.uso);
  // Só limpa quando o aparelho desligou de verdade: TV/som do HA (estado igual para todos). Alexa
  // depende do Spotify de quem olha — só o dono limpa, e "esperando escolher onde tocar" não conta.
  const usoParaLimpar = status === "ok" ? Object.keys(sessoes).filter((k) => {
    const x = midiasNaTela.find((y) => y.dbId === k); if (!x) return false;
    if (x.tipo === "alexa") return sessoes[k]?.dono === meId && !x.soArmado && !midiaLigada(x);
    return !midiaLigada(x);
  }) : [];
  const chaveLimpar = usoParaLimpar.join();
  useEffect(() => {
    if (!chaveLimpar) return;
    const t = setTimeout(() => { chaveLimpar.split(",").forEach((k) => supabase.from("controle_uso").delete().eq("chave", k)); carregarConfig(); }, 60000); // espera: o aparelho pode estar ligando (TV pela rede leva até ~30 s)
    return () => clearTimeout(t);
  }, [chaveLimpar]); // eslint-disable-line react-hooks/exhaustive-deps
  // O que está escondido neste painel (para mostrar de novo).
  const ocultosPainel = !painel ? [] : [
    ...Object.entries(cfgP.ocultoPav || {}).map(([id]) => ({ chave: "p" + id, tipo: "pav", id, rotulo: `Nível ${pavimentos.find((x) => x.id === id)?.nome || ""}` })),
    ...Object.entries(cfgP.ocultoAmb || {}).map(([id]) => ({ chave: "a" + id, tipo: "amb", id, rotulo: `Cômodo ${ambientes.find((x) => x.id === id)?.nome || ""}` })),
    ...Object.keys(cfgP.ocultoEq || {}).map((id) => { const q = equipamentos.find((x) => x.id === id); return { chave: "e" + id, tipo: "eq", id, rotulo: q?.nome || entsVis[q?.entity_id]?.attributes?.friendly_name || q?.entity_id || "Aparelho" }; }),
    ...Object.entries(cfgP.mover || {}).map(([id, amb]) => { const q = equipamentos.find((x) => x.id === id); return { chave: "m" + id, tipo: "mov", id, desfazer: "Desfazer", rotulo: `${q?.nome || entsVis[q?.entity_id]?.attributes?.friendly_name || "Aparelho"} → ${ambientes.find((x) => x.id === amb)?.nome || ""}` }; }),
  ];
  const mostrarOculto = (o) => mudarCfg((c) => {
    const tira = (obj) => { const n = { ...obj }; delete n[o.id]; return n; };
    return o.tipo === "pav" ? { ...c, ocultoPav: tira(c.ocultoPav) } : o.tipo === "amb" ? { ...c, ocultoAmb: tira(c.ocultoAmb) } : o.tipo === "eq" ? { ...c, ocultoEq: tira(c.ocultoEq) } : { ...c, mover: tira(c.mover) };
  });

  // Câmeras dos popups (portão, porta): foto ao vivo pelo camera_proxy do HA (só conexão direta).
  const camerasDe = (lista) => lista.map((c) => {
    const tk = entsVis[c.id]?.attributes?.access_token;
    const aviso = usarProxy ? "Câmera disponível só para a família (conexão direta com a casa)." : !entsVis[c.id] ? "Câmera não encontrada no Home Assistant." : null;
    return { ...c, aviso, url: !usarProxy && tk ? `${baseUrlRef.current}/api/camera_proxy/${c.id}?token=${tk}${c.largura ? `&width=${c.largura}` : ""}` : null };
  });
  // Um atalho por tipo de aparelho do cômodo. Tocar: algum ligado → desliga os ligados;
  // nenhum ligado → liga todos (um de cada vez). Som/TV seguem a mesma regra do cartão (dividir etc.).
  const alternarMidia = (x, ligar) => {
    if (x.tipo === "alexa") { if (!x.spotify) { abrirSpotify(); return; } if (x.connect) alternarUso(x, ligar, () => ligarAlexa(x, ligar, enviar)); return; }
    alternarUso(x, ligar, () => { acionarZonas(x, ligar, enviar); if (ligar) x.abrirControle?.(); });
  };
  const moverCortina = async (x, abrir) => {
    const cmd = (m) => enviar("cover", abrir !== ehInvertido(m) ? "open_cover" : "close_cover", m.id);
    if (x.tipo !== "grupoPersianas") { cmd(x); return; }
    if (x.mestre) { cmd(x.mestre); return; }
    const lista = x.membros.filter((m) => m.disponivel);
    for (let i = 0; i < lista.length; i++) { cmd(lista[i]); if (i < lista.length - 1) await esperar(400); }
  };
  const ligaHA = (x, l) => enviar("homeassistant", l ? "turn_on" : "turn_off", x.id);
  const abertaCortina = (x) => visualPorTipo(x).ativo;
  // Ordem da DIREITA para a esquerda: luz (mais à direita), ar, persiana, flap e o resto.
  const TIPOS_ATALHO = [
    { k: "luz", rot: "as luzes", Icon: Lightbulb, cor: C.ambar, preenche: true, filtro: (x) => categoriaAtalho(x) === "luz", aceso: estaLigado, agir: ligaHA },
    { k: "ar", rot: "o ar", Icon: Snowflake, cor: AZUL_AR, filtro: (x) => categoriaAtalho(x) === "ar", aceso: estaLigado, agir: (x, l) => (l ? ligarAr : desligarAr)(x, enviar), pausa: 600 },
    { k: "persiana", rot: "as persianas", Icon: Blinds, cor: C.ambar, filtro: (x) => categoriaAtalho(x) === "persiana", aceso: abertaCortina, agir: moverCortina, abrir: true },
    { k: "flap", rot: "o flap da TV", Icon: MonitorUp, cor: C.ambar, filtro: (x) => categoriaAtalho(x) === "flap", aceso: abertaCortina, agir: moverCortina, abrir: true },
    { k: "tv", rot: "a TV", Icon: Tv, cor: LAGO, filtro: (x) => categoriaAtalho(x) === "tv", aceso: estaLigado, agir: alternarMidia },
    { k: "som", rot: "o som", Icon: Speaker, cor: LAGO, filtro: (x) => categoriaAtalho(x) === "som", aceso: estaLigado, agir: alternarMidia },
    { k: "coifa", rot: "a coifa", Icon: AirVent, cor: C.ambar, filtro: (x) => categoriaAtalho(x) === "coifa", aceso: (x) => { const c = coifaEstado(x); return c.luz || c.vel > 0; }, agir: (x) => alternarCoifa(x, enviar) },
    { k: "piscina", rot: "a piscina", Icon: WavesLadder, cor: "#3b9bd8", filtro: (x) => categoriaAtalho(x) === "piscina", aceso: estaLigado, agir: (x, l) => (x.tipo === "ar" ? (l ? ligarAr : desligarAr)(x, enviar) : ligaHA(x, l)) },
    { k: "lareira", rot: "a lareira", Icon: Flame, cor: C.ambar, filtro: (x) => categoriaAtalho(x) === "lareira", aceso: estaLigado, agir: ligaHA },
    { k: "chafariz", rot: "o chafariz", Icon: IconeChafariz, cor: LAGO, filtro: (x) => categoriaAtalho(x) === "chafariz", aceso: estaLigado, agir: ligaHA },
  ];
  const temperaturaDe = (itens) => {
    const todos = achatar(itens);
    const ar = todos.find((x) => categoriaAtalho(x) === "ar" && x.attributes?.current_temperature != null && !isNaN(Number(x.attributes.current_temperature)));
    if (ar) return Number(ar.attributes.current_temperature);
    const sen = todos.find((x) => x.tipo === "sensor" && /°c/i.test(x.attributes?.unit_of_measurement || "") && x.state !== "" && !isNaN(Number(x.state)));
    return sen ? Number(sen.state) : null;
  };
  // Tem gente? Sensor de presença/ocupação/movimento vinculado ao cômodo (sem sensor = null, não mostra).
  const presencaDe = (itens) => {
    const s = achatar(itens).filter((x) => /^binary_sensor\./.test(x.id) && /occupancy|presence|motion/.test(x.attributes?.device_class || ""));
    return s.length ? s.some((x) => x.state === "on") : null;
  };
  const atalhosDe = (itens) => {
    const todos = achatar(itens);
    return TIPOS_ATALHO.map((t) => {
      const lista = todos.filter(t.filtro); if (!lista.length) return null;
      const algum = lista.some(t.aceso);
      const verbo = t.abrir ? (algum ? "Fechar" : "Abrir") : algum ? "Desligar" : "Ligar";
      return { key: t.k, Icon: t.Icon, cor: t.cor, preenche: t.preenche, aceso: algum, rot: `${verbo} ${t.rot}`,
        onClick: async () => {
          const alvo = algum ? lista.filter(t.aceso) : lista.filter((x) => x.disponivel !== false);
          for (let i = 0; i < alvo.length; i++) { await t.agir(alvo[i], !algum); if (i < alvo.length - 1) await esperar(t.pausa || 300); }
        } };
    }).filter(Boolean).reverse(); // a luz fica na ponta direita
  };
  // Modelo infantil: uma lista só de cômodos, com os mesmos comandos dos atalhos. Ficam DE FORA, por
  // segurança: portão, fechadura, lareira, coifa, bombas e aquecedor da piscina, flap da TV, ar do servidor e botões soltos.
  const TIPO_INFANTIL = { luz: "luz", ar: "ar", persiana: "cortina", tv: "tv", som: "som", chafariz: "chafariz" };
  const comodosInfantis = () => listaPavBase.flatMap((p) => p.comodos.map((c) => ({
    id: c.id, nome: semQuarto(c.nome), andar: p.nome,
    // Grupo só de luzes (ex.: "Banheiros" da Varanda) vira um brinquedo só; o ar do servidor nunca entra.
    itens: c.itens.flatMap((x) => (x.tipo === "grupoLuzes" && !x.membros.every((m) => categoriaAtalho(m) === "luz") ? x.membros : [x])).flatMap((x) => {
      if (/servidor/i.test(`${c.nome} ${x.nome} ${x.attributes?.friendly_name || ""}`)) return [];
      if (x.tipo === "grupoLuzes") {
        const on = x.membros.filter(estaLigado);
        return [{ key: x.dbId, nome: x.nome, tipo: "luz", ligado: on.length > 0, disponivel: x.disponivel,
          alternar: async () => { for (const m of on.length ? on : x.membros.filter((y) => y.disponivel)) { ligaHA(m, !on.length); await esperar(300); } } }];
      }
      const cat = categoriaAtalho(x), t = TIPO_INFANTIL[cat] && TIPOS_ATALHO.find((y) => y.k === cat);
      if (!t) return [];
      const ligado = !!t.aceso(x), a = x.attributes || {}, temp = cat === "ar" ? a.temperature : null;
      return [{ key: x.dbId, nome: x.nome, tipo: TIPO_INFANTIL[cat], ligado, disponivel: x.disponivel !== false,
        alternar: () => t.agir(x, !ligado), abrir: () => t.agir(x, true), fechar: () => t.agir(x, false),
        temp, mudarTemp: (d) => temp != null && enviar("climate", "set_temperature", x.id, { temperature: Math.min(a.max_temp ?? 30, Math.max(a.min_temp ?? 16, Math.round(temp + d))) }) }];
    }),
  }))).filter((c) => c.itens.length > 0);
  const topoDoCabecalho = () => setTopoPortao(Math.max(0, Math.round(cabRef.current?.getBoundingClientRect().bottom || 0)) + 6);
  return (
    // overflowX "clip" (e não "hidden"): "hidden" impediria o cabeçalho de ficar fixo no alto.
    <div style={{ background: C.tela, minHeight: "100vh", fontFamily: "system-ui, -apple-system, sans-serif", color: C.terra, overflowX: "clip", width: "100%" }}>
      <div className="mx-auto" style={{ maxWidth: 460, width: "100%", boxSizing: "border-box", minHeight: "100vh", paddingBottom: "calc(48px + env(safe-area-inset-bottom))" }}>
        <style>{"@keyframes ah-jig{0%{transform:rotate(-0.7deg)}50%{transform:rotate(0.7deg)}100%{transform:rotate(-0.7deg)}}.ah-jiggle{animation:ah-jig .28s infinite ease-in-out}@keyframes ah-pisca{50%{opacity:.2}}.ah-pisca{animation:ah-pisca .8s infinite}"}</style>
        <DialogHost />
        {portaoAberto && <PortaoModal ent={entsVis[PORTAO_ID]} enviar={enviar} onFechar={() => setPortaoAberto(false)} topo={topoPortao}
          cameras={camerasDe(PORTAO_CAMERAS)} />}
        {camerasAberto && <CamerasModal pedirHA={pedirHA} assinarHA={assinarHA} baseUrl={baseUrlRef.current} direto={!usarProxy} onFechar={() => setCamerasAberto(false)} />}
        {alarmeAberto && <AlarmeModal ents={entsVis} enviar={enviar} souAdmin={eu?.papel === "admin"} onFechar={() => setAlarmeAberto(false)} />}
        {/* Alarme disparado: faixa vermelha no alto, com o lugar que disparou; toca para abrir. */}
        {ALARMES.map((cfg) => { const al = lerAlarme(cfg, entsVis); if (al.estado !== "triggered") return null; return (
          <button key={cfg.painel} onClick={() => setAlarmeAberto(true)} className="ah-pisca"
            style={{ position: "fixed", left: 8, right: 8, top: 8, zIndex: 80, background: "#b34a3a", color: "#fff", borderRadius: 14, padding: "12px 14px", fontWeight: 800, fontSize: 15, textAlign: "left", boxShadow: "0 10px 30px #0006" }}>
            🚨 ALARME DISPARADO · {cfg.nome}{al.disparadas.length ? ` · ${al.disparadas.map((z) => z.nome).join(", ")}` : al.memoria.length ? ` · zona ${al.memoria.join(", ")}` : ""}
          </button>
        ); })}
        {tvAberta && <TvControleModal cfg={tvAberta} ent={entsVis[tvAberta.tv]} entSom={entsVis[tvAberta.som]} enviar={enviar} onFechar={() => setTvAberta(null)} topo={topoPortao} />}
        {dividir && (
          <DividirSheet e={dividir} temSpotify={!!meuSpotify} onFechar={() => setDividir(null)}
            onDividir={() => { const x = dividir; setDividir(null); entrarUso(x.dbId, false); if (x.controleTv) x.abrirControle?.(); }}
            onMeuSpotify={() => {
              const x = dividir; setDividir(null); entrarUso(x.dbId, true);
              const destino = x.tipo === "alexa" ? (x.fonteSp || x.connect) : x.streamer?.connect || x.receiver?.connect;
              if (meuSpotify && destino) conectarSpotify(meuSpotify, destino, (v) => { if (v.state !== "playing") enviar("media_player", "media_play", meuSpotify); });
              else abrirSpotify();
            }} />
        )}
        {avisoAgua != null && (
          <Sheet titulo="Caixa d'água baixa" onFechar={fecharAvisoAgua}>
            <div className="text-center" style={{ padding: "4px 0 10px" }}>
              <div style={{ width: 64, height: 64, borderRadius: 999, background: alfa(LAGO, 16), color: LAGO, display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Droplets size={30} /></div>
              <div className="font-bold" style={{ fontSize: 18, marginTop: 10 }}>Caixa d'água em {avisoAgua}%</div>
              <div style={{ color: C.cinza, fontSize: 14.5, marginTop: 6 }}>O nível está abaixo de {CAIXA_AGUA.limite}%.</div>
            </div>
            <button onClick={fecharAvisoAgua} style={{ width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16 }}>Entendi</button>
          </Sheet>
        )}
        {avisoBateria != null && (
          <Sheet titulo="Trocar a bateria da fechadura" onFechar={() => setAvisoBateria(null)}>
            <div className="text-center" style={{ padding: "4px 0 10px" }}>
              <div style={{ width: 64, height: 64, borderRadius: 999, background: alfa(C.ambar, 16), color: C.ambar, display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Lock size={30} /></div>
              <div className="font-bold" style={{ fontSize: 18, marginTop: 10 }}>Porta da Frente: {avisoBateria}% de bateria</div>
              <div style={{ color: C.cinza, fontSize: 14.5, marginTop: 6 }}>Troque as 4 pilhas AA da fechadura. A Ana Carolina já tem uma tarefa para comprar as pilhas.</div>
            </div>
            <button onClick={() => setAvisoBateria(null)} style={{ width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16 }}>Entendi</button>
          </Sheet>
        )}
        {histAberto && <HistoricoModal equipamentos={equipamentos} ambientes={ambientes} ents={entsVis} pedirHA={pedirHA} onFechar={() => setHistAberto(false)} />}
        {sobreAberto && <InfoModal eu={eu} onFechar={() => setSobreAberto(false)} />}
        {semNetAberto && <SemInternetModal copia={copia} pronto={!semNet && status === "ok" && configOk && !!cfgHaRef.current} onFechar={() => setSemNetAberto(false)}
          onMudar={(ligar) => {
            if (!ligar) desligarCopia();
            else if (!ligarCopia(eu, { config: { pavimentos, ambientes, equipamentos }, ha: cfgHaRef.current.bruto })) { setAviso({ erro: true, texto: "Não consegui guardar neste celular (sem espaço?)." }); return; }
            else { navigator.storage?.persist?.(); procurarLocal(); } // pede para o navegador não apagar, e já pergunta da rede local
            setCopia(lerCopia(eu.id));
          }} />}
        {robosAberto && <RobosModal ents={entsVis} enviar={enviar} onFechar={() => setRobosAberto(false)} />}
        {!usarProxy && status === "ok" && !robosAberto && (() => {
          const novos = alertasRobos(ents).filter((a) => !robosVistos.includes(`${a.id}@${a.mudou}`));
          if (!novos.length) return null;
          const ok = () => { const n = [...robosVistos, ...novos.map((a) => `${a.id}@${a.mudou}`)].slice(-60); setRobosVistos(n); try { localStorage.setItem("robosAvisoVisto", JSON.stringify(n)); } catch { /* ok */ } };
          return (
            <Sheet titulo="Robôs precisam de atenção" onFechar={ok}>
              <div className="text-center" style={{ padding: "4px 0 8px" }}>
                <div style={{ width: 60, height: 60, borderRadius: 999, background: alfa(C.ambar, 16), color: C.ambar, display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Bot size={30} /></div>
              </div>
              {novos.map((a) => (
                <div key={a.id} style={{ borderTop: `1px solid ${C.linha}`, padding: "9px 0", fontSize: 15 }}>
                  <b style={{ color: C.terra }}>{a.robo}</b> · {a.item} <span style={{ color: C.vermelho, fontWeight: 700 }}>({a.detalhe})</span>
                </div>
              ))}
              <div className="flex gap-2" style={{ marginTop: 10 }}>
                <button onClick={ok} style={{ flex: 1, background: alfa(C.cinza, 20), color: C.terra, borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16 }}>Entendi</button>
                <button onClick={() => { ok(); setRobosAberto(true); }} style={{ flex: 1, background: C.pasto, color: "#fff", borderRadius: 12, padding: 14, fontWeight: 700, fontSize: 16 }}>Abrir Robôs</button>
              </div>
            </Sheet>
          );
        })()}
        {portaAberta && <PortaModal ent={entsVis[PORTA_ID]} enviar={enviar} onFechar={() => setPortaAberta(false)} topo={topoPortao} cameras={camerasDe(PORTA_CAMERAS)} />}
        <InstalarPrompt />
        {/* Mesmo verde do cabeçalho do app de tarefas, em versão compacta. */}
        <header ref={cabRef} style={{ background: infantil && modo === "usar" ? "#b8387f" : C.cabecalho, color: "#fff", padding: "10px 12px", borderBottomLeftRadius: 18, borderBottomRightRadius: 18, position: "sticky", top: 0, zIndex: 45 }}>
          <div className="flex items-center gap-2">
            {/* Casinha: volta ao app de Tarefas (quem tem). */}
            {onVoltar
              ? <button onClick={onVoltar} title="Ir para as Tarefas" aria-label="Ir para as Tarefas" style={{ background: "#ffffff22", borderRadius: 10, padding: 6, display: "flex", color: "#fff" }}><Home size={18} /></button>
              : <div style={{ background: "#ffffff22", borderRadius: 10, padding: 6, display: "flex" }}><Home size={18} /></div>}
            <div className="flex-1 min-w-0"><div className="font-bold leading-tight truncate" style={{ fontSize: 16 }}>Controle da Casa</div><div style={{ color: "#ffffffcc", fontSize: 11.5 }} className="leading-tight truncate">{modo === "gerenciar" ? "Organizando ambientes" : "Rancho Abdalla"}{onde ? ` · ${onde}${semNet && onde === "Local" ? ", sem internet" : ""}` : semNet ? " · Sem internet" : ""}</div></div>
            {/* Configurando: o "Pronto" fica à vista para voltar; o resto mora no menu ⋮. */}
            {modo === "gerenciar" && <button onClick={() => setModo("usar")} title="Terminar de configurar" style={{ background: "#ffffff33", borderRadius: 10, padding: "7px 11px", display: "flex", alignItems: "center", gap: 5, fontSize: 13, fontWeight: 700 }}><Check size={16} /> Pronto</button>}
            {/* TV ligada: o controle remoto fica a um toque, ao lado do tempo. */}
            {TVS_COM_CONTROLE.filter((t) => tvLigada(entsVis[t.tv]) && !(() => { const q = equipamentos.find((x) => TV_CONTROLE[x.entity_id] === t); const ses = q && sessoes[q.id]; return usoAtivo && !!q && !(ses?.participantes || []).includes(meId); })()).map((t) => (
              <button key={t.tv} onClick={() => { topoDoCabecalho(); setTvAberta(t); }} title={`Controle da ${t.nome}`} aria-label={`Controle remoto da ${t.nome}`}
                style={{ background: "#ffffff22", borderRadius: 10, padding: 6, display: "flex", color: "#fff" }}><IconeControleRemoto size={20} /></button>
            ))}
            {/* Sensores escolhidos em "Sobre a propriedade"; o toque abre essa tela (onde se tira daqui). */}
            {podeSobre && modo === "usar" && naBarra.length > 0 && <div className="flex" style={{ gap: 6, minWidth: 0, overflowX: "auto", scrollbarWidth: "none" }}>{naBarra.map((x) => {
              const e = entsVis[x.id], n = e?.state === "" || e?.state == null ? NaN : Number(e.state), un = e?.attributes?.unit_of_measurement || "%", ehAgua = x.id === CAIXA_AGUA.sensor;
              const baixo = un === "%" && (ehAgua ? n < CAIXA_AGUA.limite : n <= 35);
              const texto = Number.isFinite(n) ? `${numBR(n)}${un}` : e?.state === "on" ? "Fraca" : e?.state === "off" ? "OK" : "—"; // on/off: sensor que só diz se a bateria está fraca
              const Ic = ehAgua ? Droplets : BatteryMedium;
              return (
                <button key={x.id} onClick={() => setSobreAberto(true)} title={x.nome} aria-label={`${x.nome}: ${texto === "—" ? "sem leitura" : texto}`} className="flex items-center"
                  style={{ background: baixo || texto === "Fraca" ? "#b3261e" : "#ffffff22", borderRadius: 10, padding: "6px 7px", gap: 3, color: "#fff", fontWeight: 800, fontSize: 14, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                  <Ic size={17} /> {texto}
                </button>
              );
            })}</div>}
            <BotaoTempo eu={eu} />
            {/* O menu ⋮ aparece para quem tem a chave "Menu ⋮ do Controle" (tudo) ou "Pode montar o
                próprio painel". Para os demais, só o Dashboard (escolher o modelo da tela). */}
            {(
              <MenuPontinhos aberto={menuAberto} setAberto={setMenuAberto} itens={[
                // Portão e Porta Entrada sempre em primeiro; depois o Dashboard e o resto.
                ...(!eu?.podeMenuControle ? [] : [
                  { key: "portao", icon: DoorOpen, cor: C.ambar, txt: "Portão", on: () => { topoDoCabecalho(); setPortaoAberto(true); } },
                  { key: "porta", icon: Lock, cor: C.ambar, txt: "Porta Entrada", on: () => { topoDoCabecalho(); setPortaAberta(true); } },
                  { key: "alarme", icon: ShieldCheck, cor: C.vermelho, txt: "Alarme", on: () => setAlarmeAberto(true) },
                  // Câmeras só na conexão direta (família): para os outros o botão nem aparece.
                  ...(!usarProxy ? [{ key: "cameras", icon: Cctv, cor: C.lago, txt: "Câmeras", on: () => setCamerasAberto(true) }] : []),
                  ...(!usarProxy ? [{ key: "robos", icon: Bot, cor: C.lago, txt: "Robôs", on: () => setRobosAberto(true) }] : []),
                ]),
                ...(modo === "usar" ? [{ key: "dash", icon: LayoutGrid, cor: C.lago, txt: `Dashboard · ${infantil ? "Castelo Encantado" : painel ? painel.nome : "Padrão"}`, on: () => setPaineisAberto(true) }] : []),
                ...(!eu?.podeMenuControle ? [] : [
                // Mesmos itens do ⋮ das tarefas (com "Tarefas" no lugar de "Controle da casa") + Configuração.
                ...(souGestor && modo === "usar" ? [{ key: "config", icon: Wrench, cor: C.pasto, txt: "Configuração", on: () => setModo("gerenciar") }] : []),
                ...(!estaInstalado() ? [{ key: "inst", icon: ArrowDownToLine, cor: C.pasto, txt: "Instalar app", on: () => _installOpen.fn && _installOpen.fn() }] : []),
                ...(onEquipe ? [{ key: "equipe", icon: Users, cor: C.pasto, txt: "Equipe", on: onEquipe }] : []),
                ...(!usarProxy && podeSemInternet(eu) ? [{ key: "semnet", icon: WifiOff, cor: C.lago, txt: "Usar sem internet", on: () => setSemNetAberto(true) }] : []),
                { key: "tema", icon: tema === "dark" ? Sun : Moon, cor: C.ambar, txt: tema === "dark" ? "Modo claro" : "Modo noturno", on: () => { const n = tema === "dark" ? "light" : "dark"; aplicarTema(n); setTema(n); } },
                ...(podeSobre && !usarProxy ? [{ key: "hist", icon: Clock, cor: C.lago, txt: "Quem ligou e desligou", on: () => setHistAberto(true) }] : []),
                ...(podeSobre ? [{ key: "sobre", icon: Info, cor: C.lago, txt: "Sobre a propriedade", on: () => setSobreAberto(true) }] : []),
                ]),
                // Quem só tem o Controle (visitante, criança) não tem as Tarefas para sair por lá: sem este botão ficava preso na conta.
                ...(onSair && (eu?.podeMenuControle || !onVoltar) ? [{ key: "sair", icon: LogOut, cor: C.vermelho, txt: "Sair", on: async () => { if (await Dialog.confirm({ titulo: "Sair", mensagem: "Deseja sair desta conta?", okLabel: "Sair" })) onSair(); } }] : []),
              ]} />
            )}
          </div>
        </header>

        <main className="pt-3" style={{ paddingLeft: 8, paddingRight: 8 }}>
          {status === "carregando" && !telaOk && <div className="text-center py-16" style={{ color: C.cinza }}>Conectando ao Home Assistant…</div>}
          {status === "carregando" && telaOk && modo === "usar" && (
            <div className="flex justify-center" style={{ position: "sticky", top: 6, zIndex: 20, marginBottom: 6, pointerEvents: "none" }}>
              <span className="flex items-center gap-2" style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 999, padding: "4px 12px", fontSize: 12.5, fontWeight: 700, color: C.cinza }}>
                <span className="ah-pisca" style={{ width: 7, height: 7, borderRadius: 99, background: C.ambar }} /> Atualizando…
              </span>
            </div>
          )}
          {status === "erro" && (
            <div style={{ background: C.vermelhoClaro, border: `1px solid ${alfa(C.vermelho, 33)}`, borderRadius: 14 }} className="p-4 mt-4">
              <div className="font-bold" style={{ color: C.vermelho }}>Não deu para conectar</div>
              <div style={{ color: C.terra }} className="text-sm mt-1">{erro}</div>
              <button onClick={() => setTentativa((t) => t + 1)} style={{ marginTop: 12, background: LAGO, color: "#fff", borderRadius: 10, padding: "10px 18px", fontWeight: 700 }}>Tentar de novo</button>
            </div>
          )}

          {modo === "gerenciar" && souGestor && (
            <><SpotifyPessoas ents={ents} /><Programacoes equipamentos={equipamentos} ambientes={ambientes} ents={entsTodos ? { ...entsTodos, ...ents } : ents} pedirHA={pedirHA} /><GerenciarView pavimentos={pavimentos} ambientes={ambientes} equipamentos={equipamentos} ents={entsTodos ? { ...entsTodos, ...ents } : ents} areas={areas} cbs={cbs} /></>
          )}

          {modo === "usar" && status === "ok" && listaPav.length === 0 && (
            <div className="text-center py-16" style={{ color: C.cinza }}>
              Nenhum ambiente organizado ainda.
              {souGestor && <div className="mt-3"><button onClick={() => setModo("gerenciar")} style={{ background: C.pasto, color: "#fff", borderRadius: 10, padding: "10px 18px", fontWeight: 700 }}>Organizar agora</button></div>}
            </div>
          )}
          {modo === "usar" && telaOk && infantil && listaPavBase.length > 0 && <PainelInfantil comodos={comodosInfantis()} nome={primeiroNome} />}
          {modo === "usar" && telaOk && !infantil && souGestor && listaPav.length > 0 && (
            editando ? (
              <div className="flex items-center justify-end mb-3" style={{ position: "sticky", top: 6, zIndex: 20 }}>
                <button onClick={() => setEditando(false)} style={{ background: C.pasto, color: "#fff", borderRadius: 8, padding: "6px 16px", fontWeight: 700, fontSize: 13 }}>Concluir</button>
              </div>
            ) : null
          )}
          {modo === "usar" && telaOk && !infantil && (arrPav
            ? [...arrPav.ordem.map((id) => listaPav.find((x) => x.id === id)).filter(Boolean), ...listaPav.filter((x) => !arrPav.ordem.includes(x.id))]
            : listaPav).map((pav) => {
            const naMao = arrPav?.id === pav.id;
            const abertoP = !arrPav && pavAberto(pav.id);
            const todosP = [...pav.soltos, ...pav.comodos.flatMap((c) => c.itens)];
            const acesoP = contarLigados(todosP).on > 0;
            // Aparelhos soltos (cômodo escondido "mostrando os aparelhos") e cartões de cada cômodo.
            const grade = (itens, ambId) => (
              <GradeEquip itens={itens} enviar={enviar} expandidos={expandidos} toggleExpand={toggleExpand} podeArrastar={souGestor && !painel} onReordenar={cbs.onReordenar} editando={editando} setEditando={setEditando} onTamanho={cbs.onTamanho}
                onSegurar={usarPessoal ? (e) => segurarPainel({ tipo: "eq", id: e.dbId, nome: e.nome, ambId: ambId || ambientePorEq[e.dbId], dbIds: gruposRef.current[e.dbId] || [e.dbId] }) : undefined} />
            );
            const soltosGrade = pav.soltos.length > 0 && <div style={{ padding: "4px 2px 8px" }}>{grade(pav.soltos, null)}</div>;
            const renderComodo = (c) => {
              const naMaoC = arrAmb?.id === c.id;
              const abertoC = !arrAmb && abertos.amb === c.id;
              const acesoC = contarLigados(c.itens).on > 0; // algo ligado: a caixa ganha um tom âmbar
              return (
                // Cômodo com algo ligado: como o nível — fundo normal, borda levemente âmbar e um brilho suave
                // (o ⏻ do título já fica aceso).
                <React.Fragment key={c.id}>
                {naMaoC && <div style={{ height: arrAmb.h, borderRadius: 18, border: `2px dashed ${C.cinzaClaro}`, background: alfa(C.cinzaClaro, 8) }} />}
                <div ref={(el) => { ambRefs.current[c.id] = el; }} data-comodo={c.id}
                  style={{ border: `1px solid ${acesoC ? alfa(C.ambar, 45) : abertoC ? alfa(C.cinzaClaro, 45) : C.linha}`, borderRadius: 18,
                  ...(naMaoC ? { position: "fixed", left: arrAmb.left, top: arrAmb.y - arrAmb.offY, width: arrAmb.w, zIndex: 60, transform: "scale(1.02)" } : {}),
                  background: "var(--c-comodo, #fff)", padding: "6px 12px",
                  boxShadow: naMaoC ? "0 22px 44px -16px rgba(0,0,0,.5)" : acesoC ? `0 0 0 1px ${alfa(C.ambar, 14)}, 0 8px 22px -14px ${alfa(C.ambar, 60)}` : abertoC ? "0 10px 28px -18px rgba(0,0,0,.45)" : C.comodoSombra,
                  transition: "box-shadow .25s, border-color .25s, background .25s" }}>
                  {/* Segurar o título do cômodo: arrasta (gestor no Padrão) ou abre as opções do painel pessoal. */}
                  <div onPointerDown={(ev) => (usarPessoal ? pressMenu(ev, { tipo: "amb", id: c.id, nome: c.nome }) : aoPressionarAmb(ev, c.id, pav.id, pav.comodos.map((x) => x.id)))}
                    onPointerMove={(ev) => { moverMenu(ev); aoMoverAmb(ev); }} onPointerUp={() => { soltarMenu(); aoSoltarAmb(); }} onPointerCancel={() => { soltarMenu(); aoSoltarAmb(); }}
                    onContextMenu={(ev) => { if (souGestor || usarPessoal) ev.preventDefault(); if (souGestor && !usarPessoal) pegarAmb(); }}
                    onClickCapture={(ev) => { if (ambLongo.current || menuLongo.current) { ev.stopPropagation(); ev.preventDefault(); } }}
                    style={{ userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", touchAction: arrAmb ? "none" : "auto" }}>
                    {/* Ícone do cômodo no lugar do ⏻ (mesmo clique), sem "Quarto" no nome, atalhos por tipo
                        de aparelho; a música fica só no título do nível. */}
                    <CabecalhoNivel nome={semQuarto(c.nome)} aberto={abertoC} onAlternar={() => alternarAmb(c.id, pav.id)}
                      itens={c.itens} onDesligarTudo={(itens) => desligarTudo(itens, c.nome)}
                      iconeAmb={iconeComodo(c.nome)} atalhos={atalhosDe(c.itens)} temperatura={temperaturaDe(c.itens)} presenca={presencaDe(c.itens)} />
                  </div>
                  {abertoC && (
                    <div style={{ borderTop: `1px solid ${C.linha}`, margin: "6px -12px 0", padding: "12px 12px 6px" }}>
                      {grade(c.itens, c.id)}
                    </div>
                  )}
                </div>
                </React.Fragment>
              );
            };
            const comodosOrd = arrAmb?.pavId === pav.id ? arrAmb.ordem.map((id) => pav.comodos.find((x) => x.id === id)).filter(Boolean) : pav.comodos;
            // Nível escondido "mostrando os cômodos": sem a caixa e o título do nível.
            if (pav.semCaixa) return (
              <div key={pav.id} className="flex flex-col" style={{ gap: 8, marginBottom: 10 }}>{soltosGrade}{comodosOrd.map(renderComodo)}</div>
            );
            return (
            <React.Fragment key={pav.id}>
            {naMao && <div style={{ height: arrPav.h, marginBottom: 10, borderRadius: 22, border: `2px dashed ${C.cinzaClaro}`, background: alfa(C.cinzaClaro, 8) }} />}
            <section ref={(el) => { pavRefs.current[pav.id] = el; }}
              // Caixa do pavimento: fecha toda a área do nível (título + cômodos) com borda e um fundo
              // um tom diferente da página. Com algo ligado, a borda fica âmbar.
              style={{ marginBottom: 10, padding: 6, borderRadius: 22, boxSizing: "border-box",
                border: `1px solid ${acesoP ? alfa(C.ambar, 35) : C.nivelBorda}`,
                background: C.nivel, boxShadow: C.nivelSombra, transition: "border-color .25s",
                ...(naMao ? { position: "fixed", left: arrPav.left, top: arrPav.y - arrPav.offY, width: arrPav.w, zIndex: 60, margin: 0,
                  boxShadow: "0 22px 44px -16px rgba(0,0,0,.5)", transform: "scale(1.02)" } : {}) }}>
              {/* Mesmo recuo à DIREITA do cabeçalho do cômodo (12 de respiro + 1 de borda): os "Desligar tudo" alinham.
                  Aqui o recuo conta a partir da borda interna da caixa do pavimento. */}
              <div style={{ padding: "0 13px 0 3px", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none", touchAction: arrPav ? "none" : "auto" }}
                onPointerDown={(ev) => (usarPessoal ? pressMenu(ev, { tipo: "pav", id: pav.id, nome: pav.nome }) : aoPressionarPav(ev, pav.id))}
                onPointerMove={(ev) => { moverMenu(ev); aoMoverPav(ev); }} onPointerUp={() => { soltarMenu(); aoSoltarPav(); }} onPointerCancel={() => { soltarMenu(); aoSoltarPav(); }}
                onContextMenu={(ev) => { if (usarPessoal) { ev.preventDefault(); return; } if (souGestor && pav.id !== "__sem__") { ev.preventDefault(); pegarPav(); } }}
                onClickCapture={(ev) => { if (pavLongo.current || menuLongo.current) { ev.stopPropagation(); ev.preventDefault(); } }}>
                <CabecalhoNivel nome={pav.nome} grande aberto={abertoP} onAlternar={() => alternarPav(pav.id, pav.comodos.map((c) => c.id))}
                  itens={todosP} onDesligarTudo={(itens) => desligarTudo(itens, pav.nome)}
                  musica={musicaDe(todosP, enviar)}
                  sub={`${pav.comodos.length} ${pav.comodos.length === 1 ? "cômodo" : "cômodos"}`} />
              </div>
              {abertoP && (
                <div className="flex flex-col" style={{ gap: 8, marginTop: 4 }}>
                  {soltosGrade}
                  {comodosOrd.map(renderComodo)}
                </div>
              )}
            </section>
            </React.Fragment>
            );
          })}
          {paineisAberto && (
            <PaineisSheet paineis={podePessoal ? paineis.lista : []} ativo={infantil ? "infantil" : painel ? painel.id : "padrao"} ocultos={ocultosPainel} podeCriar={podePessoal}
              onEscolher={(id) => { setEditando(false); setPaineis((p0) => ({ ...p0, ativo: id })); if (id === "infantil" || infantil) { setPaineisAberto(false); window.scrollTo({ top: 0 }); } }}
              onCriar={() => criarPainel()}
              onRenomear={async (id) => { const atual = paineis.lista.find((x) => x.id === id); const n = await Dialog.prompt({ titulo: "Renomear painel", mensagem: "Novo nome:", valor: atual?.nome || "", okLabel: "Salvar" }); if (n && n.trim()) setPaineis((p0) => ({ ...p0, lista: p0.lista.map((x) => (x.id === id ? { ...x, nome: n.trim() } : x)) })); }}
              onExcluir={async (id) => { const atual = paineis.lista.find((x) => x.id === id); if (await Dialog.confirm({ titulo: "Excluir painel", mensagem: `Excluir o painel "${atual?.nome}"? O Padrão continua igual.`, okLabel: "Excluir", perigo: true })) setPaineis((p0) => ({ ativo: p0.ativo === id ? "padrao" : p0.ativo, lista: p0.lista.filter((x) => x.id !== id) })); }}
              onMostrar={mostrarOculto} onFechar={() => setPaineisAberto(false)} />
          )}
          {menuPainel && (
            <MenuPainelSheet alvo={menuPainel} onAcao={acaoPainel} onFechar={() => setMenuPainel(null)}
              comodos={listaPavBase.flatMap((p) => p.comodos.map((c) => ({ id: c.id, nome: c.nome, pavNome: p.nome })))} />
          )}

          {/* Aviso flutuando embaixo da tela (antes ficava no fim da página, fora da vista). Tocar fecha. */}
          {aviso && (aviso.erro || !infantil || modo !== "usar") && <div role={aviso.erro ? "alert" : "status"} onClick={() => setAviso(null)}
            style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: "calc(16px + env(safe-area-inset-bottom))", width: "calc(100% - 24px)", maxWidth: 436, zIndex: 66,
              background: aviso.erro ? C.vermelhoClaro : C.pastoClaro, color: aviso.erro ? C.vermelho : C.pastoEsc, border: `1px solid ${aviso.erro ? alfa(C.vermelho, 33) : alfa(C.pasto, 25)}`,
              borderRadius: 14, fontSize: 14, fontWeight: 600, padding: "12px 14px", boxShadow: "0 8px 22px #0003" }}>{aviso.texto}</div>}
        </main>
      </div>
    </div>
  );
}

/* ============================= PAINEL ============================= */
function PainelView({ tasks, users }) {
  const [modo, setModo] = useState("mes");
  const [anchor, setAnchor] = useState(() => new Date());

  // Período selecionado (mês ou semana), como datas ISO para comparar.
  let inicio, fim, label;
  if (modo === "mes") {
    const y = anchor.getFullYear(), m = anchor.getMonth();
    inicio = isoLocal(new Date(y, m, 1));
    fim = isoLocal(new Date(y, m + 1, 0));
    label = anchor.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  } else {
    const seg = inicioSemana(anchor);
    const dom = new Date(seg); dom.setDate(dom.getDate() + 6);
    inicio = isoLocal(seg); fim = isoLocal(dom);
    label = `${fmtDM(seg)} – ${fmtDM(dom)}`;
  }
  const navegar = (dir) => { const d = new Date(anchor); if (modo === "mes") d.setMonth(d.getMonth() + dir); else d.setDate(d.getDate() + dir * 7); setAnchor(d); };

  // Por colaborador: META (tarefas destinadas a ele, feitas ou não) e REALIZADO (feitas por ele).
  const stats = {};
  const ensure = (id) => stats[id] || (stats[id] = { metaCount: 0, metaMin: 0, feitoCount: 0, feitoMin: 0 });
  // O painel avalia só colaboradores; administradores não entram na conta.
  const colabIds = new Set(users.filter((u) => u.papel === "colaborador").map((u) => u.id));
  let totalTarefas = 0, totalMin = 0;
  tasks.forEach((t) => {
    if (t.ehCompra) return; // compras não entram no painel de trabalho
    const dur = duracaoMin(t);
    // META — contada pelo responsável, pelas ocorrências agendadas no período.
    if (t.responsavelId && colabIds.has(t.responsavelId)) {
      if (t.tipo === "unica") {
        if (t.data && t.data >= inicio && t.data <= fim) { const s = ensure(t.responsavelId); s.metaCount++; s.metaMin += dur; }
      } else {
        const oc = ocorrenciasNoPeriodo(t, inicio, fim);
        if (oc) { const s = ensure(t.responsavelId); s.metaCount += oc; s.metaMin += dur * oc; }
      }
    }
    // REALIZADO — contado por quem de fato concluiu.
    if (t.tipo === "unica") {
      if (t.status === "concluida" && t.concluidaEm) {
        const iso = isoLocal(t.concluidaEm);
        if (iso >= inicio && iso <= fim) { const who = t.concluidaPorId || t.responsavelId; if (who && colabIds.has(who)) { const s = ensure(who); s.feitoCount++; s.feitoMin += dur; totalTarefas++; totalMin += dur; } }
      }
    } else {
      Object.entries(t.conclusoes || {}).forEach(([iso, c]) => {
        if (iso >= inicio && iso <= fim) { const who = c.userId || t.responsavelId; if (who && colabIds.has(who)) { const s = ensure(who); s.feitoCount++; s.feitoMin += dur; totalTarefas++; totalMin += dur; } }
      });
    }
  });
  const linhas = Object.entries(stats).map(([who, v]) => ({ who, nome: nomeUser(users, who), ...v })).sort((a, b) => b.feitoCount - a.feitoCount || b.metaCount - a.metaCount);
  const escala = Math.max(1, ...linhas.map((l) => Math.max(l.metaCount, l.feitoCount)));

  return (
    <div>
      <div style={{ background: C.pastoClaro, borderRadius: 14 }} className="p-3 mb-3">
        <div style={{ color: C.pastoEsc }} className="text-xs font-semibold uppercase mb-2">Painel de trabalho</div>
        <div className="flex gap-2 mb-3">
          {[{ id: "mes", n: "Por mês" }, { id: "semana", n: "Por semana" }].map((o) => (
            <button key={o.id} onClick={() => setModo(o.id)} style={{ flex: 1, padding: "8px", borderRadius: 10, fontWeight: 600, fontSize: 13.5, background: modo === o.id ? C.pasto : C.card, color: modo === o.id ? "#fff" : C.cinza, border: `1px solid ${modo === o.id ? C.pasto : C.linha}` }}>{o.n}</button>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <button onClick={() => navegar(-1)} style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 10, padding: 8 }}><ChevronLeft size={18} /></button>
          <div className="font-bold capitalize" style={{ color: C.pastoEsc }}>{label}</div>
          <button onClick={() => navegar(1)} style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 10, padding: 8 }}><ChevronRight size={18} /></button>
        </div>
      </div>

      <div className="flex gap-2 mb-3">
        <div style={{ flex: 1, background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14 }} className="p-3">
          <div className="flex items-center gap-1" style={{ color: C.cinza, fontSize: 12 }}><ListTodo size={13} /> Tarefas concluídas</div>
          <div className="font-bold" style={{ fontSize: 26, color: C.pasto }}>{totalTarefas}</div>
        </div>
        <div style={{ flex: 1, background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14 }} className="p-3">
          <div className="flex items-center gap-1" style={{ color: C.cinza, fontSize: 12 }}><Clock size={13} /> Horas de trabalho</div>
          <div className="font-bold" style={{ fontSize: 26, color: C.lago }}>{fmtHoras(totalMin)}</div>
        </div>
      </div>

      <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 16 }} className="p-3 mb-3">
        <div className="font-bold mb-1">Por colaborador</div>
        <div className="flex items-center gap-3 mb-2" style={{ fontSize: 11.5, color: C.cinza }}>
          <span className="flex items-center gap-1"><span style={{ width: 10, height: 10, borderRadius: 3, background: C.pasto, display: "inline-block" }} /> Realizado</span>
          <span className="flex items-center gap-1"><span style={{ width: 10, height: 10, borderRadius: 3, background: C.cinzaClaro, display: "inline-block" }} /> Meta (destinadas)</span>
        </div>
        {linhas.length === 0 && <div style={{ color: C.cinzaClaro }} className="text-sm py-3 text-center">Nenhuma tarefa neste período.</div>}
        {linhas.map((l) => (
          <div key={l.who} className="py-2" style={{ borderTop: `1px solid ${C.bg}` }}>
            <div className="flex items-center justify-between mb-1">
              <div className="font-medium text-sm">{l.nome}</div>
              <div style={{ fontSize: 12.5 }}>
                <b style={{ color: C.pasto }}>{l.feitoCount}</b><span style={{ color: C.cinzaClaro }}>/{l.metaCount}</span> <span style={{ color: C.cinzaClaro }}>tar.</span> · <b style={{ color: C.pasto }}>{fmtHoras(l.feitoMin)}</b><span style={{ color: C.cinzaClaro }}>/{fmtHoras(l.metaMin)}</span>
              </div>
            </div>
            <div style={{ position: "relative", height: 8, background: C.bg, borderRadius: 999, overflow: "hidden" }}>
              <div style={{ position: "absolute", left: 0, top: 0, height: "100%", width: `${(l.metaCount / escala) * 100}%`, background: C.cinzaClaro, borderRadius: 999 }} />
              <div style={{ position: "absolute", left: 0, top: 0, height: "100%", width: `${(l.feitoCount / escala) * 100}%`, background: C.pasto, borderRadius: 999 }} />
            </div>
          </div>
        ))}
      </div>

      <div style={{ color: C.cinzaClaro, fontSize: 12 }} className="flex items-center gap-1 px-1 pb-2"><Info size={12} /> Verde = feito por quem concluiu; cinza = meta (tarefas destinadas). Horas contam tarefas com início e fim. Compras não entram.</div>
    </div>
  );
}

/* ===================== AUTOCOMPLETE DE PRODUTO ===================== */
function ProdutoAutocomplete({ produtos, valorId, onSelecionar, onCadastrarTexto, permitirCadastro = true }) {
  const [q, setQ] = useState(() => { const p = produtos.find((x) => x.id === valorId); return p ? p.nome : ""; });
  const [aberto, setAberto] = useState(false);
  useEffect(() => { const p = produtos.find((x) => x.id === valorId); if (p && p.nome !== q) setQ(p.nome); }, [valorId]);
  const termo = norm(q);
  const matches = (termo ? produtos.filter((p) => norm(p.nome).includes(termo)) : produtos).slice(0, 30);
  const exato = produtos.some((p) => norm(p.nome) === termo);
  const selecionado = produtos.find((p) => p.id === valorId);
  return (
    <div style={{ position: "relative" }}>
      <div style={{ position: "relative" }}>
        <Search size={16} style={{ position: "absolute", left: 11, top: 13, color: C.cinzaClaro }} />
        <input value={q} placeholder="Comece a digitar o produto…"
          onChange={(e) => { setQ(e.target.value); setAberto(true); if (valorId) onSelecionar(""); }}
          onFocus={() => setAberto(true)} onBlur={() => setTimeout(() => setAberto(false), 160)}
          style={{ ...inpSt, paddingLeft: 34, borderColor: selecionado ? C.pasto : C.linha }} />
        {selecionado && !aberto && <Check size={16} style={{ position: "absolute", right: 11, top: 13, color: C.pasto }} />}
      </div>
      {aberto && (
        <div style={{ position: "absolute", top: 48, left: 0, right: 0, background: C.card, border: `1px solid ${C.linha}`, borderRadius: 12, boxShadow: "0 8px 24px #0002", zIndex: 30, maxHeight: 240, overflowY: "auto" }}>
          {matches.map((p) => (
            <button key={p.id} onMouseDown={(e) => e.preventDefault()} onClick={() => { setQ(p.nome); onSelecionar(p.id); setAberto(false); }}
              style={{ display: "flex", width: "100%", textAlign: "left", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", borderBottom: `1px solid ${C.bg}`, background: p.id === valorId ? C.pastoClaro : "#fff" }}>
              <span style={{ fontSize: 14, fontWeight: 500 }}>{p.nome}</span>
              <span style={{ fontSize: 11.5, color: C.cinzaClaro }}>{p.subcategoria ? p.subcategoria + " · " : ""}{p.categoria.split(" ")[0]} · {p.unidade}</span>
            </button>
          ))}
          {permitirCadastro && q.trim() && !exato && (
            <button onMouseDown={(e) => e.preventDefault()} onClick={() => { onCadastrarTexto(q.trim()); setAberto(false); }} style={{ display: "flex", width: "100%", alignItems: "center", gap: 6, padding: "11px 12px", color: C.pasto, fontWeight: 700, fontSize: 13.5 }}>
              <Plus size={15} /> Cadastrar “{q.trim()}”
            </button>
          )}
          {matches.length === 0 && !q.trim() && <div style={{ padding: 12, color: C.cinzaClaro, fontSize: 13 }}>Digite para buscar…</div>}
        </div>
      )}
    </div>
  );
}

/* ===================== MODAL: PRODUTOS ===================== */
function ProdutosModal({ produtos, onCadastrar, onRemover, onRenomear, onFechar }) {
  const [nome, setNome] = useState(""); const [categoria, setCategoria] = useState("Supermercado"); const [subcategoria, setSubcategoria] = useState(""); const [unidade, setUnidade] = useState("un");
  const [busca, setBusca] = useState("");
  const add = () => { if (!nome.trim()) return; onCadastrar({ nome: nome.trim(), categoria, subcategoria: categoria === "Combustível" ? subcategoria : "", unidade }); setNome(""); setSubcategoria(""); };
  const termo = norm(busca);
  return (
    <Sheet titulo="Produtos do estoque" onFechar={onFechar}>
      <div style={{ color: C.cinza }} className="text-sm mb-3">A base já vem com muitos produtos. Cadastre novos aqui — nas compras todos escolhem da lista, então o mesmo item nunca aparece escrito de dois jeitos.</div>
      <div style={{ background: C.bg, borderRadius: 12 }} className="p-3 mb-4">
        <div className="font-semibold text-sm mb-2">Novo produto</div>
        <input placeholder="Nome do produto" value={nome} onChange={(e) => setNome(e.target.value)} style={inpSt} className="mb-2" />
        <div className="flex gap-2 mb-2">
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)} style={{ ...inpSt, flex: 1 }}>{CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.id}</option>)}</select>
          <select value={unidade} onChange={(e) => setUnidade(e.target.value)} style={{ ...inpSt, width: 90 }}>{UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}</select>
        </div>
        {categoria === "Combustível" && <select value={subcategoria} onChange={(e) => setSubcategoria(e.target.value)} style={inpSt} className="mb-2"><option value="">Tipo de combustível…</option>{SUBCOMBUSTIVEL.map((s) => <option key={s} value={s}>{s}</option>)}</select>}
        <button onClick={add} style={{ width: "100%", background: C.pasto, color: "#fff", borderRadius: 10, padding: 12, fontWeight: 700 }}>Cadastrar produto</button>
      </div>
      <div style={{ position: "relative", marginBottom: 10 }}>
        <Search size={16} style={{ position: "absolute", left: 11, top: 13, color: C.cinzaClaro }} />
        <input placeholder="Buscar produto…" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ ...inpSt, paddingLeft: 34 }} />
      </div>
      {CATEGORIAS.map((cat) => {
        const itens = produtos.filter((p) => p.categoria === cat.id).filter((p) => !termo || norm(p.nome).includes(termo));
        if (!itens.length) return null;
        return (
          <div key={cat.id} className="mb-3">
            <div style={{ color: C.cinza }} className="text-xs font-semibold uppercase mb-1">{cat.id} · {itens.length}</div>
            {itens.map((p) => (
              <div key={p.id} style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 10 }} className="p-2 mb-1.5 flex items-center gap-2">
                <input defaultValue={p.nome} onBlur={(e) => { if (e.target.value.trim() && e.target.value !== p.nome) onRenomear(p.id, e.target.value.trim()); }} style={{ flex: 1, border: "none", background: "transparent", fontWeight: 600, fontSize: 14, outline: "none" }} />
                <span style={{ color: C.cinzaClaro, fontSize: 12 }}>{p.subcategoria ? p.subcategoria + " · " : ""}{p.unidade}</span>
                <button onClick={() => { Dialog.confirm({ titulo: "Remover produto", mensagem: "Remover " + p.nome + "? O estoque dele também sai.", okLabel: "Remover", perigo: true }).then((ok) => { if (ok) onRemover(p.id); }); }} style={{ color: C.vermelho, padding: 4 }}><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        );
      })}
    </Sheet>
  );
}

/* ============================= MODAL: TAREFA ============================= */
function TarefaModal({ task, users, eu, produtos, ehCompraInicial, onCadastrarProduto, showToast, onFechar, onSalvar }) {
  const souAdmin = eu?.papel === "admin";
  // Para colaborador, o responsável padrão é a Ana Carolina (se existir); senão, ele mesmo.
  const respPadrao = (eu?.papel === "colaborador" && users.find((u) => u.ativo !== false && norm(u.nome).startsWith("ana carolina"))?.id) || eu?.id;
  const [f, setF] = useState(() => task || { titulo: "", descricao: "", responsavelId: respPadrao, setor: eu?.setor || "", tipo: "unica", freq: "diaria", dias: [], intervaloSemanas: 1, data: hojeISO(), dataInicio: hojeISO(), horaInicio: "", horaFim: "", imagemUrl: null, imagens: [], ehCompra: !!ehCompraInicial, darEntrada: true, compra: { itens: [] } });
  const [salvandoImg, setSalvandoImg] = useState(false);
  // Enquanto salva, o botão trava (toque duplo criava a tarefa/compra duas vezes).
  const [salvando, setSalvando] = useState(false); const salvandoRef = useRef(false);
  const [novoProd, setNovoProd] = useState(false);
  const [np, setNp] = useState({ nome: "", categoria: "Supermercado", subcategoria: "", unidade: "un" });
  const [addProdId, setAddProdId] = useState("");
  const [addQtd, setAddQtd] = useState("");
  const [addKey, setAddKey] = useState(0);
  const fileRef = useRef();
  const camRef = useRef();

  useEffect(() => { if (!souAdmin && f.tipo !== "unica") setF((p) => ({ ...p, tipo: "unica" })); }, [souAdmin]);

  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const itens = (f.compra && Array.isArray(f.compra.itens)) ? f.compra.itens : ((f.compra && f.compra.produtoId) ? [{ id: "leg", produtoId: f.compra.produtoId, quantidade: f.compra.quantidade }] : []);
  const setItens = (novos) => setF((p) => ({ ...p, compra: { itens: novos } }));
  const addProd = produtos.find((p) => p.id === addProdId);
  const adicionarItem = () => { if (!addProdId || !(parseFloat(addQtd) > 0)) return; setItens([...itens, { id: uid(), produtoId: addProdId, quantidade: parseFloat(addQtd) }]); setAddProdId(""); setAddQtd(""); setAddKey((k) => k + 1); };
  const removerItem = (id) => setItens(itens.filter((x) => x.id !== id));

  // Lista padrão: um modelo de compra (tabela compra_padrao). Qualquer um puxa os itens
  // para a compra e edita à vontade; só o administrador troca o modelo.
  const usarListaPadrao = async () => {
    const { data, error } = await supabase.from("compra_padrao").select("produto_id, quantidade");
    if (error) { showToast(/compra_padrao/.test(error.message) ? "A lista padrão ainda não foi ativada no banco." : "Não consegui abrir a lista padrão: " + error.message); return; }
    if (!data.length) { showToast(souAdmin ? "Lista padrão vazia. Monte uma compra e toque em “Salvar como lista padrão”." : "Ainda não existe lista padrão."); return; }
    const ja = new Set(itens.map((i) => i.produtoId));
    const novos = data.filter((r) => !ja.has(r.produto_id) && produtos.some((p) => p.id === r.produto_id)).map((r) => ({ id: uid(), produtoId: r.produto_id, quantidade: Number(r.quantidade) }));
    setItens([...itens, ...novos]);
    showToast(novos.length ? `${novos.length} ${novos.length === 1 ? "item adicionado" : "itens adicionados"} da lista padrão` : "Os itens da lista padrão já estão na compra");
  };
  const salvarListaPadrao = async () => {
    if (!(await Dialog.confirm({ titulo: "Lista padrão", mensagem: `Salvar estes ${itens.length} itens como a lista padrão? A lista anterior será substituída.`, okLabel: "Salvar" }))) return;
    const soma = new Map();
    itens.forEach((i) => soma.set(i.produtoId, (soma.get(i.produtoId) || 0) + (parseFloat(i.quantidade) || 0)));
    const del = await supabase.from("compra_padrao").delete().not("produto_id", "is", null);
    const ins = del.error ? del : await supabase.from("compra_padrao").insert([...soma].filter(([, q]) => q > 0).map(([produto_id, quantidade]) => ({ produto_id, quantidade })));
    showToast(ins.error ? (/compra_padrao/.test(ins.error.message) ? "A lista padrão ainda não foi ativada no banco." : "Não consegui salvar a lista padrão: " + ins.error.message) : "Lista padrão salva ✓");
  };

  const escolherImg = async (e) => {
    const files = Array.from(e.target.files || []); if (!files.length) return;
    setSalvandoImg(true);
    try { const urls = []; for (const file of files) urls.push(await uploadFoto(file)); setF((p) => ({ ...p, imagens: [...(p.imagens || []), ...urls] })); }
    catch (err) { console.error("uploadFoto", err); window.alert("Não consegui salvar a foto. Confira a internet e tente de novo.\n\nDetalhe: " + (err?.message || err)); }
    setSalvandoImg(false); e.target.value = "";
  };
  const toggleDia = (d) => set("dias", f.dias.includes(d) ? f.dias.filter((x) => x !== d) : [...f.dias, d]);
  const abrirCadastroTexto = (texto) => { setNp((p) => ({ ...p, nome: texto })); setNovoProd(true); };
  const salvarNovoProduto = async () => { if (!np.nome.trim()) return; const criado = await onCadastrarProduto({ nome: np.nome.trim(), categoria: np.categoria, subcategoria: np.categoria === "Combustível" ? np.subcategoria : "", unidade: np.unidade }); if (criado) { setAddProdId(criado.id); setAddKey((k) => k + 1); } setNovoProd(false); setNp({ nome: "", categoria: "Supermercado", subcategoria: "", unidade: "un" }); };

  // O setor da tarefa vem do responsável; só é escolhido à mão quando não dá pra deduzir.
  const respSetor = users.find((u) => u.id === f.responsavelId)?.setor || "";
  const semDiaSelecionado = f.tipo === "recorrente" && f.freq === "semanal" && (f.dias || []).length === 0;
  const podeSalvar = (f.ehCompra ? itens.length > 0 : !!f.titulo.trim()) && !semDiaSelecionado;
  const submit = async () => {
    if (!podeSalvar || salvandoRef.current) return;
    const dados = { ...f, setor: respSetor || f.setor || "" };
    if (f.ehCompra) {
      dados.compra = { itens };
      if (!dados.titulo.trim()) dados.titulo = "Compras";
    }
    salvandoRef.current = true; setSalvando(true);
    try { await onSalvar(dados); } finally { salvandoRef.current = false; setSalvando(false); }
  };

  return (
    <Sheet titulo={task ? "Editar tarefa" : (f.ehCompra ? "Nova compra" : "Nova tarefa")} onFechar={onFechar}>
      {!souAdmin && <div style={{ background: C.lagoClaro, borderRadius: 10 }} className="p-2.5 mb-3 flex items-center gap-2 text-sm"><Info size={15} style={{ color: C.lago }} /> <span>Como colaborador, você cria tarefas de <b>uma vez</b>.</span></div>}
      <Campo label={f.ehCompra ? "O que precisa ser feito? (opcional)" : "O que precisa ser feito?"}><input autoFocus placeholder={f.ehCompra ? "Opcional — padrão: Compras" : "Ex.: Cortar a grama do gramado"} value={f.titulo} onChange={(e) => set("titulo", e.target.value)} style={inpSt} /></Campo>
      <Campo label="Detalhes (opcional)"><textarea placeholder="Alguma observação…" value={f.descricao} onChange={(e) => set("descricao", e.target.value)} style={{ ...inpSt, minHeight: 62, resize: "vertical" }} /></Campo>
      <Campo label="Responsável"><select value={f.responsavelId || ""} onChange={(e) => set("responsavelId", e.target.value)} style={inpSt}><option value="">Sem responsável</option>{users.filter((u) => u.ativo !== false && u.papel !== "visitante").map((u) => <option key={u.id} value={u.id}>{u.nome}{u.papel === "admin" ? " (administrador)" : ""}</option>)}</select></Campo>
      {respSetor ? (
        <div className="mb-3">
          <div style={lblSt}>Setor</div>
          <div className="flex items-center gap-2">
            <Chip icon={Users} texto={respSetor} cor={setorCor(respSetor)} />
            <span style={{ color: C.cinzaClaro, fontSize: 12 }}>vem do responsável · quem faltar, o setor cobre</span>
          </div>
        </div>
      ) : (
        <Campo label="Setor (o responsável não tem setor — defina se quiser agrupar)"><select value={f.setor || ""} onChange={(e) => set("setor", e.target.value)} style={inpSt}><option value="">Sem setor</option>{SETORES.map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}</select></Campo>
      )}

      <div className="flex items-center justify-between mb-3" style={{ background: C.ambarClaro, borderRadius: 12, padding: "10px 12px" }}>
        <div className="flex items-center gap-2"><ShoppingCart size={17} style={{ color: C.ambar }} /><span className="font-semibold text-sm">É uma compra?</span></div>
        <Toggle on={f.ehCompra} onToggle={() => set("ehCompra", !f.ehCompra)} />
      </div>

      {f.ehCompra && (
        <div style={{ background: C.bg, borderRadius: 12 }} className="p-3 mb-3">
          <button onClick={usarListaPadrao} className="flex items-center justify-center gap-2 mb-3" style={{ width: "100%", background: C.card, border: `1.5px dashed ${C.ambar}`, color: C.terra, borderRadius: 10, padding: 11, fontWeight: 700, fontSize: 14 }}><ListTodo size={17} style={{ color: C.ambar }} /> Usar lista padrão</button>
          <div style={lblSt}>Adicionar produto</div>
          <ProdutoAutocomplete key={addKey} produtos={produtos} valorId={addProdId} onSelecionar={setAddProdId} onCadastrarTexto={abrirCadastroTexto} />
          {novoProd && (
            <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 10 }} className="p-2.5 mt-2">
              <div className="text-xs font-semibold mb-2" style={{ color: C.cinza }}>Cadastrar novo produto</div>
              <input placeholder="Nome do produto" value={np.nome} onChange={(e) => setNp({ ...np, nome: e.target.value })} style={inpSt} className="mb-2" />
              <div className="flex gap-2 mb-2">
                <select value={np.categoria} onChange={(e) => setNp({ ...np, categoria: e.target.value })} style={{ ...inpSt, flex: 1 }}>{CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.id}</option>)}</select>
                <select value={np.unidade} onChange={(e) => setNp({ ...np, unidade: e.target.value })} style={{ ...inpSt, width: 84 }}>{UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}</select>
              </div>
              {np.categoria === "Combustível" && <select value={np.subcategoria} onChange={(e) => setNp({ ...np, subcategoria: e.target.value })} style={inpSt} className="mb-2"><option value="">Tipo…</option>{SUBCOMBUSTIVEL.map((s) => <option key={s} value={s}>{s}</option>)}</select>}
              <div className="flex gap-2"><button onClick={salvarNovoProduto} style={{ flex: 1, background: C.pasto, color: "#fff", borderRadius: 9, padding: 10, fontWeight: 700 }}>Salvar produto</button><button onClick={() => setNovoProd(false)} style={{ color: C.cinza, padding: "0 12px", fontWeight: 600 }}>Cancelar</button></div>
            </div>
          )}
          <div className="flex gap-2 items-end mt-2">
            <div style={{ flex: 1 }}><div style={lblSt}>Quantidade</div><input type="number" placeholder="0" value={addQtd} onChange={(e) => setAddQtd(e.target.value)} style={inpSt} /></div>
            <div style={{ paddingBottom: 11, color: C.cinza, fontWeight: 600, minWidth: 22 }}>{addProd?.unidade || ""}</div>
            <button onClick={adicionarItem} disabled={!addProdId || !(parseFloat(addQtd) > 0)} style={{ background: (addProdId && parseFloat(addQtd) > 0) ? C.pasto : C.cinzaClaro, color: "#fff", borderRadius: 10, padding: "11px 15px", fontWeight: 700, display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}><Plus size={16} /> Add</button>
          </div>

          <div style={{ borderTop: `1px dashed ${C.cinzaClaro}`, marginTop: 12, paddingTop: 10 }}>
            <div style={lblSt}>Itens da compra{itens.length > 0 ? ` (${itens.length})` : ""}</div>
            {itens.length === 0 && <div style={{ color: C.cinzaClaro, fontSize: 13 }}>Nenhum item ainda. Adicione acima e a lista aparece aqui.</div>}
            {itens.map((it) => { const p = produtos.find((x) => x.id === it.produtoId); return (
              <div key={it.id} style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 10 }} className="p-2 mb-1.5 flex items-center gap-2">
                <div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{p ? p.nome : "Produto"}</div>{p && <div style={{ color: C.cinzaClaro, fontSize: 11.5 }}>{p.subcategoria ? p.subcategoria + " · " : ""}{p.categoria}</div>}</div>
                <b style={{ color: C.pastoEsc, whiteSpace: "nowrap" }}>{it.quantidade} {p?.unidade || ""}</b>
                <button onClick={() => removerItem(it.id)} style={{ color: C.vermelho, padding: 4 }}><X size={16} /></button>
              </div>
            ); })}
            {souAdmin && itens.length > 0 && <button onClick={salvarListaPadrao} className="flex items-center gap-1.5 mt-1" style={{ color: C.lago, fontWeight: 600, fontSize: 13, padding: "4px 0" }}><Star size={14} /> Salvar como lista padrão</button>}
          </div>
          <div style={{ borderTop: `1px dashed ${C.cinzaClaro}`, marginTop: 12, paddingTop: 10 }} className="flex items-center gap-3">
            <div className="flex-1">
              <div style={{ fontWeight: 600, fontSize: 14, color: C.terra }}>Dar entrada no estoque ao concluir</div>
              <div style={{ color: C.cinza, fontSize: 12 }}>{f.darEntrada !== false ? "Os itens entram no estoque quando a compra for concluída." : "Compra só de registro — não mexe no estoque."}</div>
            </div>
            <Toggle on={f.darEntrada !== false} onToggle={() => set("darEntrada", !(f.darEntrada !== false))} />
          </div>
        </div>
      )}

      {souAdmin ? (
        <Campo label="Quando?">
          <div className="flex gap-2">
            {[{ id: "unica", n: "Uma vez" }, { id: "recorrente", n: "Recorrente" }].map((o) => (
              <button key={o.id} onClick={() => set("tipo", o.id)} style={{ flex: 1, padding: "10px", borderRadius: 10, fontWeight: 600, fontSize: 14, background: f.tipo === o.id ? C.pasto : C.card, color: f.tipo === o.id ? "#fff" : C.cinza, border: `1px solid ${f.tipo === o.id ? C.pasto : C.linha}` }}>{o.n}</button>
            ))}
          </div>
        </Campo>
      ) : null}

      {f.tipo === "unica" ? (
        <Campo label="Data"><input type="date" value={f.data} onChange={(e) => set("data", e.target.value)} style={inpSt} /></Campo>
      ) : (
        <>
          <Campo label="Frequência">
            <div className="flex gap-2">{[{ id: "diaria", n: "Todo dia" }, { id: "semanal", n: "Dias da semana" }].map((o) => (<button key={o.id} onClick={() => set("freq", o.id)} style={{ flex: 1, padding: "9px", borderRadius: 10, fontWeight: 600, fontSize: 13.5, background: f.freq === o.id ? C.lago : C.card, color: f.freq === o.id ? "#fff" : C.cinza, border: `1px solid ${f.freq === o.id ? C.lago : C.linha}` }}>{o.n}</button>))}</div>
          </Campo>
          {f.freq === "semanal" && (
            <>
              <div style={lblSt}>Em quais dias?</div>
              <div className="flex gap-1 mb-3">{DIAS.map((d, i) => (<button key={i} onClick={() => toggleDia(i)} style={{ flex: 1, padding: "8px 0", borderRadius: 9, fontSize: 12.5, fontWeight: 600, background: f.dias.includes(i) ? C.lago : C.card, color: f.dias.includes(i) ? "#fff" : C.cinza, border: `1px solid ${f.dias.includes(i) ? C.lago : C.linha}` }}>{d}</button>))}</div>
              <Campo label="Repetir a cada">
                <select value={f.intervaloSemanas} onChange={(e) => set("intervaloSemanas", parseInt(e.target.value))} style={inpSt}>
                  <option value={1}>Toda semana</option>
                  {[2, 3, 4, 5, 6, 8, 12].map((n) => <option key={n} value={n}>A cada {n} semanas</option>)}
                </select>
              </Campo>
            </>
          )}
          <Campo label={f.freq === "semanal" && (parseInt(f.intervaloSemanas) || 1) > 1 ? "Primeira vez em (a contagem das semanas parte daqui)" : "A partir de"}>
            <input type="date" value={f.dataInicio} onChange={(e) => set("dataInicio", e.target.value)} style={inpSt} />
          </Campo>
        </>
      )}

      <Campo label="Horário (opcional — gera lembrete 15 min antes)"><div className="flex gap-2 items-center"><input type="time" value={f.horaInicio} onChange={(e) => set("horaInicio", e.target.value)} style={{ ...inpSt, flex: 1 }} /><span style={{ color: C.cinza }}>até</span><input type="time" value={f.horaFim} onChange={(e) => set("horaFim", e.target.value)} style={{ ...inpSt, flex: 1 }} /></div></Campo>

      <Campo label={f.ehCompra ? "Fotos (opcional) — lista, receita, foto do produto…" : "Fotos de referência (opcional)"}>
        {(f.imagens || []).length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {f.imagens.map((url, i) => (
              <div key={i} style={{ position: "relative", width: 84, height: 84 }}>
                <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 10, border: `1px solid ${C.linha}` }} />
                <button onClick={() => setF((p) => ({ ...p, imagens: p.imagens.filter((_, k) => k !== i) }))} style={{ position: "absolute", top: -6, right: -6, background: "#000c", color: "#fff", borderRadius: 999, padding: 4, display: "flex" }}><X size={13} /></button>
              </div>
            ))}
          </div>
        )}
        {salvandoImg ? (
          <div style={{ width: "100%", border: `1px dashed ${C.cinzaClaro}`, borderRadius: 12, padding: 16, color: C.cinza, textAlign: "center", fontWeight: 600 }}>Enviando…</div>
        ) : (
          <div className="flex gap-2">
            <button onClick={() => camRef.current?.click()} style={{ flex: 1, border: `1px dashed ${C.cinzaClaro}`, borderRadius: 12, padding: 14, color: C.cinza, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, fontWeight: 600 }}><Camera size={18} /> Tirar foto</button>
            <button onClick={() => fileRef.current?.click()} style={{ flex: 1, border: `1px dashed ${C.cinzaClaro}`, borderRadius: 14, padding: 14, color: C.cinza, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, fontWeight: 600 }}><Images size={18} /> Da galeria</button>
          </div>
        )}
        {(f.imagens || []).length > 0 && <div style={{ color: C.cinzaClaro, fontSize: 11.5 }} className="mt-1.5">Você pode adicionar mais fotos.</div>}
        <input ref={camRef} type="file" accept="image/*" capture="environment" onChange={escolherImg} style={{ display: "none" }} />
        <input ref={fileRef} type="file" accept="image/*" multiple onChange={escolherImg} style={{ display: "none" }} />
      </Campo>

      {semDiaSelecionado && <div style={{ color: C.vermelho, fontSize: 13 }} className="mb-2">Escolha pelo menos um dia da semana.</div>}
      <button disabled={!podeSalvar || salvando} onClick={submit} style={{ width: "100%", background: podeSalvar && !salvando ? C.pasto : C.cinzaClaro, color: "#fff", borderRadius: 12, padding: 15, fontWeight: 700, fontSize: 16, marginTop: 4 }}>{salvando ? "Salvando…" : task ? "Salvar alterações" : "Criar tarefa"}</button>
    </Sheet>
  );
}

/* ============================= MODAL: MOVIMENTO ============================= */
function MovimentoModal({ tipo, produtos, estoque, onAplicar, onFechar }) {
  const ehSaida = tipo === "saida";
  const [addProdId, setAddProdId] = useState("");
  const [addQtd, setAddQtd] = useState("");
  const [addKey, setAddKey] = useState(0);
  const [itens, setItens] = useState([]);
  const addProd = produtos.find((p) => p.id === addProdId);
  const atualAdd = parseFloat(estoque[addProdId]) || 0;
  const podeAdd = addProdId && parseFloat(addQtd) > 0;
  const adicionar = () => { if (!podeAdd) return; setItens([...itens, { id: uid(), produtoId: addProdId, quantidade: parseFloat(addQtd) }]); setAddProdId(""); setAddQtd(""); setAddKey((k) => k + 1); };
  const remover = (id) => setItens(itens.filter((x) => x.id !== id));
  return (
    <Sheet titulo={ehSaida ? "Registrar saída" : "Registrar entrada"} onFechar={onFechar}>
      <div style={{ color: C.cinza }} className="text-sm mb-3">{ehSaida ? "Adicione os produtos que saíram do estoque e salve tudo de uma vez." : "Adicione os produtos que entraram no estoque e salve tudo de uma vez."}</div>
      <div style={lblSt}>Adicionar produto</div>
      <ProdutoAutocomplete key={addKey} produtos={produtos} valorId={addProdId} onSelecionar={setAddProdId} onCadastrarTexto={() => {}} permitirCadastro={false} />
      {addProd && <div style={{ background: C.bg, borderRadius: 10 }} className="p-2 mt-2 text-sm flex items-center justify-between"><span style={{ color: C.cinza }}>Em estoque agora</span><b>{atualAdd.toLocaleString("pt-BR")} {addProd.unidade}</b></div>}
      <div className="flex gap-2 items-end mt-2">
        <div style={{ flex: 1 }}><div style={lblSt}>Quantidade</div><input type="number" placeholder="0" value={addQtd} onChange={(e) => setAddQtd(e.target.value)} style={inpSt} /></div>
        <div style={{ paddingBottom: 11, color: C.cinza, fontWeight: 600, minWidth: 22 }}>{addProd?.unidade || ""}</div>
        <button onClick={adicionar} disabled={!podeAdd} style={{ background: podeAdd ? (ehSaida ? C.vermelho : C.pasto) : C.cinzaClaro, color: "#fff", borderRadius: 10, padding: "11px 15px", fontWeight: 700, display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}><Plus size={16} /> Add</button>
      </div>

      <div style={{ borderTop: `1px dashed ${C.cinzaClaro}`, marginTop: 12, paddingTop: 10 }}>
        <div style={lblSt}>{ehSaida ? "Saídas" : "Entradas"} a registrar{itens.length > 0 ? ` (${itens.length})` : ""}</div>
        {itens.length === 0 && <div style={{ color: C.cinzaClaro, fontSize: 13 }}>Nenhum produto ainda. Adicione acima e a lista aparece aqui.</div>}
        {itens.map((it) => { const p = produtos.find((x) => x.id === it.produtoId); return (
          <div key={it.id} style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 10 }} className="p-2 mb-1.5 flex items-center gap-2">
            <div className="flex-1 min-w-0"><div className="text-sm font-medium truncate">{p ? p.nome : "Produto"}</div>{p && <div style={{ color: C.cinzaClaro, fontSize: 11.5 }}>{p.subcategoria ? p.subcategoria + " · " : ""}{p.categoria}</div>}</div>
            <b style={{ color: ehSaida ? C.vermelho : C.pastoEsc, whiteSpace: "nowrap" }}>{ehSaida ? "−" : "+"}{it.quantidade} {p?.unidade || ""}</b>
            <button onClick={() => remover(it.id)} style={{ color: C.vermelho, padding: 4 }}><X size={16} /></button>
          </div>
        ); })}
      </div>

      <button disabled={itens.length === 0} onClick={() => onAplicar(itens.map((it) => ({ produtoId: it.produtoId, quantidade: it.quantidade })))} style={{ width: "100%", background: itens.length ? (ehSaida ? C.vermelho : C.pasto) : C.cinzaClaro, color: "#fff", borderRadius: 12, padding: 15, fontWeight: 700, fontSize: 16, marginTop: 14 }}>{ehSaida ? "Registrar saída" : "Registrar entrada"}{itens.length ? " (" + itens.length + ")" : ""}</button>
    </Sheet>
  );
}

/* ============================= MODAL: CONCLUIR ============================= */
// Detalhes da tarefa (abre ao tocar no título). Só leitura, com botão para editar.
function DetalheTarefaModal({ t, users, produtos, podeEditar, onFechar, onEditar }) {
  const [zoomUrl, setZoomUrl] = useState(null);
  const iso = hojeISO();
  const feito = isConcluida(t, iso);
  const concluinteId = t.tipo === "unica" ? t.concluidaPorId : (t.conclusoes && t.conclusoes[iso] ? t.conclusoes[iso].userId : null);
  const fotoFeito = t.tipo === "unica" ? t.fotoConclusaoUrl : (t.conclusoes && t.conclusoes[iso] ? t.conclusoes[iso].fotoUrl : null);
  const fotos = t.imagens && t.imagens.length ? t.imagens : (t.imagemUrl ? [t.imagemUrl] : []);
  const itens = t.ehCompra ? itensDaCompra(t) : [];
  const Linha = ({ icon: Ic, label, valor }) => (
    <div className="flex items-start gap-2 py-2.5" style={{ borderTop: `1px solid ${C.bg}` }}>
      <Ic size={16} style={{ color: C.cinzaClaro, marginTop: 2, flexShrink: 0 }} />
      <div className="flex-1"><div style={{ fontSize: 11.5, color: C.cinza }}>{label}</div><div style={{ fontSize: 14.5, color: C.terra, fontWeight: 600 }}>{valor}</div></div>
    </div>
  );
  return (
    <Sheet titulo={t.ehCompra ? "Detalhes da compra" : "Detalhes da tarefa"} onFechar={onFechar}>
      <div className="font-bold text-lg" style={{ color: C.terra }}>{t.titulo}</div>
      {t.descricao && <div style={{ color: C.cinza }} className="text-sm mt-1">{t.descricao}</div>}
      {fotos.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-3">
          {fotos.map((url, i) => (
            <button key={i} onClick={() => setZoomUrl(url)} style={{ position: "relative", width: fotos.length === 1 ? "100%" : "calc(50% - 4px)", borderRadius: 12, overflow: "hidden", border: `1px solid ${C.linha}` }}>
              <img src={url} alt={"Foto " + (i + 1)} style={{ display: "block", width: "100%", height: fotos.length === 1 ? "auto" : 130, maxHeight: 240, objectFit: "cover" }} />
              <span style={{ position: "absolute", right: 6, bottom: 6, background: "#0009", color: "#fff", borderRadius: 999, padding: 5, display: "inline-flex" }}><Search size={13} /></span>
            </button>
          ))}
        </div>
      )}
      {t.ehCompra && (
        <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14 }} className="p-3 mt-3">
          <div style={{ fontSize: 12.5, fontWeight: 600, color: C.cinza }} className="mb-1.5">Itens da compra{itens.length ? ` (${itens.length})` : ""}</div>
          {itens.length === 0 && <div style={{ color: C.cinzaClaro, fontSize: 13 }}>Sem itens.</div>}
          {itens.map((it, i) => { const pr = (produtos || []).find((x) => x.id === it.produtoId); return (
            <div key={i} className="flex items-center gap-2 py-1.5" style={{ borderTop: i ? `1px solid ${C.bg}` : "none" }}>
              <span style={{ width: 6, height: 6, borderRadius: 999, background: C.ambar, flexShrink: 0 }} />
              <span className="flex-1 min-w-0 truncate" style={{ fontSize: 14 }}>{pr ? pr.nome : "Produto"}{pr?.subcategoria ? " · " + pr.subcategoria : ""}</span>
              <b style={{ color: C.pastoEsc, whiteSpace: "nowrap" }}>{it.quantidade} {pr?.unidade || ""}</b>
            </div>
          ); })}
          <div style={{ color: C.cinza, fontSize: 12 }} className="flex items-center gap-1 mt-2 pt-2" ><Package size={13} style={{ color: C.cinzaClaro }} /> {t.darEntrada === false ? "Só registro — não entra no estoque." : "Ao concluir, os itens entram no estoque."}</div>
        </div>
      )}
      <div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14 }} className="px-3 py-0.5 mt-3">
        <Linha icon={User} label="Responsável" valor={nomeUser(users, t.responsavelId)} />
        {!t.ehCompra && <Linha icon={Users} label="Setor" valor={t.setor || "—"} />}
        <Linha icon={t.tipo === "recorrente" ? Repeat : CalendarDays} label="Quando" valor={t.tipo === "recorrente" ? textoRecorrencia(t) : (t.data ? fmtData(t.data) : "—")} />
        {!t.ehCompra && <Linha icon={Clock} label="Horário" valor={(t.horaInicio || t.horaFim) ? `${t.horaInicio || "?"}${t.horaFim ? " – " + t.horaFim : ""}` : "—"} />}
        <Linha icon={Check} label="Situação" valor={feito ? (concluinteId ? "Feito por " + nomeUser(users, concluinteId) : (t.ehCompra ? "Comprada" : "Concluída")) : "Pendente"} />
      </div>
      {fotoFeito && (<>
        <div style={{ fontSize: 12.5, fontWeight: 600, color: C.cinza }} className="mt-3 mb-1">Foto da conclusão</div>
        <button onClick={() => setZoomUrl(fotoFeito)} style={{ display: "block", width: "100%", borderRadius: 12, overflow: "hidden", border: `1px solid ${C.linha}` }}><img src={fotoFeito} alt="Foto da conclusão" style={{ width: "100%", maxHeight: 240, objectFit: "cover", display: "block" }} /></button>
      </>)}
      {podeEditar && <button onClick={() => { onFechar(); onEditar(t); }} className="flex items-center justify-center gap-2" style={{ width: "100%", marginTop: 16, background: C.pasto, color: "#fff", borderRadius: 12, padding: 13, fontWeight: 700 }}><Pencil size={17} /> Editar {t.ehCompra ? "compra" : "tarefa"}</button>}
      {zoomUrl && (
        <div onClick={() => setZoomUrl(null)} style={{ position: "fixed", inset: 0, background: "#000000e8", zIndex: 96, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <img src={zoomUrl} alt="Foto ampliada" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", borderRadius: 12 }} />
          <button onClick={() => setZoomUrl(null)} title="Fechar" style={{ position: "fixed", top: 16, right: 16, background: "#ffffff26", color: "#fff", borderRadius: 999, padding: 10, display: "flex" }}><X size={22} /></button>
        </div>
      )}
    </Sheet>
  );
}

function ConcluirModal({ task, produtos, showToast, onFechar, onConfirmar }) {
  const [foto, setFoto] = useState(null); const [url, setUrl] = useState(null); const [salvando, setSalvando] = useState(false);
  const fileRef = useRef();
  const camRef = useRef();
  const itensC = itensDaCompra(task);
  const escolher = async (e) => { const file = e.target.files?.[0]; if (!file) return; setSalvando(true); try { const u = await uploadFoto(file); setFoto(u); setUrl(u); } catch (err) { console.error("uploadFoto", err); window.alert("Não consegui salvar a foto. Confira a internet e tente de novo.\n\nDetalhe: " + (err?.message || err)); } setSalvando(false); };
  return (
    <Sheet titulo="Concluir tarefa" onFechar={onFechar}>
      <div style={{ background: C.pastoClaro, borderRadius: 12 }} className="p-3 mb-3"><div className="font-semibold">{task.titulo}</div>{task.ehCompra && itensC.length > 0 && <div style={{ color: C.pastoEsc }} className="text-sm mt-1.5">Entrará no estoque:{itensC.map((it, i) => { const p = produtos.find((x) => x.id === it.produtoId); return (<div key={i}>• {it.quantidade} {p?.unidade || ""} de {p?.nome || "produto"}</div>); })}</div>}</div>
      <div style={{ color: C.cinza }} className="text-sm mb-3">Quer anexar uma foto? É opcional.</div>
      {foto ? (<div style={{ position: "relative", marginBottom: 12 }}><img src={foto} alt="" style={{ borderRadius: 12, width: "100%", maxHeight: 200, objectFit: "cover" }} /><button onClick={() => { setFoto(null); setUrl(null); }} style={{ position: "absolute", top: 8, right: 8, background: "#000a", color: "#fff", borderRadius: 999, padding: 6 }}><X size={16} /></button></div>) : (salvando ? (
        <div style={{ width: "100%", border: `1px dashed ${C.cinzaClaro}`, borderRadius: 12, padding: 16, color: C.cinza, textAlign: "center", fontWeight: 600, marginBottom: 12 }}>Enviando…</div>
      ) : (
        <div className="flex gap-2" style={{ marginBottom: 12 }}>
          <button onClick={() => camRef.current?.click()} style={{ flex: 1, border: `1px dashed ${C.cinzaClaro}`, borderRadius: 12, padding: 16, color: C.cinza, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, fontWeight: 600 }}><Camera size={18} /> Tirar foto</button>
          <button onClick={() => fileRef.current?.click()} style={{ flex: 1, border: `1px dashed ${C.cinzaClaro}`, borderRadius: 12, padding: 16, color: C.cinza, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, fontWeight: 600 }}><Images size={18} /> Da galeria</button>
        </div>
      ))}
      <input ref={camRef} type="file" accept="image/*" capture="environment" onChange={escolher} style={{ display: "none" }} />
      <input ref={fileRef} type="file" accept="image/*" onChange={escolher} style={{ display: "none" }} />
      <button onClick={() => onConfirmar(url)} style={{ width: "100%", background: C.pasto, color: "#fff", borderRadius: 12, padding: 15, fontWeight: 700, fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}><Check size={20} strokeWidth={3} /> Marcar como concluída</button>
    </Sheet>
  );
}

/* ============================= MODAL: INFO ============================= */
// Avisos automáticos da propriedade (mostrados em "Sobre a propriedade"). Ao criar um aviso novo,
// acrescentar aqui também. situacao: "ativo" ou "em montagem".
const AVISOS_AUTOMATICOS = [
  { titulo: "Bateria da fechadura da Porta da Frente", quando: "Bateria em 35% ou menos.",
    faz: "Aviso no Controle (1 vez por dia em cada celular) e tarefa para a Ana Carolina comprar 4 pilhas AA.", situacao: "ativo" },
  { titulo: "Caixa d'água", quando: "Nível abaixo de 55%.",
    faz: "Popup no Controle para cada pessoa, até ela fechar (fechar não fecha o dos outros). Só avisa de novo depois de a caixa passar de 60% e baixar outra vez. WhatsApp dos administradores com Controle: em montagem.", situacao: "ativo" },
  { titulo: "Alarme disparado (Casa principal e Casa Baixa)", quando: "Quando uma das centrais dispara.",
    faz: "Faixa vermelha no app com a zona que disparou; notificação que toca no celular (app Home Assistant) e WhatsApp dos administradores.", situacao: "em montagem" },
];
// "Sobre a propriedade": situação da casa (caixa d'água e baterias, pelo intermediário) e a
// lista dos avisos automáticos.
// Mesma seleção da ação "saude" do controle-proxy.
const serveSaude = (x) => x.entity_id === CAIXA_AGUA.sensor || montarSaude([x]).baterias.length > 0;
function montarSaude(todos) {
  const nome = (x) => x.attributes?.friendly_name || x.entity_id;
  const agua = todos.find((x) => x.entity_id === CAIXA_AGUA.sensor);
  const baterias = todos.filter((x) => { const t = x.entity_id + " " + nome(x);
    return /^(sensor|binary_sensor)\./.test(x.entity_id) && (x.attributes?.device_class === "battery" || /batter|bateria/i.test(t))
      && !/voltage|tensao|tensão|_charging|carregando/i.test(t) && !/^(sensor|binary_sensor)\.(mobile|sm_|iphone|galaxy|pixel)/i.test(x.entity_id); })
    .map((x) => ({ id: x.entity_id, nome: nome(x), state: x.state, unidade: x.attributes?.unit_of_measurement || "", binario: x.entity_id.startsWith("binary_sensor.") }));
  return { agua: agua ? { state: agua.state, mudou: agua.last_changed } : null, baterias };
}
function InfoModal({ eu, onFechar }) {
  const [dados, setDados] = useState(null), [erro, setErro] = useState(""), [vez, setVez] = useState(0);
  useEffect(() => {
    let vivo = true;
    (async () => {
      // No rancho: direto da casa. Fora: intermediário; se ele falhar, direto pela nuvem.
      const direto = (soLocal) => lerDaCasa(eu, "saude", serveSaude, soLocal).then((x) => montarSaude(x.estados)).catch(() => null);
      let d = await direto(true);
      if (!d) {
        const { data } = await Promise.race([supabase.functions.invoke(PROXY_FN, { body: { acao: "saude" } }), esperar(12000).then(() => ({}))]);
        d = data && !data.error ? data : await direto(false);
      }
      if (!vivo) return;
      if (d) setDados(d); else setErro("A casa não respondeu agora. Pode ser a internet do rancho ou deste celular.");
    })();
    return () => { vivo = false; };
  }, [vez]); // eslint-disable-line react-hooks/exhaustive-deps
  const num = (v) => (v != null && v !== "" && !isNaN(Number(v)) ? Number(v) : null);
  const corNivel = (n, baixo, medio) => (n == null ? C.cinzaClaro : n <= baixo ? C.vermelho : n <= medio ? C.ambar : C.pasto);
  const agua = num(dados?.agua?.state);
  const ehCarga = (b) => b.binario || ["unavailable", "unknown"].includes(b.state) || num(b.state) != null; // "carregando" etc. não é nível
  const bats = (dados?.baterias || []).filter((b) => ehCarga(b) && !/^(binary_)?sensor\.cel_|browser_mod/i.test(b.id + b.nome)).map((b) => ({ ...b, n: b.binario ? null : num(b.state) }))
    .sort((a, b) => (a.binario === b.binario ? (a.n ?? 999) - (b.n ?? 999) : a.binario ? 1 : -1));
  const titulo = (t) => <div className="font-bold mt-4 mb-2" style={{ fontSize: 15 }}>{t}</div>;
  const [naBarra, mudarBarra] = useNaBarra();
  const exibir = (id, nome) => {
    const on = naBarra.some((x) => x.id === id), cheia = !on && naBarra.length >= MAX_NA_BARRA;
    return <button aria-pressed={on} disabled={cheia} onClick={() => mudarBarra({ id, nome })} aria-label={`${on ? "Tirar da barra" : "Exibir na barra"}: ${nome}`}
      style={{ flexShrink: 0, borderRadius: 999, padding: "7px 12px", fontSize: 12.5, fontWeight: 700, background: on ? C.pasto : "transparent", color: on ? "#fff" : C.cinza, border: `1px solid ${on ? C.pasto : C.linha}`, opacity: cheia ? 0.4 : 1 }}>{on ? "Exibindo" : "Exibir"}</button>;
  };
  return (
    <Sheet titulo="Rancho Abdalla" onFechar={onFechar}>
      {erro && <div style={{ color: C.vermelho, fontSize: 13.5, marginBottom: 8 }}>{erro} <button onClick={() => { setErro(""); setVez((n) => n + 1); }} style={{ color: C.pasto, fontWeight: 700, padding: "6px 4px" }}>Tentar de novo</button></div>}
      {!dados && !erro && <div style={{ color: C.cinza, fontSize: 14 }}>Carregando a situação da casa…</div>}
      {dados && (<>
        <div style={{ color: C.cinza, fontSize: 12.5, marginBottom: 8 }}>"Exibir" mostra o sensor na barra de cima do Controle, neste aparelho (até {MAX_NA_BARRA}). Toque de novo para tirar. Os avisos automáticos continuam iguais.</div>
        <div style={{ background: C.lagoClaro, borderRadius: 14 }} className="p-4 mb-1">
          <div className="flex items-center gap-2"><Droplets size={18} style={{ color: LAGO }} /><span className="flex-1 text-xs uppercase font-semibold" style={{ color: C.cinza }}>Caixa d'água</span>{exibir(CAIXA_AGUA.sensor, "Caixa d'água")}</div>
          <div className="font-bold" style={{ fontSize: 30, color: corNivel(agua, 55, 70) }}>{agua == null ? "Sem leitura" : `${agua}%`}</div>
          {agua != null && <div style={{ height: 10, borderRadius: 999, background: alfa(C.cinzaClaro, 30), overflow: "hidden", marginTop: 6 }}><div style={{ width: `${Math.max(0, Math.min(100, agua))}%`, height: "100%", background: corNivel(agua, 55, 70) }} /></div>}
        </div>
        {titulo("Baterias")}
        {bats.length === 0 && <div style={{ color: C.cinza, fontSize: 13.5 }}>Nenhuma bateria encontrada no Home Assistant.</div>}
        {bats.map((b) => {
          const sem = ["unavailable", "unknown"].includes(b.state);
          const texto = sem ? "Sem leitura" : b.binario ? (b.state === "on" ? "Bateria fraca" : "OK") : `${b.n}${b.unidade || "%"}`;
          const cor = sem ? C.cinzaClaro : b.binario ? (b.state === "on" ? C.vermelho : C.pasto) : (b.unidade || "%") === "%" ? corNivel(b.n, 35, 60) : C.cinza; // em volts não dá para julgar pela %
          return (
            <div key={b.id} className="flex items-center gap-2 py-2" style={{ borderTop: `1px solid ${C.bg}` }}>
              <span className="flex-1 min-w-0 truncate" style={{ fontSize: 14 }}>{b.nome}</span>
              <span style={{ flexShrink: 0, fontWeight: 800, fontSize: 14, color: cor }}>{texto}</span>
              {exibir(b.id, b.nome)}
            </div>
          );
        })}
      </>)}
      {titulo("Avisos automáticos")}
      {AVISOS_AUTOMATICOS.map((a) => (
        <div key={a.titulo} style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 12, padding: "10px 12px", marginBottom: 8 }}>
          <div className="flex items-center gap-2">
            <span className="flex-1 font-bold" style={{ fontSize: 14 }}>{a.titulo}</span>
            <span style={{ flexShrink: 0, fontSize: 11.5, fontWeight: 700, borderRadius: 999, padding: "2px 8px", background: a.situacao === "ativo" ? C.pastoClaro : C.ambarClaro, color: a.situacao === "ativo" ? C.pastoEsc : C.ambarTexto }}>{a.situacao === "ativo" ? "Ativo" : "Em montagem"}</span>
          </div>
          <div style={{ fontSize: 13, color: C.cinza, marginTop: 4 }}><b>Quando:</b> {a.quando}</div>
          <div style={{ fontSize: 13, color: C.cinza, marginTop: 2 }}><b>O que acontece:</b> {a.faz}</div>
        </div>
      ))}
    </Sheet>
  );
}

/* ============================= BASE ============================= */
const inpSt = { width: "100%", border: `1px solid ${C.linha}`, borderRadius: 10, padding: "11px 12px", fontSize: 15, background: C.card, outline: "none", color: C.terra, boxSizing: "border-box", fontFamily: "inherit" };
const lblSt = { fontSize: 12.5, fontWeight: 600, color: C.cinza, marginBottom: 5 };
function Campo({ label, children }) { return <div className="mb-3"><div style={lblSt}>{label}</div>{children}</div>; }
function Chip({ icon: Ic, texto, cor }) { return <span style={{ display: "inline-flex", alignItems: "center", gap: 4, background: alfa(cor, 10), color: cor, borderRadius: 999, padding: "3px 9px", fontSize: 12, fontWeight: 600 }}>{Ic && <Ic size={12} />}{texto}</span>; }
function Toggle({ on, onToggle }) { return (<button onClick={onToggle} style={{ width: 46, height: 27, borderRadius: 999, background: on ? C.ambar : C.cinzaClaro, position: "relative" }}><span style={{ position: "absolute", top: 3, left: on ? 22 : 3, width: 21, height: 21, borderRadius: 999, background: C.card }} /></button>); }
function Vazio({ icon: Ic, titulo, texto }) { return (<div className="text-center py-10"><div style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 999, width: 62, height: 62, display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 12 }}><Ic size={28} style={{ color: C.cinzaClaro }} /></div><div className="font-bold" style={{ color: C.terra }}>{titulo}</div><div style={{ color: C.cinza }} className="text-sm mt-1 px-6">{texto}</div></div>); }
function DialogHost() {
  const [d, setD] = React.useState(null);
  const [texto, setTexto] = React.useState("");
  React.useEffect(() => { _openDialog = (dd) => { setTexto(dd.valor != null ? String(dd.valor) : ""); setD(dd); }; return () => { _openDialog = null; }; }, []);
  if (!d) return null;
  const fechar = (val) => { const r = d.resolve; setD(null); r(val); };
  return React.createElement("div", { style: { position: "fixed", inset: 0, background: "#0007", zIndex: 95, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }, onClick: () => fechar(d.tipo === "confirm" ? false : null) },
    React.createElement("div", { onClick: (e) => e.stopPropagation(), style: { background: C.card, borderRadius: 16, width: "100%", maxWidth: 360, padding: 18, boxShadow: "0 12px 34px #0004" } },
      d.titulo ? React.createElement("div", { style: { fontWeight: 700, fontSize: 17, marginBottom: 6, color: C.terra } }, d.titulo) : null,
      d.mensagem ? React.createElement("div", { style: { color: C.cinza, fontSize: 14, marginBottom: 14, lineHeight: 1.4 } }, d.mensagem) : null,
      d.tipo === "prompt" ? React.createElement("input", { autoFocus: true, value: texto, type: d.inputType || "text", onChange: (e) => setTexto(e.target.value), style: { ...inpSt, marginBottom: 14 } }) : null,
      React.createElement("div", { style: { display: "flex", gap: 8 } },
        React.createElement("button", { onClick: () => fechar(d.tipo === "confirm" ? false : null), style: { flex: 1, padding: 12, borderRadius: 10, fontWeight: 600, color: C.cinza, background: C.bg, border: "none" } }, d.cancelLabel || "Cancelar"),
        React.createElement("button", { onClick: () => fechar(d.tipo === "confirm" ? true : texto), style: { flex: 1, padding: 12, borderRadius: 10, fontWeight: 700, color: "#fff", background: d.perigo ? C.vermelho : C.pasto, border: "none" } }, d.okLabel || "OK")
      )
    )
  );
}
// topo (px): o popup começa ali (ex.: logo abaixo do cabeçalho) e ocupa até o fim da tela;
// o conteúdo vira uma coluna que pode esticar (flex: 1) para preencher a altura.
// Enquanto houver popup aberto, a tela de trás não rola (contador: popups um sobre o outro).
let _travasRolagem = 0;
function useTravarRolagem() {
  useEffect(() => {
    const el = document.documentElement;
    if (_travasRolagem++ === 0) { el.style.overflow = "hidden"; document.body.style.overflow = "hidden"; }
    return () => { if (--_travasRolagem === 0) { el.style.overflow = ""; document.body.style.overflow = ""; } };
  }, []);
}
// Botão "voltar" do celular fecha o popup de cima (em vez de sair da tela). Cada popup aberto
// ganha uma entrada no histórico; fechado pelo X, a entrada é tirada sem fechar o popup de baixo.
const _pilhaVoltar = [];
let _ignorarVoltar = 0;
window.addEventListener("popstate", () => {
  if (_ignorarVoltar > 0) { _ignorarVoltar--; return; }
  _pilhaVoltar[_pilhaVoltar.length - 1]?.fechar.current?.();
});
function useVoltarFecha(onFechar) {
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  useEffect(() => {
    const id = Math.random().toString(36).slice(2);
    const item = { id, fechar };
    _pilhaVoltar.push(item);
    history.pushState({ ...history.state, popup: id }, "");
    return () => {
      _pilhaVoltar.splice(_pilhaVoltar.indexOf(item), 1);
      if (history.state?.popup === id) { _ignorarVoltar++; history.back(); }
    };
  }, []);
}
// "Quem ligou e desligou": por aparelho, a última vez que ligou e a última que desligou em 24 h.
// A hora e a origem vêm do Home Assistant; o nome, dos toques guardados pelo app (acionamentos.sql).
function HistoricoModal({ equipamentos, ambientes, ents, pedirHA, onFechar }) {
  const [dados, setDados] = useState(null), [erro, setErro] = useState(""), [vez, setVez] = useState(0);
  const [busca, setBusca] = useState(""), [soLigados, setSoLigados] = useState(false);
  const aparelhos = equipamentos.filter((q, i) => temHistorico(q.entity_id) && equipamentos.findIndex((x) => x.entity_id === q.entity_id) === i);
  useEffect(() => {
    let vivo = true;
    (async () => {
      const ids = aparelhos.map((q) => q.entity_id), de = new Date(Date.now() - 24 * 3600e3), periodo = { start_time: de.toISOString(), end_time: new Date().toISOString(), entity_ids: ids };
      try {
        const [eventos, historico, eu, toques] = await Promise.all([
          pedirHA({ type: "logbook/get_events", ...periodo }, 40000).catch(() => []), // só a origem: sem ela, fica "não identificada"
          pedirHA({ type: "history/history_during_period", ...periodo, include_start_time_state: true, significant_changes_only: false, minimal_response: true, no_attributes: true }, 40000),
          pedirHA({ type: "auth/current_user" }).catch(() => null),
          supabase.from("acionamentos").select("entity_id, nome, ligou, em").gte("em", de.toISOString()).order("em", { ascending: false }).limit(1000),
        ]);
        if (!vivo) return;
        setDados({ semNomes: !!toques.error, hist: montarHistorico({ ids, de: de.getTime(), historico: historico || {}, eventos: eventos || [], uidApp: eu?.id, acionamentos: toques.data || [], ents }) });
      } catch (e) { if (vivo) setErro(e.message); }
    })();
    return () => { vivo = false; };
  }, [vez]); // eslint-disable-line react-hooks/exhaustive-deps
  const hora = (t) => { const d = new Date(t); return `${d.toDateString() === new Date().toDateString() ? "hoje" : "ontem"}, ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`; };
  const linhas = aparelhos.map((q) => {
    const h = dados?.hist[q.entity_id];
    return { id: q.entity_id, h, nome: q.nome || ents[q.entity_id]?.attributes?.friendly_name || q.entity_id, comodo: ambientes.find((a) => a.id === q.ambiente_id)?.nome || "",
      on: ligado(q.entity_id, ents[q.entity_id]?.state), t: Math.max(h?.ligou?.t || 0, h?.desligou?.t || 0) };
  }).filter((x) => (x.h || x.on) && (!soLigados || x.on) && norm(`${x.nome} ${x.comodo}`).includes(norm(busca.trim())))
    .sort((a, b) => b.t - a.t || a.nome.localeCompare(b.nome));
  const linha = (cor, rot, x) => x && (
    <div className="flex" style={{ gap: 8, fontSize: 13.5, marginTop: 4, color: C.terra }}>
      <span style={{ width: 8, height: 8, borderRadius: 99, background: cor, flexShrink: 0, marginTop: 6 }} />
      <span className="min-w-0"><b>{rot}</b> {hora(x.t)} · {x.quem}</span>
    </div>
  );
  return (
    <Sheet titulo="Quem ligou e desligou" onFechar={onFechar}>
      <div style={{ color: C.cinza, fontSize: 13, marginBottom: 10 }}>A última vez de cada aparelho, nas últimas 24 horas.{!dados?.semNomes && " “Origem não identificada” é o que não passou pelo app: tecla na parede, automação, outro sistema ou aparelho que perdeu o sinal e voltou."}</div>
      {erro && <div style={{ color: C.vermelho, fontSize: 13.5, marginBottom: 8 }}>{erro} <button onClick={() => { setErro(""); setVez((n) => n + 1); }} style={{ color: C.pasto, fontWeight: 700, padding: "6px 4px" }}>Tentar de novo</button></div>}
      {!dados && !erro && <div style={{ color: C.cinza, fontSize: 14 }}>Consultando a casa…</div>}
      {dados && (<>
        {dados.semNomes && <div style={{ background: alfa(C.ambar, 14), borderRadius: 10, padding: "8px 10px", fontSize: 13, marginBottom: 10 }}>Os nomes de quem tocou no app não puderam ser lidos. Por isso até o que foi feito pelo app aparece como “Origem não identificada”.</div>}
        <div className="flex gap-2" style={{ marginBottom: 10 }}>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar aparelho ou cômodo" aria-label="Buscar aparelho ou cômodo" style={{ ...inpSt, fontSize: 16, flex: 1, minWidth: 0 }} />
          <button aria-pressed={soLigados} onClick={() => setSoLigados((v) => !v)} style={{ flexShrink: 0, borderRadius: 10, padding: "0 12px", fontSize: 13, fontWeight: 700, background: soLigados ? C.pasto : "transparent", color: soLigados ? "#fff" : C.cinza, border: `1px solid ${soLigados ? C.pasto : C.linha}` }}>Ligados agora</button>
        </div>
        {linhas.length === 0 && <div style={{ color: C.cinza, fontSize: 14 }}>Nada encontrado.</div>}
        {linhas.map((x) => { const [lig, desl] = rotulosHist(x.id); const abre = lig !== "Ligou"; return (
          <div key={x.id} style={{ background: C.card, border: `1px solid ${C.linha}`, borderRadius: 14, padding: "10px 12px", marginBottom: 8 }}>
            <div className="flex items-center" style={{ gap: 8 }}>
              <div className="flex-1 min-w-0"><span className="font-bold" style={{ fontSize: 15 }}>{x.nome}</span>{x.comodo && <span style={{ color: C.cinza, fontSize: 12.5 }}> · {x.comodo}</span>}</div>
              {x.on && <span style={{ flexShrink: 0, background: alfa(C.pasto, 16), color: C.pasto, borderRadius: 999, padding: "3px 9px", fontSize: 12, fontWeight: 700 }}>{abre ? (lig === "Abriu" ? "Aberto" : "Destrancado") : "Ligado"}</span>}
            </div>
            {(x.h?.desligou?.t || 0) > (x.h?.ligou?.t || 0) ? <>{linha(C.cinzaClaro, desl, x.h.desligou)}{linha(C.pasto, lig, x.h.ligou)}</> : <>{linha(C.pasto, lig, x.h?.ligou)}{linha(C.cinzaClaro, desl, x.h?.desligou)}</>}
            {!x.h && <div style={{ color: C.cinza, fontSize: 13.5, marginTop: 4 }}>Sem mudança registrada nas últimas 24 horas.</div>}
          </div>
        ); })}
      </>)}
    </Sheet>
  );
}
function Sheet({ titulo, onFechar, children, topo, acao }) {
  useTravarRolagem();
  useVoltarFecha(onFechar);
  const cheio = topo != null;
  return (
    <div data-sem-gesto style={{ position: "fixed", inset: 0, background: "#0006", zIndex: 70, display: "flex", alignItems: "flex-end", justifyContent: "center" }} onClick={onFechar}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: C.bg, width: "100%", maxWidth: 460, borderTopLeftRadius: 22, borderTopRightRadius: 22,
        ...(cheio ? { height: `calc(100dvh - ${topo}px)`, display: "flex", flexDirection: "column", overflow: "hidden" } : { maxHeight: "92dvh", overflowY: "auto" }) }}>
        <div style={{ position: "sticky", top: 0, background: C.bg, padding: "16px 16px 10px", display: "flex", alignItems: "center", justifyContent: "space-between", zIndex: 2, flexShrink: 0 }}><div className="font-bold text-lg">{titulo}</div><div className="flex items-center gap-2">{acao}<button onClick={onFechar} style={{ background: C.card, borderRadius: 999, padding: 7, border: `1px solid ${C.linha}` }}><X size={18} /></button></div></div>
        <div className="px-4 pb-6" style={cheio ? { flex: 1, minHeight: 0, display: "flex", flexDirection: "column", overflowY: "auto" } : undefined}>{children}</div>
      </div>
    </div>
  );
}
