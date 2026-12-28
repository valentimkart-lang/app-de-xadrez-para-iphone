import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { deUci } from "../src/nucleo/partida.ts";
import { escolherPuzzle, lerPuzzles, novoPerfil, registrar, variacao } from "../src/puzzles/puzzles.ts";

const base = lerPuzzles(readFileSync("public/dados/puzzles.txt", "utf8"));
describe("puzzles", () => {
  it("todos os puzzles do recorte são válidos, e os de mate terminam em mate", () => {
    expect(base.length).toBeGreaterThan(12000);
    for (const p of base) {
      const c = new Chess(p.fen);
      expect(p.lances.length % 2, p.id).toBe(0);
      for (const l of p.lances) c.move(deUci(l));
      if (p.temas.includes("mate")) expect(c.isCheckmate(), p.id).toBe(true);
    }
  }, 60_000);
  it("começa em 400, sobe a cada acerto e o próximo fica mais difícil", () => {
    let p = novoPerfil("Ana"); expect(p.puzzles.pontos).toBe(400);
    const dificuldade: number[] = [];
    for (let i = 0; i < 150; i++) {
      const z = escolherPuzzle(base, p.puzzles.pontos, new Set(p.puzzles.vistos)); expect(p.puzzles.vistos).not.toContain(z.id);
      const antes = p.puzzles.pontos; p = registrar(p, z, "acerto").perfil; expect(p.puzzles.pontos).toBeGreaterThan(antes); dificuldade.push(z.rating);
    }
    const m = (v: number[]) => v.reduce((a, b) => a + b) / v.length;
    expect(m(dificuldade.slice(100))).toBeGreaterThan(m(dificuldade.slice(0, 50)) + 700);
  });
  it("errar tira pouco e nunca passa de 400 para baixo", () => { expect(variacao(400, 400, false)).toBe(-0); expect(variacao(1000, 1000, false)).toBe(-10); expect(variacao(1000, 1000, true)).toBe(16); });
  it("com ajuda não pontua", () => { const r = registrar(novoPerfil("A"), base[0], "ajuda"); expect(r.delta).toBe(0); expect(r.perfil.puzzles.sequencia).toBe(0); });
});
