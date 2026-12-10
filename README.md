# Konstruo – tíz ingyenes modul kivitelezőknek

A Konstruo tíz böngészős modulból áll, amelyek egy építőipari kivitelező mindennapi munkáját fedik le. Mindegyik egy valódinak ható mintaprojekttel (Horizont Irodaház, 12 fős csapat, költségvetés, szabványok, ajánlatok) van feltöltve, hogy rögtön látszódjon, hogyan működik.

A nyilvános bemutatókban a mintacég neve **Mintacég** (Mintacég Kft., e-mail domain `pelda.hu`, jel „M”). A repó és a parancsok neve konstruo marad.

| Modul | Mire jó |
|---|---|
| Jegyzőkönyv | Kooperációs értekezletek jegyzőkönyve a hangfelvételből |
| Szabványtár | Magyar építőipari szabványok kereshető tára |
| Szabványütközés | Külföldi és magyar szabványok eltéréseinek feltárása projektenként |
| Ártükör | Alvállalkozók keresése és ajánlataik összevetése munkanemenként |
| Fejlesztés | Fejlesztési javaslatok és visszajelzések gyűjtése a modulokról |
| Csapat | Közös csapatfelület és kommunikáció szerepkörökkel |
| Projektpult | A projektvezető irányítópultja: ütemterv, költségvetés, kockázatok, napi napló |
| Mérnök | A műszaki előkészítő nézete: előkészítés és kalkuláció |
| Alvállalkozók | Alvállalkozók és szakipari partnerek saját nyilvántartása, ajánlatkérő levéllel |
| Anyagpiac | Felesleges építőanyagok piactere: telephelyek, készlet és foglalás, árlépcső, ügyletek |

## 1. Kipróbálás és telepítés

Minden modul egy claude.ai artifact. A link böngészőben fiók nélkül is megnyílik. A Claude asztali alkalmazásban (Mac vagy Windows) a **Telepítés** gombbal saját ablakos appként tehető fel; ehhez ingyenes Claude-fiók is elég.

A linkek a [`links.json`](links.json) fájlban vannak. A webes bemutatók címe `https://mintaceg-<modul>.vercel.app/` (a Projektpulté `mintaceg-projektpult`), a lista a [`demo-links.json`](demo-links.json) fájlban van.

## 2. Saját példány a cégednek

A Claude Code a saját cégedre szabja mind a tíz modult: a te neved, színed és logód kerül rájuk, a mintaszemélyek e-mail címei a te domainedre kerülnek. A kész modulokat a saját claude.ai-fiókodban teszi közzé, onnan oszthatod meg a kollégáiddal.

**Kell hozzá:** [Claude Code](https://claude.com/claude-code), Python 3, Git.

```sh
git clone https://github.com/businessnative/konstruo.git
cd konstruo
claude "Készítsd el a saját Konstruómat"
```

A Claude Code megkérdezi a cégnevet, a színt, a logót és az e-mail domaint, a többit elvégzi. A lépéseket a [`.claude/skills/sajat-konstruo/SKILL.md`](.claude/skills/sajat-konstruo/SKILL.md) írja le.

### A Mintacég-bemutató elkészítése

```sh
python3 tools/customize.py --name "Mintacég" --domain pelda.hu --initial M --demo-links demo-links.json
KONSTRUO_SRC=custom/modules KONSTRUO_BRAND="Mintacég" sh tools/build-all.sh
KONSTRUO_SRC=custom/modules KONSTRUO_BRAND="Mintacég" python3 -I tools/test_new_modules.py
```

A webes bemutató egy-egy `custom/modules/<modul>/` mappa és egy `vercel.json` (`{"cleanUrls": true}`), Vercelre `vercel deploy --prod` paranccsal kerül.

### Parancssorból, Claude Code nélkül

```sh
python3 tools/customize.py --name "Kovács Építő Kft." --color "#E8590C" --domain kovacsepito.hu [--logo logo.svg]
KONSTRUO_SRC=custom/modules KONSTRUO_BRAND="Kovács Építő Kft." KONSTRUO_LINKS_FILE=relative sh tools/build-all.sh
```

Az eredmény az `artifact/` mappában lesz: tíz önálló HTML-fájl, amelyek bármely böngészőben megnyílnak, internet nélkül is, és a felső sávból egymásra lépnek. A mappát egyben (például zip-ben) oszthatod meg.

## Amit érdemes tudni

- Ezek bemutató változatok: a mintaadatokkal mutatják meg, hogyan működne a rendszer egy kivitelezőnél.
- A beírt adatokat a Jegyzőkönyv, a Fejlesztés, az Alvállalkozók és az Anyagpiac jegyzi meg, és azok is csak a saját böngésződben. A többi modul újratöltéskor visszaáll a mintaadatokra.
- Az export (Excel, Word) claude.ai-ban a böngésző mentési párbeszédével, helyi fájlként a szokásos letöltéssel működik.

## Felépítés

```
modules/<modul>/        a tíz modul lefordított változata (forrás, nem szerkesztendő; a mappanév projektvezeto marad)
tools/pack_artifact.py  egy modulból egyetlen artifact-kompatibilis HTML-fájl
tools/build-all.sh      mind a tíz modul csomagolása az artifact/ mappába
tools/customize.py      saját példány: név, szín, logó, domain → custom/modules/ (tízmodulos sáv, Projektpult név)
tools/artifact-shim.js  letöltés, beágyazott hangfelvétel, telepítés gomb az artifact keretben
tools/test_new_modules.py  böngészős teszt (Alvállalkozók, Anyagpiac, átnevezés)
links.json              a közzétett artifactok címe modulonként
demo-links.json         a mintaceg-*.vercel.app bemutatók címe modulonként
```
