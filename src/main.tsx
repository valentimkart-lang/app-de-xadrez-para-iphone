import { render } from "preact";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "./ui/estilo.css";
import "./som/som.ts";
import { registrarServico } from "./dados/instalador.ts";
import { App } from "./ui/App.tsx";
import { carregarPerfis, config, perfilAtual } from "./ui/estado.ts";
import { carregarConjunto } from "./ui/pecas.ts";
import { novoPerfil } from "./puzzles/puzzles.ts";

// O Safari ignora user-scalable=no fora do app instalado: bloqueia a pinça e o toque duplo aqui.
for (const e of ["gesturestart", "gesturechange", "dblclick"]) document.addEventListener(e, (x) => x.preventDefault(), { passive: false });
document.addEventListener("contextmenu", (e) => { if (!(e.target as Element).closest("input, .pgn")) e.preventDefault(); });

carregarPerfis().catch((e) => { console.warn("banco indisponível", e); perfilAtual.value = novoPerfil("Jogador 1"); });
// Espera um pouco pelas peças escolhidas para o tabuleiro não aparecer com outras e trocar em seguida.
const pecas = carregarConjunto(config.value.pecas).catch((e) => console.warn("peças padrão no lugar das escolhidas:", e.message));
Promise.race([pecas, new Promise((ok) => setTimeout(ok, 1200))]).then(() => render(<App />, document.getElementById("app")!));
registrarServico();
