/** Partidas novas de uma pessoa: pela API pública do chess.com ou por um arquivo baixado do site. */
import { separarPgn } from "../importar.ts";
import { corDe, type PartidaCrua, serve } from "./partidas.ts";

export interface Achadas {
  /** as que o bot pode usar e ainda não viu, da mais antiga para a mais nova */
  novas: PartidaCrua[];
  /** novas de outro ritmo ou variante, que ficam de fora */
  fora: number;
}
export class NaoEhEle extends Error {}

const mes = (t: number) => new Date(t * 1000).toISOString().slice(0, 7).replace("-", "/");
const API = "https://api.chess.com/pub/player/";
export const enderecoDoArquivo = (usuario: string, t: number) => `${API}${encodeURIComponent(usuario.trim().toLowerCase())}/games/${mes(t)}/pgn`;

/**
 * Separa o que é novo. `visto` é o fim da última partida que o bot conhece: ela precisa estar na lista, porque é a
 * prova de que as partidas são da pessoa que o bot imita e de que nada ficou faltando no meio.
 */
export function separarNovas(todas: PartidaCrua[], usuario: string, visto: number, ritmos?: string[]): Achadas {
  const dele = [...new Map(todas.filter((x) => corDe(x, usuario)).map((x) => [x.url, x])).values()].sort((a, b) => a.end_time - b.end_time);
  if (!dele.some((x) => x.end_time === visto)) throw new NaoEhEle("A última partida que o bot conhece não está nesta lista.");
  const depois = dele.filter((x) => x.end_time > visto), novas = depois.filter((x) => serve(x, ritmos));
  return { novas, fora: depois.length - novas.length };
}

type Buscar = (u: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
export async function buscarNovas(usuario: string, visto: number, buscar: Buscar = (u) => fetch(u, { cache: "no-store" }), ritmos?: string[]): Promise<Achadas> {
  const pegar = async <T>(u: string): Promise<T> => {
    let r; try { r = await buscar(u); } catch { throw new Error("Não consegui falar com o chess.com."); }
    if (!r.ok) throw new Error(r.status === 404 ? `O usuário ${usuario} não existe no chess.com.` : `O chess.com recusou o pedido (código ${r.status}).`);
    return r.json() as Promise<T>;
  };
  const { archives } = await pegar<{ archives: string[] }>(`${API}${encodeURIComponent(usuario.trim().toLowerCase())}/games/archives`), todas: PartidaCrua[] = [];
  // Em série: a API recusa rajadas.
  for (const u of archives.filter((a) => a.slice(-7) >= mes(visto))) todas.push(...(await pegar<{ games: PartidaCrua[] }>(u)).games);
  return separarNovas(todas, usuario, visto, ritmos);
}

const FIM: [RegExp, string][] = [[/resignation/, "resigned"], [/checkmate/, "checkmated"], [/on time/, "timeout"], [/abandoned/, "abandoned"]];
const classe = (tc: string) => { const [b, i = 0] = tc.split("+").map(Number), t = b + 40 * i; return !(t > 0) || tc.includes("/") ? "daily" : t < 180 ? "bullet" : t < 600 ? "blitz" : "rapid"; };
/** Lê o arquivo do mês, no formato PGN do site ou no JSON da API. */
export function lerArquivo(texto: string): PartidaCrua[] {
  if (/^\s*\{/.test(texto)) { const { games } = JSON.parse(texto) as { games?: PartidaCrua[] }; if (!Array.isArray(games)) throw new Error("Este arquivo não tem partidas do chess.com."); return games; }
  const r = separarPgn(texto).flatMap((pgn): PartidaCrua[] => {
    const h = Object.fromEntries([...pgn.matchAll(/^\[(\w+) "([^"]*)"\]/gm)].map((m) => [m[1], m[2]])), fim = Date.parse(`${h.EndDate?.replaceAll(".", "-")}T${h.EndTime}Z`) / 1000;
    if (!h.Link || !fim || !h.TimeControl) return [];
    const perdeu = FIM.find(([x]) => x.test(h.Termination ?? ""))?.[1] ?? "lose", lado = (nome: string, rating: string, ganhou: string) => ({ username: nome, rating: Number(rating), result: h.Result === "1/2-1/2" ? "agreed" : h.Result === ganhou ? "win" : perdeu });
    return [{ url: h.Link, pgn, end_time: fim, time_class: classe(h.TimeControl), rules: h.Variant ? "outra" : "chess", time_control: h.TimeControl, white: lado(h.White, h.WhiteElo, "1-0"), black: lado(h.Black, h.BlackElo, "0-1") }];
  });
  if (!r.length) throw new Error("Este arquivo não tem partidas do chess.com.");
  return r;
}

const NOMES: [RegExp, string][] = [[/^Sicilian/, "Siciliana"], [/^French/, "Francesa"], [/^Caro-Kann/, "Caro-Kann"], [/^Scandinavian/, "Escandinava"], [/^Italian/, "Italiana"], [/^Ponziani/, "Ponziani"], [/^Pirc/, "Pirc"], [/^Ruy-Lopez/, "Ruy López"], [/^Scotch/, "Escocesa"], [/^Philidor/, "Philidor"], [/^Petrovs?/, "Petrov"], [/^Vienna/, "Vienense"], [/^Bishops-Opening/, "Abertura do Bispo"], [/^Queens-Gambit/, "Gambito da Dama"], [/^London/, "Sistema Londres"], [/^Kings-Pawn/, "Peão do rei"], [/^Queens-Pawn/, "Peão da dama"], [/^English/, "Inglesa"], [/^Kings-Gambit/, "Gambito do Rei"], [/^Four-Knights/, "Quatro Cavalos"], [/^Alekhine/, "Alekhine"], [/^Modern/, "Moderna"]];
export function aberturaDe(x: PartidaCrua): string {
  const n = /ECOUrl "[^"]*\/([^"/]*)"/.exec(x.pgn)?.[1]; if (!n) return "Sem nome";
  return NOMES.find(([r]) => r.test(n))?.[1] ?? n.replace(/-?\d.*$/, "").split("-").slice(0, 3).join(" ");
}
const PERDEU: Record<string, string> = { resigned: "desistência", checkmated: "mate", timeout: "tempo", abandoned: "abandono" };
export function resultadoDe(x: PartidaCrua, usuario: string): { texto: string; tom: "bom" | "ruim" | "" } {
  const [eu, ele] = corDe(x, usuario) === "w" ? [x.white, x.black] : [x.black, x.white], por = PERDEU[eu.result === "win" ? ele.result : eu.result];
  return eu.result === "win" ? { texto: `Vitória${por ? `, ${por}` : ""}`, tom: "bom" } : ele.result === "win" ? { texto: `Derrota${por ? `, ${por}` : ""}`, tom: "ruim" } : { texto: "Empate", tom: "" };
}
