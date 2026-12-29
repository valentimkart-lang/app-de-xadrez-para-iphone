/**
 * Validação cruzada das receitas, só com as partidas de treino. A primeira linha é a receita em uso; as outras saem de
 * RECEITAS='[{"k":4},{"inclina":0.5}]', cada uma mudando só o que diz. Uso: node validar.ts <id> <parte 0-3> | node validar.ts <id> resumo
 */
import { distanciaTipos, type Medida, medir, treinar, type Receita } from "../../src/bots/pessoal/aprender.ts";
import { dados, desistencias, gravar, lerJson, receitaDe, reserva } from "./comum.ts";

const [id, parte] = process.argv.slice(2), P = 4, uso = receitaDe(id), muda = [{}, ...JSON.parse(process.env.RECEITAS ?? "[]")] as (Partial<Omit<Receita, "meia">> & { meia?: Partial<Receita["meia"]> })[];
const receitas = muda.map((r): Receita => ({ ...uso, ...r, meia: { ...uso.meia, ...r.meia } }));
/** Compara no mês e meio mais recente também: é o jogo de agora que o bot precisa imitar. */
const RECENTE = 60 * 86_400;
if (parte !== "resumo") {
  const fora = reserva(id), ds = dados(id).filter((d) => !fora.has(d.jogo)), jogos = [...new Set(ds.map((d) => d.jogo))], fold = new Map(jogos.map((j, i) => [j, i % P])), fim = ds.at(-1)!.quando;
  const tr = ds.filter((d) => fold.get(d.jogo) !== Number(parte)), te = ds.filter((d) => fold.get(d.jogo) === Number(parte)), f = desistencias(id).filter((x) => !fora.has(x.jogo) && fold.get(x.jogo) !== Number(parte));
  gravar(id, `validar-${parte}.json`, receitas.map((r) => { const j = treinar(tr, f, r); return { toda: medir(j, te), nova: medir(j, te.filter((d) => fim - d.quando < RECENTE), true) }; })); process.exit(0);
}
const vs = [0, 1, 2, 3].map((k) => lerJson<Record<"toda" | "nova", Medida>[]>(id, `validar-${k}.json`)), pc = (x: number) => (100 * x).toFixed(1).padStart(4);
for (const q of ["nova", "toda"] as const) {
  console.log(q === "nova" ? "últimos 60 dias" : "todas");
  muda.forEach((r, i) => {
    const N = vs.reduce((a, v) => a + v[i][q].lances, 0), md = (g: (m: Medida) => number) => vs.reduce((a, v) => a + g(v[i][q]) * v[i][q].lances, 0) / N;
    console.log(" ", (i ? JSON.stringify(r) : "em uso").padEnd(44), `iguais ${pc(md((m) => m.igual))} | log ${md((m) => m.ll).toFixed(4)} | perda ${pc(md((m) => m.perda[0]))} ${pc(md((m) => m.perda[1]))} | graves ${pc(md((m) => m.graves[0]))} ${pc(md((m) => m.graves[1]))} | tipos ${md(distanciaTipos).toFixed(2)} | tempo ${md((m) => m.tempo[0]).toFixed(1)} ${md((m) => m.tempo[1]).toFixed(1)} erro ${md((m) => m.erroTempo).toFixed(3)}`);
  });
}
