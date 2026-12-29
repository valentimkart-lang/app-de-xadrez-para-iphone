import { Chess, type Square } from "chess.js";
import { MATE } from "../../motores/uci.ts";

/** De que jeito um lance ruim é ruim. A ordem é a de exibição. */
export const TIPOS = { mate: "deixou passar um mate", levaMate: "permitiu um mate", entrega: "colocou uma peça em perigo", ameaca: "não viu a ameaça a uma peça", tatica: "deixou passar um ganho de material", outro: "piorou a posição" } as const;
export type TipoErro = keyof typeof TIPOS;
/** A partir daqui, em pontos esperados, conta como erro; acima de 0,2 é grave (as mesmas faixas da revisão). */
export const ERRO = 0.1, GRAVE = 0.2;

const VALOR: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
/** A peça de `eu` que mais perde se for capturada agora, contando só a primeira troca. */
function emPerigo(c: Chess, eu: "w" | "b"): { valor: number; casa: string } {
  const ele = eu === "w" ? "b" : "w"; let r = { valor: 0, casa: "" };
  for (const linha of c.board()) for (const p of linha) {
    if (!p || p.color !== eu || p.type === "k") continue;
    const at = c.attackers(p.square, ele); if (!at.length) continue;
    const v = VALOR[p.type] - (c.isAttacked(p.square, eu) ? Math.min(...at.map((s) => VALOR[c.get(s as Square)!.type] || 99)) : 0);
    if (v > r.valor) r = { valor: v, casa: p.square };
  }
  return r;
}
/** `cp` do lance jogado e do melhor, do ponto de vista de quem joga. */
export function classificar(fen: string, lance: string, cp: number, melhor: string, cpMelhor: number): TipoErro {
  if (cpMelhor >= MATE - 1000 && cp < MATE - 1000) return "mate";
  if (cp <= -MATE + 1000 && cpMelhor > -MATE + 1000) return "levaMate";
  const c = new Chess(fen), eu = c.turn(), antes = emPerigo(c, eu), deUci = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  c.move(deUci(lance)); const depois = emPerigo(c, eu); c.undo();
  if (depois.valor >= 2) return depois.casa === lance.slice(2, 4) || antes.valor < 2 ? "entrega" : "ameaca";
  const m = c.move(deUci(melhor));
  return m.captured || /[+#]/.test(m.san) ? "tatica" : "outro";
}
