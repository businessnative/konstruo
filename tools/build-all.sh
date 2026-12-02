#!/bin/sh
# Pack all eight Konstruo modules into artifact/<slug>.html
set -e
cd "$(dirname "$0")/.."
SRC="${KONSTRUO_SRC:-modules}"
BRAND="${KONSTRUO_BRAND:-Konstruo}"
while IFS='|' read -r dir slug title; do
  python3 tools/pack_artifact.py "$SRC/$dir" "artifact/$slug.html" --title "$BRAND ${title#Konstruo }" | grep -v patched
done <<'LIST'
meeting-minutes|jegyzokonyv|Konstruo Jegyzőkönyv
szabvanytar|szabvanytar|Konstruo Szabványtár
szabvany-utkozes|szabvany-utkozes|Konstruo Szabványütközés
artukor|artukor|Konstruo Ártükör
fejlesztes|fejlesztes|Konstruo Fejlesztés
csapat|csapat|Konstruo Csapat
projektvezeto|projektvezeto|Konstruo Projektvezető
mernok|mernok|Konstruo Mérnök
LIST
