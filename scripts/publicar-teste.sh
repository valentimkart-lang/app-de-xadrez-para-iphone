#!/usr/bin/env bash
# Publica a versão de teste, com os bots de .em-treino/, na pasta teste/ do site. A versão oficial não muda.
# Atenção: quem tiver o link consegue abrir.
set -euo pipefail
cd "$(dirname "$0")/.."
VITE_TESTE=1 VITE_REPO="https://github.com/valentimkart-lang/app-de-xadrez-para-iphone" npm run build -- --outDir dist-teste --emptyOutDir
git fetch -q origin gh-pages
export GIT_INDEX_FILE; GIT_INDEX_FILE=$(mktemp -u)
git --work-tree=dist-teste add -A -f .
teste=$(git write-tree); rm -f "$GIT_INDEX_FILE"
git read-tree FETCH_HEAD; git rm -rq --cached --ignore-unmatch teste; git read-tree --prefix=teste/ "$teste"
arvore=$(git write-tree); rm -f "$GIT_INDEX_FILE"; unset GIT_INDEX_FILE
commit=$(printf '%s' "${MENSAGEM:-Publica a versão de teste}" | git commit-tree "$arvore" -p FETCH_HEAD)
git push origin "$commit:refs/heads/gh-pages"
