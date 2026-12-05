# Tip-Top Tapik Kutyakozmetika – új weboldal: tervdokumentum

Dátum: 2026-12-05
Állapot: jóváhagyva (2026-12-05)

## 1. Miért készül

A Tip-Top Tapik Kutyakozmetika (Ottinger Tímea, „Timi”) mostani oldala egy ingyenes Carrd-oldal: https://tiptoptapik.carrd.co. Ezzel több baj is van:

- elavult a kinézete és nem modern,
- nincs saját domainen,
- nehezen szerkeszthető: az árlista például egyetlen képben van, így nem kereshető és nem olvasható jól,
- nincs galéria a korábbi munkákról, és nincs rajta a cím sem.

Az új oldal modern, letisztult, mobilra optimalizált egyoldalas weboldal lesz. A legfontosabb elvárás, hogy **Timi a telefonjáról, programozás nélkül tudja frissíteni a munkafotókat és az árakat**. Timi nem technikai felhasználó. A weboldalhoz, a kódhoz és a GitHubhoz soha nem kell hozzányúlnia.

Az oldalt a fejlesztő (a GitHub-fiók tulajdonosa, `gerben1102`) készíti és tartja karban. A repó: https://github.com/gerben1102/tiptoptapik (nyilvános).

## 2. Célok, nem célok, kerülendők

### Célok
1. Egy gazdi telefonon pár másodperc alatt megtudja, mit kínál Timi, mennyibe kerül, és hogyan kérhet időpontot.
2. A meglévő tartalom mind átkerül: bemutatkozás, árlista, elérhetőségek, közösségi oldalak.
3. A galéria a **Timi által e-mailben küldött** fotókból magától frissül.
4. Az árak egy **Google-táblázatból** frissülnek, amit Timi a telefonján szerkeszt.
5. Kapcsolati űrlap, ami e-mailt küld Timinek.
6. Cím térképpel, és egy gomb, ami a Google Térképet vagy az Apple Térképet nyitja meg a beírt címmel.
7. Gyors, akadálymentes oldal, alap SEO-val. A cél a Lighthouse ≥ 90 pont mobilon, mind a négy kategóriában.
8. Ingyenes üzemeltetés: GitHub Pages. Saját domain később kerül rá.

### Nem célok
- Online időpontfoglaló rendszer vagy naptár. Időpontot telefonon vagy üzenetben lehet kérni.
- Admin felület vagy CMS-belépés Timinek.
- Facebook- vagy Instagram-integráció. A Facebookról automatikusan letöltött képek ötletét elvetettük.
- Mesterséges intelligenciás képválogatás.
- Webshop, blog, többnyelvűség. Az oldal csak magyar nyelvű.

### Kerülendők (ezek kudarcnak számítanak, még ha az oldal működik is)
- Ha Timinek bármikor a kódhoz, a GitHubhoz vagy egy admin felülethez kell nyúlnia.
- Sablonos, „bármelyik kutyakozmetika lehetne” kinézet.
- Ha telefonon bármi szétesik, oldalra görgethető lesz, vagy apró a szöveg.
- Kitalált vélemények, díjak, végzettségek vagy statisztikák.
- Titkos kulcs vagy token a nyilvános repóban.
- Lassú betöltés a nagy, optimalizálatlan fotók miatt.

## 3. Ami eldőlt – vizuális irány (a megrendelő döntése)

A jóváhagyott látványterv: `docs/design/mockup-1-irany-v3.html`. Ez önálló fájl, böngészőben megnyitható, és mutatja az asztali és a telefonos nézetet is. A végleges oldal ennek a szerkezetét és hangulatát követi. Az alábbiak a terv kötelező elemei.

### 3.1 Színek (a megrendelő választotta)
| Név | Kód | Szerep |
|---|---|---|
| Oxblood | `#411827` | alapszín (háttér) |
| Ballet Pink | `#EAC4D4` | szöveg, a „Rólam” sáv háttere |
| Liquid Silver | `#CDD1DC` | kiemelt csempe, elsődleges gombok |

A látványtervben ezek mellett van még egy segédszín: a csempék világosabb bordója, `#521f33`. Az oldal sötét témájú, a fenti palettát használja, akkor is, ha a látogató rendszere világos témára van állítva. Ezt nem kell követni.

### 3.2 Betűk
- Címsorok: **Instrument Serif**, normál és dőlt.
- Szövegtörzs és felület: **Inter**.

*A fejlesztő javaslata:* a betűtípusokat a saját szerverünkről szolgáljuk ki (woff2-ként a repóban), ne a Google Fonts szerveréről. Így nincs harmadik félhez menő kérés, és nem kell sütibanner.

### 3.3 Nyitókép (hero) – a megrendelő kifejezett kérései
- **H1: „TIP-TOP TAPIK”**, nagybetűvel, Instrument Serif. Két sorban: „TIP-TOP”, alatta közvetlenül, kicsit beljebb húzva és dőlten „TAPIK”. A két szó legyen közel egymáshoz, ahogy a látványterv v3-ban.
- Alatta kisebb alcím: **„Kutyakozmetika Ottinger Tímeától”**. A megrendelő ezt „kicsi H3”-nak hívta. A lényeg, hogy kis méretű alcím legyen. Hogy HTML-ben milyen elem lesz, azt a fejlesztő dönti el a helyes címsor-hierarchia szerint.
- **A logó kutyája, felirat nélkül, kör nélkül.** Kivágott, átlátszó hátterű kép a bordó háttéren, a mellkasa alul belesimul a háttérbe. Ezüst szalagok, korong és keret nincs.
  - A látványtervben lévő kivágás ideiglenes: a feliratos logóképből készült, és a széle néhol egyenetlen. Ha Timitől megérkezik az eredeti rajz felirat nélkül, abból kell elkészíteni a végleges kivágást.
- Bal alsó sarokban rövid szöveg: „Fürdetés, nyírás és trimmelés kis és nagy kutyáknak. Cicákat is vállalok.” Alatta kerek nyíl-gomb az időpontkéréshez. Telefonon helyette két teljes szélességű gomb van: „Időpontot kérek” és „Hívás: 06 20 403 1851”.

### 3.4 Szerkezet (egyoldalas oldal, a látványterv szerint)
1. **Menüsor:** kis kutyaikon és a „TIP-TOP TAPIK” név. Hivatkozások: Árak, Galéria, Rólam, Kapcsolat. Jobbra egy „Időpontot kérek” gomb. Telefonon hamburger menü; a nyitott menüt a fejlesztő tervezi meg.
2. **Nyitókép:** lásd a 3.3 pontot.
3. **Árak:** nagy „Árak” cím és egy méretválasztó (Kis / Közepes / Nagy testű).
   - A választó alatt példa fajták: „Például shih-tzu, yorkshire terrier, bolognese”, „Például puli, basset hound, cocker spániel”, „Például boxer, németjuhász, golden retriever”.
   - Három nagy csempe: Rövid szőrű, Hosszú szőrű (kiemelt, ezüst), Trimmelés. Mindegyiken a kiválasztott mérethez tartozó ár, nagy számokkal.
   - Alattuk: Cica csempe, Egyéb csempe, és egy keretes csempe a felár-megjegyzéssel.
   - JavaScript nélkül is minden ár olvasható legyen.
4. **Korábbi munkáim:** vízszintesen lapozható kártyasor. Asztali gépen nyíl-gombokkal, telefonon húzással lapozható. A legújabb kép áll elöl.
5. **Rólam:** ballet pink sáv. Balra nagy, dőlt idézet: „Nálunk minden kutya királyi bánásmódban részesül.” Jobbra a logó, két rövid bekezdés és az aláírás: „Ottinger Tímea, kutyakozmetikus”.
6. **Kapcsolat – „Írj nekem”:**
   - Rövid bevezető, nagy betűkkel a telefonszám (`tel:`) és az e-mail cím (`mailto:`), Facebook- és Instagram-hivatkozás.
   - Az „Időpont egyeztetés alapján” felirat; fix nyitvatartás nincs.
   - A cím térképpel, és a térképgomb (3.5).
   - A kapcsolati űrlap (5.3).
7. **Lábléc:** óriási, dőlt „Tip-Top Tapik” felirat, alatta © sor, Facebook, Instagram, és hivatkozás az adatkezelési tájékoztatóra (6.2).

### 3.5 Cím és térkép (a megrendelő kérése)
- Cím: **1156 Budapest, Páskomliget utca 19.** Forrás: Timi Instagram-profilja és az ebadta.com listája. A megrendelő jóváhagyta, hogy kiírjuk.
- Térkép az oldalon, a cím helyével.
  - *A fejlesztő javaslata:* OpenStreetMap-beágyazás (nem tesz le sütit), vagy egy statikus kép, amit kattintásra cserélünk Google-térképre.
  - A lényeg, hogy az oldal betöltésekor ne töltődjön be követő harmadik fél.
- **Térképgomb:** „Útvonaltervezés” felirattal, a cím előre kitöltve.
  - Apple eszközön (iPhone, iPad és Mac is) az Apple Térképet nyitja meg: `https://maps.apple.com/?q=…&address=…`.
  - Minden más eszközön (Android, Windows, Linux) a Google Térképet: `https://www.google.com/maps/search/?api=1&query=…`.
  - *A fejlesztő döntése:* a Mac is az Apple Térképet kapja. Így nem kell megkülönböztetni az iPadet a Mactől, mert az iPad Macnek mutatja magát.
  - Mellette kis szöveges hivatkozás a másik térképre is, arra az esetre, ha rosszul ismerjük fel az eszközt.

### 3.6 Szövegek
- Hangnem: tegező, barátságos, rövid. *Ez a fejlesztő döntése,* a régi oldal kapcsolati részéhez igazodik.
- Forrás a régi oldal szövege, tömörítve. A látványtervben lévő szövegek elfogadottak.
- Felár-megjegyzés: „Ha a kutyus állapota vagy viselkedése miatt a kozmetika jóval tovább tart a szokásosnál, a többletidőt felszámolom.”
- Elérhetőségek:
  - Telefon: 06 20 403 1851
  - E-mail: tiptoptapik@gmail.com
  - Facebook: https://www.facebook.com/profile.php?id=100095378900267
  - Instagram: https://www.instagram.com/tiptoptapik.kutyakozmetika/

### 3.7 Árak kezdeti adatai (a régi árlista-képről)
| Csoport | Tétel | Ár |
|---|---|---|
| Rövid szőrű | Kis testű | 6 000 Ft |
| Rövid szőrű | Közepes testű | 7 000 Ft |
| Rövid szőrű | Nagy testű | 8 000 Ft |
| Hosszú szőrű | Kis testű | 7 000 Ft |
| Hosszú szőrű | Közepes testű | 8 000 Ft |
| Hosszú szőrű | Nagy testű | 10 000 Ft-tól |
| Trimmelés | Kis testű | 9 000 Ft-tól |
| Trimmelés | Közepes testű | 12 000 Ft |
| Trimmelés | Nagy testű | 15 000 Ft |
| Cica | Fürdés nélkül | 6 000 Ft |
| Cica | Fürdéssel | 8 000 Ft |
| Egyéb | Karomvágás | 1 000 Ft |
| Egyéb | Bűzmirigy kinyomása | 1 500 Ft |
| Egyéb | Fülszőrszedés, tisztítás | 1 500 Ft |
| Egyéb | Egészségügyi nyírás | 2 000 Ft |

## 4. Frissítés Timi szemszögéből (a megrendelő döntése)

### 4.1 Új munkafotó → e-mail
1. Timi a telefonjáról e-mailt küld a **tiptoptapik@gmail.com** címre, **„Galéria” tárggyal**, egy vagy több csatolt fotóval. *A megrendelő döntése:* a levél **bármilyen címről** érkezhet, a feladót nem ellenőrizzük.
2. Ha a levélbe szöveget is ír (például „Bodza, máltai selyemkutya”), az lesz a kép felirata. Üres levélnél nincs felirat.
3. Kb. 15 percen belül a kép(ek) megjelennek az oldal galériájában.
4. *A fejlesztő döntése:* a feladó visszaigazoló e-mailt kap. Siker esetén: „Kint van az oldalon”. Hiba esetén egy egyszerű magyarázat, például: „ez a fájl nem kép, küldd újra JPG-ként”.

Szabályok:
- Csak a „Galéria” tárgyú levelek számítanak. Ez kis- és nagybetűtől, illetve ékezettől függetlenül értendő: „galeria”, „GALÉRIA” is jó.
- Bármilyen feladót elfogadunk (a megrendelő döntése).
  - Ennek kockázata: aki ismeri a címet és a tárgyat, képet tehet ki az oldalra.
  - Ha ez gondot okoz, könnyen szigorítható: feladólistával, vagy egy titkos szóval a tárgyban. Ezt beállításként kell előkészíteni, alapból kikapcsolva.
  - A fejlesztő a GitHubon bármikor törölhet képet (4.3).
- Minden levél csak egyszer kerül feldolgozásra.

**Fogadó cím:** `tiptoptapik@gmail.com`, Timi saját postafiókja (a megrendelő döntése). Az ide érkező, „Galéria” tárgyú levelek számítanak, akkor is, ha Timi saját magának küldi őket.

### 4.2 Árváltozás → Google-táblázat
- Egy Google-táblázat Timi Google-fiókjában (tiptoptapik@gmail.com), a 3.7 adataival feltöltve.
- Oszlopok: Csoport, Tétel, Ár (szám), „-tól” (jelölőnégyzet).
- A változás kb. 15 percen belül megjelenik az oldalon.

*A fejlesztő döntése: mit módosíthat Timi.*
- A három méret szerinti csoportban (Rövid szőrű, Hosszú szőrű, Trimmelés) a szerkezet rögzített: 3 csoport, mindegyikben Kis / Közepes / Nagy testű. Itt Timi csak az árat és a „-tól” jelölést írhatja át. A kiemelt (ezüst) csempe mindig a Hosszú szőrű.
- A lista jellegű csoportokban (Cica, Egyéb) Timi szabadon felvehet, átnevezhet és törölhet sorokat. A sorrend a táblázatbeli sorrend.
- Ha mindhárom lista jellegű csoportot vagy újabb méretet is szeretne, az már fejlesztői módosítás. Ez nem része ennek a tervnek.

*A fejlesztő döntése: hibás táblázat.*
- Ha bármelyik sor hibás (például szöveg a szám helyén, hiányzó vagy átnevezett rögzített sor), az egész árfrissítés vár, és az oldal a legutóbbi jó árakat mutatja.
- **Timi és a fejlesztő is** magyar nyelvű e-mailt kap, ami megmondja, melyik sorral van baj. Így Timi tudja, hogy a módosítása még nincs kint.
- A táblázat első lapján rövid útmutató legyen Timinek. A rögzített oszlopok és sorok legyenek védve a véletlen átírástól.

### 4.3 Kép törlése
Timinek ezzel nem kell foglalkoznia. A fejlesztő törli a képet a GitHubon. A README-ben pár lépésben le kell írni, hogyan.

### 4.4 Kapcsolati űrlap
- Mezők: Neved, E-mail vagy telefonszám, Kutyus fajtája és mérete, Üzenet. Az első kettő és az üzenet kötelező.
- Elküldéskor e-mail megy a tiptoptapik@gmail.com címre. Ha a látogató e-mail címet adott meg, a válaszcím az övé.
- A látogató visszajelzést kap az oldalon: „Köszi! Hamarosan jelentkezem az időponttal kapcsolatban.” Ez a régi oldal köszönőszövegét követi. Hiba esetén azt kapja: „Most nem sikerült elküldeni, hívj a 06 20 403 1851-es számon.”
- Spam elleni védelem: rejtett csapdamező, és alapszintű korlátozás a gyors, ismételt beküldésekre. Captcha nincs.
- Az űrlap mellett egysoros tájékoztató és hivatkozás az adatkezelési tájékoztatóra.

## 5. Technikai felépítés (a fejlesztő döntései, indoklással)

### 5.1 Oldal
- Statikus oldal: HTML, CSS és sima JavaScript, keretrendszer nélkül. Egyszerű, gyors, és könnyű karbantartani.
- **Előállítás deployoláskor:** egy kis Node-szkript a `data/*.json` adatokból és egy HTML-sablonból készíti el a kész `index.html`-t. Így az árak és a galéria benne vannak a HTML-ben, ami jó a SEO-nak és a sebességnek, és nincs ugrálás betöltéskor.
- A JavaScript csak a méretválasztót, a galérialapozást, a menüt, a térképgombot és az űrlapküldést kezeli.
- Képek: reszponzív `srcset`, WebP plusz JPEG tartalék, késleltetett betöltés. A hero kutya átlátszó WebP és PNG tartalék.
- SEO: magyar `lang`, title és meta description, Open Graph kép, `LocalBusiness` JSON-LD (név, cím, telefon, közösségi oldalak), kanonikus URL, favicon a kutyából.
- Akadálymentesség:
  - a gombok legalább 44 px-esek,
  - látható fókusz,
  - a méretválasztó `aria-pressed` attribútummal működik,
  - a képeknek van alt szövege (a felirat, vagy „Timi munkája”),
  - a mozgás kikapcsol, ha a látogató csökkentett mozgást kért (`prefers-reduced-motion`).

### 5.2 Hosting és deploy
- **GitHub Pages**, GitHub Actions-ből deployolva. A repó nyilvános, így ez ingyenes.
- Kezdeti cím: `https://gerben1102.github.io/tiptoptapik/`. Az elérési utak legyenek relatívak, vagy alap-URL-ből konfigurálhatók, hogy a saját domainre váltás csak egy `CNAME` fájl és egy DNS-beállítás legyen.
- A deploy elindul minden `main`-re pusholáskor, és amikor a galéria- vagy az ár-frissítés commitol.

### 5.3 Automatizálás: egy Google Apps Script projekt Timi Google-fiókjában
**A megrendelő döntése:** a szkript **Timi saját Google-fiókjában** fut (tiptoptapik@gmail.com). Külön fiók nem készül. Ingyenes, és nem kell hozzá szerver. A forráskód a repóban van (`apps-script/`), és onnan kerül át a Google-fiókba: kézzel bemásolva vagy `clasp`-pal.

Ami ebből következik:
- **Timi beleegyezése kell,** mert a szkript olvassa a postafiókját: csak a „Galéria” tárgyú leveleket dolgozza fel, de a Google engedélykérése teljes Gmail-hozzáférésről szól. Ezt a beállítási útmutatóban érthetően le kell írni.
- **A beállítást a fejlesztő végzi, Timivel egyeztetve.** Egyszer be kell lépni Timi fiókjába, kétlépcsős azonosítással együtt. Itt kell létrehozni a táblázatot, a szkriptet, az időzítőket és az űrlap-végpontot, és jóváhagyni a Google engedélykérését.
- A szkript csak a feltétlenül szükséges szolgáltatásokat használja: Gmail, Drive (ideiglenes fájlok), Táblázatok, külső kérések, levélküldés.
- **Évenkénti tokencsere:** a finomhangolt GitHub-token legfeljebb egy évig érvényes. *A fejlesztő döntése:* a szkript a lejárat előtt 14 nappal emlékeztetőt küld a fejlesztőnek. A csere egy lépés a Script Properties-ben, Timi fiókjában. A token lejárati dátuma is a Script Properties-ben van tárolva.

**Időzített futás, kb. 15 percenként:**
1. **Galéria.**
   - Megkeresi a tiptoptapik@gmail.com-ra érkezett új, „Galéria” tárgyú leveleket, és kiveszi belőlük a képmellékleteket és a szöveget. A saját magának küldött levelek is számítanak.
   - Az eredeti fájlok nem kerülnek a repóba, csak a webre optimalizált változatok. Így a repó nem hízik.
   - *A fejlesztő javaslata:* az eredetit a szkript ideiglenesen Google Drive-ra teszi, és `repository_dispatch`-csel elindít egy GitHub Actiont. Az Action letölti, `sharp`-pal átméretezi (például 480, 960 és 1600 px, WebP + JPEG), hozzáírja a `data/gallery.json`-hoz (fájlnév, felirat, dátum), commitol, végül a szkript törli a Drive-fájlt. Ha a fejlesztő talál egyszerűbb, megbízható utat, ami teljesíti a fenti feltételt, választhatja azt.
   - Figyelni kell a HEIC formátumra (iPhone). Ha nem alakítható át, Timi érthető hibaüzenetet kap.
   - A feldolgozott levél címkét kap, például „Weboldal/Feltöltve”, és nem kerül újra feldolgozásra. Timi visszaigazolást kap (4.1).
2. **Árak.**
   - Kiolvassa a táblázatot és ellenőrzi.
   - Ha változott és érvényes, frissíti a `data/prices.json`-t a GitHub API-n keresztül, és ettől elindul a deploy.

**Webes végpont (`doPost`) a kapcsolati űrlaphoz:**
- Ellenőrzi az adatokat, levelet küld a tiptoptapik@gmail.com címre, és JSON választ ad vissza.
- Napi korlátja kb. 100 levél, ami bőven elég.
- *Tartalék, ha az Apps Script-végpont nem működik megbízhatóan:* Web3Forms vagy Formspree. Végső tartalékként `mailto:`.

**Titkok:**
- A GitHub-token (finomhangolt token, csak erre a repóra, „Contents: write” joggal) a szkript **Script Properties** beállításai között van, soha nem a repóban.
- A fejlesztő értesítési címe is ott van. A nyilvános repóba ne kerüljön a fejlesztő e-mail címe.

**Hibakezelés:** ha egy lépés hibát dob (lejárt token, GitHub-hiba, rossz táblázat), a fejlesztő e-mailt kap, de naponta legfeljebb egyet ugyanarról a hibáról. A már kint lévő oldal mindig működik tovább.

### 5.4 Repó felépítése (javaslat, a fejlesztő módosíthatja)
```
src/            HTML-sablon, CSS, JS
data/           prices.json, gallery.json
images/gallery/ optimalizált galériaképek
assets/         logó, kivágott kutya, favicon, betűk, OG-kép
scripts/        build és képfeldolgozó Node-szkriptek
apps-script/    a Google Apps Script forrása
.github/workflows/  deploy és galéria-feldolgozás
docs/           ez a terv, a látványterv, beállítási útmutató (magyarul)
```

### 5.5 Kezdő tartalom
- Galéria: induláskor a régi oldal egyetlen fotója (a vizes kutya) van benne. Ha a galéria üres, a szakasz ne jelenjen meg.
- Logó és a kivágott kutya: a régi oldalról (`image01.jpg`). A végleges kivágás akkor készül, ha megjön az eredeti rajz (3.3).

## 6. Átadás és indulás

### 6.1 Beállítási útmutató
A repóba kerül egy magyar nyelvű, lépésről lépésre útmutató (`docs/beallitas.md`) a fejlesztőnek:
- GitHub Pages bekapcsolása,
- token létrehozása,
- Apps Script beállítása Timi fiókjában,
- a táblázat létrehozása,
- a saját domain bekötése.

Mellé egy egyoldalas útmutató Timinek, ami csak arról szól, hogyan küldjön képet és hogyan írja át az árakat.

### 6.2 Jogi minimum (magyar és uniós szabályok)
- **Adatkezelési tájékoztató** kell, mert az űrlap személyes adatot gyűjt. Egyszerű, külön aloldal vagy felugró ablak. A fejlesztő sablonszöveget ír, amit Timinek kell jóváhagynia.
- **Szolgáltatói adatok (impresszum):** név, cím, elérhetőség, és ha van, nyilvántartási szám és adószám. Ezekhez Timi adatai kellenek. Amíg nincsenek meg, a hiányzó adatok jól látható, kitöltendő mezőként szerepelnek, nem kitalált értékkel.
- Nincs sütibanner, mert nincs követő süti, nincs analitika, és nincsenek harmadik féltől betöltött betűk vagy térképek (3.2, 3.5).

### 6.3 Előnézet, majd indulás
*A fejlesztő döntése.*
- Az oldal először előnézetként megy ki a `gerben1102.github.io/tiptoptapik/` címre. Kap egy `noindex` jelölést, hogy a keresők ne vegyék fel, és még nem linkeljük a Facebookról és az Instagramról.
- Az **indulás** külön, rövid lépés, a megrendelő jelzésére. Ideálisan akkor, amikor megvan a saját domain és az impresszumadatok:
  - kikerül a `noindex`,
  - a kanonikus és az Open Graph URL a végleges címre áll,
  - beállítjuk a `CNAME`-et,
  - és frissítjük a hivatkozásokat (6.4).

### 6.4 Indulás után
- A Facebook- és az Instagram-profilban a weboldal-hivatkozást át kell írni az új címre.
- A Carrd-oldalon, amíg megvan, legyen hivatkozás az új oldalra.

## 7. Elfogadási feltételek
- A látványterv v3 szerkezete és hangulata megvalósul. Asztali gépen (1280 px), 720 px széles ablakban és telefonon (375 px) is jól néz ki, és sehol nincs vízszintes görgetés.
- A méretválasztó mindhárom méretre a helyes árakat mutatja, és JavaScript nélkül is minden ár olvasható.
- Egy teszt-e-mail „Galéria” tárggyal és két fotóval kb. 15 percen belül megjelenik a galériában, a levél szövegével feliratként, és a feladó visszaigazolást kap. Egy „Galéria” tárgy nélküli, képes levél nem jelenik meg.
- A táblázatban átírt ár kb. 15 percen belül megjelenik. Egy hibás cella nem rontja el az oldalt.
- A kapcsolati űrlap levelet küld a tiptoptapik@gmail.com címre. A csapdamezős (bot-) beküldés nem megy át.
- A térképgomb iPhone-on, iPaden és Macen az Apple Térképet, Androidon és Windowson a Google Térképet nyitja meg a címmel.
- Lighthouse mobilon: minden kategória ≥ 90.
- A repóban nincs titok.

## 8. A fejlesztőre bízott döntések
- A hamburger menü kinézete, az animációk (finoman, egy-egy helyen) és a hover- és fókuszállapotok.
- A Node-build és a képfeldolgozás részletei, a JSON-formátumok.
- A térkép pontos megoldása, a 3.5 feltételeivel.
- A galéria megjelenítési korlátja, például az utolsó 30 kép, illetve a „továbbiak” megoldás.
- Tesztelés: például Playwright-képernyőképek a három szélességen, linkellenőrzés, az Apps Script logikájának egységtesztje, ahol lehet.

## 9. Nyitott kérdések, amelyekre még válasz kell
- **Saját domain:** melyik legyen, és ki veszi meg? A fejlesztéshez nem kell, a végén kötjük be.
- **Eredeti logórajz felirat nélkül:** megvan-e valahol, Timinél vagy a rajzolónál?
- **Impresszumadatok:** egyéni vállalkozó-e Timi, és ha igen, mi a nyilvántartási száma és az adószáma?
