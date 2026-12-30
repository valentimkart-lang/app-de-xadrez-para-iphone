import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { type Dado, diferencas, escolher, type Jogador, medir, quantis, RECEITA, somar, treinar } from "../src/bots/pessoal/aprender.ts";
import { aberturaDe, buscarNovas, lerArquivo, NaoEhEle, resultadoDe, separarNovas } from "../src/bots/pessoal/novas.ts";
import { lancesDe } from "../src/bots/pessoal/partidas.ts";
import { BotPessoal, chanceDeDesistir } from "../src/bots/pessoal/pessoal.ts";
import { escalaDoRitmo } from "../src/bots/pessoal/tempo.ts";
import { classificar } from "../src/bots/pessoal/erros.ts";
import { BOTS_DO_APP } from "../src/bots/doApp.ts";
import { novaPartida } from "../src/nucleo/partida.ts";
// @ts-expect-error módulo de apoio sem tipos
import { partida } from "./apoio/partidas.mjs";

const EU = "pessoa-teste", T = Date.UTC(2027, 0, 1, 1, 30) / 1000, lista = [0, 1, 2, 3, 4, 5].map((i) => partida(i, T + i * 1000));
const { visto, ...sabe } = JSON.parse(readFileSync("public/bots/valentim-aprendizado.json", "utf8")) as Jogador & { visto: number };
/** Motores de mentira: valor do material depois do lance e chances iguais. */
const dadosDe = (x: any): Dado[] => lancesDe(x, EU).map((p) => { const c = new Chess(p.fen), ms = c.moves({ verbose: true }), v = { p: 100, n: 300, b: 300, r: 500, q: 900, k: 0 } as Record<string, number>; return { ...p, lances: ms.map((m) => m.lan), cp: ms.map((m) => (m.san.includes("#") ? 9000 : m.captured ? v[m.captured] : 0)), maia: ms.map(() => 1 / ms.length) }; });

describe("partidas novas", () => {
  it("separa só as que vêm depois da última conhecida, sem repetir", () => {
    const a = separarNovas([...lista, lista[4], partida(9, T + 9000, EU, "60"), partida(8, T + 9500, "outra-pessoa")], EU.toUpperCase(), lista[2].end_time);
    expect(a.novas.map((x) => x.url)).toEqual([3, 4, 5].map((i) => lista[i].url)); expect(a.fora).toBe(1);
  });
  it("cada bot diz quais ritmos servem, por tipo ou pelo tempo exato", () => {
    const v = [...lista, partida(9, T + 9000, EU, "300"), partida(10, T + 9500, EU, "60")]; expect(separarNovas(v, EU, lista[5].end_time, ["rapid", "300"]).novas.map((x) => x.url)).toEqual([v[6].url]); expect(separarNovas(v, EU, lista[5].end_time).novas).toHaveLength(0);
  });
  it("recusa partidas de quem não é a pessoa do bot", () => { expect(() => separarNovas(lista, EU, T + 7)).toThrow(NaoEhEle); });
  it("busca do mês da última conhecida em diante", async () => {
    const pedidos: string[] = [], base = "https://api.chess.com/pub/player/pessoa-teste/games";
    const a = await buscarNovas(" Pessoa-Teste ", T - 90_000, async (u) => { pedidos.push(u); const json = async () => (u.endsWith("archives") ? { archives: ["2026/11", "2026/12", "2027/01"].map((m) => `${base}/${m}`) } : { games: u.endsWith("12") ? [partida(7, T - 90_000)] : lista }); return { ok: true, status: 200, json }; });
    expect(pedidos).toEqual(["archives", "2026/12", "2027/01"].map((m) => `${base}/${m}`)); expect(a.novas).toHaveLength(6);
    await expect(buscarNovas("x", 0, async () => ({ ok: false, status: 404, json: async () => ({}) }))).rejects.toThrow("não existe");
    await expect(buscarNovas("x", 0, async () => { throw new TypeError("Load failed"); })).rejects.toThrow("Não consegui falar");
  });
  it("o arquivo PGN do site dá as mesmas partidas que a API", () => {
    const r = lerArquivo(lista.map((x) => x.pgn).join("\n\n\n"));
    expect(r.map(({ url, end_time, time_class, white, black }) => ({ url, end_time, time_class, white, black }))).toEqual(lista.map(({ url, end_time, time_class, white, black }) => ({ url, end_time, time_class, white, black })));
    expect(r.map((x) => lancesDe(x, EU))).toEqual(lista.map((x) => lancesDe(x, EU))); expect(lerArquivo(JSON.stringify({ games: lista }))).toHaveLength(6);
    expect(() => lerArquivo("oi")).toThrow("não tem partidas");
  });
  it("escreve abertura e resultado", () => { expect(aberturaDe(lista[0])).toBe("Philidor"); expect(resultadoDe(lista[0], EU).texto).toBe("Vitória, mate"); expect(resultadoDe(lista[3], EU).texto).toBe("Vitória, desistência"); });
  it("lê o tempo gasto em cada lance", () => { const l = lancesDe(lista[0], EU); expect(l[1].gastou).toBeCloseTo((2 + (2 * 7) % 9) * 1000, 0); expect(l[1].resta).toBeCloseTo(599_900, 0); });
});

describe("aprendizado", () => {
  const ds = lista.flatMap(dadosDe);
  it("somar poucas partidas mexe pouco e registra o que entrou", () => {
    const n = somar(sabe, ds, [{ jogo: "x", cp: -900 }]), a = medir(sabe, ds, false), b = medir(n, ds, false);
    expect(n.modelo.memoria!.ate).toBe(lista[5].end_time); expect(n.modelo.memoria!.partidas).toBe(sabe.modelo.memoria!.partidas + 6);
    expect(b.ll).toBeGreaterThan(a.ll); expect(Math.abs(n.modelo.pesos.maia - sabe.modelo.pesos.maia)).toBeLessThan(0.25);
    const antes = sabe.modelo.memoria!.desiste, d = n.modelo.memoria!.desiste; expect(d.reduce((s, x) => s + x[2], 0)).toBe(antes.reduce((s, x) => s + x[2], 0) + 1);
  });
  it("juntar tempos não estica a tabela", () => {
    const n = somar(sabe, ds, []), media = (q: number[]) => q.reduce((a, b) => a + b, 0) / q.length;
    for (const [g, q] of Object.entries(sabe.modelo.tempo.quantis)) { expect(n.modelo.tempo.quantis[g]).toHaveLength(q.length); expect(Math.abs(media(n.modelo.tempo.quantis[g]) / media(q) - 1)).toBeLessThan(0.15); }
  });
  it("a receita de cada bot vai no modelo e continua valendo ao somar partidas", () => {
    const passo = { ritmo: 0.1, pressa: 0 }, j = treinar(ds, [], { ...RECEITA, elo: 1050, inclina: 0.7, marcas: ["captura"], passo, meia: { ...RECEITA.meia, lances: 300 } }), n = somar(j, ds.map((d) => ({ ...d, quando: d.quando + 86_400 })), []);
    for (const m of [j.modelo, n.modelo]) { expect(m.elo).toBe(1050); expect(m.tempo.passo).toEqual(passo); expect(m.meia!.lances).toBe(300); }
    const marcas = Object.keys(j.modelo.inclina!).filter((k) => k.startsWith("captura")); expect(marcas.length).toBeGreaterThan(0); for (const k of marcas) expect(n.modelo.inclina![k]).toBe(j.modelo.inclina![k]);
  }, 30_000);
  it("o ritmo da pessoa: proporcional por padrão, constante de 5 minutos para cima quando ela joga assim", () => {
    expect(escalaDoRitmo(1_800_000, 600_000)).toBeCloseTo(3); expect(escalaDoRitmo(60_000, 600_000)).toBeCloseTo(0.1);
    expect(escalaDoRitmo(1_800_000, 600_000, 0)).toBe(1); expect(escalaDoRitmo(300_000, 600_000, 0)).toBe(1); expect(escalaDoRitmo(60_000, 600_000, 0)).toBeCloseTo(0.2);
  });
  it("quantis respeitam o peso", () => { const q = quantis([[1, 1], [2, 1], [3, 8]]); expect(q[0]).toBe(1); expect(q[10]).toBe(3); });
  it("não troca com prova pequena nem quando a nova é pior", () => {
    expect(escolher(sabe, sabe, ds.filter((d) => d.jogo === lista[0].url)).motivo).toContain("1 de 6");
    const pior: Jogador = { ...sabe, modelo: { ...sabe.modelo, temperatura: 5, tempo: { ...sabe.modelo.tempo, quantis: Object.fromEntries(Object.entries(sabe.modelo.tempo.quantis).map(([k, q]) => [k, q.map((x) => x * 6)])) } } };
    expect(escolher(sabe, pior, ds).muda).toBe("nada"); expect(escolher(pior, sabe, ds).muda).not.toBe("nada");
  }, 30_000);
  it("aponta no máximo duas diferenças por partida", () => { const v = diferencas(sabe, ds, 20), n = new Map<string, number>(); for (const x of v) n.set(x.jogo, (n.get(x.jogo) ?? 0) + 1); expect(v.length).toBeGreaterThan(0); expect(Math.max(...n.values())).toBeLessThanOrEqual(2); });
});

describe("o bot no app", () => {
  const b = BOTS_DO_APP[0];
  it("a versão anterior continua disponível e joga", () => {
    for (const v of b.versoes!.slice(1)) { const j = JSON.parse(readFileSync(`public/${v.arquivo}`, "utf8")) as Jogador; expect(Object.keys(j.modelo.pesos).length).toBeGreaterThan(20); expect(() => new BotPessoal({ ...b, ...j }, {} as any)).not.toThrow(); }
    expect(b.versoes![0].arquivo).toBeUndefined(); expect(b.versoes!.length).toBeGreaterThan(1);
  });
  it("nada do que é publicado identifica a conta", () => { for (const { id } of BOTS_DO_APP) for (const f of [`public/bots/${id}-aprendizado.json`, `src/bots/perfis/${id}.modelo.json`]) expect(readFileSync(f, "utf8")).not.toMatch(/chess\.com|game\/live|username/); });
  it("só desiste perdendo feio e depois do lance 6", async () => {
    expect(chanceDeDesistir(b.modelo!.desiste, -400)).toBe(0); expect(chanceDeDesistir(b.modelo!.desiste, -1300)).toBeGreaterThan(0.1);
    const jogo = (cp: number, sorte: number) => new BotPessoal(b, { aleatorio: () => sorte, maia: () => ({ prever: async (p: any) => ({ lances: new Chess(p.fen).moves({ verbose: true }).map((m) => [m.lan, 0.05]) }) }), stockfish: () => ({ analisar: async (p: any) => ({ linhas: new Chess(p.fen).moves({ verbose: true }).map((m) => ({ pv: [m.lan], cp })) }) }) } as any);
    const ctx = (n: number) => ({ partida: novaPartida({ modo: "bot", w: { nome: "a" }, b: { nome: "b" }, ritmo: { base: null, incremento: 0 } }), fen: `6k1/5ppp/8/8/8/8/5PPP/3QR1K1 b - - 0 ${n}`, cor: "b" as const, anteriores: [] });
    expect(await jogo(-1300, 0.01).desiste(ctx(20))).toBe(true); expect(await jogo(-1300, 0.9).desiste(ctx(20))).toBe(false); expect(await jogo(-1300, 0.01).desiste(ctx(5))).toBe(false); expect(await jogo(-300, 0.01).desiste(ctx(20))).toBe(false);
  });
  it("reconhece mate perdido e peça entregue", () => { expect(classificar("6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", "g1f1", 300, "d1d8", 99_000)).toBe("mate"); });
});
