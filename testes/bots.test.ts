import { describe, expect, it } from "vitest";
import { CATEGORIAS, secoes, visivel } from "../src/bots/categorias.ts";
import { BOTS_DO_APP, GENERICO } from "../src/bots/doApp.ts";
import { placar, ultimoAdversario } from "../src/bots/historico.ts";
import type { PerfilBot } from "../src/bots/tipos.ts";
import type { EstadoPartida } from "../src/nucleo/tipos.ts";

const b = (id: string, rating: number, x: Partial<PerfilBot> = {}): PerfilBot => ({ id, tipo: "generico", nome: id, rating, categoria: "amigos", ...x });
const p = (n: number, bot: string | undefined, venceu: "w" | "b" | null | undefined, x: Partial<EstadoPartida> = {}): EstadoPartida => ({ id: `p${n}`, modo: "bot", criadaEm: n, humano: "w", jogadores: { w: { nome: "Ana" }, b: { nome: "B", rating: 700 + n, bot } }, lances: [{}] as any, resultado: venceu === undefined ? null : { vencedor: venceu, motivo: "mate" }, ...x } as EstadoPartida);
const ana = { id: "a", nome: "Ana", unico: false };

describe("seções", () => {
  it("o app publicado mostra Padrão com o genérico e Amigos com os bots de pessoas", () => {
    const s = secoes([GENERICO, ...BOTS_DO_APP], false); expect(s[0].id).toBe("padrao"); expect(s[0].bots.map((x) => x.id)).toEqual(["generico"]); expect(s[1].id).toBe("amigos"); expect(s[1].bots.map((x) => x.id)).toEqual(["valentim", "corradini"]);
    for (const x of BOTS_DO_APP) { expect(CATEGORIAS.map((c) => c.id)).toContain(x.categoria); expect(["em treino", "publicado"]).toContain(x.status); }
  });
  it("ordena por rating e esconde seção vazia", () => { const s = secoes([b("forte", 1500), b("fraco", 400), b("medio", 900)], false); expect(s.map((x) => x.id)).toEqual(["amigos"]); expect(s[0].bots.map((x) => x.id)).toEqual(["fraco", "medio", "forte"]); });
  it("bot em treino só aparece na versão de teste", () => { const t = b("novo", 800, { status: "em treino" }); expect(secoes([t], false)).toEqual([]); expect(secoes([t], true)[0].bots).toEqual([t]); expect(visivel(t, false)).toBe(false); });
  it("categoria nova é só dado", () => { const s = secoes([b("x", 1, { categoria: "mestres" })], false, [...CATEGORIAS, { id: "mestres", titulo: "Mestres", descricao: "" }]); expect(s.map((x) => x.titulo)).toEqual(["Mestres"]); });
  it("bot sem categoria conhecida vai para Importados", () => { expect(secoes([b("x", 1, { categoria: undefined }), b("y", 2, { categoria: "sumiu" })], false)[0]).toMatchObject({ id: "importados", bots: [{ id: "x" }, { id: "y" }] }); });
});
describe("histórico", () => {
  const ps = [p(1, "valentim", "w"), p(2, "valentim", "b"), p(3, "valentim", null), p(4, "valentim", undefined), p(5, "generico", "w"), p(6, "valentim", "w", { perfil: "outra" }), p(7, "valentim", "w", { perfil: "a", jogadores: { w: { nome: "Nome antigo" }, b: { nome: "V", bot: "valentim" } } }), p(8, "valentim", "w", { modo: "local" })];
  it("conta só as minhas partidas terminadas contra aquele bot", () => { expect(placar(ps, "valentim", ana)).toEqual({ vitorias: 2, empates: 1, derrotas: 1 }); expect(placar(ps, "generico", ana).vitorias).toBe(1); });
  it("partidas antigas valem mesmo com o perfil renomeado, se ele é o único", () => { expect(placar(ps.slice(0, 3), "valentim", { id: "z", nome: "Bia", unico: true }).vitorias).toBe(1); expect(placar(ps.slice(0, 3), "valentim", { id: "z", nome: "Bia", unico: false }).vitorias).toBe(0); });
  it("o atalho é o adversário mais recente que ainda existe", () => { expect(ultimoAdversario([...ps, p(9, "sumiu", "w")], ana, (id) => id !== "sumiu")?.id).toBe("valentim"); expect(ultimoAdversario([p(1, undefined, "w")], ana, () => true)).toEqual({ id: "generico", rating: 701 }); expect(ultimoAdversario([], ana, () => true)).toBeNull(); });
});
