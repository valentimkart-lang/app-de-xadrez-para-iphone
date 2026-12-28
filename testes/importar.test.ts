import { describe, expect, it } from "vitest";
import { importarChessCom, importarPgn } from "../src/bots/importar.ts";
import { criarBot } from "../src/bots/registro.ts";
import type { Motores } from "../src/bots/tipos.ts";
import { FEN_INICIAL, novaPartida, Partida } from "../src/nucleo/partida.ts";

const jogo = (w: string, b: string, lances: string, extra = "") => `[Event "Teste"]\n[White "${w}"]\n[Black "${b}"]\n[WhiteElo "812"]\n[BlackElo "790"]\n${extra}\n${lances}\n`;
const PGN = [
  jogo("Fulana", "Rival", "1. e4 {[%clk 0:02:59]} 1... e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 1-0"),
  jogo("Rival", "fulana", "1. e4 c5 2. Nf3 d6 3. d4 cxd4 0-1"),
  jogo("FULANA", "Rival", "1. e4 c5 2. Nc3 Nc6 1/2-1/2"),
  jogo("Rival", "Outro", "1. d4 d5 *"),
  jogo("Fulana", "Rival", "1. Zz9 e5 *"),
].join("\n");
const motores: Motores = { stockfish: () => { throw new Error("não devia usar"); }, maia: () => { throw new Error("não devia usar"); }, aleatorio: () => 0.5 };

describe("importar uma pessoa como bot", () => {
  it("monta repertório, rating e estilo só com as partidas dela", () => {
    const { perfil, usadas, ignoradas } = importarPgn(PGN, { jogador: "fulana" });
    expect([usadas, ignoradas]).toEqual([3, 2]);
    expect(perfil.repertorio![FEN_INICIAL.split(" ").slice(0, 4).join(" ")]).toEqual({ e2e4: 2 });
    expect(perfil.rating).toBe(812);
    expect(perfil.estilo!.roque).toBe(7);
  });
  it("o perfil importado joga o próprio repertório pela mesma interface", async () => {
    const { perfil } = importarPgn(PGN, { jogador: "Fulana" }), bot = criarBot(perfil, motores);
    const p = new Partida(novaPartida({ modo: "bot", w: { nome: "eu" }, b: { nome: perfil.nome }, ritmo: { base: null, incremento: 0 }, humano: "w" }));
    p.jogar("e2e4");
    expect(await bot.escolherLance({ partida: p.estado, fen: p.fen, cor: "b", anteriores: [] })).toBe("c7c5");
  });
  it("lê a API do chess.com e ignora variantes", async () => {
    const buscar = async (u: string) => ({ ok: true, status: 200, json: async () => u.endsWith("archives") ? { archives: ["m1", "m2"] } : { games: u === "m1" ? [{ pgn: jogo("Fulana", "Rival", "1. d4 d5 1-0"), rules: "chess960" }] : [{ pgn: jogo("Fulana", "Rival", "1. d4 d5 1-0"), rules: "chess" }] } });
    const r = await importarChessCom("Fulana", { buscar });
    expect([r.usadas, r.perfil.origem]).toEqual([1, "chess.com"]);
  });
  it("explica quando o usuário não existe", async () => {
    await expect(importarChessCom("ninguem", { buscar: async () => ({ ok: false, status: 404, json: async () => ({}) }) })).rejects.toThrow("não encontrado");
  });
});
