/** Os mesmos motores do app, rodando no Node para testes e calibração. */
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { Maia3 } from "maia3-js";
import { MotorUci } from "../src/motores/uci.ts";
import type { Maia } from "../src/motores/maia.ts";

export function stockfishNode(): MotorUci {
  const p = spawn(process.execPath, [fileURLToPath(new URL("../node_modules/stockfish/bin/stockfish-19-lite-single.js", import.meta.url))], { stdio: ["pipe", "pipe", "ignore"] });
  const rl = createInterface({ input: p.stdout });
  return new MotorUci({
    enviar: (l) => p.stdin.write(l + "\n"), aoReceber: (f) => rl.on("line", f),
    aoFalhar: (f) => p.on("exit", () => f(new Error("motor encerrou"))), encerrar: () => p.kill(),
  });
}

export function maiaNode(): Maia {
  const m = new Maia3({ variant: "5m", topK: 0, intraOpNumThreads: 1 });
  return {
    carregar: () => m.load(), encerrar: () => void m.close(),
    async prever(p) {
      const r = await m.predict({ fen: p.fen, priorFens: p.anteriores.slice(-7), selfElo: p.elo, oppoElo: p.eloAdversario });
      return { lances: [...r.moves], esperado: r.winProbability };
    },
  };
}
