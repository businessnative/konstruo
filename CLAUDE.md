# Konstruo – útmutató a Claude Code-nak

Ez a repó a tíz Konstruo modult tartalmazza (Jegyzőkönyv, Szabványtár, Szabványütközés, Ártükör, Fejlesztés, Csapat, Projektpult, Mérnök, Alvállalkozók, Anyagpiac), és azt az eszközkészletet, amellyel egy cég a saját példányát elkészíti.

- A felhasználóval magyarul beszélj, egyszerűen, szakzsargon nélkül. Építőipari cégvezetők és projektvezetők használják, nem programozók.
- Ha a felhasználó saját példányt kér (saját név, szín, logó, „a cégemnek”, „testre szabás”), kövesd a `sajat-konstruo` skillt: `.claude/skills/sajat-konstruo/SKILL.md`.
- A `modules/` mappa a lefordított forrás. Ne szerkeszd; a testreszabás mindig a `custom/` mappába dolgozik.
- A modulok kinézetét és mintaadatait ne változtasd meg, hacsak a felhasználó kifejezetten nem kéri.
- A nyilvános bemutatók márkaneve Mintacég (`customize.py --name "Mintacég" --domain pelda.hu --initial M --demo-links demo-links.json`). A projektvezeto modul neve a felületen Projektpult; a mappa és a slug neve projektvezeto marad, a webes bemutatóé mintaceg-projektpult.
- Minden lépés után ellenőrizd az eredményt (a szkriptek hibakóddal állnak le, ha valami nem sikerült), és csak akkor mondd késznek, ha a fájlok tényleg elkészültek.
