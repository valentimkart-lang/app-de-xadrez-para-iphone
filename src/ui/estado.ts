import { signal } from "@preact/signals";
import type { Cor, EstadoPartida, Ritmo } from "../nucleo/tipos.ts";
import { ler, listar, guardar } from "../dados/banco.ts";
import { CASA } from "../dados/casa.ts";
import { novoPerfil, type PerfilJogador } from "../puzzles/puzzles.ts";
import { silenciar } from "../som/som.ts";
import type { PerfilBot } from "../bots/tipos.ts";
import type { EmUso } from "../bots/pessoal/noAparelho.ts";
import { visivel } from "../bots/categorias.ts";
import { BOTS_DO_APP, GENERICO } from "../bots/doApp.ts";
import { EM_TREINO } from "../bots/emTreino.ts";
import { Partida } from "../nucleo/partida.ts";
import { corValida, legivelSobre, luminancia } from "./cores.ts";

export type Tela =
  | { nome: "inicio" } | { nome: "novo-bot" } | { nome: "bot" | "perfil-bot"; id: string } | { nome: "novo-local" } | { nome: "jogo" } | { nome: "puzzles" }
  | { nome: "aberturas"; lado?: Cor } | { nome: "abertura" | "aula" | "memoria" | "tatica"; id: string }
  | { nome: "partidas" } | { nome: "ajustes" } | { nome: "aparencia"; volta: "ajustes" | "jogo" } | { nome: "revisao"; partida: EstadoPartida; volta: "inicio" | "partidas" };
export const tela = signal<Tela>({ nome: "inicio" });
export const ir = (t: Tela) => { tela.value = t; };

export type Animacao = "sem" | "rapida" | "normal" | "lenta";
export const DURACAO: Record<Animacao, number> = { sem: 0, rapida: 130, normal: 240, lenta: 420 };
export const CASAS = { casaEscura: "#5f8c94", casaClara: "#e9dcc0" };

export interface Config {
  som: boolean; marcarLegais: boolean; perfil: string | null; nivelBot: number;
  ritmo: Ritmo; ritmoLocal: Ritmo; cor: Cor | "sorteio"; nomesLocal: [string, string]; mesa: boolean; pulouInstalar: boolean;
  pecas: string; casaEscura: string; casaClara: string; animacao: Animacao;
}
const PADRAO: Config = {
  som: true, marcarLegais: true, perfil: null, nivelBot: 700, ritmo: { base: 600_000, incremento: 0 },
  ritmoLocal: { base: 600_000, incremento: 0 }, cor: "sorteio", nomesLocal: ["", ""], mesa: false, pulouInstalar: false,
  pecas: "roque", ...CASAS, animacao: "normal",
};
const lerJson = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } };
export const config = signal<Config>({ ...PADRAO, ...lerJson<Partial<Config>>(`${CASA}.config`) });
silenciar(!config.value.som);
vestir();
/** Leva cores e velocidade para o CSS. As cores do resto do app não mudam. */
function vestir() {
  if (typeof document === "undefined") return;
  const { casaEscura, casaClara, animacao } = config.value, e = corValida(casaEscura) ? casaEscura : CASAS.casaEscura, c = corValida(casaClara) ? casaClara : CASAS.casaClara;
  const ponto = (f: string) => (luminancia(f) > 0.1 ? "#122430" : "#ffffff"), v = {
    "--casa-escura": e, "--casa-clara": c, "--letra-na-escura": legivelSobre(e, c), "--letra-na-clara": legivelSobre(c, e),
    "--ponto-na-escura": ponto(e), "--ponto-na-clara": ponto(c), "--deslize": `${DURACAO[animacao] ?? DURACAO.normal}ms`,
  };
  for (const [k, x] of Object.entries(v)) document.documentElement.style.setProperty(k, x);
}
export function configurar(c: Partial<Config>) {
  config.value = { ...config.value, ...c };
  try { localStorage.setItem(`${CASA}.config`, JSON.stringify(config.value)); } catch { /* sem espaço: vale até fechar */ }
  silenciar(!config.value.som); vestir();
}

/** A partida em andamento fica no localStorage porque a gravação é imediata, mesmo com o app sendo fechado. */
export const emAndamento = signal<EstadoPartida | null>(carregarPartida());
function carregarPartida(): EstadoPartida | null {
  const e = lerJson<EstadoPartida>(`${CASA}.partida`);
  if (!e || e.resultado) return null;
  try { const p = new Partida(e); p.pausarEm(e.salvoEm ?? Date.now()); return p.estado; } catch { return null; }
}
export function salvarPartida(e: EstadoPartida | null) {
  emAndamento.value = e && !e.resultado ? e : null;
  try {
    if (e && !e.resultado) localStorage.setItem(`${CASA}.partida`, JSON.stringify({ ...e, salvoEm: Date.now() }));
    else localStorage.removeItem(`${CASA}.partida`);
  } catch (x) { console.warn("não foi possível salvar a partida", x); }
}

export const perfis = signal<PerfilJogador[]>([]);
export const perfilAtual = signal<PerfilJogador | null>(null);
export const botsImportados = signal<PerfilBot[]>([]);
/** Versão escolhida neste aparelho para um bot do app. Sem registro, vale a que veio no app. */
export const versoesEmUso = signal<Record<string, EmUso>>({});
/** Todos menos o genérico. */
export const botsProntos = () => [...[...BOTS_DO_APP, ...EM_TREINO].filter((b) => visivel(b)).map((b) => { const v = versoesEmUso.value[b.id]; return v ? { ...b, ...v.jogador } : b; }), ...botsImportados.value];
export const todosOsBots = (): PerfilBot[] => [GENERICO, ...botsProntos()];
export async function carregarPerfis() {
  perfis.value = (await listar<PerfilJogador>("perfis")).sort((a, b) => a.criadoEm - b.criadoEm);
  if (!perfis.value.length) { const p = novoPerfil("Jogador 1"); await guardar("perfis", p); perfis.value = [p]; }
  perfilAtual.value = perfis.value.find((p) => p.id === config.value.perfil) ?? perfis.value[0];
  configurar({ perfil: perfilAtual.value.id });
  // Nomes com ":" são versões e aprendizado dos bots do app, não bots.
  const guardados = await listar<PerfilBot>("bots");
  botsImportados.value = guardados.filter((b) => !b.id.includes(":"));
  versoesEmUso.value = Object.fromEntries((guardados as unknown as EmUso[]).filter((b) => b.id.startsWith("uso:")).map((b) => [b.id.slice(4), b]));
}
export async function salvarPerfil(p: PerfilJogador) {
  perfis.value = perfis.value.some((x) => x.id === p.id) ? perfis.value.map((x) => (x.id === p.id ? p : x)) : [...perfis.value, p];
  if (perfilAtual.value?.id === p.id) perfilAtual.value = p;
  await guardar("perfis", p);
}
export const lerPartida = (id: string) => ler<EstadoPartida>("partidas", id);

export const aviso = signal<string | null>(null);
let t = 0;
export function avisar(s: string) { aviso.value = s; clearTimeout(t); t = window.setTimeout(() => { aviso.value = null; }, 2600); }
