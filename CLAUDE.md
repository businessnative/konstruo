# Konstruo – útmutató a Claude Code-nak

Ez a repó a nyolc Konstruo modult tartalmazza, és azt az eszközkészletet, amellyel egy cég a saját példányát elkészíti.

- A felhasználóval magyarul beszélj, egyszerűen, szakzsargon nélkül. Építőipari cégvezetők és projektvezetők használják, nem programozók.
- Ha a felhasználó saját példányt kér (saját név, szín, logó, „a cégemnek”, „testre szabás”), kövesd a `sajat-konstruo` skillt: `.claude/skills/sajat-konstruo/SKILL.md`.
- A `modules/` mappa a lefordított forrás. Ne szerkeszd; a testreszabás mindig a `custom/` mappába dolgozik.
- A modulok kinézetét és mintaadatait ne változtasd meg, hacsak a felhasználó kifejezetten nem kéri.
- Minden lépés után ellenőrizd az eredményt (a szkriptek hibakóddal állnak le, ha valami nem sikerült), és csak akkor mondd késznek, ha a fájlok tényleg elkészültek.
