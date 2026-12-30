/**
 * Põe uma foto num bot de pessoa: só reduz o arquivo para caber em 384 pontos, sem cortar, filtrar nem mudar cores.
 * Uso: node scripts/trocar-foto.ts <id> <arquivo>. Depois, publique com scripts/publicar.sh.
 */
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const [id, arquivo] = process.argv.slice(2), perfil = new URL(`../src/bots/perfis/${id}.json`, import.meta.url), texto = readFileSync(perfil, "utf8"), velha = JSON.parse(texto).foto as string | undefined;
const original = readFileSync(arquivo), { format, width, height } = await sharp(original).metadata(), png = format !== "jpeg", nova = `bots/${id}.${png ? "png" : "jpg"}`, publico = (f: string) => new URL(`../public/${f}`, import.meta.url);
const menor = sharp(original).rotate().resize({ width: 384, height: 384, fit: "inside", withoutEnlargement: true }).keepIccProfile();
writeFileSync(publico(nova), await (png ? menor.png() : menor.jpeg({ quality: 92, chromaSubsampling: "4:4:4" })).toBuffer());
if (velha && velha !== nova) rmSync(publico(velha), { force: true });
writeFileSync(perfil, velha ? texto.replace(`"foto": "${velha}"`, `"foto": "${nova}"`) : texto.replace(/\{\n/, `{\n  "foto": "${nova}",\n`));
const f = await sharp(readFileSync(publico(nova))).metadata(); console.log(`${id}: ${width}x${height} -> ${nova}, ${f.width}x${f.height}`);
