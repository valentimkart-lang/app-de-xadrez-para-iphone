# Como adicionar um bot

Um bot é um `PerfilBot` (`src/bots/tipos.ts`): nome, rating, repertório de aberturas e estilo. O app lista todo perfil guardado em `bots` no banco local, na tela "Contra o bot". Com nenhum guardado, só aparece o genérico.

```ts
import { importarChessCom, importarPgn } from "./src/bots/importar.ts";
import { guardar } from "./src/dados/banco.ts";

const { perfil } = importarPgn(textoDosPgns, { jogador: "nome-nas-partidas", nome: "Nome no app" });
// ou: const { perfil } = await importarChessCom("usuario", { meses: 6 });
await guardar("bots", perfil);
```

Hoje o perfil importado joga as aberturas da pessoa e segue pelo motor genérico no rating dela. O campo `estilo` já é calculado, mas o motor genérico ainda não o usa: é o ponto de partida da próxima fase.

Para outro jeito de jogar, implemente `Bot` e registre uma fábrica em `src/bots/registro.ts`. O perfil escolhe a fábrica pelo campo `tipo`.
