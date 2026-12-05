# Tip-Top Tapik weboldal – fejlesztési terv

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Cél:** egyoldalas, statikus weboldal a Tip-Top Tapik Kutyakozmetikának. A GitHub Pages hostolja. A galéria a „Galéria” tárgyú e-mailekből, az árlista egy Google-táblázatból frissül, a kapcsolati űrlap e-mailt küld.

**Felépítés:**
- **Az oldal előállítása:** egy függőség nélküli Node-szkript (`scripts/build.mjs`) a `data/*.json` adatokból és egy HTML-sablonból készíti el a `dist/` mappát. A GitHub Actions ezt deployolja a Pagesre.
- **Háttérszkript:** egy Google Apps Script projekt Timi fiókjában (tiptoptapik@gmail.com).
  - Az árakat a GitHub API-val commitolja (`data/prices.json`).
  - A galériaképeket ideiglenesen Drive-ra teszi, és `repository_dispatch`-csel elindít egy Actiont. Az Action `sharp`-pal optimalizálja a képeket és commitol.
  - A kapcsolati űrlapot a szkript `doPost` végpontja fogadja.

**Technológia:**
- Node 22, ESM, `node:test`.
- `sharp` 0.35 és `yaml` 2.9, csak fejlesztői függőségként.
- Betűk: `@fontsource/instrument-serif` 5.3 és `@fontsource-variable/inter` 5.3. A woff2 fájlokat a repóba másoljuk.
- Teszteléshez a gépen előtelepített `playwright`.
- Google Apps Script (V8), GitHub Actions: `actions/configure-pages`, `upload-pages-artifact`, `deploy-pages`.

**Spec:** `docs/superpowers/specs/2026-12-05-tiptoptapik-weboldal-design.md` (a továbbiakban „spec”). Látványterv: `docs/design/mockup-1-irany-v3.html`. Végrehajtás előtt mindkettőt olvasd el.

**Ág:** `claude/website-v1`. Ezen az ágon már commitolva vannak a kész képek az `assets/img/` és az `assets/source/` mappában.

## Globális megkötések
- Színek: Oxblood `#411827` (háttér), Ballet Pink `#EAC4D4` (szöveg), Liquid Silver `#CDD1DC` (kiemelés, elsődleges gomb), csempe `#521f33`. Az oldal mindig sötét, nincs témaváltás.
- Betűk: Instrument Serif (400 normál és dőlt) a címekhez, Inter (változó súlyú) a szöveghez. Mindkettőből a `latin` és a `latin-ext` woff2 kell, mert az ő és ű betű a latin-ext készletben van. Saját domainről töltjük be őket, Google Fonts nincs.
- **Betöltéskor nem mehet kérés harmadik félhez:** se betű, se térkép, se analitika. A Google-térkép csak kattintásra töltődik be.
- H1: „TIP-TOP TAPIK” nagybetűvel, két sorban: „TIP-TOP”, alatta közvetlenül, beljebb húzva és dőlten „TAPIK”. Alcím: „Kutyakozmetika Ottinger Tímeától”.
- Szövegek magyarul, tegező hangnemben, a spec 3.6 pontja és a látványterv szerint.
- Elérhetőségek:
  - telefon `06 20 403 1851` (`tel:+36204031851`),
  - e-mail `tiptoptapik@gmail.com`,
  - Facebook `https://www.facebook.com/profile.php?id=100095378900267`,
  - Instagram `https://www.instagram.com/tiptoptapik.kutyakozmetika/`,
  - cím `1156 Budapest, Páskomliget utca 19.`
- „Időpont egyeztetés alapján”: fix nyitvatartás nincs.
- Nem lehet vízszintes görgetés 375, 720 és 1280 px szélességen. Lighthouse mobilon minden kategóriában legalább 90.
- Relatív asset-útvonalak. Abszolút URL (kanonikus, Open Graph, sitemap) csak a `site.config.json` `baseUrl` értékéből készülhet.
- Akadálymentesség:
  - gombok legalább 44 px-esek, látható `:focus-visible`;
  - a méretválasztón `aria-pressed`;
  - minden képnek van `alt` attribútuma;
  - csökkentett mozgás kérésekor nincs animáció;
  - az árak JavaScript nélkül is olvashatók.
- **Nincs titok és fejlesztői e-mail cím a repóban.** A GitHub-tokent és a fejlesztő címét csak a Script Properties tárolja.
- Pénzformátum: ezres tagolásnál és az „Ft” előtt nem törő szóköz (U+00A0). Például `6 000 Ft`, `10 000 Ft-tól`.
- Árstruktúra:
  - méretek: `Kis testű`, `Közepes testű`, `Nagy testű`;
  - méret szerinti csoportok: `Rövid szőrű`, `Hosszú szőrű` (kiemelt csempe), `Trimmelés`;
  - lista jellegű csoportok: `Cica`, `Egyéb`.
- Felár-megjegyzés, szó szerint: „Ha a kutyus állapota vagy viselkedése miatt a kozmetika jóval tovább tart a szokásosnál, a többletidőt felszámolom.”

## Review Focus
1. **Aláírásban lévő kis képek és nem kép mellékletek egy „Galéria” levélben.** Csak a valódi fotók kerülhetnek ki. A kis beágyazott ikonok csendben kimaradnak, a PDF és hasonló mellékletek kimaradnak, és a visszaigazolás megnevezi őket. Teszt: 7. feladat.
2. **Válasz- vagy továbbítási idézet, illetve telefonos aláírás a levél szövegében** („iPhone-ról küldve”, „Sent from my iPhone”, „> …”, „… írta:”). A feliratba csak Timi saját sora kerülhet. Teszt: 7. feladat.
3. **Kézzel beírt árak a táblázatban** („7 000 Ft”, „7.000”, „10000-tól”, üres cella, „hétezer”). Az első háromnak működnie kell, az utolsó kettő soronkénti magyar hibaüzenetet ad. Teszt: 7. feladat.
4. **HTML-karakterek a feliratban vagy az űrlapban** (`<`, `&`, `"`). Az oldalon escape-elve jelennek meg, az e-mailben sima szövegként. Teszt: 1. és 8. feladat.
5. **Ugyanaz a levél kétszer kerül feldolgozásra** (átfedő időzítő, újrafuttatás, kétszer elküldött dispatch). A galériában nem lehet duplikátum. Teszt: 5. és 8. feladat.

---

### 1. feladat: Projektváz, adatok, renderelő könyvtár, repóhigiénia

**Fájlok:**
- Létrehozandó: `package.json`, `.gitignore`, `site.config.json`, `data/prices.json`, `data/gallery.json`, `scripts/lib/render.mjs`
- Teszt: `tests/render.test.mjs`, `tests/repo-hygiene.test.mjs`

**Interfészek:**
- Előállít (TS-jelöléssel):
  ```ts
  type Price = { amount: number; from: boolean };
  type Prices = { sizes: [string,string,string];
    sized: { group: string; prices: [Price,Price,Price] }[];               // pontosan 3 csoport, a fenti sorrendben
    lists: { group: string; items: ({ name: string } & Price)[] }[] };    // Cica, Egyéb; üres lista nem jelenik meg
  type GalleryItem = { id: string; caption: string; date: string /*YYYY-MM-DD*/; width: number; height: number };
  type Gallery = { items: GalleryItem[] };                                // a legújabb van elöl
  type SiteConfig = { baseUrl: string; indexable: boolean; formEndpoint: string;
    business: { name; phone; phoneHref; email; street; postalCode; city; district; facebook; instagram } }; // mind string
  ```
  A `scripts/lib/render.mjs` exportjai:
  - `escapeHtml(v: unknown): string`
  - `formatAmount(n: number): string`
  - `priceParts(amount, from): {num, unit}`
  - `formatPrice(amount, from): string`
  - `renderSizeSwitch(sizes): string`
  - `renderPrices(prices: Prices): string`
  - `renderGallery(gallery: Gallery, limit = 30): string`
  - `renderJsonLd(config: SiteConfig): string`

- [ ] **1. lépés: Projektváz.**
  - `package.json` beállításai:
    - `"type":"module"`, `"private":true`;
    - scriptek: `"test":"node --test tests/"`, `"test:e2e":"node --test tests/e2e/"`, `"build":"node scripts/build.mjs"`;
    - devDependencies: `sharp@^0.35.6`, `yaml@^2.9.1`, `@fontsource/instrument-serif@^5.3.0`, `@fontsource-variable/inter@^5.3.0`, `playwright@1.63.0` (pontosan ez, mert ez van a gépen előtelepítve).
  - `.gitignore`: `node_modules/`, `dist/`, `test-results/`.
  - `site.config.json`:
    - `baseUrl:"https://gerben1102.github.io/tiptoptapik/"`, `indexable:false`, `formEndpoint:""`;
    - `business` a globális megkötésekből; `district:"XV. kerület"`.
  - `data/prices.json`: a spec 3.7 táblázata `Prices` alakban. `from:true` a „Hosszú szőrű / Nagy” és a „Trimmelés / Kis” tételnél.
    - Formázás: `JSON.stringify(p, null, 2) + '\n'`, a típusban megadott kulcssorrenddel (`sizes`, `sized`, `lists`; `group`, `prices`; `name`, `amount`, `from`).
    - Ennek bájtra egyeznie kell a 7. feladat `pricesToJson` kimenetével.
  - `data/gallery.json`: `{"items":[]}`.
  - Futtasd: `npm install`.
- [ ] **2. lépés: Írd meg a bukó teszteket** (`tests/render.test.mjs`):
  ```js
  test('formatAmount groups thousands with NBSP', () => { assert.equal(formatAmount(6000), '6 000'); assert.equal(formatAmount(15000), '15 000'); assert.equal(formatAmount(500), '500'); });
  test('priceParts adds -tól', () => assert.deepEqual(priceParts(10000, true), { num: '10 000', unit: 'Ft-tól' }));
  test('formatPrice', () => assert.equal(formatPrice(1500, false), '1 500 Ft'));
  test('renderPrices: highlight + all-sizes list for no-JS', () => { const h = renderPrices(seed);
    assert.match(h, /class="tile sized hi"[^>]*data-group="Hosszú szőrű"/);
    assert.equal((h.match(/class="all-sizes"/g) || []).length, 3);
    assert.ok(h.includes('9 000 Ft-tól')); assert.ok(h.includes(NOTE_TEXT)); });
  test('renderPrices omits empty list groups', () => { const p = structuredClone(seed); p.lists[0].items = []; assert.ok(!renderPrices(p).includes('>Cica<')); });
  test('renderSizeSwitch: first pressed, short labels', () => { const h = renderSizeSwitch(seed.sizes);
    assert.match(h, /data-size="0" aria-pressed="true">Kis<span class="tw"> testű<\/span>/); assert.match(h, /data-size="2" aria-pressed="false"/); });
  test('renderGallery empty → ""', () => assert.equal(renderGallery({ items: [] }), ''));
  test('renderGallery escapes captions, srcset, lazy, alt fallback', () => { const h = renderGallery({ items: [
      { id: 'a', caption: 'Bodza <b>&"', date: '2026-12-01', width: 1600, height: 1200 }, { id: 'b', caption: '', date: '2026-11-01', width: 900, height: 1200 } ] });
    assert.ok(h.includes('Bodza &lt;b&gt;&amp;&quot;')); assert.ok(!h.includes('<b>&'));
    assert.ok(h.includes('images/gallery/a-480.webp 480w')); assert.ok(h.includes('loading="lazy"')); assert.ok(h.includes('alt="Timi munkája"')); });
  test('renderGallery respects limit', () => { /* 35 elem → 30 <figure> */ });
  test('renderJsonLd is LocalBusiness with address', () => { const j = JSON.parse(renderJsonLd(config).replace(/^<script[^>]*>|<\/script>$/g, ''));
    assert.equal(j['@type'], 'LocalBusiness'); assert.equal(j.address.postalCode, '1156'); assert.equal(j.telephone, '+36204031851'); });
  ```
  Itt `seed` a `data/prices.json`, `config` a `site.config.json`, `NOTE_TEXT` pedig a globális megkötésekben megadott szó szerinti mondat.
- [ ] **3. lépés:** Futtasd: `node --test tests/render.test.mjs`. Várt eredmény: FAIL (a modul nem található).
- [ ] **4. lépés: Írd meg a `scripts/lib/render.mjs`-t.** A markupnak a 3. feladat osztályneveit kell követnie (lásd ott).
  - A méret szerinti csempe ez: `<div class="tile sized[ hi]" data-group="…" data-prices='[{"num":"6 000","unit":"Ft"},…]'>`, benne `.tl`, `.price > .price-num + .price-unit`, `.price-size` és `ul.all-sizes > li > span + b`.
  - A lista jellegű csempe ez: `.tile.list > .tl + p.pr > span + b`.
  - A megjegyzés csempe ez: `.tile.note > p`.
  - A galéria ez: `<section id="galeria" class="s gallery">`, fejléc nyilakkal `.arrows button[data-dir="-1"|"1"]`, és `.track > figure > picture (source type=image/webp srcset 480/960/1600) + img (src -960.jpg, width/height, loading=lazy, decoding=async) + figcaption`. A `figcaption` csak akkor kerül bele, ha van felirat.
- [ ] **5. lépés: Repóhigiénia-teszt** (`tests/repo-hygiene.test.mjs`). Végigmegy a `git ls-files` által listázott fájlokon, a képeket és a fontokat kihagyva.
  - `no tokens`: nincs `ghp_`, `github_pat_`, `AKIA`, `-----BEGIN` minta.
  - `only allowed emails`: minden talált e-mail cím `tiptoptapik@gmail.com`, `tiptoptapik+…@gmail.com` vagy `noreply@…` alakú.
- [ ] **6. lépés:** Futtasd: `npm test`. Várt eredmény: minden teszt PASS.
- [ ] **7. lépés:** Commit: `git add -A && git commit -m "feat: project scaffold, data seeds and render library"`.

### 2. feladat: Build, sablonváz, betűk, robots

**Fájlok:**
- Létrehozandó: `scripts/build.mjs`, `src/template.html` (váz), `src/privacy.html` (váz), `src/styles.css` (üres + `@font-face`), `src/js/helpers.js` (egyelőre csak a `mapsLinks`), `assets/fonts/*.woff2`
- Teszt: `tests/build.test.mjs`, `tests/helpers.test.mjs` (egyelőre csak a `mapsLinks` tesztje, lásd a 4. feladatot)

**Interfészek:**
- Felhasználja (1. feladat): `render.mjs` exportjai, a `site.config.json` és a `data/*.json` alakja.
- Előállítja:
  - `fillTemplate(tpl: string, values: Record<string,string>): string` (a `scripts/build.mjs` exportja). Kivételt dob, ha bármelyik `{{KEY}}` kitöltetlen marad.
  - `build({ root = process.cwd(), outDir = 'dist', config? }): Promise<void>`
  - CLI: `node scripts/build.mjs`
  - Sablon-jelölők: `{{BASE_URL}} {{ROBOTS_META}} {{JSON_LD}} {{SIZE_SWITCH}} {{PRICES}} {{GALLERY}} {{FORM_ENDPOINT}} {{PHONE}} {{PHONE_HREF}} {{EMAIL}} {{ADDRESS}} {{MAPS_GOOGLE}} {{MAPS_APPLE}} {{MAP_EMBED}} {{FACEBOOK}} {{INSTAGRAM}} {{YEAR}}`
  - Kimenet: `dist/index.html`, `dist/adatkezeles.html`, `dist/robots.txt`, és csak indexelhető módban `dist/sitemap.xml`. Átmásolja a `src/styles.css`, `src/js/`, `assets/fonts/`, `assets/img/` és `images/` tartalmát.

- [ ] **1. lépés: Betűk.** A woff2 fájlokat a `node_modules`-ból másold az `assets/fonts/` mappába, változatlan néven:
  - `@fontsource/instrument-serif/files/`: `instrument-serif-{latin,latin-ext}-400-{normal,italic}.woff2`
  - `@fontsource-variable/inter/files/`: `inter-{latin,latin-ext}-wght-normal.woff2`

  A `src/styles.css` elejére kerülnek az `@font-face` szabályok, `unicode-range`-dzsel (a fontsource CSS-éből) és `font-display: swap`-pal. Az Inter `font-weight: 100 900`.
- [ ] **2. lépés: Írd meg a bukó teszteket** (`tests/build.test.mjs`, ideiglenes `outDir`-be buildel):
  ```js
  test('fillTemplate throws on missing key', () => assert.throws(() => fillTemplate('{{X}}', {}), /X/));
  test('noindex when indexable=false', async () => { /* build → index.html */ assert.ok(html.includes('<meta name="robots" content="noindex, nofollow">')); assert.match(robots, /Disallow: \//); assert.ok(!exists('sitemap.xml')); });
  test('indexable=true → canonical, og:url, sitemap', async () => { /* config.indexable = true, baseUrl 'https://example.hu/' */ assert.ok(html.includes('<link rel="canonical" href="https://example.hu/">')); assert.ok(exists('sitemap.xml')); });
  test('no third-party URLs loaded on page load', async () => { assert.ok(!/fonts\.googleapis|fonts\.gstatic|googletagmanager/.test(html)); assert.ok(!/<iframe/.test(html)); });
  test('prices rendered into HTML', async () => assert.ok(html.includes('15 000')));
  test('assets copied', async () => { assert.ok(exists('assets/fonts/inter-latin-ext-wght-normal.woff2')); assert.ok(exists('assets/img/dog.webp')); assert.ok(exists('adatkezeles.html')); });
  ```
- [ ] **3. lépés:** Futtasd: `node --test tests/build.test.mjs`. Várt eredmény: FAIL.
- [ ] **4. lépés: Írd meg a `scripts/build.mjs`-t és a sablonvázakat.**
  - A váz minden jelölőt tartalmaz, a `<head>` pedig teljes:
    - `lang="hu"`, viewport, title `Tip-Top Tapik Kutyakozmetika – Budapest XV.`;
    - meta description: „Kutyakozmetika Ottinger Tímeától Budapest XV. kerületében: fürdetés, nyírás, trimmelés kis és nagy kutyáknak, cicáknak is.”;
    - Open Graph (`assets/img/og.jpg`), favicon (`assets/img/favicon.png`), apple-touch-icon;
    - a betűk előtöltése: Instrument Serif normál latin-ext és Inter latin-ext;
    - inline `<script>document.documentElement.classList.add('js')</script>`.
  - `MAPS_GOOGLE` és `MAPS_APPLE`: a `mapsLinks(address)` adja, a `src/js/helpers.js`-ből importálva. A függvényt ebben a feladatban kell megírni, a képletét és a tesztjét lásd a 4. feladatban.
  - A build akkor se hibázzon, ha a `src/js/` mappa még csak a `helpers.js`-t tartalmazza.
  - `MAP_EMBED` értéke: `https://www.google.com/maps?q=<cím URL-kódolva>&output=embed`. Ez csak `data-src` attribútumban szerepelhet, `src`-ben soha.
  - Ha a `ROBOTS_META` nem indexelhető, a `robots.txt` tartalma: `User-agent: *\nDisallow: /`. Különben `Allow: /` és egy `Sitemap:` sor.
- [ ] **5. lépés:** Futtasd: `npm test`. Várt eredmény: PASS.
- [ ] **6. lépés:** Commit: `feat: static build pipeline with self-hosted fonts and robots handling`.

### 3. feladat: Teljes markup és CSS a látványterv szerint, adatkezelési oldal

**Fájlok:**
- Módosítandó: `src/template.html`, `src/privacy.html`, `src/styles.css`
- Létrehozandó: `scripts/serve.mjs`, `tests/e2e/helpers.mjs`, `tests/e2e/layout.test.mjs`

**Interfészek:**
- Felhasználja (2. feladat): a sablon-jelölőket.
- Előállítja:
  - `serve(dir: string, port = 0): Promise<{ url: string, close(): Promise<void> }>` (`scripts/serve.mjs`).
  - `startSite({ galleryCount = 6, config = {} } = {}): Promise<{ url, close }>` (`tests/e2e/helpers.mjs`). Ideiglenes mappába buildel, egy `galleryCount` elemes fixture galériával; a képeket `sharp`-pal generálja, különböző színekkel és álló meg fekvő arányokkal. Ezután elindítja a `serve()`-et. A 4. feladat is ezt használja.
- Ezeket a DOM-horgokat használja a 4. feladat:
  - menü: `button.menu-toggle[aria-controls="menu"][aria-expanded]` és `#menu`;
  - méretválasztó: `.seg button[data-size]`, a csempék a 1. feladatból, `p.breeds[data-breeds]` (JSON-tömb, 3 szöveg);
  - galéria: `#galeria .track` és `.arrows button[data-dir]`;
  - térkép: `a.maps-primary[data-google][data-apple]`, `a.maps-secondary`, `.map-embed[data-src] button.map-load`;
  - űrlap: `form#contact-form[data-endpoint]` a `name`, `contact`, `dog`, `message` mezőkkel és a rejtett `website` csapdamezővel; állapotsor: `p.form-status[role="status"]`.

- [ ] **1. lépés: Írd meg a bukó e2e tesztet** (`tests/e2e/layout.test.mjs`). Indítsd a `startSite()`-ot, és nyisd meg Playwrighttal 375, 720 és 1280 px szélességen. Teszteld azt is, hogy `startSite({ galleryCount: 0 })` esetén nincs `#galeria` szakasz.
  ```js
  for (const w of [375, 720, 1280]) test(`no horizontal scroll @${w}`, async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), w));
  test('h1 text', async () => assert.equal((await page.textContent('h1')).replace(/\s+/g, ' ').trim().toUpperCase(), 'TIP-TOP TAPIK'));
  test('subtitle', async () => assert.ok(await page.isVisible('text=Kutyakozmetika Ottinger Tímeától')));
  test('sections in order', async () => assert.deepEqual(await page.$$eval('main > section[id]', s => s.map(x => x.id)), ['kezdo', 'arak', 'galeria', 'rolam', 'kapcsolat']));
  test('prices readable without JS', async () => { /* új context javaScriptEnabled:false */ assert.ok(await p.isVisible('text=12 000 Ft')); });
  test('contact info + no fixed hours', async () => { /* tel:+36204031851, mailto:, „Időpont egyeztetés alapján”, „1156 Budapest, Páskomliget utca 19.” */ });
  test('no request to third parties on load', async () => { /* page.on('request') → minden URL a serve() originjén van */ });
  test('privacy page reachable from footer', async () => { /* footer a[href="adatkezeles.html"] → 200 */ });
  ```
  Minden szélességen készíts teljes oldalas képernyőképet a `test-results/`-ba, a látványtervvel való összevetéshez.
- [ ] **2. lépés:** Futtasd: `npm run test:e2e`. Várt eredmény: FAIL.
- [ ] **3. lépés: Markup és CSS.** A `docs/design/mockup-1-irany-v3.html` szerint készüljön: az osztálynevek és értékek a mockup `.O` és `.O.m` szabályaiból jönnek. Mobile-first legyen: a `.m` szabályok az alapértelmezés, az asztali szabályok `@media (min-width: 900px)` alatt vannak. Szakaszok:
  - **`#kezdo` (nyitókép):**
    - A H1 két `span`-ból áll (`.t1`, `.t2`), a `.t2` `padding-left: .9em`-mel.
    - Az alcím `p.sub`, nem `h3`: a spec szerint ez a fejlesztő döntése a címsor-hierarchia miatt.
    - A kép `picture`: `assets/img/dog.webp`, tartalékként `dog.png` (379×538), `alt=""`, `fetchpriority="high"`. Asztali gépen legfeljebb 640 px magas, jobb alsó sarokba igazítva.
    - Bal alsó sarokban a rövid szöveg és a `.round` nyíl, ami a `#kapcsolat`-ra mutat.
    - Telefonon két gomb: „Időpontot kérek” (`#kapcsolat`) és „Hívás: 06 20 403 1851”.
  - **`#arak`:** `{{SIZE_SWITCH}}`, `p.breeds` a három példával a spec 3.4 pontjából, `{{PRICES}}`. Ha `html:not(.js)`, az `.all-sizes` látszik, a `.price` és a `.seg` rejtve van. Ha `html.js`, fordítva.
  - **`#galeria`:** `{{GALLERY}}`. A galéria szakasz a teljes `<section>`-t maga rendereli, a sablon csak a jelölőt tartalmazza.
  - **`#rolam`:** a ballet pink sáv, az idézet, `assets/img/logo.jpg` (`alt="Tip-Top Tapik Kutyakozmetika logó"`), a két bekezdés és az aláírás a mockupból.
  - **`#kapcsolat`:**
    - h2 „Írj nekem”, a bevezető, a nagy telefonszám és e-mail cím, FB és IG, „Időpont egyeztetés alapján”.
    - Cím-blokk: a cím, `a.maps-primary` („Útvonaltervezés”, alapból Google) és `a.maps-secondary` („Megnyitás Apple Térképen”), mindkettő `target="_blank" rel="noopener"`.
    - `.map-embed` helyőrző panel: tű-ikon (inline SVG), cím, és egy „Térkép betöltése (Google)” gomb.
    - Űrlap a 4.4 pont mezőivel és szövegeivel. A `website` mező láthatatlan, de nem `display:none`: pozícionálva elrejtve, `tabindex="-1"`, `autocomplete="off"`.
    - Az űrlap alatt egysoros adatkezelési tájékoztatás, hivatkozással.
  - **Lábléc:** az óriási dőlt „Tip-Top Tapik” felirat, `© {{YEAR}} Tip-Top Tapik Kutyakozmetika`, FB, IG, „Adatkezelés” hivatkozás.
  - **Menü:** asztali gépen egy sorban. Telefonon a `.menu-toggle` egy teljes képernyős, oxblood színű menüt nyit; a kinézet a fejlesztő döntése.
  - `@media (prefers-reduced-motion: reduce)` alatt minden átmenet és `scroll-behavior` kikapcsol.
  - **`src/privacy.html`:** azonos fej- és lábléc. Rövid, közérthető adatkezelési tájékoztató-sablon:
    - adatkezelő, kezelt adatok (az űrlap mezői), cél (válasz, időpont-egyeztetés), jogalap (hozzájárulás), megőrzés (legfeljebb 1 év), jogok, NAIH elérhetőség;
    - **„Szolgáltatói adatok (impresszum)”** blokk;
    - a hiányzó adatok (nyilvántartási szám, adószám) `<mark class="todo">Kitöltendő: …</mark>` formában;
    - a lap tetején egy `todo` megjegyzés: „Tervezet – Timinek jóvá kell hagynia.”
- [ ] **4. lépés:** Futtasd: `npm run test:e2e`. Várt eredmény: PASS. Nézd át a `test-results/` képeit a mockuppal összevetve, és javítsd az eltéréseket (egy kör).
- [ ] **5. lépés:** Commit: `feat: full page markup and styles per approved mockup, privacy page`.

### 4. feladat: Böngészős JavaScript

**Fájlok:**
- Létrehozandó: `src/js/helpers.js`, `src/js/main.js`, `tests/helpers.test.mjs`, `tests/e2e/interactions.test.mjs`
- Módosítandó: `src/js/helpers.js` (a 2. feladatból: bővítés), `tests/helpers.test.mjs`, `src/template.html` (`<script type="module" src="src/js/main.js">`; az elérési út a build-kimenethez igazodik)

**Interfészek:**
- Felhasználja: a 3. feladat DOM-horgait.
- Előállítja (`src/js/helpers.js`, ESM, böngészőben és Node-ban is fut):
  - `isAppleDevice(userAgent: string): boolean`
  - `mapsLinks(address: string): { google: string, apple: string }`. A Google-link `https://www.google.com/maps/search/?api=1&query=<enc>`, az Apple-link `https://maps.apple.com/?q=<enc>`.
  - `validateContact(d: {name, contact, dog, message}): { ok: boolean, errors: Record<string,string> }`
  - `buildMailto(to: string, d): string`
  - `main.js`: `initMenu()`, `initSizeSwitch()`, `initGallery()`, `initMaps()`, `initMapEmbed()`, `initContactForm()`

- [ ] **1. lépés: Írd meg a bukó unit teszteket:**
  ```js
  test('apple devices', () => { for (const ua of [IPHONE_UA, IPAD_DESKTOP_UA /* Macintosh */, MAC_SAFARI_UA]) assert.equal(isAppleDevice(ua), true); });
  test('non-apple', () => { for (const ua of [ANDROID_UA, WINDOWS_CHROME_UA, LINUX_FIREFOX_UA]) assert.equal(isAppleDevice(ua), false); });
  test('mapsLinks encodes Hungarian address', () => assert.equal(mapsLinks('1156 Budapest, Páskomliget utca 19.').google, 'https://www.google.com/maps/search/?api=1&query=1156%20Budapest%2C%20P%C3%A1skomliget%20utca%2019.'));
  test('validateContact requires name, contact, message (Hungarian messages)', () => { const r = validateContact({ name: '', contact: '', dog: '', message: '' }); assert.equal(r.ok, false); assert.deepEqual(Object.keys(r.errors).sort(), ['contact', 'message', 'name']); });
  test('buildMailto contains subject and body', () => assert.match(buildMailto('tiptoptapik@gmail.com', d), /^mailto:tiptoptapik@gmail\.com\?subject=.+&body=.+/));
  ```
- [ ] **2. lépés: Írd meg a bukó e2e teszteket** (`tests/e2e/interactions.test.mjs`):
  - `size switch`: kattintás a „Nagy” gombra → a Trimmelés csempén `15 000` és `Ft` látszik, a `.breeds` szövegében benne van a „golden retriever”, és a gombon `aria-pressed="true"`.
  - `maps by platform`: iPhone UA-s kontextusban az `a.maps-primary` hivatkozása `maps.apple.com`-mal kezdődik, Windows UA-val `google.com/maps`-szel.
  - `map loads only on click`: kattintás előtt nincs `iframe`, utána egy van, és a `src` = `data-src`.
  - `form success`: a `page.route` a végpontot mockolja `{ok:true}` válasszal. A státuszsor szövege: „Köszi! Hamarosan jelentkezem az időponttal kapcsolatban.”, és az űrlap ki van ürítve.
  - `form error`: 500-as válasznál a státuszsor szövege: „Most nem sikerült elküldeni, hívj a 06 20 403 1851-es számon.”
  - `honeypot`: ha a `website` mező ki van töltve, nem megy hálózati kérés, de a látogató sikerüzenetet lát.
  - `no endpoint → mailto`: ha a `data-endpoint` üres, a beküldés `mailto:` hivatkozásra navigál (`page.on('request')` vagy egy `window.location` hook ellenőrzi).
  - `menu`: 375 px-en a `.menu-toggle` megnyomásakor `aria-expanded` értéke `true` lesz, az Esc bezárja a menüt.
  - `gallery arrows`: 1280 px-en a „1” gomb után a `.track` `scrollLeft` értéke nagyobb, mint 0. A `startSite()` alapértelmezett, 6 elemes fixture galériájával.
- [ ] **3. lépés:** Futtasd: `npm test && npm run test:e2e`. Várt eredmény: FAIL.
- [ ] **4. lépés: Implementáció.**
  - A form `fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ name, contact, dog, message, website }) })` hívással küld, és `{ ok: true }` választ vár.
  - A kliensoldali hibák a mezők mellett jelennek meg, magyarul (`aria-invalid`, `aria-describedby`).
- [ ] **5. lépés:** Futtasd: `npm test && npm run test:e2e`. Várt eredmény: PASS.
- [ ] **6. lépés:** Commit: `feat: browser interactions – size switch, gallery, maps, contact form`.

### 5. feladat: Galéria-képfeldolgozás és kezdő kép

**Fájlok:**
- Létrehozandó: `scripts/lib/gallery.mjs`, `scripts/lib/images.mjs`, `scripts/process-upload.mjs`, `tests/gallery.test.mjs`, `tests/images.test.mjs`
- Módosítandó: `data/gallery.json`, `images/gallery/` (a kezdő kép)

**Interfészek:**
- Előállítja:
  - `makeEntry({ id, caption, date, width, height }): GalleryItem`. A feliratot trimmeli; ha 120 karakternél hosszabb, szóhatáron vágja és „…”-t tesz a végére.
  - `addToGallery(g: Gallery, entries: GalleryItem[]): Gallery`. Tiszta függvény: azonos `id` esetén az új elem cseréli a régit, a rendezés `date` szerint csökkenő, azon belül `id` szerint csökkenő.
  - `variantPaths(id): { webp: { 480, 960, 1600 }, jpg: string }`. Az útvonalak `images/gallery/{id}-{w}.webp` és `images/gallery/{id}-960.jpg`.
  - `toProcessable(buf: Buffer, mime: string): Promise<Buffer>`. HEIC vagy HEIF esetén a `heif-convert` parancssori eszközzel ideiglenes JPEG-re konvertál; ha az eszköz hiányzik, `Error('heic-unsupported')`-t dob.
  - `processImage(buf: Buffer, id: string, outDir: string): Promise<{ width, height }>`. Lépései: `.rotate()` (EXIF szerint), 480, 960 és 1600 px széles változat `withoutEnlargement`-tel, WebP q78, 960 px-es JPEG q80 mozaikos módban, metaadatok nélkül. A visszaadott méret a legnagyobb elkészült változaté.
  - `processUploads(uploads: { id, url, mime, caption, date }[], { root, fetchImpl = fetch }): Promise<{ added: string[], failed: { id, reason }[] }>`. Egy hibás kép nem állítja meg a többit.
  - CLI: `node scripts/process-upload.mjs --payload <file.json>` (`{ uploads: [...] }`), vagy `--local <file> --id <id> --date <YYYY-MM-DD> [--caption <text>]`.

- [ ] **1. lépés: Írd meg a bukó teszteket.** A fixture képeket a teszt maga generálja `sharp`-pal: egy 3000×2000-es JPEG EXIF Orientation=6 beállítással, egy 400×300-as PNG, és egy szöveges „kép”.
  ```js
  test('addToGallery is idempotent and sorted', () => { const g1 = addToGallery({ items: [] }, [a, b]); assert.deepEqual(addToGallery(g1, [a]), g1); assert.equal(g1.items[0].date >= g1.items[1].date, true); });
  test('makeEntry trims long caption at word boundary', () => { const e = makeEntry({ ...base, caption: 'szó '.repeat(50) }); assert.ok(e.caption.length <= 121); assert.ok(e.caption.endsWith('…')); });
  test('processImage makes 3 webp + 1 jpg, respects EXIF rotation', async () => { const r = await processImage(jpegRot6, 'x', tmp); assert.equal(r.width, 1600); assert.ok(r.height > r.width); /* a 4 fájl létezik, mindegyik < 400 KB */ });
  test('processImage does not upscale small images', async () => { const r = await processImage(png400, 'y', tmp); assert.equal(r.width, 400); });
  test('processUploads: one bad file does not stop others', async () => { const res = await processUploads([good, bad], { root: tmp, fetchImpl: fakeFetch }); assert.deepEqual(res.added, [good.id]); assert.equal(res.failed[0].id, bad.id); });
  test('processUploads rejects non-image content', async () => { /* fakeFetch text/html → failed reason 'not-image' */ });
  ```
- [ ] **2. lépés:** Futtasd: `node --test tests/gallery.test.mjs tests/images.test.mjs`. Várt eredmény: FAIL.
- [ ] **3. lépés: Implementáció.** A Drive-ról letöltött válasznál ellenőrizd, hogy a `content-type` `image/*` vagy `application/octet-stream`, és hogy a `sharp().metadata()` nem dob hibát. Ha HTML jön vissza (a Drive megerősítő oldala), a hiba oka `not-image`.
- [ ] **4. lépés:** Futtasd a teszteket. Várt eredmény: PASS.
- [ ] **5. lépés: Kezdő kép.** Futtasd: `node scripts/process-upload.mjs --local assets/source/old-photo.jpg --id 2023-01-01-regi01 --date 2023-01-01`. Ellenőrizd, hogy a `data/gallery.json`-ba 1 elem került, és hogy az `images/gallery/` mappában 4 fájl van.
- [ ] **6. lépés:** Commit: `feat: gallery image processing pipeline and seed photo`.

### 6. feladat: GitHub Actions munkafolyamatok

**Fájlok:**
- Létrehozandó: `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`, `.github/workflows/gallery.yml`, `tests/workflows.test.mjs`

**Interfészek:**
- Felhasználja: `npm test`, `npm run test:e2e`, `node scripts/build.mjs`, `node scripts/process-upload.mjs --payload`.
- Előállítja: a `repository_dispatch` eseménytípusát, `gallery-upload`. A `client_payload` alakja `{ uploads: [{ id, url, mime, caption, date }] }`. Ezt küldi a 8. feladat.

- [ ] **1. lépés: Írd meg a bukó tesztet.** A `yaml` csomaggal parse-old a három fájlt, és ellenőrizd:
  - `deploy.yml`:
    - triggerek: `on.push.branches = ['main']`, `on.workflow_dispatch` és `on.workflow_call`;
    - a `paths-ignore` nem tartalmazza a `data/**` mintát;
    - `permissions` = `{ contents: read, pages: write, 'id-token': write }`;
    - `concurrency.group` = `'pages'`;
    - a lépések között szerepel az `actions/upload-pages-artifact` a `path: dist` beállítással, és az `actions/deploy-pages`.
  - `gallery.yml`:
    - `on.repository_dispatch.types` = `['gallery-upload']`;
    - `concurrency.group` = `'gallery'`, `cancel-in-progress: false`;
    - a feldolgozó job `contents: write` joggal fut, telepíti a `libheif-examples`-t, és a payloadot env változón keresztül (`PAYLOAD: ${{ toJson(github.event.client_payload) }}`) fájlba írja, közvetlen `${{ }}` behelyettesítés nélkül a `run`-ban;
    - a deploy job `uses: ./.github/workflows/deploy.yml`, `needs` a feldolgozó jobra.
  - `ci.yml`: `pull_request`-re és a nem `main` ágakra pusholáskor fut, és lefuttatja az `npm test`-et és az e2e-t.
- [ ] **2. lépés:** Futtasd: `node --test tests/workflows.test.mjs`. Várt eredmény: FAIL.
- [ ] **3. lépés: Írd meg a workflow-kat.**
  - Mindegyikben Node 22 (`actions/setup-node`, npm cache) és `npm ci`.
  - Az e2e-hez `npx playwright install --with-deps chromium` kell (a `package.json`-ban rögzített `playwright@1.63.0`).
  - A galéria-job commitja `github-actions[bot]` nevében megy, ezzel az üzenettel: `Galéria: N új kép`. Ha nincs változás, nincs commit. Push előtt `git pull --rebase`.
  - Ha a `failed` nem üres, írd ki a job summarybe. A job ettől még sikeres, mert a hibát a 8. feladat jelzi Timinek.
- [ ] **4. lépés:** Futtasd: `npm test`. Várt eredmény: PASS.
- [ ] **5. lépés:** Commit: `ci: test, pages deploy and gallery-upload workflows`.

### 7. feladat: Apps Script – tiszta logika (`Core.js`)

**Fájlok:**
- Létrehozandó: `apps-script/Core.js`, `tests/apps-script-core.test.mjs`

**Interfészek:**
- Előállítja: globális függvényeket, mert az Apps Script nem ismeri a modulokat. A fájl végén ez szerepel: `if (typeof module !== 'undefined') module.exports = {…}`, a teszt pedig `createRequire`-rel tölti be.
  - `normalizeText(s): string`: kisbetű, ékezet nélkül (`NFD` után a `\p{M}` törlése), trimmelve.
  - `isGallerySubject(subject): boolean`: a normalizált szöveg tartalmazza a „galeria” szót (a „Re:” és „Fwd:” előtagokkal is működik).
  - `extractCaption(body: string): string`: Timi saját első bekezdése; legfeljebb 120 karakter, szóhatáron „…”-tal.
  - `selectGalleryAttachments(atts: { name, contentType, size }[]): { accepted: typeof atts, rejected: { name, reason: 'not-image'|'too-large' }[] }`:
    - elfogadott típusok: jpeg, png, webp, heic, heif (kiterjesztés alapján is, ha a típus `application/octet-stream`);
    - a 15 000 bájtnál kisebb képek csendben kimaradnak, a `rejected` listába sem kerülnek;
    - a 40 MB-nál nagyobbak `too-large` okkal kerülnek a `rejected` listába.
  - `parseAmount(v): { amount: number, from: boolean } | null`
  - `parsePriceRows(rows: any[][]): { ok: true, prices: Prices } | { ok: false, errors: string[] }`:
    - a sorok oszlopai `[Csoport, Tétel, Ár, -tól]`, a fejléc nélkül;
    - a `Prices` alak az 1. feladatból;
    - a 3 méret szerinti csoportban mind a 3 méret pontosan egyszer szerepeljen;
    - lista jellegű csoportban bármennyi tétel lehet;
    - ismeretlen csoport hibának számít;
    - a teljesen üres sor kimarad.
  - `pricesToJson(p): string`: 2 szóközös behúzás, záró újsor, kulcssorrend: `sizes`, `sized`, `lists`.
  - `validateContact(p): { ok, spam?: true, errors, clean }`:
    - hosszkorlátok: név 100, elérhetőség 150, kutya 150, üzenet 3000;
    - ha a `website` mező ki van töltve: `{ ok: false, spam: true }`.
  - `buildContactEmail(clean): { subject, body, replyTo: string|null }`:
    - a tárgy: `Új üzenet a weboldalról – <név>`;
    - a `replyTo` csak akkor van kitöltve, ha az elérhetőség e-mail cím.
  - `makeUploadId(dateIso, messageId, index): string`: `YYYY-MM-DD-` előtag, utána 6 hexa karakter az `FNV-1a(messageId + '#' + index)` értékéből.
  - `galleryReply(kind: 'published'|'failed', { count, rejected, reason }): { subject, body }`: magyar szöveg, tegező hangnemben.
  - `shouldRemindToken(expiresIso, todayIso): boolean`: igaz, ha 14 nap vagy kevesebb van hátra.

- [ ] **1. lépés: Írd meg a bukó teszteket:**
  ```js
  test('gallery subjects', () => { for (const s of ['Galéria', 'galeria', 'GALÉRIA', 'Re: Galéria', 'Fwd: új képek – galéria']) assert.ok(isGallerySubject(s)); assert.ok(!isGallerySubject('Időpont')); });
  test('extractCaption strips signatures and quotes', () => {
    assert.equal(extractCaption('Bodza, máltai selyemkutya\n\niPhone-ról küldve'), 'Bodza, máltai selyemkutya');
    assert.equal(extractCaption('Morzsi\n\nSent from my iPhone'), 'Morzsi');
    assert.equal(extractCaption('Pötyi\n\n2026. dec. 5. 10:00 Timi írta:\n> régi'), 'Pötyi');
    assert.equal(extractCaption('\n\n'), '');
    assert.equal(extractCaption('Bundi\n--\nTip-Top Tapik'), 'Bundi'); });
  test('selectGalleryAttachments ignores tiny inline images and reports non-images', () => {
    const r = selectGalleryAttachments([{ name: 'a.jpg', contentType: 'image/jpeg', size: 2e6 }, { name: 'logo.png', contentType: 'image/png', size: 4000 },
      { name: 'arak.pdf', contentType: 'application/pdf', size: 1e5 }, { name: 'IMG_1.HEIC', contentType: 'application/octet-stream', size: 3e6 }]);
    assert.deepEqual(r.accepted.map(a => a.name), ['a.jpg', 'IMG_1.HEIC']); assert.deepEqual(r.rejected, [{ name: 'arak.pdf', reason: 'not-image' }]); });
  test('parseAmount accepts common Hungarian spellings', () => {
    assert.deepEqual(parseAmount('7 000 Ft'), { amount: 7000, from: false }); assert.deepEqual(parseAmount('7.000'), { amount: 7000, from: false });
    assert.deepEqual(parseAmount('10000-tól'), { amount: 10000, from: true }); assert.deepEqual(parseAmount(6000), { amount: 6000, from: false });
    assert.equal(parseAmount('hétezer'), null); assert.equal(parseAmount(''), null); });
  test('parsePriceRows: seed rows → equals data/prices.json', () => { const r = parsePriceRows(seedRows); assert.ok(r.ok); assert.equal(pricesToJson(r.prices), readFileSync('data/prices.json', 'utf8')); });
  test('parsePriceRows: errors name the row in Hungarian', () => { const rows = structuredClone(seedRows); rows[2][2] = 'hétezer'; const r = parsePriceRows(rows); assert.equal(r.ok, false); assert.match(r.errors[0], /^4\. sor: /); });
  test('parsePriceRows: missing fixed row is an error', () => { /* töröld a „Trimmelés / Nagy testű” sort → hiba, amely megnevezi */ });
  test('parsePriceRows: list groups editable', () => { /* új „Egyéb / Fogmosás / 1500” sor → ok, a lists[1].items végén */ });
  test('validateContact honeypot', () => assert.deepEqual(validateContact({ ...valid, website: 'x' }).spam, true));
  test('buildContactEmail keeps text plain and sets replyTo for emails only', () => { const m = buildContactEmail({ ...valid, message: '<script>x</script>' }); assert.ok(m.body.includes('<script>x</script>')); assert.equal(buildContactEmail({ ...valid, contact: '06301234567' }).replyTo, null); });
  test('makeUploadId deterministic', () => assert.equal(makeUploadId('2026-12-05', 'm1', 0), makeUploadId('2026-12-05', 'm1', 0)));
  test('shouldRemindToken', () => { assert.ok(shouldRemindToken('2027-01-10', '2026-12-28')); assert.ok(!shouldRemindToken('2027-03-01', '2026-12-28')); });
  ```
  A `seedRows` a spec 3.7 táblázatának 15 sora `[csoport, tétel, ár, tol]` formában, a fejléc nélkül. Az első adatsor a táblázat 2. sora, ezért a `rows[2]` a 4. sor.
- [ ] **2. lépés:** Futtasd: `node --test tests/apps-script-core.test.mjs`. Várt eredmény: FAIL.
- [ ] **3. lépés:** Írd meg a `apps-script/Core.js`-t.
- [ ] **4. lépés:** Futtasd: `npm test`. Várt eredmény: PASS.
- [ ] **5. lépés:** Commit: `feat(apps-script): pure logic for gallery mail, prices sheet and contact form`.

### 8. feladat: Apps Script – szolgáltatások, beállító függvények, teszt-harness

**Fájlok:**
- Létrehozandó: `apps-script/appsscript.json`, `apps-script/Config.js`, `apps-script/GitHub.js`, `apps-script/Gallery.js`, `apps-script/Prices.js`, `apps-script/Contact.js`, `apps-script/Main.js`, `tests/apps-script/fakes.mjs`, `tests/apps-script-services.test.mjs`

**Interfészek:**
- Felhasználja: a `Core.js` függvényeit és a 6. feladat dispatch-formátumát.
- Előállítja (Apps Script globálisok):
  - `GitHub.js`: `ghRequest(method, path, body?)`, `ghGetFile(path): { text, sha } | null`, `ghPutFile(path, text, sha, message)`, `ghDispatchGallery(uploads)`. A token, a repó és a többi beállítás a `Config.js`-ből jön.
  - `Gallery.js`: `processGalleryEmails()`, `checkPendingUploads()`, `cleanupTempFiles()`
  - `Prices.js`: `syncPrices()`, `setupSheet()`
  - `Contact.js`: `doPost(e)`
  - `Main.js`: `runScheduled()`, `installTriggers()`, `notifyError(key, error)`
- Script Properties kulcsok (`Config.js`):
  - kötelezők: `GITHUB_TOKEN`, `GITHUB_REPO` (`gerben1102/tiptoptapik`), `GITHUB_TOKEN_EXPIRES` (`YYYY-MM-DD`), `DEV_EMAIL`, `SHEET_ID`, `TEMP_FOLDER_ID`;
  - a szkript kezeli őket: `PENDING_UPLOADS` (JSON), `PROCESSED_MESSAGE_IDS` (JSON, az utolsó 300), `LAST_PRICES_HASH`, `NOTIFIED_<kulcs>`;
  - alapból kikapcsolt szigorítások (spec 4.1): `GALLERY_ALLOWED_SENDERS` (vesszővel elválasztva) és `GALLERY_SECRET_WORD`.

**Viselkedés:**
- **`processGalleryEmails`:**
  - `LockService` zárral fut.
  - Gmail-keresés: `to:tiptoptapik@gmail.com has:attachment newer_than:3d`, utána szűrés az `isGallerySubject` szerint és a még fel nem dolgozott üzenetekre.
  - Elfogadott képenként: Drive-fájl a `TEMP_FOLDER_ID` mappában, `ANYONE_WITH_LINK`/`VIEW` megosztással; `url = https://drive.google.com/uc?export=download&id=<id>`; `id = makeUploadId(...)`; a felirat `extractCaption(getPlainBody())`.
  - Egy dispatch üzenetenként.
  - A `PENDING_UPLOADS` elem alakja: `{ messageId, to: <feladó>, ids, rejected, driveIds, at }`.
  - A szálra a `Weboldal/Feltöltve` címke kerül. Ha egyetlen kép sincs benne: `galleryReply('failed', { reason: 'nincs kép' })` és a `Weboldal/Hiba` címke.
- **`checkPendingUploads`:**
  - A `ghGetFile('data/gallery.json')` alapján: ha minden `id` megvan, a feladó `published` választ kap, és a Drive-fájlok a kukába kerülnek.
  - Ha 2 óra után még nincs meg, `failed` választ kap, és a fejlesztő is értesül.
- **`syncPrices`:**
  - A „Árak” lap `A2:D` tartományát olvassa → `parsePriceRows`.
  - Hiba esetén `notifyError('prices:'+hash(errors))` megy, Timinek és a fejlesztőnek is, magyarul, felsorolva a hibákat.
  - Siker esetén, ha a hash eltér, és a repóban lévő tartalom is eltér, `ghPutFile('data/prices.json', …, 'Árak frissítése a táblázatból')` következik.
- **`doPost`:**
  - A törzset JSON-ként parse-olja → `validateContact`.
  - Spam esetén `{ok:true}`-t ad vissza, és nem küld levelet.
  - A `CacheService` alapján legfeljebb 5 beküldés mehet át 10 percenként, efölött `{ok:false,error:'rate'}` a válasz.
  - Rendben lévő beküldésnél `MailApp.sendEmail({ to: 'tiptoptapik@gmail.com', subject, body, replyTo? })` és `ContentService` JSON válasz.
- **`notifyError`:** naponta egyszer küld kulcsonként (a `NOTIFIED_<kulcs>` értéke a dátum).
- **`runScheduled`:**
  - Sorban hívja: `processGalleryEmails`, `checkPendingUploads`, `syncPrices`, `cleanupTempFiles` (1 napnál régebbi fájlok), majd a tokenlejárat ellenőrzését, ami `shouldRemindToken` esetén hetente egyszer emlékeztetőt küld a fejlesztőnek.
  - Mindegyik lépés saját try/catch-ben fut.
- **`setupSheet`:**
  - Létrehozza a „Tip-Top Tapik – Árak” táblázatot „Útmutató” és „Árak” lappal.
  - Az „Árak” lapot a repó `data/prices.json` tartalmából tölti fel.
  - A „-tól” oszlop jelölőnégyzetes.
  - A méret szerinti 9 sor A–B oszlopa védett, figyelmeztető módban.
  - Elmenti a `SHEET_ID` és a `TEMP_FOLDER_ID` értékét.
- **`installTriggers`:** 15 percenkénti `runScheduled` időzítő, a korábbiak törlésével.
- **`appsscript.json`:**
  - `timeZone: Europe/Budapest`, `runtimeVersion: V8`;
  - `webapp: { executeAs: USER_DEPLOYING, access: ANYONE_ANONYMOUS }`;
  - `oauthScopes`: `gmail.modify`, `script.send_mail`, `drive`, `spreadsheets`, `script.external_request`, `script.scriptapp`.

- [ ] **1. lépés: Fake-ek** (`tests/apps-script/fakes.mjs`). A `vm.createContext` egy kontextusba tölti az összes `apps-script/*.js` fájlt, és csak a használt API-k fake változatát adja.
  - Fake-elt szolgáltatások: `GmailApp` (`search`, `getUserLabelByName`, `createLabel`, `sendEmail`), `DriveApp`, `UrlFetchApp`, `PropertiesService`, `MailApp`, `SpreadsheetApp`, `CacheService`, `LockService`, `ContentService`, `Utilities` (`base64Encode`, `base64Decode`, `newBlob`, `formatDate`) és `Session`.
  - Minden hívást rögzítenek.
- [ ] **2. lépés: Írd meg a bukó teszteket:**
  - `processGalleryEmails dispatches once per message and labels thread`: 1 „Galéria” levél 2 fotóval és egy 4 KB-os aláírásképpel → 1 `repository_dispatch` POST, `event_type: 'gallery-upload'`, 2 upload.
  - `running twice does not dispatch twice`: ugyanaz, kétszeri hívással → továbbra is 1 dispatch.
  - `non-gallery subject ignored`: „Időpont” tárgy → 0 dispatch, 0 válasz.
  - `no image → failed reply`: csak PDF → a feladó `failed` választ kap, 0 dispatch.
  - `checkPendingUploads sends published reply when ids appear`: a fake GitHub `gallery.json` tartalmazza az id-ket → 1 válasz „Kint van” tárggyal, a Drive-fájlok a kukában.
  - `syncPrices commits only on change`: a seed sorok és a repó tartalma azonos → 0 PUT; egy ár átírása → 1 PUT a `data/prices.json`-ra.
  - `syncPrices bad cell → notifies Timi and dev once per day, no PUT`
  - `doPost spam → ok, no mail`; `doPost valid → MailApp.sendEmail to tiptoptapik@gmail.com, body contains raw '<script>'`; `doPost 6th within 10 min → rate`.
  - `notifyError dedupes per day`
- [ ] **3. lépés:** Futtasd: `node --test tests/apps-script-services.test.mjs`. Várt eredmény: FAIL.
- [ ] **4. lépés:** Írd meg az `apps-script/*.js` fájlokat és az `appsscript.json`-t.
- [ ] **5. lépés:** Futtasd: `npm test`. Várt eredmény: PASS.
- [ ] **6. lépés:** Commit: `feat(apps-script): gallery mail, price sync, contact endpoint, setup helpers`.

### 9. feladat: Dokumentáció

**Fájlok:**
- Létrehozandó: `README.md`, `docs/beallitas.md`, `docs/timinek.md`, `tests/docs.test.mjs`

- [ ] **1. lépés: Írd meg a bukó tesztet.**
  - A `docs/beallitas.md` minden olyan függvényt és property-t megemlít, amit a felhasználónak kézzel kell futtatnia vagy beállítania: `setupSheet`, `installTriggers`, `GITHUB_TOKEN`, `GITHUB_TOKEN_EXPIRES`, `DEV_EMAIL`, `GITHUB_REPO`. A teszt azt is ellenőrzi, hogy ezek az `apps-script/` forrásában tényleg léteznek.
  - A `README.md` tartalmaz egy „Kép törlése” szakaszt.
- [ ] **2. lépés:** Futtasd. Várt eredmény: FAIL.
- [ ] **3. lépés: Írd meg a dokumentumokat** magyarul, lépésenként.
  - **`beallitas.md`:**
    1. GitHub Pages: Settings → Pages → Source: „GitHub Actions”.
    2. Finomhangolt token: csak a `gerben1102/tiptoptapik` repóra, „Contents: Read and write” joggal, 1 év lejárattal. A lejárat dátumát írd be a `GITHUB_TOKEN_EXPIRES`-be.
    3. Belépés Timi fiókjába a beleegyezésével. Új Apps Script projekt (script.google.com), a fájlok bemásolása vagy `clasp push`.
    4. A Script Properties kitöltése.
    5. `setupSheet` futtatása, majd a Google engedélykérésének jóváhagyása, és annak közérthető elmagyarázása Timinek.
    6. `installTriggers` futtatása.
    7. Deploy → New deployment → Web app. A kapott URL kerül a `site.config.json` `formEndpoint` mezőjébe, majd commit.
    8. Próba: egy „Galéria” levél és egy árváltozás.
    9. Indulás (spec 6.3 és 6.4): `indexable: true`, saját `baseUrl`, `CNAME`, DNS. Utána frissíteni kell a Facebook- és az Instagram-profil hivatkozását, a Carrd-oldalra pedig ki kell tenni egy hivatkozást az új oldalra.
    10. Évenkénti tokencsere.
  - **`timinek.md`:** egy oldal, telefonos szemmel. Hogyan küldj képet: cím, tárgy, a szöveg lesz a felirat, válaszlevelet kapsz. Hogyan írd át az árat: Google Táblázatok app, „Árak” lap, és mi történik hibás beírásnál.
  - **`README.md`:** rövid áttekintés, parancsok (`npm test`, `npm run build`, `npm run test:e2e`), „Kép törlése” (az elem törlése a `data/gallery.json`-ból és a 4 fájl törlése az `images/gallery/`-ból, majd commit), hivatkozás a spec-re és a planre.
- [ ] **4. lépés:** Futtasd: `npm test`. Várt eredmény: PASS.
- [ ] **5. lépés:** Commit: `docs: setup guide, Timi's one-page guide, README`.

### 10. feladat: Végső ellenőrzés és átadás

- [ ] **1. lépés:** Futtasd: `npm ci && npm test && npm run build && npm run test:e2e`. Várt eredmény: minden PASS. Helyben a Playwright a gépen előtelepített Chromiumot használja, a `playwright install` parancsot itt ne futtasd.
- [ ] **2. lépés: Lighthouse.**
  - Indítsd a `node -e "import('./scripts/serve.mjs').then(m=>m.serve('dist',8080))"` szervert, majd futtasd: `npx --yes lighthouse@12 http://localhost:8080/ --form-factor=mobile --chrome-path=/opt/pw-browsers/chromium --chrome-flags="--headless --no-sandbox" --output=json --output-path=test-results/lh.json --quiet`.
  - Várt eredmény: a performance, accessibility, best-practices és seo pontszáma egyenként legalább 0,9. A SEO-t `indexable:true` beállítással ideiglenesen buildelt változaton mérd, mert a `noindex` rontja a pontszámot.
- [ ] **3. lépés: Vizuális összevetés.** Készíts képernyőképet 375, 720 és 1280 px-en, `deviceScaleFactor: 2` beállítással, és vesd össze a `docs/design/mockup-1-irany-v3.html`-lel. Javíts egy kört, és küldd el a képeket a felhasználónak.
- [ ] **4. lépés:** Push: `git push -u origin claude/website-v1`. Kérdezd meg a felhasználót, hogy összefésüljük-e a `main`-be, mert ez indítja az első deployt. Emlékeztesd a `beallitas.md` 1. lépésére (a Pages forrása: GitHub Actions).
