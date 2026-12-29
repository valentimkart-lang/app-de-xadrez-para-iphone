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

O Valentim é o primeiro. São três arquivos em `src/bots/perfis/`:

- `valentim.json`: nome, rating, descrição, foto e falas. Escrito à mão.
- `valentim.modelo.json`: aberturas, pesos e tempos. Gerado pelo treino, sem nome de usuário e sem as partidas.

- `valentim.versoes.json`: versões guardadas. As antigas ficam em `public/bots/` e podem ser ligadas de novo no perfil do bot.

`public/bots/valentim-aprendizado.json` guarda o resumo do treino (sem partidas nem nomes), para o app somar partidas novas.

### Refazer com partidas novas

```sh
bash scripts/pessoal/atualizar.sh valentim <usuario-do-chess.com>
bash scripts/publicar.sh
```

O primeiro comando baixa as rapid novas, reserva uma em cada três para a prova, analisa, treina com todo o histórico e compara com a versão do app. A troca segue `escolher`, em `src/bots/pessoal/aprender.ts`:

- os lances só trocam se a versão nova prever melhor os da pessoa, com folga maior que a margem de sorte, sem perder lances iguais nem se afastar da qualidade dela;
- o tempo por lance e as desistências são julgados à parte e podem trocar sozinhos;
- a versão que sai do app fica guardada.

As partidas e o nome de usuário ficam em `.bots-cache/`, fora do git. Do zero, a análise leva uns 20 minutos em 4 núcleos. No fim, o bot joga contra o genérico de mesmo rating e deve ficar perto de 50%.

Os ajustes do sorteio estão em `RECEITA` e foram escolhidos por validação cruzada (`scripts/pessoal/validar.ts`), sem olhar a prova.

### No iPhone

O botão "Atualizar com partidas novas", no perfil do bot, repete o processo no aparelho (`noAparelho.ts`): busca, análise, soma ao que já foi aprendido, prova e troca. Ele soma as partidas novas em vez de treinar do zero, vale só naquele aparelho e exige que a última partida conhecida esteja na conta informada. Com menos de 6 partidas reservadas, guarda o aprendizado e não troca nada.

Como funciona: a Maia-3 dá a chance de cada lance para gente daquele nível, o Stockfish mede quanto cada lance custa, e uma regressão treinada com as partidas da pessoa corrige o sorteio com uns 60 traços (erro por fase, trocas, ataque ao rei, roque, tipo de peça). Nas posições que ela já jogou, a frequência real pesa mais.

Para outra pessoa: crie `<id>.json`, ponha a foto em `public/bots/`, rode `atualizar.sh <id> <usuario>` e acrescente uma linha em `src/bots/doApp.ts`. As falas saem no máximo uma vez a cada 8 lances e uma vez por momento em cada partida (`src/bots/falas.ts`).
