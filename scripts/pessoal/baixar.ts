/** Baixa partidas públicas do chess.com. Uso: node baixar.ts <id> <usuario> [dias=20] [ritmo=rapid] */
import { writeFileSync } from "node:fs";
import { type PartidaCrua, pasta } from "./comum.ts";

const [id, usuario, dias = "20", ritmo = "rapid"] = process.argv.slice(2), desde = Date.now() / 1000 - Number(dias) * 86_400;
const pegar = async <T,>(u: string): Promise<T> => {
  for (let t = 1; ; t++) { const r = await fetch(u, { headers: { "User-Agent": "chess-pwa-importer/1.0" } }); if (r.ok) return r.json() as Promise<T>; if (t > 3 || (r.status !== 429 && r.status < 500)) throw new Error(`o chess.com respondeu ${r.status}`); await new Promise((ok) => setTimeout(ok, 3000 * t)); }
};
const { archives } = await pegar<{ archives: string[] }>(`https://api.chess.com/pub/player/${encodeURIComponent(usuario.toLowerCase())}/games/archives`), todas: PartidaCrua[] = [];
const mes = new Date(desde * 1000).toISOString().slice(0, 7).replace("-", "/");
for (const u of archives.filter((a) => a.slice(-7) >= mes)) todas.push(...(await pegar<{ games: PartidaCrua[] }>(u)).games);
const conta: Record<string, number> = {}; for (const x of todas) if (x.end_time >= desde) conta[x.time_class] = (conta[x.time_class] ?? 0) + 1;
const usar = todas.filter((x) => x.end_time >= desde && x.time_class === ritmo && x.rules === "chess" && x.pgn);
console.log(`últimos ${dias} dias:`, conta, `| usando ${usar.length} ${ritmo}`);
if (usar.length < 60) throw new Error("menos de 60 partidas: aumente os dias, senão o bot fica pior que o atual");
writeFileSync(new URL("partidas.json", pasta(id)), JSON.stringify(usar));
