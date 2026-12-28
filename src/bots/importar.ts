/**
 * Cria o perfil de um bot a partir de partidas de uma pessoa. Nada aqui depende da interface:
 * o resultado é um PerfilBot, que o app já sabe listar e jogar (guardar("bots", perfil)).
 */
import { Chess } from "chess.js";
import { FEN_INICIAL } from "../nucleo/partida.ts";
import { chavePosicao } from "./posicao.ts";
import type { PerfilBot, Repertorio } from "./tipos.ts";

export interface OpcoesImportar {
  /** nome da pessoa como aparece em White/Black; maiúsculas não importam */
  jogador: string;
  nome?: string;
  /** se faltar, usa a mediana dos ratings mais recentes nas partidas */
  rating?: number;
  tipo?: string;
  /** até que meio-lance guardar o repertório */
  profundidade?: number;
}
export interface Importacao { perfil: PerfilBot; usadas: number; ignoradas: number }

export const separarPgn = (texto: string): string[] =>
  texto.replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "").split(/\n(?=\[Event\s)/).map((p) => p.trim()).filter(Boolean);

const mediana = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
const identificador = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function importarPgn(texto: string, o: OpcoesImportar): Importacao {
  const alvo = o.jogador.trim().toLowerCase(), prof = o.profundidade ?? 24, repertorio: Repertorio = {}, ratings: [string, number][] = [];
  let usadas = 0, ignoradas = 0, meus = 0, capturas = 0; const roques: number[] = [];
  for (const pgn of separarPgn(texto)) {
    const c = new Chess();
    try { c.loadPgn(pgn); } catch { ignoradas++; continue; }
    const h = c.getHeaders(), cor = h.White?.toLowerCase() === alvo ? "w" : h.Black?.toLowerCase() === alvo ? "b" : null, lances = c.history({ verbose: true });
    if (!cor || !lances.length || lances[0].before !== FEN_INICIAL || (h.Variant && !/standard/i.test(h.Variant))) { ignoradas++; continue; }
    usadas++;
    const r = Number(cor === "w" ? h.WhiteElo : h.BlackElo);
    if (r > 0) ratings.push([h.UTCDate ?? h.Date ?? "", r]);
    lances.forEach((m, i) => {
      if (m.color !== cor) return;
      meus++; if (m.captured) capturas++;
      if (m.san.startsWith("O-O")) roques.push(i + 1);
      if (i < prof) { const k = (repertorio[chavePosicao(m.before)] ??= {}); k[m.lan] = (k[m.lan] ?? 0) + 1; }
    });
  }
  if (!usadas) throw new Error(`Nenhuma partida normal de ${o.jogador} foi encontrada`);
  const recentes = ratings.sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 50).map(([, r]) => r), rating = o.rating ?? mediana(recentes);
  if (!rating) throw new Error("As partidas não trazem rating; informe um");
  return {
    usadas, ignoradas,
    perfil: {
      id: `pessoa-${identificador(o.jogador)}`, tipo: o.tipo ?? "generico", nome: o.nome ?? o.jogador, rating: Math.min(2600, Math.max(250, rating)), repertorio,
      estilo: { capturas: meus ? capturas / meus : undefined, roque: roques.length ? roques.reduce((a, b) => a + b, 0) / roques.length : undefined, partidas: usadas }, origem: "pgn",
    },
  };
}

type Buscar = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
/** Partidas dos últimos meses pela API pública do chess.com. Só precisa do nome de usuário. */
export async function importarChessCom(usuario: string, o: Partial<OpcoesImportar> & { meses?: number; buscar?: Buscar } = {}): Promise<Importacao> {
  const buscar: Buscar = o.buscar ?? ((u) => fetch(u));
  const pegar = async <T>(u: string): Promise<T> => {
    const r = await buscar(u);
    if (!r.ok) throw new Error(r.status === 404 ? `Usuário ${usuario} não encontrado no chess.com` : `O chess.com respondeu ${r.status}`);
    return r.json() as Promise<T>;
  };
  const { archives } = await pegar<{ archives: string[] }>(`https://api.chess.com/pub/player/${encodeURIComponent(usuario.trim().toLowerCase())}/games/archives`);
  const pgns: string[] = [];
  // Em série: a API recusa rajadas de pedidos simultâneos.
  for (const url of archives.slice(-(o.meses ?? 6))) {
    const { games } = await pegar<{ games: { pgn?: string; rules?: string }[] }>(url);
    for (const g of games) if (g.pgn && (g.rules ?? "chess") === "chess") pgns.push(g.pgn);
  }
  const r = importarPgn(pgns.join("\n\n"), { ...o, jogador: usuario });
  return { ...r, perfil: { ...r.perfil, origem: "chess.com" } };
}
