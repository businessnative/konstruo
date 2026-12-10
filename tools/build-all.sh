#!/bin/sh
# Pack all ten modules (eight Next builds + two static modules) into artifact/<slug>.html.
# The demo brand is Mintacég: python3 tools/customize.py --name "Mintacég" --domain pelda.hu, then
#   KONSTRUO_SRC=custom/modules KONSTRUO_BRAND="Mintacég" sh tools/build-all.sh
set -e
cd "$(dirname "$0")/.."
SRC="${KONSTRUO_SRC:-modules}"
BRAND="${KONSTRUO_BRAND:-Konstruo}"
while IFS='|' read -r dir slug title; do
  python3 tools/pack_artifact.py "$SRC/$dir" "artifact/$slug.html" --title "$BRAND ${title#Mintacég }" | grep -v patched
done <<'LIST'
meeting-minutes|jegyzokonyv|Mintacég Jegyzőkönyv
szabvanytar|szabvanytar|Mintacég Szabványtár
szabvany-utkozes|szabvany-utkozes|Mintacég Szabványütközés
artukor|artukor|Mintacég Ártükör
fejlesztes|fejlesztes|Mintacég Fejlesztés
csapat|csapat|Mintacég Csapat
projektvezeto|projektvezeto|Mintacég Projektpult
mernok|mernok|Mintacég Mérnök
alvallalkozok|alvallalkozok|Mintacég Alvállalkozók
anyagpiac|anyagpiac|Mintacég Anyagpiac
LIST
