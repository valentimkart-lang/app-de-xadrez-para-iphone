import { BASE } from "../motores/navegador.ts";
import { FEN_INICIAL } from "../nucleo/partida.ts";
import type { Cor } from "../nucleo/tipos.ts";
import type { Abertura, Exercicio, Indice, Linha } from "./tipos.ts";

const guardados = new Map<string, Promise<string>>();
function texto(c: string): Promise<string> {
  const g = guardados.get(c); if (g) return g;
  const p = fetch(`${BASE}aberturas/${c}`).then((r) => { if (!r.ok) throw new Error(`${c}: ${r.status}`); return r.text(); });
  guardados.set(c, p); p.catch(() => guardados.delete(c)); return p;
}
export const lerIndice = async (): Promise<Indice> => JSON.parse(await texto("indice.json"));
export const lerAbertura = async (id: string): Promise<Abertura> => JSON.parse(await texto(`${id}.json`));
export const lerTaticos = async (id: string, lado: Cor) => lerLinhas(await texto(`${id}.puzzles.txt`), lado);

/** Cada linha: id|fen|lances|rating|temas|outros lances bons, um grupo por lance da solução. */
export const lerLinhas = (t: string, lado: Cor): Exercicio[] => t.split("\n").filter(Boolean).map((l) => {
  const [id, fen, lances, rating, temas, bons = ""] = l.split("|"), b = bons.split(";");
  return { id, fen, lances: lances.split(" "), rating: Number(rating), temas: temas.split(" "), bons: lances.split(" ").map((_, i) => b[i]?.split(",").filter(Boolean) ?? []), lado };
});
export const deMemoria = (l: Linha, lado: Cor): Exercicio => ({
  id: l.id, fen: FEN_INICIAL, lances: l.lances.map((x) => x.u), bons: l.lances.map((x) => x.bons ?? []), comentarios: l.lances.map((x) => x.c), lado,
});
