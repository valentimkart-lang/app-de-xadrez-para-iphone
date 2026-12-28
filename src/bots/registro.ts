import { BotGenerico } from "./generico.ts";
import { BotPessoal } from "./pessoal/pessoal.ts";
import type { Bot, FabricaBot, Motores, PerfilBot } from "./tipos.ts";

/**
 * Para um jeito novo de jogar, registre aqui uma fábrica com outro `tipo`.
 * Para uma pessoa nova, basta um PerfilBot (ver importar.ts); nada mais muda.
 */
const FABRICAS: Record<string, FabricaBot> = {
  generico: (p, m) => new BotGenerico(p, m),
  pessoal: (p, m) => new BotPessoal(p, m),
};

export const RATING_MIN = 250, RATING_MAX = 2600;

export const perfilGenerico = (rating: number): PerfilBot => ({
  id: "generico", tipo: "generico", nome: "Bot", rating: Math.min(RATING_MAX, Math.max(RATING_MIN, rating)),
});

export function criarBot(perfil: PerfilBot, m: Motores): Bot {
  const f = FABRICAS[perfil.tipo];
  if (!f) throw new Error(`tipo de bot desconhecido: ${perfil.tipo}`);
  return f(perfil, m);
}
