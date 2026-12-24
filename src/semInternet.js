// "Usar sem internet neste celular": cópia, neste aparelho, do que o Controle precisa para abrir e comandar a casa
// pelo Wi-Fi do rancho com a internet fora. Desligada por padrão. Conferência: node src/semInternet.teste.mjs
// ponytail: guarda sem cifrar. A chave teria de ficar no mesmo aparelho, então cifrar aqui só pareceria seguro.
// Quem perdeu o celular precisa TROCAR o token no Home Assistant e na ha_config (tirar a pessoa do app não basta).

const CHAVE = "semInternet"; // { uid, confirmadoEm, perfil, config, ha }
const CONTA = "contaAparelho";
const VALIDADE = 30 * 24 * 3600e3; // sem conferir o acesso pela internet
const ESTADOS = ["controleEnts", "controleIdsHA", "controleIdsHAem"]; // última situação dos aparelhos

const ler = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const apagar = (...ks) => { for (const k of ks) try { localStorage.removeItem(k); } catch { /* sem storage */ } };

// Só a família (administrador com controle), que já recebe o token hoje. Nunca visitante, criança ou colaborador.
export const podeSemInternet = (p) => p?.papel === "admin" && p.ativo !== false && !p.expiraEm && !p.ehTv && !!(p.podeControle || p.podeGerirControle);

export const desligarCopia = () => apagar(CHAVE);
export const limparAparelho = () => apagar(CHAVE, CONTA, ...ESTADOS);

// A cópia válida desta pessoa, ou null. Vencida, de outra conta ou de quem não pode mais: apaga.
export function lerCopia(uid, agora = Date.now()) {
  const c = ler(CHAVE);
  if (!c) return null;
  const idade = agora - c.confirmadoEm;
  if (uid && c.uid === uid && c.perfil?.id === uid && podeSemInternet(c.perfil) && idade < VALIDADE && idade > -24 * 3600e3) return c;
  desligarCopia();
  return null;
}
export const validaAte = (c) => c.confirmadoEm + VALIDADE;

export function ligarCopia(perfil, partes) {
  if (!podeSemInternet(perfil)) return false;
  return gravar(CHAVE, { ...partes, uid: perfil.id, perfil, confirmadoEm: Date.now() });
}
// Atualiza a cópia, só se a pessoa ligou a opção neste aparelho.
export function atualizarCopia(uid, partes) {
  const c = lerCopia(uid);
  if (c && !gravar(CHAVE, { ...c, ...partes })) desligarCopia(); // sem espaço: melhor sem cópia do que com uma velha
}

// Resposta do SERVIDOR sobre o perfil (nunca chamar com falha de rede). null = acesso removido.
export function perfilConfirmado(uid, perfil) {
  if (!perfil || perfil.ativo === false) limparAparelho();
  else if (podeSemInternet(perfil)) atualizarCopia(uid, { perfil, confirmadoEm: Date.now() });
  else desligarCopia();
}

// Outra conta entrou neste aparelho: não herda nada da anterior.
export function contaEntrou(uid) {
  const antes = ler(CONTA);
  if (antes && antes !== uid) limparAparelho();
  if (antes !== uid) gravar(CONTA, uid);
}
