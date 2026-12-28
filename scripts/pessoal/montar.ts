/** Junta pesos, aberturas e tempos no arquivo que vai para o app. Só usa as partidas de treino e não grava o nome de usuário. */
import { writeFileSync } from "node:fs";
import { situacaoDoTempo } from "../../src/bots/pessoal/tempo.ts";
import { faseDe } from "../../src/bots/pessoal/tracos.ts";
import { chavePosicao } from "../../src/bots/posicao.ts";
import { deProva, lerJson, NOS, pasta } from "./comum.ts";
import { carregar } from "./treinar.ts";

const id = process.argv[2], todas = carregar(id), treino = todas.filter((p) => !deProva(p.g));
const m = lerJson<{ elo: number; k: number; pesos: Record<string, number> }>(id, "modelo.json");
const vistas = new Map<string, { partidas: Set<number>; cedo: boolean; lances: Record<string, number> }>();
for (const p of treino) { const c = chavePosicao(p.fen), v = vistas.get(c) ?? { partidas: new Set(), cedo: false, lances: {} }; vistas.set(c, v); v.partidas.add(p.g); v.cedo ||= p.i < 24; v.lances[p.lance] = (v.lances[p.lance] ?? 0) + 1; }
const repertorio = Object.fromEntries([...vistas].filter(([, v]) => v.cedo || v.partidas.size > 1).map(([k, v]) => [k, v.lances]));
const baldes: Record<string, number[]> = {};
// O primeiro lance fica fora: no chess.com ele mede a espera pela conexão.
for (const p of treino) if (p.i > 1 && Number.isFinite(p.gastou)) (baldes[`${faseDe(p.fen)} ${situacaoDoTempo(p.veio, p.lance, p.lances.length)}`] ??= []).push(p.gastou / 1000);
const quantis = Object.fromEntries(Object.entries(baldes).filter(([, v]) => v.length >= 30).map(([k, v]) => { v.sort((a, b) => a - b); return [k, [...Array(21)].map((_, i) => Number(v[Math.round((i / 20) * 0.995 * (v.length - 1))].toFixed(1)))]; }));
const sobra: number[] = [];
for (let n = 0; n < 16; n++) { const v = treino.filter((p) => Math.floor(Number(p.fen.split(" ")[5]) / 5) === n).map((p) => p.resta / p.base).sort((a, b) => a - b); if (v.length < 20) break; sobra.push(Number(v[v.length >> 1].toFixed(3))); }
/** Sortear cada lance em separado soma mais erros por partida do que a pessoa. 0.7 empata em força com o genérico de mesmo rating (conferir com estilo.ts). */
const TEMPERATURA = Number(process.env.T ?? 0.7);
const datas = lerJson<{ end_time: number }[]>(id, "partidas.json").map((x) => x.end_time), dia = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
const saida = { repertorio, modelo: { ...m, nos: NOS, temperatura: TEMPERATURA, tempo: { base: 600_000, quantis, sobra }, feitoCom: { partidas: new Set(treino.map((p) => p.g)).size, de: dia(Math.min(...datas)), ate: dia(Math.max(...datas)) } } };
writeFileSync(new URL(`../../src/bots/perfis/${id}.modelo.json`, import.meta.url), JSON.stringify(saida));
console.log(Object.keys(repertorio).length, "posições no repertório;", JSON.stringify(saida).length, "bytes"); console.log(quantis, sobra, saida.modelo.feitoCom);
