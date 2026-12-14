#!/bin/sh
# Stamp a new cache-busting version into index.html (GitHub Pages caches files for 10 minutes).
# Usage: ./bump-version.sh   (run before committing a change)
set -e
cd "$(dirname "$0")"
V=$(date +%Y%m%d%H%M%S)
sed -i.bak -E "s/\?v=[A-Za-z0-9]+\"/?v=$V\"/g" index.html && rm -f index.html.bak
echo "version $V"
