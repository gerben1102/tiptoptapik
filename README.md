# Tip-Top Tapik weboldal

Egyoldalas, statikus weboldal egy kutyakozmetika számára (Ottinger Tímea). Egy Node-szkript építi `dist/` mappába, a GitHub Actions kiteszi a GitHub Pagesre. Az új képeket és az árakat egy Google Apps Script frissíti.

## Hogyan működik

- A `Galéria` tárgyú e-mailből a script GitHub Actions futást indít, ami a képet átméretezi, és beírja a galériába.
- Az árakat egy Google-táblázatból szinkronizálja a script, és commitként menti a repóba.
- A kapcsolati űrlapot a script webalkalmazása fogadja.

## Felépítés

- `src/`: a sablonok, a stílus és a böngészős JavaScript.
- `data/`: az oldal adatai (`gallery.json`, `galeria-sorrend.txt`, árak).
- `images/gallery/`: a galéria feldolgozott képei.
- `scripts/`: az építő és a képfeldolgozó szkriptek.
- `apps-script/`: a Google Apps Script forrása (Timi fiókjában fut).
- `.github/workflows/`: a CI, a deploy és a galéria-feltöltés workflow.
- `tests/`: a tesztek.
- `site.config.json`: cím, elérhetőségek, `baseUrl`, `indexable`, `formEndpoint`.

## Parancsok

- `npm test`: az egységtesztek.
- `npm run build`: az oldal építése, a kimenet a `dist/` mappába kerül.
- `npm run test:e2e`: a böngészős tesztek. Friss gépen egyszer futtasd: `npx playwright install chromium`.

## A galéria sorrendje

A képek sorrendjét a `data/galeria-sorrend.txt` adja meg: soronként egy kép azonosítója, a `#` után egy rövid leírás arról, mi van a képen. Ahogy a sorok fentről lefelé következnek, úgy jönnek a képek az oldalon balról jobbra.

Átrendezés a GitHub weboldalán:

1. Nyisd meg a `data/galeria-sorrend.txt` fájlt, és kattints a ceruza ikonra (Edit).
2. Vágj ki egy teljes sort, és illeszd be oda, ahol a képet látni szeretnéd.
3. Kattints a Commit changes gombra, és mentsd a `main` ágra. A deploy magától lefut, 1–2 perc múlva él.

Az e-mailben érkező új képek maguktól a sáv elejére kerülnek, a fájlt ehhez nem kell szerkeszteni. Ha egy új képet máshová szeretnél, írd be az azonosítóját a kívánt helyre. Egy fájlban nem szereplő azonosítót a build kihagy, így egy elírt sor nem rontja el az oldalt.

## Kép törlése

1. Töröld az elemet a `data/gallery.json` fájlból.
2. Töröld a hozzá tartozó 4 fájlt az `images/gallery/` mappából: `<id>-480.webp`, `<id>-960.webp`, `<id>-1600.webp` és `<id>-960.jpg`.
3. Töröld a sorát a `data/galeria-sorrend.txt` fájlból is.
4. Commitold a `main` ágra. A deploy magától lefut.

Az `<id>` az elem `id` mezője, például `2026-12-13-munka01`.

## Méretek és nagyítás

A `src/styles.css` minden mérete `rem`-ben van (1 rem = 16 px), csak az 1–2 pixeles vonalak és a töréspontok maradtak `px`-ben. Asztali gépen a gyökér betűmérete 900 px szélességtől 1125 px-ig fokozatosan 100%-ról 125%-ra nő, így ott az egész oldal úgy néz ki, mint korábban 125%-os böngészőnagyításnál. Telefonon és tableten minden a régi méretű. Az arányt a stíluslap `@media (min-width: 900px)` részében, a `html { font-size: … }` sorban lehet állítani. Új méretet is `rem`-ben adj meg, különben nem nő együtt a többivel (egy teszt figyeli).

## A nyitókép

A kezdő rész fotója az `assets/img/hero.webp` és tartalékként az `assets/img/hero.jpg` (az eredeti: `assets/source/hero-original.jpg`). Cseréjekor mindkét fájlt cseréld, és ha a kép mérete más, írd át a szélességét és magasságát a `src/template.html` `<img>` sorában és a `src/styles.css` `aspect-ratio` értékében. A teljes kép mindig látszik, a stílus nem vág le belőle.

## Fajtapéldák az áraknál

Az árkártyákon a testméretek alatti példa fajtákat a `scripts/lib/render.mjs` `BREEDS` táblája adja, szőrzettípusonként és méretenként. A kulcsok ugyanazok a nevek, mint az ártáblázatban (`Rövid szőrű`, `Kis testű` és így tovább). Ha egy csoportot vagy méretet átneveznek a táblázatban, a régi névhez írt példák eltűnnek, amíg itt is át nem írod a nevet.

## Dokumentáció

- [Beállítási útmutató](docs/beallitas.md): lépésenként, a fejlesztőnek.
- [Útmutató Timinek](docs/timinek.md): egy oldal, telefonra.
- [Terv (spec)](docs/superpowers/specs/2026-12-05-tiptoptapik-weboldal-design.md)
- [Megvalósítási terv](docs/superpowers/plans/2026-12-05-tiptoptapik-weboldal.md)
