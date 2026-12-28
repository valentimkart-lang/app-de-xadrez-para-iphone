import type { Estudo } from "../aberturas/progresso.ts";

export interface Puzzle { id: string; fen: string; lances: string[]; rating: number; temas: string[] }

export interface PerfilJogador {
  id: string;
  nome: string;
  criadoEm: number;
  /** rating informado pelo jogador; ajusta a revisão */
  rating?: number;
  /** aulas de abertura; ausente em perfis antigos */
  aberturas?: Estudo;
  puzzles: { pontos: number; recorde: number; resolvidos: number; tentados: number; sequencia: number; vistos: string[]; historico: number[] };
}
export const PONTOS_INICIAIS = 400;

export const novoPerfil = (nome: string): PerfilJogador => ({
  id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, nome, criadoEm: Date.now(),
  puzzles: { pontos: PONTOS_INICIAIS, recorde: PONTOS_INICIAIS, resolvidos: 0, tentados: 0, sequencia: 0, vistos: [], historico: [PONTOS_INICIAIS] },
});

export function lerPuzzles(texto: string): Puzzle[] {
  return texto.split("\n").filter(Boolean).map((l) => {
    const [id, fen, lances, rating, temas] = l.split("|");
    return { id, fen, lances: lances.split(" "), rating: Number(rating), temas: temas.split(" ") };
  });
}

/** Sorteia perto da pontuação; se já viu todos, alarga a busca. `base` vem ordenada por rating. */
export function escolherPuzzle(base: Puzzle[], pontos: number, vistos: Set<string>, rnd = Math.random): Puzzle {
  for (const raio of [40, 80, 160, 400, 4000]) {
    const c = base.filter((p) => Math.abs(p.rating - pontos) <= raio && !vistos.has(p.id));
    if (c.length >= (raio < 400 ? 12 : 1)) return c[Math.floor(rnd() * c.length)];
  }
  return base[Math.floor(rnd() * base.length)];
}

/** Resolver sempre dá pontos; errar tira menos, e ninguém cai abaixo do ponto de partida. */
export function variacao(pontos: number, puzzle: number, acertou: boolean): number {
  const esperado = 1 / (1 + 10 ** ((puzzle - pontos) / 400));
  if (acertou) return Math.max(5, Math.round(32 * (1 - esperado)));
  return -Math.min(pontos - PONTOS_INICIAIS, Math.max(3, Math.round(20 * esperado)));
}

export function registrar(p: PerfilJogador, z: Puzzle, r: "acerto" | "erro" | "ajuda"): { perfil: PerfilJogador; delta: number } {
  const a = p.puzzles, delta = r === "ajuda" ? 0 : variacao(a.pontos, z.rating, r === "acerto"), pontos = a.pontos + delta;
  return {
    delta, perfil: { ...p, puzzles: {
      pontos, recorde: Math.max(a.recorde, pontos), resolvidos: a.resolvidos + (r === "acerto" ? 1 : 0), tentados: a.tentados + 1,
      sequencia: r === "acerto" ? a.sequencia + 1 : 0, vistos: [...a.vistos, z.id].slice(-4000), historico: [...a.historico, pontos].slice(-200),
    } },
  };
}

const TEMAS: Record<string, string> = {
  mateIn1: "mate em 1", mateIn2: "mate em 2", mateIn3: "mate em 3", mateIn4: "mate em 4", mateIn5: "mate em 5", fork: "garfo", pin: "cravada", skewer: "espeto",
  hangingPiece: "peça solta", backRankMate: "mate do corredor", smotheredMate: "mate sufocado", discoveredAttack: "ataque descoberto", discoveredCheck: "xeque descoberto", doubleCheck: "xeque duplo",
  sacrifice: "sacrifício", deflection: "desvio", attraction: "atração", promotion: "promoção", trappedPiece: "peça presa", defensiveMove: "lance defensivo", quietMove: "lance quieto",
  zugzwang: "zugzwang", intermezzo: "lance intermediário", interference: "interferência", clearance: "liberação", capturingDefender: "eliminar o defensor", exposedKing: "rei exposto",
  xRayAttack: "raio X", enPassant: "en passant", castling: "roque", underPromotion: "subpromoção", attackingF2F7: "ataque em f2/f7", advancedPawn: "peão avançado", endgame: "final", opening: "abertura", middlegame: "meio-jogo",
};
const GENERICOS = new Set(["endgame", "opening", "middlegame", "advancedPawn"]);
export function temasPorExtenso(t: string[]): string[] {
  const v = t.filter((x) => TEMAS[x]), esp = v.filter((x) => !GENERICOS.has(x));
  return (esp.length ? esp : v).slice(0, 3).map((x) => TEMAS[x]);
}
