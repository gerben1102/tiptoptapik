# Tip-Top Tapik weboldal

Egyoldalas, statikus weboldal egy kutyakozmetika számára (Ottinger Tímea). Egy Node-szkript építi `dist/` mappába, a GitHub Actions kiteszi a GitHub Pagesre. Az új képeket és az árakat egy Google Apps Script frissíti.

## Hogyan működik

- A `Galéria` tárgyú e-mailből a script GitHub Actions futást indít, ami a képet átméretezi, és beírja a galériába.
- Az árakat egy Google-táblázatból szinkronizálja a script, és commitként menti a repóba.
- A kapcsolati űrlapot a script webalkalmazása fogadja.

## Felépítés

- `src/`: a sablonok, a stílus és a böngészős JavaScript.
- `data/`: az oldal adatai (`gallery.json`, árak).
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

## Kép törlése

1. Töröld az elemet a `data/gallery.json` fájlból.
2. Töröld a hozzá tartozó 4 fájlt az `images/gallery/` mappából: `<id>-480.webp`, `<id>-960.webp`, `<id>-1600.webp` és `<id>-960.jpg`.
3. Commitold a `main` ágra. A deploy magától lefut.

Az `<id>` az elem `id` mezője, például `2026-12-08-munka01`.

## Dokumentáció

- [Beállítási útmutató](docs/beallitas.md): lépésenként, a fejlesztőnek.
- [Útmutató Timinek](docs/timinek.md): egy oldal, telefonra.
- [Terv (spec)](docs/superpowers/specs/2026-12-05-tiptoptapik-weboldal-design.md)
- [Megvalósítási terv](docs/superpowers/plans/2026-12-05-tiptoptapik-weboldal.md)
