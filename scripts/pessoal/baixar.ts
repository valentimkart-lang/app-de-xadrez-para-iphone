/**
 * Baixa partidas públicas do chess.com e soma às que o bot já conhece. Uso: node baixar.ts <id> <usuario> [dias=20]
 * `dias` só vale na primeira vez; depois entram todas as que vieram após a última usada.
 */
import { corDe, type PartidaCrua, serve } from "../../src/bots/pessoal/partidas.ts";
import { gravar, lerJson, partidas, perfilDe, tem } from "./comum.ts";

const [id, usuario, dias = "20"] = process.argv.slice(2), { ritmos } = perfilDe(id);
const pegar = async <T,>(u: string): Promise<T> => {
  for (let t = 1; ; t++) { const r = await fetch(u, { headers: { "User-Agent": "chess-pwa-importer/1.0" } }); if (r.ok) return r.json() as Promise<T>; if (t > 3 || (r.status !== 429 && r.status < 500)) throw new Error(`o chess.com respondeu ${r.status}`); await new Promise((ok) => setTimeout(ok, 3000 * t)); }
};
const velhas = tem(id, "partidas.json") ? partidas(id) : [], vistas = new Set(velhas.map((x) => x.url)), desde = velhas.length ? velhas.at(-1)!.end_time : Date.now() / 1000 - Number(dias) * 86_400;
const { archives } = await pegar<{ archives: string[] }>(`https://api.chess.com/pub/player/${encodeURIComponent(usuario.toLowerCase())}/games/archives`), novas: PartidaCrua[] = [];
const mes = new Date(desde * 1000).toISOString().slice(0, 7).replace("-", "/");
for (const u of archives.filter((a) => a.slice(-7) >= mes)) novas.push(...(await pegar<{ games: PartidaCrua[] }>(u)).games.filter((x) => x.end_time > desde && !vistas.has(x.url) && serve(x, ritmos)));
novas.sort((a, b) => a.end_time - b.end_time);
const hora = (t: number) => new Date(t * 1000).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
if (velhas.length) for (const x of novas) { const c = corDe(x, usuario); console.log(hora(x.end_time), c === "w" ? "brancas" : "pretas ", c === "w" ? x.white.result : x.black.result, "|", x.pgn.match(/ECOUrl "[^"]*\/([^"/]*)"/)?.[1] ?? ""); }
console.log(`${velhas.length} conhecidas, ${novas.length} novas`);
if (velhas.length + novas.length < 60) throw new Error("menos de 60 partidas: aumente os dias, senão o bot fica pior que o genérico");
// Uma em cada cinco fica para a prova no começo; depois, uma em cada três das novas.
const guardadas = tem(id, "reserva.json") ? lerJson<string[]>(id, "reserva.json") : [];
gravar(id, "reserva.json", [...guardadas, ...novas.filter((_, i) => (velhas.length ? i % 3 === 1 : i % 5 === 4)).map((x) => x.url)]);
gravar(id, "novas.json", novas.map((x) => x.url)); gravar(id, "partidas.json", [...velhas, ...novas]);
