---
name: sajat-konstruo
description: Elkészíti a felhasználó cégének saját Konstruo-példányát (saját név, szín, logó, e-mail domain) mind a tíz modulra, és közzéteszi őket claude.ai artifactként, telepíthető appként. Akkor használd, ha a felhasználó saját példányt, testre szabást, „a cégemnek”, „a saját nevemmel”, „a saját logómmal” kér, vagy azt írja, hogy „készítsd el a saját Konstruómat”.
---

# Saját Konstruo-példány

A felhasználó építőipari cégvezető vagy projektvezető, nem programozó. Magyarul, röviden beszélj vele, és a parancsokat ne vele futtasd: futtasd te.

## 1. Adatok bekérése (egyetlen üzenetben)

Kérdezd meg egyszerre:

1. **Cégnév**, ahogy a felületen megjelenjen (például „Kovács Építő Kft.”).
2. **Szín**: hexa kód (#E8590C) vagy egy szó („bordó”, „sötétzöld”). Szóból te választasz egy jól olvasható, sötét háttéren is kontrasztos árnyalatot, és megmondod, melyiket.
3. **Logó** (nem kötelező): SVG vagy PNG fájl elérési útja. Ha nincs, a névből és a színből készül.
4. **E-mail domain** (nem kötelező): ezzel kapják a mintaszemélyek az e-mail címüket, például kovacsepito.hu.

Ha a felhasználó csak a nevet adja meg, a többinél maradj az alapértéknél, és ne kérdezz újra.

## 2. Testreszabás

```sh
python3 tools/customize.py --name "<cégnév>" --color "<#RRGGBB>" [--domain <domain>] [--logo <fájl>]
```

A szkript a `custom/modules/` mappába dolgozik, és hibakóddal leáll, ha valamelyik modul elromlana. Ha leáll, olvasd el a hibaüzenetet, és javítsd a bemenetet; a `modules/` mappát ne szerkeszd.

## 3. Csomagolás

```sh
KONSTRUO_SRC=custom/modules KONSTRUO_BRAND="<cégnév>" KONSTRUO_LINKS_FILE=custom/links.json sh tools/build-all.sh
```

Az eredmény tíz HTML-fájl az `artifact/` mappában (`jegyzokonyv`, `szabvanytar`, `szabvany-utkozes`, `artukor`, `fejlesztes`, `csapat`, `projektvezeto`, `mernok`, `alvallalkozok`, `anyagpiac`). A `projektvezeto` fájl a Projektpult modul.

## 4. Közzététel claude.ai artifactként

Ha van Artifact eszközöd, tedd közzé mind a tíz fájlt egyenként:

- `file_path`: `artifact/<slug>.html`
- `title`: „<cégnév> <Modul>”, például „Kovács Építő Kft. Projektpult”
- `capabilities`: `{"downloads": true, "desktop": {}}` (az Excel/Word exporthoz és a telepítés gombhoz kell)
- `icon`: egy egyszerű szó, például `chart`, `book`, `users`

A kapott címeket írd a `custom/links.json` fájlba, a slug legyen a kulcs:

```json
{"jegyzokonyv": "https://claude.ai/artifact/...", "szabvanytar": "...", "szabvany-utkozes": "...", "artukor": "...",
 "fejlesztes": "...", "csapat": "...", "projektvezeto": "...", "mernok": "...", "alvallalkozok": "...", "anyagpiac": "..."}
```

Ezután futtasd újra a 3. lépés parancsát, és tedd közzé újra mind a tíz fájlt ugyanazzal a `file_path`-tal (a `capabilities` mezőt most hagyd el, megmarad). Így a felső modulsáv már a saját artifactjaitokra mutat.

**Ha nincs Artifact eszközöd**, készíts helyi változatot, amelyben a modulok egymásra linkelnek:

```sh
KONSTRUO_SRC=custom/modules KONSTRUO_BRAND="<cégnév>" KONSTRUO_LINKS_FILE=relative sh tools/build-all.sh
```

Az `artifact/` mappa tíz fájlja böngészőben, internet nélkül is megnyílik. Csomagold zip-be (`konstruo-<cégnév>.zip`), és mondd meg, hol van.

## 5. Átadás

Röviden mondd el a felhasználónak:

- a tíz linket (vagy a zip helyét);
- hogy a Claude asztali alkalmazásban a modulsáv **Telepítés** gombjával appként teheti fel őket;
- hogy a kollégáival a claude.ai-on a **Share** menüben oszthatja meg őket („Anyone with the link”). A link szerinti megosztáshoz Pro, Max vagy Ultra előfizetés kell; a kollégáknak ingyenes Claude-fiók is elég a megnyitáshoz és a telepítéshez;
- hogy ezek bemutató változatok mintaadatokkal: a Jegyzőkönyv, a Fejlesztés, az Alvállalkozók és az Anyagpiac a saját böngészőben megjegyzi a beírt adatokat, a többi modul újratöltéskor visszaáll.
