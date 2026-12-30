#!/bin/bash
set -eu
cd "$(dirname "$0")"
mkdir -p dist
cp index.html dist/
cp -R art dist/
cp discovery-test/cities.tsv dist/
node_modules/.bin/esbuild ui/start.ts --bundle --external:./art/* --target=safari16 --minify --legal-comments=eof --outfile=dist/app.js
