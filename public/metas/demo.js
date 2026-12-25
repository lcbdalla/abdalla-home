// Dados inventados, só para testar no computador (localhost/?demo&hoje=2027-03-17).
import { diasDoAno } from "./logica.js";
const ate = (h) => diasDoAno().filter((d) => d < h);
export const dados = (h) => ({
  metas: [
    { id: "a", area: "saude", nome: "30 minutos de cardio", tipo: "cardio", alvo: 30 },
    { id: "b", area: "saude", nome: "Hábito da manhã", tipo: "fazer" },
    { id: "c", area: "pessoal", nome: "Manter a calma", tipo: "evitar" },
    { id: "d", area: "pessoal", nome: "Meta de uma vez só", tipo: "unica", detalhe: "Detalhe da meta." },
    { id: "e", area: "profissional", nome: "Meta a definir", tipo: "aguardando", detalhe: "Aguardando os números." },
  ],
  marcas: { b: new Set(ate(h).filter((_, i) => i % 5)), c: new Set(ate(h).filter((_, i) => i % 9 === 4)) },
});
export const minutos = (h) => Object.fromEntries([...ate(h), h].map((d, i) => [d, [35, 0, 42, 18, 30, 51][i % 6]]));
