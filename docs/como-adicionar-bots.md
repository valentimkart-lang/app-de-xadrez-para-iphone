# Como adicionar um bot

Um bot é um `PerfilBot` (`src/bots/tipos.ts`): nome, rating, repertório de aberturas e estilo. O app lista todo perfil guardado em `bots` no banco local, na tela "Contra o bot". Com nenhum guardado, só aparece o genérico.

```ts
import { importarChessCom, importarPgn } from "./src/bots/importar.ts";
import { guardar } from "./src/dados/banco.ts";

const { perfil } = importarPgn(textoDosPgns, { jogador: "nome-nas-partidas", nome: "Nome no app" });
// ou: const { perfil } = await importarChessCom("usuario", { meses: 6 });
await guardar("bots", perfil);
```

Um perfil importado assim joga as aberturas da pessoa e segue pelo motor genérico no rating dela. Para imitar também erros, estilo e tempo, use o tipo `pessoal`, descrito abaixo.

Para outro jeito de jogar, implemente `Bot` e registre uma fábrica em `src/bots/registro.ts`. O perfil escolhe a fábrica pelo campo `tipo`.

## Bot que joga como uma pessoa (tipo `pessoal`)

O Valentim é o primeiro. São dois arquivos em `src/bots/perfis/`:

- `valentim.json`: nome, rating, descrição, foto e falas. Escrito à mão.
- `valentim.modelo.json`: aberturas, pesos e tempos. Gerado pelo treino, sem nome de usuário e sem as partidas.

Para refazer com partidas novas (últimos 20 dias de rapid):

```sh
bash scripts/pessoal/atualizar.sh valentim <usuario-do-chess.com>
bash scripts/publicar.sh
```

O primeiro comando baixa, analisa, treina, mostra a prova e joga partidas contra o genérico de mesmo rating. Leva uns 20 minutos do zero em 4 núcleos; se `.bots-cache/` ainda existir, só analisa as posições novas. O bot deve fazer perto de 50% nessas partidas. Se não fizer, mude `TEMPERATURA` em `montar.ts` (menor deixa mais forte).

Como funciona: a Maia-3 dá a chance de cada lance para gente daquele nível, o Stockfish mede quanto cada lance custa, e uma regressão treinada com as partidas da pessoa corrige o sorteio com uns 60 traços (erro por fase, trocas, ataque ao rei, roque, tipo de peça). Nas posições que ela já jogou, a frequência real pesa mais. Uma em cada cinco partidas fica fora do treino e serve só para a prova.

Para outra pessoa: crie `<id>.json`, ponha a foto em `public/bots/`, rode `atualizar.sh <id> <usuario>` e acrescente uma linha em `src/bots/doApp.ts`. As falas saem no máximo uma vez a cada 8 lances e uma vez por momento em cada partida (`src/bots/falas.ts`).
