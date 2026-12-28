import { existsSync, readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { afterAll, describe, expect, it, vi } from "vitest";
import { stockfishNode } from "../scripts/motores-node.ts";
import { deMemoria, lerLinhas } from "../src/aberturas/dados.ts";
import { julgar } from "../src/aberturas/erro.ts";
import * as P from "../src/aberturas/progresso.ts";
import type { Abertura, Indice, ItemTrilha } from "../src/aberturas/tipos.ts";
import { FEN_INICIAL, deUci } from "../src/nucleo/partida.ts";
import { novoPerfil } from "../src/puzzles/puzzles.ts";

vi.hoisted(() => vi.stubGlobal("location", new URL("http://localhost/")));
const ler = (f: string) => readFileSync(`public/aberturas/${f}`, "utf8"), indice: Indice = JSON.parse(ler("indice.json"));
const LS = ["principal", "a", "b", "c"], item = (id: string): ItemTrilha => ({ id, nome: id, lances: "", fen: "", frase: "", linhas: LS, puzzles: 100 }), trilha = [item("um"), item("dois"), item("tres")];
const base = Array.from({ length: 100 }, (_, i) => ({ id: `z${i}` })), num = (id: string) => Number(id.slice(1));

describe("conteúdo das aberturas", () => {
  it("são cinco de cada lado, e a ordem segue o arquivo de trilhas", () => {
    const o = readFileSync("conteudo/aberturas/ordem.txt", "utf8");
    for (const [cor, nome] of [["w", "brancas"], ["b", "pretas"]] as const) {
      expect(indice[cor]).toHaveLength(5);
      expect(indice[cor].map((x) => x.id)).toEqual(new RegExp(`^${nome}:([^:]*?)(?=^\\w+:|(?![^]))`, "m").exec(o)![1].replace(/^#.*$/gm, "").trim().split(/[\s,]+/));
    }
  });
  for (const cor of ["w", "b"] as const) for (const it0 of indice[cor]) it(`${it0.nome}: linhas legais, comentadas e sem dois lances certos na mesma posição`, () => {
    const a: Abertura = JSON.parse(ler(`${it0.id}.json`)), certo = new Map<string, string>(); expect(a.lado).toBe(cor);
    expect(a.linhas[0].tipo).toBe("principal"); expect(a.linhas.length - 1).toBeGreaterThanOrEqual(3); expect(a.linhas.length - 1).toBeLessThanOrEqual(5); expect(it0.linhas).toEqual(a.linhas.map((l) => l.id));
    for (const l of a.linhas) {
      const c = new Chess(FEN_INICIAL), mae = a.linhas.find((x) => x.id === l.de);
      if (l.tipo !== "principal") { expect(l.muda, l.id).toBeTruthy(); expect(l.lances[l.desvio].u).not.toBe(mae!.lances[l.desvio].u); expect(l.lances.slice(0, l.desvio).map((x) => x.u)).toEqual(mae!.lances.slice(0, l.desvio).map((x) => x.u)); }
      for (const [k, x] of l.lances.entries()) {
        expect(x.c.length, `${l.id} ${k}`).toBeGreaterThan(5); expect(x.c.split(/[.?!:](?:\s|$)/).filter(Boolean).length, x.c).toBeLessThanOrEqual(4);
        const pos = c.fen().split(" ").slice(0, 4).join(" "); if (c.turn() === cor) { expect(certo.get(pos) ?? x.u, `${l.id}: ${pos}`).toBe(x.u); certo.set(pos, x.u); for (const b of x.bons ?? []) expect(c.moves({ verbose: true }).map((m) => m.lan)).toContain(b); }
        expect(c.move(deUci(x.u)).san).toBe(x.s);
      }
      expect(c.turn(), `${l.id} termina com lance de quem estuda`).not.toBe(cor);
    }
  });
  it("cada abertura tem puzzles próprios, em ordem de dificuldade e fora da aba Puzzles", () => {
    const aba = new Set(readFileSync("public/dados/puzzles.txt", "utf8").split("\n").map((l) => l.split("|")[0])), vistos = new Set<string>();
    for (const cor of ["w", "b"] as const) for (const x of indice[cor]) {
      const z = lerLinhas(ler(`${x.id}.puzzles.txt`), cor); expect(z.length).toBeGreaterThanOrEqual(50); expect(z).toHaveLength(x.puzzles); expect(z[0].rating!).toBeLessThan(600);
      z.forEach((e, i) => {
        expect(aba.has(e.id), e.id).toBe(false); expect(vistos.has(e.id), `${e.id} repetido`).toBe(false); vistos.add(e.id); if (i) expect(e.rating!).toBeGreaterThanOrEqual(z[i - 1].rating!);
        const c = new Chess(e.fen); expect(c.turn()).not.toBe(cor); for (const u of e.lances) c.move(deUci(u)); if (e.temas!.includes("mate")) expect(c.isCheckmate(), e.id).toBe(true);
      });
    }
  });
});

describe("progresso e desbloqueio", () => {
  const aula = (p: ReturnType<typeof novoPerfil>, id: string) => P.mudar(p, id, LS, { vistas: LS }), memoria = (p: ReturnType<typeof novoPerfil>, id: string) => LS.reduce((q, l) => P.terminarLinha(q, id, LS, l, true), p);
  const rodada = (p: ReturnType<typeof novoPerfil>, id: string, erros: number) => { let q = P.abrirRodada(p, id, LS, base); for (let i = 0; i < 10; i++) q = P.terminarPuzzle(q, id, LS, i >= erros); return q; };
  it("libera a próxima só com aula, memória e 8 de 10", () => {
    let p = novoPerfil("Ana"); expect(trilha.map((_, i) => P.liberada(p, trilha, i))).toEqual([true, false, false]);
    p = memoria(aula(p, "um"), "um"); expect(P.liberada(p, trilha, 1)).toBe(false); expect(P.faltaPorExtenso(P.progresso(p, "um"), LS)).toBe("acertar 8 de 10 puzzles");
    p = rodada(p, "um", 3); expect(P.progresso(p, "um").rodada!.voltam).toHaveLength(3); p = P.fecharRodada(p, "um", LS); expect(P.liberada(p, trilha, 1)).toBe(false);
    expect(P.falta(P.progresso(p, "um"), LS)).toEqual({ aula: 0, memoria: 0, tatica: true }); // só os puzzles se repetem
    p = P.fecharRodada(rodada(p, "um", 2), "um", LS); expect(trilha.map((_, i) => P.liberada(p, trilha, i))).toEqual([true, true, false]); expect(p.puzzles.pontos).toBe(400);
    p = P.refazer(p, "um", LS); expect(P.progresso(p, "um").vistas).toEqual([]); expect(P.liberada(p, trilha, 1)).toBe(true);
  });
  it("puzzle errado volta até sair limpo, sem mudar a nota", () => {
    let p = rodada(novoPerfil("Ana"), "um", 2); const r = P.progresso(p, "um").rodada!, [x, y] = r.voltam; expect(P.daVez(r)).toBe(x);
    p = P.terminarPuzzle(p, "um", LS, false); expect(P.progresso(p, "um").rodada!.voltam).toEqual([y, x]);
    p = P.terminarPuzzle(P.terminarPuzzle(p, "um", LS, true), "um", LS, true); expect(P.daVez(P.progresso(p, "um").rodada!)).toBeNull(); expect(P.progresso(p, "um").rodada!.acertos).toBe(8);
  });
  it("linha com erro ou dica vai para o fim da fila", () => {
    let p = P.terminarLinha(novoPerfil("Ana"), "um", LS, "principal", false); expect(P.progresso(p, "um").fila).toEqual(["a", "b", "c", "principal"]); expect(P.estudo(p).pontos).toBe(0);
    p = P.terminarLinha(p, "um", LS, "a", true); expect(P.progresso(p, "um").feitas).toEqual(["a"]); expect(P.estudo(p).pontos).toBe(20);
  });
  it("a rodada sobe de dificuldade e só repete puzzle depois de usar a faixa inteira", () => {
    let usados: string[] = []; const todos = new Set<string>();
    for (let r = 0; r < 10; r++) { const s = P.sortearRodada(base, usados); usados = s.usados; expect(s.ids.map((x) => Math.floor(num(x) / 10))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); s.ids.forEach((x) => todos.add(x)); }
    expect(todos.size).toBe(100); expect(P.sortearRodada(base, usados).ids).toHaveLength(10);
  });
});

describe("explicação do erro", () => {
  const sf = stockfishNode(); afterAll(() => sf.encerrar());
  const depois = (...l: string[]) => { const c = new Chess(); for (const x of l) c.move(x); return c; }, uci = (c: Chess, san: string) => c.moves({ verbose: true }).find((m) => m.san === san)!.lan;
  it("diz qual peça foi entregue, avisa do mate e aceita lance bom", async () => {
    let c = depois("e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6"); let r = await julgar(sf, c.fen(), uci(c, "Ba6"), uci(c, "d3"), false); expect(r.bom).toBe(false); expect(r.texto).toMatch(/a6.*bispo|bispo.*a6/);
    r = await julgar(sf, c.fen(), uci(c, "Nc3"), uci(c, "d3"), false); expect(r.bom).toBe(true);
    c = depois("f3", "e5"); r = await julgar(sf, c.fen(), uci(c, "g4"), uci(c, "e4"), false); expect(r.texto).toContain("xeque-mate");
  }, 30_000);
  it("o exercício de memória leva todos os lances e comentários da linha", () => {
    expect(existsSync("public/aberturas/italiana.json")).toBe(true); const a: Abertura = JSON.parse(ler("italiana.json")), m = deMemoria(a.linhas[0], a.lado); expect(m.lances).toHaveLength(m.comentarios!.length); expect(m.bons).toHaveLength(m.lances.length);
  });
});
