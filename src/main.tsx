import { render } from "preact";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "./ui/estilo.css";
import "./som/som.ts";
import { registrarServico } from "./dados/instalador.ts";
import { App } from "./ui/App.tsx";
import { carregarPerfis, perfilAtual } from "./ui/estado.ts";
import { novoPerfil } from "./puzzles/puzzles.ts";

// O Safari ignora user-scalable=no fora do app instalado: bloqueia a pinça e o toque duplo aqui.
for (const e of ["gesturestart", "gesturechange", "dblclick"]) document.addEventListener(e, (x) => x.preventDefault(), { passive: false });
document.addEventListener("contextmenu", (e) => { if (!(e.target as Element).closest("input, .pgn")) e.preventDefault(); });

carregarPerfis().catch((e) => { console.warn("banco indisponível", e); perfilAtual.value = novoPerfil("Jogador 1"); });
render(<App />, document.getElementById("app")!);
registrarServico();
