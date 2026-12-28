#!/usr/bin/env bash
# Gera o build e publica dist/ no branch gh-pages, que o GitHub Pages serve.
set -euo pipefail
cd "$(dirname "$0")/.."
VITE_REPO="https://github.com/valentimkart-lang/app-de-xadrez-para-iphone" npm run build
export GIT_INDEX_FILE; GIT_INDEX_FILE=$(mktemp -u)
git --work-tree=dist add -A -f .
arvore=$(git write-tree); rm -f "$GIT_INDEX_FILE"; unset GIT_INDEX_FILE
pai=(); if git fetch -q origin gh-pages 2>/dev/null; then pai=(-p FETCH_HEAD); fi
commit=$(printf '%s' "${MENSAGEM:-Publica o app}" | git commit-tree "$arvore" "${pai[@]}")
git push origin "$commit:refs/heads/gh-pages"
