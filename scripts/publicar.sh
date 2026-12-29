#!/usr/bin/env bash
# Gera o build e publica dist/ no branch gh-pages, que o GitHub Pages serve.
set -euo pipefail
cd "$(dirname "$0")/.."
VITE_REPO="https://github.com/valentimkart-lang/app-de-xadrez-para-iphone" npm run build
export GIT_INDEX_FILE; GIT_INDEX_FILE=$(mktemp -u)
git --work-tree=dist add -A -f .
# Bot sem aprovação não vai para a versão oficial.
for f in .em-treino/*.json; do [ -e "$f" ] || continue; n=$(basename "$f" | cut -d. -f1); if grep -rqi "$n" dist; then echo "dist/ tem o bot em treino $n: nada foi publicado"; exit 1; fi; done
if git fetch -q origin gh-pages 2>/dev/null; then pai=(-p FETCH_HEAD); else pai=(); fi
# A versão de teste mora em teste/ e continua lá.
if git rev-parse -q --verify FETCH_HEAD:teste >/dev/null; then git read-tree --prefix=teste/ FETCH_HEAD:teste; fi
arvore=$(git write-tree); rm -f "$GIT_INDEX_FILE"; unset GIT_INDEX_FILE
commit=$(printf '%s' "${MENSAGEM:-Publica o app}" | git commit-tree "$arvore" "${pai[@]}")
git push origin "$commit:refs/heads/gh-pages"
