/** Validação cruzada das receitas, só com as partidas de treino. Uso: node validar.ts <id> <parte 0-3> | node validar.ts <id> resumo */
import { medir, RECEITA, treinar, type Receita } from "../../src/bots/pessoal/aprender.ts";
import { dados, desistencias, gravar, lerJson, reserva } from "./comum.ts";

const [id, parte] = process.argv.slice(2), P = 4;
const sempre = { lances: 1e6, abertura: 1e6 };
/** A primeira é a receita antiga, para comparar. */
/** A primeira é a receita da primeira versão, para comparar; acrescente aqui as que quiser testar. */
const receitas: Receita[] = [{ k: 4, temperatura: 0.7, inclina: 0, habitos: false, meia: { lances: 1e6, abertura: 1e6 } }, RECEITA, { ...RECEITA, inclina: 0 }, { ...RECEITA, habitos: false }];
if (parte !== "resumo") {
  const fora = reserva(id), ds = dados(id).filter((d) => !fora.has(d.jogo)), jogos = [...new Set(ds.map((d) => d.jogo))], fold = new Map(jogos.map((j, i) => [j, i % P]));
  const tr = ds.filter((d) => fold.get(d.jogo) !== Number(parte)), te = ds.filter((d) => fold.get(d.jogo) === Number(parte)), f = desistencias(id);
  gravar(id, `validar-${parte}.json`, receitas.map((r) => medir(treinar(tr, f, r), te, false))); process.exit(0);
}
const vs = [0, 1, 2, 3].map((k) => lerJson<any[]>(id, `validar-${k}.json`)), pc = (x: number) => (100 * x).toFixed(1).padStart(5);
receitas.forEach((r, i) => {
  const N = vs.reduce((a, v) => a + v[i].lances, 0), md = (g: (m: any) => number) => vs.reduce((a, v) => a + g(v[i]) * v[i].lances, 0) / N;
  console.log(JSON.stringify(r).padEnd(105), `iguais ${pc(md((m) => m.igual))} | log ${md((m) => m.ll).toFixed(4)} | perda ${md((m) => m.perda[0]).toFixed(4)} ${md((m) => m.perda[1]).toFixed(4)} | graves ${pc(md((m) => m.graves[0]))} ${pc(md((m) => m.graves[1]))} | erro tempo ${md((m) => m.erroTempo).toFixed(3)}`);
});
