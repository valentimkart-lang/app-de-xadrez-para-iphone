import { Chess, type Move, type Square } from "chess.js";

export const VALOR: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Ganho líquido de material capturando em `casa`, com as recapturas (só lances legais, então cravadas contam). */
export function ganhoNaCasa(c: Chess, casa: string, capturas?: Move[]): number {
  const cs = (capturas ?? c.moves({ verbose: true })).filter((m) => m.to === casa && m.captured);
  if (!cs.length) return 0;
  const m = cs.reduce((a, b) => (VALOR[b.piece] < VALOR[a.piece] || (a.piece === "k" && b.piece !== "k") ? b : a));
  c.move(m);
  const resposta = Math.max(0, ganhoNaCasa(c, casa));
  c.undo();
  return VALOR[m.captured!] + (m.promotion ? VALOR[m.promotion] - 1 : 0) - resposta;
}

/** A melhor captura à disposição de quem joga. */
export function melhorCaptura(fen: string): { casa: string; peca: string; ganho: number } | null {
  const c = new Chess(fen), todas = c.moves({ verbose: true }).filter((m) => m.captured);
  let r: { casa: string; peca: string; ganho: number } | null = null;
  for (const casa of new Set(todas.map((m) => m.to))) {
    const ganho = ganhoNaCasa(c, casa, todas);
    if (ganho > (r?.ganho ?? 0)) r = { casa, peca: c.get(casa as Square)?.type ?? "p", ganho };
  }
  return r;
}

export function saldoMaterial(fen: string): number {
  let s = 0;
  for (const ch of fen.split(" ")[0]) { const v = VALOR[ch.toLowerCase()]; if (v) s += ch === ch.toLowerCase() ? -v : v; }
  return s;
}

/** Peças valiosas atacadas ao mesmo tempo por quem acabou de chegar em `casa`. */
export function alvosDoGarfo(fenDepois: string, casa: string): string[] {
  const c = new Chess(fenDepois), p = c.get(casa as Square);
  if (!p) return [];
  const alvos: string[] = [];
  for (const linha of c.board()) for (const a of linha) {
    if (!a || a.color === p.color || a.type === "p") continue;
    if (!c.attackers(a.square, p.color).includes(casa as Square)) continue;
    if (a.type === "k" || VALOR[a.type] > VALOR[p.type] || !c.attackers(a.square, a.color).length) alvos.push(a.type);
  }
  return alvos;
}

/** Material que quem joga ganha seguindo a variante (positivo = ganha). */
export function materialNaVariante(fen: string, pv: string[], max = 6): number {
  const c = new Chess(fen), sinal = c.turn() === "w" ? 1 : -1, antes = saldoMaterial(fen);
  let n = 0, quieto = saldoMaterial(fen);
  for (const u of pv.slice(0, max)) {
    let m; try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; }
    n++;
    if (n % 2 === 0 || !m.captured) quieto = saldoMaterial(c.fen());
  }
  return (quieto - antes) * sinal;
}
