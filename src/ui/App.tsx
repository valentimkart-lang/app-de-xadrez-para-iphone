import { useEffect } from "preact/hooks";
import { atualizar, baixarPesados, instalado, offline, versaoNova } from "../dados/instalador.ts";
import { aviso, ir, perfilAtual, tela } from "./estado.ts";
import { Icone } from "./icones.tsx";
import { Aberturas, Aula, DetalheAbertura } from "./telas/Aberturas.tsx";
import { Memoria, Tatica } from "./telas/TreinoAbertura.tsx";
import { Ajustes } from "./telas/Ajustes.tsx";
import { Aparencia } from "./telas/Aparencia.tsx";
import { Inicio } from "./telas/Inicio.tsx";
import { Jogo } from "./telas/Jogo.tsx";
import { Partidas } from "./telas/Partidas.tsx";
import { EscolhaDoBot, NovoBot } from "./telas/Bots.tsx";
import { NovoLocal } from "./telas/Preparar.tsx";
import { PerfilDoBot } from "./telas/PerfilDoBot.tsx";
import { Puzzles } from "./telas/Puzzles.tsx";
import { Revisao } from "./telas/Revisao.tsx";

const MENU = [["inicio", "Jogar", "tabuleiro"], ["puzzles", "Puzzles", "puzzle"], ["aberturas", "Aberturas", "livro"], ["partidas", "Partidas", "lista"], ["ajustes", "Ajustes", "ajustes"]] as const;

export function App() {
  const t = tela.value, comMenu = ["inicio", "aberturas", "partidas", "ajustes"].includes(t.nome);
  // Instalado, baixa sozinho; no navegador espera a pessoa pedir.
  useEffect(() => { if (instalado() && offline.value.fase === "verificando" && offline.value.total) baixarPesados(); }, [offline.value.fase, offline.value.total]);
  if (!perfilAtual.value) return null;
  return <>
    {t.nome === "inicio" && <Inicio />}{t.nome === "novo-bot" && <NovoBot />}{t.nome === "bot" && <EscolhaDoBot key={t.id} id={t.id} />}{t.nome === "perfil-bot" && <PerfilDoBot key={t.id} id={t.id} />}{t.nome === "novo-local" && <NovoLocal />}
    {t.nome === "jogo" && <Jogo />}
    {t.nome === "puzzles" && <Puzzles key={perfilAtual.value.id} />}{t.nome === "partidas" && <Partidas />}{t.nome === "ajustes" && <Ajustes />}{t.nome === "aparencia" && <Aparencia volta={t.volta} />}
    {t.nome === "aberturas" && <Aberturas lado={t.lado} />}{t.nome === "abertura" && <DetalheAbertura key={t.id} id={t.id} />}{t.nome === "aula" && <Aula key={t.id} id={t.id} />}
    {t.nome === "memoria" && <Memoria key={t.id} id={t.id} />}{t.nome === "tatica" && <Tatica key={t.id} id={t.id} />}
    {t.nome === "revisao" && <Revisao key={t.partida.id} partida={t.partida} volta={t.volta} />}
    {comMenu && versaoNova.value && <button class="nova-versao" onClick={atualizar}>Versão nova pronta. Toque para atualizar.</button>}
    {comMenu && <nav class="menu">{MENU.map(([nome, rotulo, icone]) => <button key={nome} class={t.nome === nome ? "atual" : ""} onClick={() => ir({ nome })}><Icone n={icone} />{rotulo}</button>)}</nav>}
    {aviso.value && <div class="aviso" role="status">{aviso.value}</div>}
    <div class="deitado"><Icone n="girar" t={48} /><p>Vire o iPhone para a vertical</p></div>
  </>;
}
