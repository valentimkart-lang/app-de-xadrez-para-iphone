/** Ícone: o rei e a torre do Roque lado a lado, no lance que dá nome ao app. */
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { svgPeca } from "../src/ui/pecas.ts";
const peca = (t: string, c: "w" | "b") => svgPeca(t, c).replace(/^<svg[^>]*>|<\/svg>$/g, "");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#ff7a59"/><rect x="256" width="256" height="512" fill="#2b5866"/>
<g transform="translate(24 116) scale(2.7)">${peca("r", "b")}</g><g transform="translate(222 106) scale(2.8)">${peca("k", "w")}</g></svg>`;
mkdirSync("public/icones", { recursive: true });
for (const n of [180, 192, 512]) await sharp(Buffer.from(svg), { density: 200 }).resize(n, n).flatten({ background: "#122430" }).png().toFile(`public/icones/icone-${n}.png`);
