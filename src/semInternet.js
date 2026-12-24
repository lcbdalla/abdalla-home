// "Usar sem internet neste celular": cópia, neste aparelho, do que o Controle precisa para abrir e comandar a casa
// pelo Wi-Fi do rancho com a internet fora. Desligada por padrão. Conferência: node src/semInternet.teste.mjs
// ponytail: guarda sem cifrar. A chave teria de ficar no mesmo aparelho, então cifrar aqui só pareceria seguro.
// Sem prazo, por decisão do dono (24/12/2026): vale até sair, trocar de conta, desligar ou perder a permissão.
// Quem perdeu o celular precisa TROCAR o token no Home Assistant e na ha_config (tirar a pessoa do app não basta).

const CHAVE = "semInternet"; // { uid, perfil, config, ha }
const CONTA = "contaAparelho";
const ESTADOS = ["controleEnts", "controleIdsHA", "controleIdsHAem"]; // última situação dos aparelhos

const ler = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const apagar = (...ks) => { for (const k of ks) try { localStorage.removeItem(k); } catch { /* sem storage */ } };

// Só a família (administrador com controle), que já recebe o token hoje. Nunca visitante, criança ou colaborador.
export const podeSemInternet = (p) => p?.papel === "admin" && p.ativo !== false && !p.expiraEm && !p.ehTv && !!(p.podeControle || p.podeGerirControle);

export const desligarCopia = () => apagar(CHAVE);
export const limparAparelho = () => apagar(CHAVE, CONTA, ...ESTADOS);

// A cópia válida desta pessoa, ou null. De outra conta ou de quem não pode mais: apaga.
export function lerCopia(uid) {
  const c = ler(CHAVE);
  if (!c) return null;
  if (uid && c.uid === uid && c.perfil?.id === uid && podeSemInternet(c.perfil)) return c;
  desligarCopia();
  return null;
}

export function ligarCopia(perfil, partes) {
  if (!podeSemInternet(perfil)) return false;
  return gravar(CHAVE, { ...partes, uid: perfil.id, perfil });
}
// Atualiza a cópia, só se a pessoa ligou a opção neste aparelho.
export function atualizarCopia(uid, partes) {
  const c = lerCopia(uid);
  if (c && !gravar(CHAVE, { ...c, ...partes })) desligarCopia(); // sem espaço: melhor sem cópia do que com uma velha
}

// Resposta do SERVIDOR sobre o perfil (nunca chamar com falha de rede). null = acesso removido.
export function perfilConfirmado(uid, perfil) {
  if (!perfil || perfil.ativo === false) limparAparelho();
  else if (podeSemInternet(perfil)) atualizarCopia(uid, { perfil });
  else desligarCopia();
}

// Outra conta entrou neste aparelho: não herda nada da anterior.
export function contaEntrou(uid) {
  const antes = ler(CONTA);
  if (antes && antes !== uid) limparAparelho();
  if (antes !== uid) gravar(CONTA, uid);
}
