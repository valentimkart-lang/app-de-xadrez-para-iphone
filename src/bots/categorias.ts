/** Seções da tela de bots. Tudo vem de dados: categorias.json e os campos `categoria` e `status` de cada perfil. */
import lista from "./categorias.json" with { type: "json" };
import type { PerfilBot } from "./tipos.ts";

export interface Categoria { id: string; titulo: string; descricao: string }
export const CATEGORIAS: Categoria[] = lista;
/** Bot sem categoria, ou com uma que não existe, cai aqui: é o caso dos importados de uma cópia. */
const SOBRA = "importados";

/** A versão de teste do app mostra também os bots em treino. O script de publicação do teste liga esta marca. */
export const VERSAO_DE_TESTE = (import.meta as { env?: Record<string, unknown> }).env?.VITE_TESTE === "1";
export const visivel = (b: PerfilBot, teste = VERSAO_DE_TESTE) => teste || b.status !== "em treino";

export function secoes(bots: PerfilBot[], teste = VERSAO_DE_TESTE, categorias = CATEGORIAS): (Categoria & { bots: PerfilBot[] })[] {
  const existe = new Set(categorias.map((c) => c.id)), de = (b: PerfilBot) => (b.categoria && existe.has(b.categoria) ? b.categoria : SOBRA);
  return categorias.map((c) => ({ ...c, bots: bots.filter((b) => visivel(b, teste) && de(b) === c.id).sort((x, y) => x.rating - y.rating) })).filter((c) => c.bots.length);
}
