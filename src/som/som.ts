import { BASE } from "../motores/navegador.ts";

export type Som = "lance" | "captura" | "xeque" | "roque" | "promocao" | "inicio" | "fim" | "acerto" | "erro";
const SONS: Som[] = ["lance", "captura", "xeque", "roque", "promocao", "inicio", "fim", "acerto", "erro"];
const buffers = new Map<Som, AudioBuffer>();
let ctx: AudioContext | null = null;
let mudo = false;

/** O iOS só libera áudio dentro de um toque; depois de uma ligação ou da tela bloqueada é preciso liberar de novo. */
function destravar() {
  if (!ctx) {
    ctx = new AudioContext();
    // Toca junto com a música de outros apps e respeita a chave de silencioso.
    const sessao = (navigator as { audioSession?: { type: string } }).audioSession;
    if (sessao) sessao.type = "ambient";
    for (const s of SONS) fetch(`${BASE}sons/${s}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((b) => ctx!.decodeAudioData(b)).then((b) => buffers.set(s, b)).catch((e) => console.warn(`som ${s}:`, e));
    const vazio = ctx.createBufferSource();
    vazio.buffer = ctx.createBuffer(1, 1, 22050); vazio.connect(ctx.destination); vazio.start();
  }
  if (ctx.state !== "running") ctx.resume().catch(() => {});
}
for (const e of ["touchend", "pointerup", "click", "keydown"]) document.addEventListener(e, destravar, { capture: true, passive: true });

export const silenciar = (v: boolean) => { mudo = v; };
export const sonsCarregados = () => buffers.size;
export const tocados: Som[] = [];

export function tocar(s: Som) {
  const b = buffers.get(s);
  if (mudo || !ctx || !b || document.hidden) return;
  if (ctx.state !== "running") { ctx.resume().catch(() => {}); return; }
  const f = ctx.createBufferSource();
  f.buffer = b; f.connect(ctx.destination); f.start();
  tocados.push(s); if (tocados.length > 50) tocados.shift();
}

export function somDoLance(san: string): Som {
  return /[+#]/.test(san) ? "xeque" : san.includes("=") ? "promocao" : san.startsWith("O") ? "roque" : san.includes("x") ? "captura" : "lance";
}
