# Beállítási útmutató (fejlesztőknek)

Ez az útmutató végigvezet azon, hogyan kerül élesbe az oldal és az automatika. A lépések sorrendje számít.

Az Apps Script Timi Google-fiókjában fut. Ehhez kell Timi beleegyezése, és az, hogy a lépések 3–8 alatt be tudj lépni a fiókjába.

## 1. GitHub Pages bekapcsolása

1. Nyisd meg a `gerben1102/tiptoptapik` repót a GitHubon.
2. Menj a „Settings → Pages” oldalra.
3. A „Source” legyen „GitHub Actions”.
4. A `main` ágra küldött változás után a „Deploy” workflow kiteszi az oldalt a `https://gerben1102.github.io/tiptoptapik/` címre.

## 2. Finomhangolt token

A script ezzel a tokennel írja a repót (új képek, árak).

1. GitHub → „Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token”.
2. „Token name”: például „Tip-Top Tapik Apps Script”.
3. „Resource owner”: `gerben1102`.
4. „Expiration”: „Custom”, kb. 1 év múlva. Jegyezd fel a dátumot.
5. „Repository access”: „Only select repositories”, és válaszd ki a `gerben1102/tiptoptapik` repót.
6. „Repository permissions → Contents”: „Read and write”. A „Metadata: Read-only” jogot a GitHub magától hozzáadja.
7. „Generate token”, majd másold ki a tokent. Később már nem látod újra.

A lejárat dátumát (`YYYY-MM-DD` alakban) a 4. lépésben a `GITHUB_TOKEN_EXPIRES` értékébe írod. A script a lejárat előtt 14 nappal hetente e-mailt küld a `DEV_EMAIL` címre.

## 3. Apps Script projekt Timi fiókjában

1. Kérd el Timi beleegyezését, és lépj be a Google-fiókjába (`tiptoptapik@gmail.com`).
2. Nyisd meg a script.google.com oldalt, és válaszd az „Új projekt” gombot.
3. Nevezd el a projektet „Tip-Top Tapik weboldal” névre.
4. Hozz létre egy szkriptfájlt minden `apps-script/*.js` fájlhoz: `Core`, `Config`, `GitHub`, `Gallery`, `Prices`, `Contact`, `Main`. A szerkesztő hozzáadja a `.gs` kiterjesztést, ez rendben van.
5. Másold be mindegyikbe a repóbeli fájl tartalmát. Az alapértelmezett `Code.gs` fájlt töröld.
6. „Project Settings (Projektbeállítások)” → pipáld be: „Show "appsscript.json" manifest file in editor”.
7. A szerkesztőben nyisd meg az `appsscript.json` fájlt, és cseréld le a tartalmát az `apps-script/appsscript.json` tartalmára.
8. Az `apps-script/package.json` csak a helyi tesztekhez kell. Ne másold be.

Másik út: `clasp push`. Állítsd a `.clasp.json` fájlban a `rootDir` értékét `apps-script` mappára, és a `scriptId` legyen az új projekt azonosítója. A `.clasp.json` fájlt ne commitold.

## 4. Script Properties kitöltése

1. Az Apps Script szerkesztőben: „Project Settings (Projektbeállítások) → Script Properties → Add script property”.
2. Add meg ezt a négyet:
   - `GITHUB_TOKEN`: a 2. lépésben kimásolt token.
   - `GITHUB_REPO`: `gerben1102/tiptoptapik`
   - `GITHUB_TOKEN_EXPIRES`: a token lejárata, `YYYY-MM-DD` alakban.
   - `DEV_EMAIL`: a saját e-mail címed. Ide jönnek a hibaértesítések és a tokenemlékeztető. A címet soha ne írd be a repóba.
3. „Save script properties”.

A `SHEET_ID` és a `TEMP_FOLDER_ID` értékét a `setupSheet` menti el az 5. lépésben. Ne írd be kézzel.

Ezeket a script maga kezeli, ne szerkeszd őket: `PENDING_UPLOADS`, `PROCESSED_MESSAGE_IDS`, `GALLERY_RETRY`, `LAST_PRICES_HASH`, `LAST_PRICES_ERROR`, `NOTIFIED_<kulcs>`, `TOKEN_REMINDED`.

Ha szigorítani akarod a galériát (spec 4.1), két opcionális tulajdonság van. Üresen vagy hiányozva kikapcsoltak:
- `GALLERY_ALLOWED_SENDERS`: vesszővel elválasztott feladócímek. Csak ezekről fogad el levelet.
- `GALLERY_SECRET_WORD`: egy szó, aminek szerepelnie kell a tárgyban.

Amelyik levél nem felel meg, azt a script szó nélkül kihagyja.

## 5. `setupSheet` futtatása és az engedélyek

1. A szerkesztő tetején a függvénylistából válaszd ki a `setupSheet` függvényt.
2. Kattints a „Futtatás” (Run) gombra.
3. Megjelenik az „Engedélyezés szükséges” ablak. Válaszd az „Engedélyek áttekintése” lehetőséget, és lépj be Timi fiókjával.
4. Ha azt írja a Google, hogy „A Google nem ellenőrizte ezt az alkalmazást”, az normális egy saját scriptnél. Kattints az „Advanced (Speciális)” gombra, majd a „Go to Tip-Top Tapik weboldal (unsafe)” hivatkozásra.
5. Olvasd fel Timinek a magyarázatot (lásd lent, „Mit mondj Timinek az engedélyekről”), majd válaszd az „Allow (Engedélyezés)” gombot.
6. A futás után a „Végrehajtási napló” kiírja a létrehozott táblázat címét. A `setupSheet` létrehozza a „Tip-Top Tapik – Árak” táblázatot és az ideiglenes képmappát a Google Drive-on.
7. Nyisd meg a táblázatot, és nézd meg az „Árak” lap D1 cellájában: „-tól” áll-e (nem hibaüzenet). Ha nem, írd be kézzel.

### Mit mondj Timinek az engedélyekről

A Google képernyőjén ez áll majd: „Elolvashatja, elküldheti és véglegesen törölheti az összes e-mailt.” Ez ijesztően hangzik, ezért érdemes elmagyarázni:

„A script csak a beérkező levelek tárgyát nézi meg, és kizárólag a *Galéria* tárgyúakat dolgozza fel: megcímkézi őket, és elküldi a rövid válaszleveleket. A többi levelet nem módosítja. A Gmail-hozzáférést az Apps Script csak ebben a széles formában tudja kérni, ennél szűkebb nincs.”

A többi engedély ezekre kell:
- **Google Drive:** a képek ideiglenes másolatai. Egy nap után a script törli őket.
- **Google Táblázatok:** az árakat tartalmazó táblázat.
- **Külső szolgáltatás:** a kapcsolat a GitHubbal, ennek révén kerülnek fel a képek és az árak.
- **E-mail küldése:** a kapcsolati űrlap levele Timinek, és a visszaigazolások.
- **Időzítők:** a 15 percenként futó ellenőrzés.

## 6. `installTriggers` futtatása

1. A függvénylistából válaszd ki az `installTriggers` függvényt, és futtasd.
2. Ez létrehoz egy 15 percenként futó időzítőt, ami a `runScheduled` függvényt hívja. Ha már van ilyen időzítő, lecseréli, így nem lesz duplikátum.
3. Ellenőrzés: a bal oldali menüben az „Időzítők (Triggers)” alatt egy `runScheduled` időzítő látszik.

## 7. Webalkalmazás (kapcsolati űrlap)

1. „Deploy (Üzembe helyezés) → New deployment (Új üzembe helyezés)”.
2. „Select type”: „Web app”.
3. „Execute as”: „Me” (Timi fiókja).
4. „Who has access”: „Anyone”.
5. „Deploy”. Másold ki az `/exec` végű URL-t.
6. Írd be az URL-t a `site.config.json` `formEndpoint` mezőjébe, majd commitold a `main` ágra. A deploy magától lefut.

Figyelem: a script későbbi módosítása után a webalkalmazás még a régi változatot szolgálja ki. Frissítéshez: „Deploy → Manage deployments → Edit (ceruza) → Version: New version → Deploy”. Az URL nem változik.

## 8. Próba

Csináld végig ezeket, és jegyezd fel az eredményt.

1. Küldj egy „Galéria” tárgyú levelet a `tiptoptapik@gmail.com` címre telefonról, két fotóval és egy sor szöveggel. Kb. 15 perc plusz az Actions-futás után megjelenik a kép a galériában, és „Kint van az oldalon” levelet kapsz.
2. Küldj egy levelet fotókkal, de „Galéria” tárgy nélkül. Nem jelenhet meg semmi.
3. Írj át egy árat a táblázat „Árak” lapján. Kb. 15 percen belül megjelenik egy „Árak frissítése a táblázatból” commit, és az oldal frissül.
4. Írd be egy ár helyére: „hétezer”. Hibaüzenetet kapsz e-mailben, az oldal a régi árakat mutatja. Javítsd vissza.
5. Küldd el egyszer a kapcsolati űrlapot az oldalról. A levél megérkezik a `tiptoptapik@gmail.com` címre.

Ha valami nem működik, nézd meg az Apps Script „Végrehajtások (Executions)” oldalát. Kézzel is futtathatod ezeket: `runScheduled` (az összes lépés egyben), `processGalleryEmails`, `checkPendingUploads`, `syncPrices`, `cleanupTempFiles`.

## 9. Indulás

Az oldal addig előnézet, `noindex` jelöléssel. Az indulás előtt tisztázni kell a spec 9. pontját Timivel:
- melyik legyen a saját domain, és ki veszi meg;
- megvan-e az eredeti logórajz felirat nélkül;
- az impresszum adatai: egyéni vállalkozó-e, a nyilvántartási szám és az adószám.

Amíg az impresszumadatok hiányoznak, az adatkezelési oldalon látható kitöltendő mezők állnak.

Az indulás lépései (spec 6.3 és 6.4):

1. A `site.config.json` fájlban állítsd az `indexable` értékét `true`-ra, a `baseUrl` értékét pedig a végleges címre. Commitold a `main` ágra.
2. GitHub → „Settings → Pages → Custom domain”: add meg a domaint, majd pipáld be az „Enforce HTTPS” jelölőnégyzetet.
3. Ajánlott a domain ellenőrzése is a fiók „Settings → Pages” oldalán („Add a domain”), hogy más ne vehesse át.
4. A domain szolgáltatójánál állítsd be a DNS-t. Az apex domainre (`A` rekordok):
   - 185.199.108.153
   - 185.199.109.153
   - 185.199.110.153
   - 185.199.111.153
5. Ugyanarra az apex domainre `AAAA` rekordok:
   - 2606:50c0:8000::153
   - 2606:50c0:8001::153
   - 2606:50c0:8002::153
   - 2606:50c0:8003::153
6. A `www` aldomainre egy `CNAME` rekord kell, értéke `gerben1102.github.io`.
7. Ne adj hozzá `CNAME` fájlt a repóhoz. Egyéni Actions workflow esetén a GitHub dokumentációja szerint az ilyen fájlt figyelmen kívül hagyja, és nincs rá szükség. Az számít, ami a „Settings → Pages” oldalon áll.
8. Várd meg, amíg a GitHub kiállítja a tanúsítványt, és az oldal elérhető a saját domainen.
9. Írd át a weboldal-hivatkozást a Facebook- és az Instagram-profilban az új címre.
10. A Carrd-oldalra tegyél ki egy hivatkozást az új oldalra.

## 10. Évenkénti tokencsere

1. Készíts új tokent a 2. lépés szerint.
2. Az Apps Script „Project Settings → Script Properties” alatt írd át a `GITHUB_TOKEN` és a `GITHUB_TOKEN_EXPIRES` értékét.
3. Mást nem kell változtatni. A régi tokent töröld a GitHubon.
