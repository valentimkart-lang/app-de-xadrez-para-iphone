/** Plugin do Vite para a versão de teste: inclui os bots de .em-treino/ e muda nome e ícone do app. Sem VITE_TESTE=1, não faz nada. */
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import type { Plugin } from "vite";

const PASTA = new URL("../.em-treino/", import.meta.url).pathname;
export function pluginTeste(): Plugin | null {
  if (process.env.VITE_TESTE !== "1") return null;
  let dir = "dist-teste";
  return {
    name: "roque-teste", apply: "build",
    configResolved(c) { dir = c.build.outDir; },
    load(id) {
      if (!id.endsWith("/src/bots/emTreino.ts")) return;
      const ler = (f: string) => (existsSync(join(PASTA, f)) ? JSON.parse(readFileSync(join(PASTA, f), "utf8")) : null);
      const bots = (existsSync(PASTA) ? readdirSync(PASTA) : []).filter((f) => /^[\w-]+\.json$/.test(f)).map((f) => f.slice(0, -5)).flatMap((n) => { const m = ler(`${n}.modelo.json`); return m ? [{ ...ler(`${n}.json`), ...m, status: "em treino", tipo: "pessoal", origem: "app", versoes: ler(`${n}.versoes.json`) ?? undefined, aprendizado: `bots/${n}-aprendizado.json` }] : []; });
      return `export const EM_TREINO = ${JSON.stringify(bots)};`;
    },
    async closeBundle() {
      if (existsSync(join(PASTA, "public"))) cpSync(join(PASTA, "public"), dir, { recursive: true });
      const trocar = (f: string, v: [string, string][]) => { let s = readFileSync(join(dir, f), "utf8"); for (const [a, b] of v) { if (!s.includes(a)) throw new Error(`${f}: não achei ${a}`); s = s.replace(a, b); } writeFileSync(join(dir, f), s); };
      trocar("index.html", [["<title>Roque</title>", '<title>Roque teste</title>\n    <meta name="robots" content="noindex" />'], ['app-title" content="Roque"', 'app-title" content="Roque teste"']]);
      trocar("manifest.webmanifest", [['"Roque: xadrez"', '"Roque teste"'], ['"short_name": "Roque"', '"short_name": "Roque teste"']]);
      for (const f of readdirSync(join(dir, "icones")).filter((x) => x.endsWith(".png"))) {
        const p = join(dir, "icones", f), t = (await sharp(p).metadata()).width!, faixa = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${t}" height="${t}"><rect y="${t * 0.7}" width="${t}" height="${t * 0.3}" fill="#ff7d5c"/><text x="50%" y="${t * 0.9}" font-family="sans-serif" font-weight="bold" font-size="${t * 0.17}" text-anchor="middle" fill="#2b0f08">TESTE</text></svg>`);
        writeFileSync(p, await sharp(readFileSync(p)).composite([{ input: faixa }]).png().toBuffer());
      }
    },
  };
}
