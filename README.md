# Taisto

![Taiston logo](public/taisto.svg)

Taisto on selainpohjainen käyttöliittymä ja taustapalvelu kuvanohjausmatriisien hallintaan. Sovellus käyttää Node.js/Express-palvelinta, GraphQL-rajapintaa, React-käyttöliittymää ja socket.io:ta.

Taiston [vektorilogon](public/taisto.svg) oranssi T muodostuu 3 × 3 -matriisista. Selaimen välilehti käyttää [pelkkää tunnusta](public/taisto-icon.svg) ja Chrome-lisäosa [läpinäkyvää PNG-versiota](chrome-extension/logo.png). Aiempi [näyttölogo](public/taisto-logo-naytto-kytkenta.png) ja sen [animaatio](public/taisto-logo-animoitu.gif) ovat edelleen saatavilla.

## Kehitys

Tarvitset Node.js 24:n.

Companion-moduuli rakennetaan erikseen **Node 22.22+:lla (22.x)**, koska sille valittu paketointityökalu ei tue Node 24:ää ja Companionin moduulin ajonaika on `node22`. Molemmissa käytetään npm 11.10:tä tai uudempaa.

```powershell
npm ci --ignore-scripts
$env:TAISTO_PASSWORD = Read-Host "Taiston aloitussalasana" -MaskInput
npm run dev
```

Sovellus avautuu osoitteessa [http://localhost:1337](http://localhost:1337). Tuotantotilassa rakenna selainpaketti komennolla `npm run build` ja käynnistä palvelin komennolla `npm start`. Matriisitestin ajaa `npm run testmatrix`.

Matriisien yhteystilan ja katkoksista palautumisen voi testata ilman fyysistä laitetta komennolla `npm run test:matrix-status`.

### Riippuvuuksien turvallisuuspolitiikka

Projektin `.npmrc` hyväksyy vain vähintään seitsemän päivää vanhat pakettijulkaisut ja estää riippuvuuksien asennusskriptit. Projekti vaatii npm-version 11.10 tai uudemman. `npm run build`, `npm start` ja muut erikseen käynnistetyt projektikomennot toimivat edelleen, mutta pakettien `preinstall`-, `install`- ja `postinstall`-skriptejä ei ajeta.

GitHub Actions asentaa molemmat lukitustiedostot `npm ci` -komennolla ja keskeyttää julkaisun, jos `npm audit` ilmoittaa korkean tai kriittisen tason haavoittuvuuden. Docker-image kopioi saman `.npmrc`-tiedoston ennen asennusta. Tagijulkaisu luo lisäksi GitHub Releasen automaattisilla julkaisutiedoilla ja liittää siihen valmiit Companion- ja Chrome-lisäosan ZIP-paketit. Vain semanttisesti uusin vakaa `vMAJOR.MINOR.PATCH`-tagi päivittää GHCR:n `latest`-tagin ja GitHubin Latest release -merkinnän.

### Anonymisoitu mock-data

Tiedoston [tests/fixtures/mock-database.json](tests/fixtures/mock-database.json) **Demo-matriisi** simuloi kytkennät paikallisesti (`mock: true`). Sen osoite `192.0.2.10` on esimerkkiosoite. Testiin ei tarvita fyysistä matriisia.

**Testaa erillisellä tietokannalla.** Kun riippuvuudet on asennettu, avaa projektin juuressa uusi PowerShell 7 -istunto. Varmista, että portti 1337 on vapaa. Alla olevat komennot luovat uuden testikansion ja ohjaavat sekä JSON-tuonnin että SQLite-tallennuksen sinne.

```powershell
$demoDir = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()))
$env:TAISTO_JSON_DATABASE_PATH = Join-Path $demoDir.FullName "database.json"
$env:TAISTO_DATABASE_PATH = Join-Path $demoDir.FullName "taisto.sqlite"
Copy-Item -LiteralPath tests/fixtures/mock-database.json -Destination $env:TAISTO_JSON_DATABASE_PATH
$env:TAISTO_USER = "demo"
$env:TAISTO_PASSWORD = Read-Host "Anna testiversion salasana" -MaskInput
npm run dev
```

Avaa [Demo-sali](http://localhost:1337/diagram/Demo-sali). Valitse **Demo-näyttö 1 → Vaihda lähde → 3. Demo-kamera** ja tarkista **Aktiivinen lähde**. Kirjaudu Promodea ja asetuksia varten tunnuksella `demo` ja antamallasi salasanalla. Testidatassa ei ole valmiita näyttöryhmiä. Voit luoda ryhmän kohdassa **Asetukset → Näyttöryhmät**.

Pysäytä palvelin painamalla Ctrl+C ja sulje testi-istunto, jotta seuraava käynnistys ei käytä samoja ympäristömuuttujia. Testitiedostot jäävät kansioon `$demoDir.FullName`.

**Varoitus:** `npm run dev:mock`, `npm run start:mock` ja `npm run mock:reset` korvaavat projektin `database/database.json`-tiedoston ja poistavat `database/taisto.sqlite`-tietokannan sekä sen WAL- ja SHM-tiedostot. Käytä näitä komentoja vain, jos paikallisen tietokannan saa nollata.

## Käyttöliittymä

Yläpalkin Taisto-logo vie kaavioluetteloon. Puhelimessa päävalikko avautuu oikean yläkulman valikkopainikkeella. Valikosta voit vaihtaa kielen suomeksi tai englanniksi.

**Oma listajärjestys:** Taiston verkkokäyttöliittymä järjestää nimet oletuksena suomalaisittain A–Ö ja huomioi numerot (Näyttö 2 ennen Näyttö 10:tä). Avaa listan **Painota järjestystä**, anna haluamillesi kohteille paino ja valitse **Tallenna**. Esimerkiksi paino 10 nostaa kohteen oletuspainon 0 edelle ja −1 siirtää sen jälkeen. Samalla painolla ratkaisee nimi. **Palauta A–Ö** nollaa kyseisessä listassa näkyvien kohteiden painot. Lähteiden painot ovat yhteiset kaavioissa, näyttöryhmissä ja Promoden pikavalinnassa. Matriisiruudukko säilyy porttijärjestyksessä ja audit-loki aikajärjestyksessä. Järjestys ei muuta laitteiden kytkentöjä eikä komentojen suoritusjärjestystä.

Kaavioita voi myös vetää vasemman reunan pistekahvasta tai siirtää näppäimistöllä (Tab ja ↑/↓). Siirto asettaa kaavioiden painot uudelleen ja tallentuu automaattisesti. Etusivulla ja kohdassa **Asetukset → Kaaviot** on sama järjestys. Kirjautuneen käyttäjän painot tallentuvat SQLiteen (`list_weights`, migraatio 16). Aiempi kaaviojärjestys siirtyy painoiksi. Ilman kirjautumista valinnat tallentuvat vain tähän selainprofiiliin.

| Tehtävä | Näkymä | Toiminta |
| --- | --- | --- |
| Vaihda yhden näytön kuva | **Kaaviot** | Avaa kaavio ja tarkista näytön numero ja nimi. **Vaihda lähde** lähettää komennon heti. **Aktiivinen lähde** näyttää viimeksi tunnetun tulon numeron ja nimen. |
| Vaihda usealle näytölle sama lähde | **Näyttöryhmät** | Tarkista ryhmän näytöt, valitse input ja paina **Suorita**. Pelkkä valinta ei vaihda kuvaa. |
| Palauta tallennetut kytkennät | **Oletustilat** | Tarkista tilan ja matriisin nimet ja paina **Suorita**. |
| Kytke video tai KVM | **Promode → Matriisi** | Valitse matriisi. Näytöt ovat riveillä ja lähteet sarakkeissa. Vasen napsautus vaihtaa videon, oikea KVM-yhteyden. Jo aktiivisen yhteyden napsautus samalla painikkeella katkaisee sen. |
| Kytke ilman hiirtä | **Promode → Pikavalinta** | Valitse näyttö (**Output**), sitten **Video** tai **KVM** ja lopuksi lähde. |

Promoden ruutu kertoo yhteyden myös tekstinä: **Video**, **KVM** tai **Video + KVM**. **Päivitä tilanne** pyytää valitulta matriisilta uudet tilatiedot.

### Asetukset ja yhteystila

Työpöydällä asetukset on jaettu sivupalkissa ryhmiin **Laitteet ja ohjaus**, **Hallinta** ja **Integraatiot**. Puhelimessa avaa osaluettelo napauttamalla nykyisen sivun nimeä, esimerkiksi **Asetukset / Matriisit**.

**Asetukset → Matriisit** näyttää yhteystilan. Avaa laitteen asetukset sen nimestä. **Katkaistu** tarkoittaa, ettei palvelin saa yhteyttä laitteeseen. Taisto yrittää yhdistää uudelleen. Jos selain menettää yhteyden Taistoon, sivulla lukee **Tila ei tiedossa**, kunnes selain saa palvelimelta ajantasaisen tilan.

### Ohjeet ja versiotiedot

**Apua** (`/apua`) näyttää [käyttöohjeet](apua.md) valitulla kielellä sekä sivun lopussa avattavan [muutoslokin](CHANGELOG.md). Molemmat tiedostot sisältyvät selainpakettiin. Päivitä ohjeet molempiin kieliosioihin ja kirjaa julkaisemattomat muutokset kohtaan **Unreleased**. Tuotantotilassa rakenna selainpaketti uudelleen komennolla `npm run build` ja lataa sivu uudelleen.

Versionumero ja koontitunniste näkyvät sivun alareunassa. Paikallisen koonnin tunniste on `local`.

## Käyttäjät ja salasanasuojaus

Käyttäjiä hallitaan sivulla **Asetukset → Käyttäjät**. Salasanat tallennetaan SQLite-tietokantaan `scrypt`-tiivisteinä, ei selväkielisinä. Käyttäjäkortti näyttää viimeisimmän kirjautumisen, kirjautumiskertojen määrän, viimeisimmän IP-osoitteen sekä luonti- ja muokkausajat. Ajat tallennetaan UTC-muodossa ja näytetään selaimen paikallisessa ajassa. Onnistunut kirjautuminen käyttää 8 tuntia voimassa olevaa, HTTP-only- ja SameSite-istuntocookiea.

- `admin` voi käyttää koko sovellusta ja hallita asetuksia sekä käyttäjiä.
- `user` voi nähdä ja käyttää kaavioita, näyttöryhmiä, oletustiloja ja Promodea, mutta ei pääse Asetuksiin eikä voi suorittaa asetuksia muuttavia GraphQL-mutaatioita.
- Viimeistä tietokannan admin-käyttäjää ei voi poistaa tai muuttaa tavalliseksi käyttäjäksi, ellei palvelimelle ole asetettu `TAISTO_PASSWORD`-ympäristömuuttujaa korvaavaksi admin-tunnukseksi.

Kun tietokannassa ei vielä ole käyttäjiä, aseta `TAISTO_PASSWORD` ja kirjaudu admin-tason aloitustunnuksella ennen ensimmäisen käyttäjän luontia. Käyttäjänimi tulee `TAISTO_USER`-asetuksesta (oletus `taisto`). Ensimmäinen tietokantaan luotu käyttäjä pakotetaan adminiksi. Ympäristötunnus toimii lisäksi varatunnuksena aina, kun tietokannassa ei ole yhtään admin-käyttäjää. Kun tietokannassa on admin, uudet ympäristötunnuksen kirjautumiset poistuvat käytöstä; jo avattu istunto säilyy voimassa normaalin päättymisaikansa loppuun.

**Ilman tietokannan adminia tai aloitussalasanaa käynnistys estetään.** Jos haluat tarkoituksella käynnistää käyttäjättömän asennuksen ilman salasanaa, aseta `TAISTO_ALLOW_ANONYMOUS=true`. Se ei ohita käyttäjiä, salasanaa tai REST-avainten oikeuksia. Käyttäjähallinta ja Telegram edellyttävät kuitenkin ylläpitäjän tunnusta. Kun tunnistautuminen on käytössä, Promode ja sen suorat matriisikomennot vaativat `admin`- tai `user`-kirjautumisen. Anonyymit kaaviot voivat vaihtaa vain niille määritettyjen näyttöjen ja lähteiden välillä.

Jos käytät käänteistä välityspalvelinta, säilytä selaimen alkuperäinen `Host`-otsake, myös mahdollinen epästandardi portti. Taisto vertaa sitä selaimen lähettämään WebSocket-alkuperään ja torjuu vierailta sivustoilta tulevat yhteydet.

```powershell
$env:TAISTO_PASSWORD = Read-Host "Taiston aloitussalasana" -MaskInput
$env:TAISTO_USER = "taisto" # valinnainen aloitustunnus; oletus on taisto
npm start
```

## Docker

Anna salasana PowerShell 7:ssä ennen `docker run` -komentoa: `$env:TAISTO_PASSWORD = Read-Host "Taiston aloitussalasana" -MaskInput`. Käytä pysyvää tietokantahakemistoa, jos haluat säilyttää tiedot kontin vaihtuessa.

Paikallinen image:

```powershell
docker build -t taisto:local .
docker run --rm -p 1337:80 -e TAISTO_PASSWORD taisto:local
```

GitHub Container Registryn private-imagen käyttö:

```powershell
docker login ghcr.io
docker pull ghcr.io/koodinikkarit/taisto2:latest
docker run --rm -p 1337:80 -e TAISTO_PASSWORD ghcr.io/koodinikkarit/taisto2:latest
```

Tuotannossa tietokantahakemisto liitetään pysyvään levyyn:

```powershell
docker run --name taisto -p 1337:80 -e TAISTO_PASSWORD -v B:\database:/usr/src/database ghcr.io/koodinikkarit/taisto2:latest
```

`latest` tarkoittaa viimeisintä onnistuneesti julkaistua tag-buildia. Käytä tuotannossa mieluummin tarkkaa testattua versiota.

### Docker-kontin päivittäminen

**Versiosta v0.1.42 alkaen:** alla kuvatut automaattiset varmistukset edellyttävät sekä uutta [päivitysskriptiä](scripts/update-docker.sh) että sen kanssa yhteensopivaa Docker-kuvaa. Pelkkä vanhan palvelimelle kopioidun skriptin ajo tai `docker pull` ei tee varmistuksia. Päivitä myös mahdollinen `~/update-taisto.sh`. Käytä tuotannossa testattua, julkaistua versiotagia.

1. Skripti lataa uuden kuvan, tarkistaa tietokantaliitoksen, tiedostojen oikeudet ja salausasetukset. Samanaikaiset päivitykset estetään `flock`-lukolla.
2. **Ennen kontin vaihtoa** uusi kuva varmistaa vanhan SQLite-kannan (`pre-update`) suorittamatta sovelluksen migraatioita. Jos salausavain puuttuu tai varmistus epäonnistuu, päivitys keskeytyy ja vanha kontti jätetään ennalleen. Varaa huoltokatko ja keskeytä muutokset jo ennen varmistusta: varmistushetken jälkeiset kirjoitukset eivät sisälly tähän kopioon.
3. Skripti pysäyttää vanhan kontin ja nimeää sen aikaleimalla, esimerkiksi `taisto-before-…`. Uusi kontti käynnistyy samalla tietokantaliitoksella ja tekee migraatiot. Kun kirjautumisen tilatarkistus onnistuu, skripti tekee **toisen varmistuksen** (`post-update`).
4. **Tarkista molemmat tulokset.** Jos jälkivarmistus epäonnistuu, skripti palauttaa virheen, mutta uusi palvelu jää käyntiin. Korjaa syy ja aja [varmistuskomento](#varmistus-komentoriviltä). Vanha kontti ei ole tietokantakopio: älä käynnistä sitä migroidulla kannalla. Palauta tarvittaessa päivitystä edeltävä paketti uuteen hakemistoon ja käytä sitä vastaavaa sovellusversiota.

**Edellytykset:** Linux, Bash, Docker ja `flock`. Skripti käyttää tietokantahakemiston omistajaa ja ryhmää (molemmat muita kuin root). Rajaa hakemisto palvelukäyttäjälle (`0700`), tiedostot `0600`. Tarkista myös SQLite-tiedostot, mahdolliset `-wal`, `-shm` ja `-journal` sekä paikallinen avain. Jos käytössä on vasta `database.json`, varmista se ja [siirry ensin SQLiteen](#siirtyminen-databasejson-tiedostosta-sqliteen). Tyhjässä ensiasennuksessa ei ole aiempaa kantaa; jälkivarmistus tehdään, jos varmistuksen salausavain on asetettu.

Yksityiseen GHCR-rekisteriin kirjaudutaan kerran GitHub-tokenilla, jolla on `read:packages`-oikeus:

```bash
echo "$GITHUB_TOKEN" | docker login ghcr.io -u GITHUB_KAYTTAJA --password-stdin
```

Anna ensikerralla [varmistusten salaustiedosto](#drive-varmuuskopiot) ja tarvittaessa Drive-tunnukset absoluuttisina isäntäkoneen polkuina. Seuraavilla päivityskerroilla skripti tunnistaa vakioihin kohdepolkuihin liitetyt vain luku -tiedostot. Vaihda avaimet erikseen, älä päivityksen yhteydessä.

```bash
chmod +x scripts/update-docker.sh
read -rsp "Taiston nykyinen aloitussalasana: " TAISTO_PASSWORD
export TAISTO_PASSWORD
export BACKUP_AGE_RECIPIENT_FILE=/suojattu/taisto-age-recipient.txt
# Drivea käytettäessä lisäksi:
# export BACKUP_OAUTH_FILE=/suojattu/taisto-oauth.json
read -rp "Julkaistu versio ilman v-etuliitettä: " TAISTO_VERSION
TAISTO_IMAGE="ghcr.io/koodinikkarit/taisto2:$TAISTO_VERSION" ./scripts/update-docker.sh
```

`TAISTO_PASSWORD` vaaditaan joka ajolla. Anna nykyinen arvo: päivityksen varmistukset käyttävät skriptille annettuja käynnistysasetuksia, eivät lue vanhan kontin salasanaa. Oletukset ovat `TAISTO_IMAGE=ghcr.io/koodinikkarit/taisto2:latest`, `TAISTO_CONTAINER_NAME=taisto` ja `TAISTO_DATABASE_DIR=/home/taisto/database`. Skripti säilyttää nykyisen porttisidoksen, käyttäjän ja audit-lokin säilytysajan, ellei niitä anneta erikseen. Uuden asennuksen oletukset: `TAISTO_HOST_PORT=1337`, `TAISTO_USER=taisto` ja `TAISTO_AUDIT_RETENTION_DAYS=90`. Arvo `0` poistaa audit-lokin ikärajan.

## Julkaisut ja GitHub Actions

Docker-build käynnistyy vain Git-tagista, jonka nimi alkaa `v`:llä. Esimerkiksi tagi `v0.1.8`:

1. Päivittää buildissä sovellusversion arvoon `0.1.8`.
2. Julkaisee image-tagit `0.1.8`, commit-hashin ja `latest`.
3. Luo build-tunnisteen muodossa `GitHub-run-id-yritys-commit-hash`.

Julkaisu tehdään näin:

```powershell
git tag -a v0.1.8 -m "Release v0.1.8"
git push origin v0.1.8
```

## Rajapinnat ja data

- GraphQL on osoitteessa `/api`. Yhden pyynnön syvyys, työmäärä ja palautettavien tietojen määrä on rajattu. Hae tarvittaessa osat erillisillä kyselyillä; myös skeeman introspektio noudattaa näitä rajoja. Matriisia lisättäessä tulo- ja lähtöportteja voi määrittää enintään 127 kumpaakin.
- REST-rajapinta on `/rest`. Katso tarkemmat pyynnöt tiedostosta `REST_API.md`, koneellisesti luettava määritys tiedostosta `openapi.yaml` ja selainkäyttöliittymästä `/api-docs`.
- Matriisin ohjaukset vaativat voimassa olevan API-avaimen ja toimintokohtaisen oikeuden. Kirjaudu ylläpitäjänä ja määritä oikeudet sivulla **Asetukset → API-avaimet → Oikeudet**. Avaimen voi lähettää `X-API-Key`-otsakkeessa tai Bearer-tokenina. `/rest`-rajapinnan lukupyynnöt eivät vaadi avainta. Asetuksia muuttavat REST-pyynnöt vaativat ylläpitäjän kirjautumisen; niitä ei voi tehdä API-avaimella.
- SQLite-migraatio antaa olemassa oleville avaimille kaikki nykyiset integraatio-oikeudet, myös tykin ohjauksen, muuttamatta niiden voimassaoloa tai käytössä-tilaa. Uusi avain luodaan ilman oikeuksia. Avaimet voidaan nimetä, asettaa vanhenemaan tai jättää pysyvästi voimassa oleviksi sekä ottaa yksitellen pois käytöstä. Matriisin käyttötoiminnot voi sallia määräajaksi myös ilman avainta; tämä ei koske asetuksia eikä tykin ohjausta.
- SQLite-taulussa `rest_api_keys` avainten arvot ovat salattuja. Nimet, oikeudet ja käyttötiedot eivät ole salattuja.
- Sovelluksen pysyvä data on tiedostossa `database/taisto.sqlite`. Docker-imagessa polku on `/usr/src/database/taisto.sqlite`, joten koko `/usr/src/database`-hakemisto tulee liittää pysyvään levyyn.
- Paikallinen Bitfocus Companion -moduuli on hakemistossa `companion-module-taisto/`.
- Ohjesivulta voi ladata valmiiksi rakennetun Companion-moduulin osoitteesta `/downloads/taisto-companion.zip`. Tagistä käynnistyvä GitHub Actions -julkaisutyö rakentaa ZIPin Node 22:lla, julkaisee sen ja sisällyttää saman paketin Docker-kuvaan. Companionissa voit valita **HTTPS**-protokollan Taiston API-avaimen suojaamiseksi. Vanha HTTP-asetus toimii edelleen, mutta se ei salaa liikennettä.

### API-avainten ja Telegram-tokenin salaus

Taisto salaa tallennetut API-avaimet ja Telegramin bottitokenin erikseen (AES-256-GCM). Ylläpitäjä näkee edelleen API-avaimet asetuksissa. Salaus ei koske koko tietokantaa tai verkkoliikennettä.

- **Tuotanto:** aseta ennen ensimmäistä siirtoa `TAISTO_SECRET_KEY_FILE` osoittamaan erilliseen tiedostoon, jossa on 32 satunnaista tavua binäärinä. Käytä eri avainta kuin Drive-varmistuksissa. Luontiesimerkki löytyy Drive-ohjeesta; valitse eri tiedostonimi. Päivitysskriptille annetaan absoluuttinen polku isäntäkoneessa. Suorassa Docker-ajossa liitä tiedosto vain luku -tilassa ja anna muuttujaan kontin sisäinen polku. Palvelukäyttäjällä pitää olla lukuoikeus.
- **Ilman asetusta** Taisto luo tiedoston `taisto-secrets.key` SQLite-tiedoston rinnalle ensimmäisen salauksen yhteydessä. Suojaa koko hakemisto: sen kopio sisältää silloin sekä salatut tiedot että avaimen. Jos siirrät avaimen myöhemmin erilliseen tiedostoon, käytä täsmälleen alkuperäisiä tavuja.
- **Päivitys:** käynnistys ja tietokantakomennot siirtävät vanhat tunnukset automaattisesti. Sulje muut tietokantayhteydet ja varaa tilaa tietokannan uudelleenrakennukseen. Vanhoja JSON-tiedostoja tai aiempia varmuuskopioita ei muuteta. Suojaa myös ne. Älä käynnistä vanhaa versiota siirrettyä kantaa vasten.
- **Palautus:** uudet Drive-paketit (`.tar.age`, `.tar.enc`) sisältävät alkuperäisen Taisto-avaimen, jos se on käytössä. Säilytä siitä myös erillinen kopio salaisuusholvissa vanhoja varmistuksia ja JSON-tuonteja varten. Väärä tai puuttuva avain estää salattuja tunnuksia sisältävän kannan avaamisen. Drive-arkiston purkamiseen tarvitaan erikseen yksityinen age-avain tai alkuperäinen AES-avain.

### Tykin hallinta

Avaa yläpalkista **Tykki** (`/projector`). Näet laitteen ilmoittaman virtatilan ja aktiivisen tulon myös ilman kirjautumista. Julkinen näkymä on vain katselua varten (`GET /projector/public-status`).

**Ohjaus** vaatii kirjautumisen käyttäjänä tai ylläpitäjänä. Integraatiot tarvitsevat täydellisiin tilatietoihin (`GET /projector/status`) ja ohjaukseen (`POST /projector/command`) API-avaimen, jolla on kyseisen toiminnon oikeus. Käytettävissä ovat Video- ja A–D-tulot, kuvan pysäytys ja pimennys sekä vahvistettava virtakomento. Komennon lähetys ei vielä vahvista tilan muuttuneen.

**Käyttöönotto** on vain ylläpitäjälle kohdassa **Asetukset → Tykki** (`/settings/projector`). Taisto tukee yhtä tykkiä, joka on oletuksena pois käytöstä. Jos tykki on jo käytössä Companionissa, kopioi sen projektoriasetuksista laitteen osoite, portti (oletus `8001`) ja HTTP-ohjauspolku (oletus `/cgi-bin/web.cgi`). Yhteys lähtee Taisto-palvelimelta, joten esimerkiksi Dockerissa `localhost` tarkoittaa Taiston konttia, ei Companion-konetta. Tuki edellyttää samaa CGI-rajapintaa kuin Companion-moduuli; kyseessä ei ole PJLink-ohjaus.

Oletuskoodi `4054/15` **vaihtaa** virtatilaa. Jos Companionin virtapainikkeille on määritetty mallikohtaiset komennot, kopioi niiden kategoria ja koodi vastaavalle toiminnolle tykin lisäasetuksiin. Jätä erilliset käynnistys- ja sammutuskoodit tyhjiksi, jos laitteessa on vain virtakytkin.

Asetukset tallentuvat SQLiteen. Muutokset ja käyttökomennot löytyvät audit-lokista hakusanalla `projector`. Companion toimii edelleen itsenäisesti: sen asetukset ja suoraan tykille lähettämät komennot eivät siirry Taistoon. Paikalliset testit voi ajaa ilman laitetta komennolla `npm run test:projector`.

### Chrome-lisäosa

Chrome-lisäosalla voi valita kaavion, tarkastella sen näyttöjen viimeksi tunnettua kytkentää ja vaihtaa näytön lähteen kaaviolle sallittujen inputtien joukosta. Lisäosalla ei muokata kaavioiden asetuksia.

Tagijulkaisussa valmis `taisto-chrome-extension.zip` on saatavilla GitHub Releasessa sekä julkaistun Docker-imagen palvelimen ohjesivulta osoitteesta `/static/taisto-chrome-extension.zip`. Paikallisen lähdekoodikäynnistyksen ohjesivun latauslinkki toimii vain, jos ZIP on erikseen luotu `public`-kansioon. Pura ZIP ja avaa Chromessa `chrome://extensions`. Ota **Kehittäjätila** käyttöön, valitse **Lataa pakkaamaton** ja osoita purettua kansiota, jossa `manifest.json` sijaitsee. Kehityksessä voit valita suoraan projektin `chrome-extension`-kansion. Lisäosa asennetaan tällä tavalla paikallisesti; sitä ei julkaista Chrome Web Storessa tämän työnkulun kautta.

Määritä lisäosassa Taiston osoite, esimerkiksi `http://localhost:1337`, ja **Asetukset → API-avaimet** -sivulla luotu REST API-avain. Anna avaimelle **Kytke video** ja/tai **Suorita näyttöryhmä** sen mukaan, mitä lisäosalla tehdään. Selain pyytää verkkoyhteyden käyttöoikeuden. Avainta ei synkronoida: se pysyy selaimen istunnossa ja pitää syöttää uudelleen Chromen käynnistyttyä uudestaan. Ilman avainta kytkentöjä voi vaihtaa vain, jos anonyymi matriisin ohjaus on sallittu määräajaksi. Sisäverkon HTTP-yhteys ei salaa API-avainta; käytä suojattua yhteyttä tai luotettua verkkoa. Onnistunut vaihtopyyntö kertoo komennon lähettämisestä. Lisäosa seuraa Taiston viimeksi tuntemaa tilaa, mutta rajapinta ei kerro tilan ikää, joten se ei takaa tuoretta laitevahvistusta.

**Kaaviot**-välilehdellä ohjataan yksittäisiä näyttöjä. **Näyttöryhmät** näyttää valitun ryhmän näytöt ja vaihtaa niiden lähteen kerralla. **Tykki** näyttää virtatilan ja aktiivisen lähteen sekä ohjaa virtaa, kuvalähdettä, pysäytystä ja pimennystä suoraan lisäosasta. Ota tykin hallinta käyttöön Taistossa ja anna lisäosan avaimelle **Lue virtatila ja aktiivinen lähde** sekä haluamasi tykin ohjauskomennot. Anonyymi käyttö ei salli tykin ohjausta. Komennot kirjataan audit-lokiin API-avaimen nimellä. Yhteystilan näkee lisäosan yläpalkista.

### Telegram

Telegram-botilla voi tarkastella matriiseja ja suorittaa oletustiloja sekä näyttöryhmiä. Telegram-tuki on oletuksena pois käytöstä.

1. Luo botti Telegramin [BotFatherilla](https://t.me/BotFather) ja kopioi sen token. Älä jaa tokenia.
2. Avaa Taistossa **Asetukset → Telegram**, anna token ja ota botti käyttöön. Tallennettua tokenia ei näytetä uudelleen; tyhjä token-kenttä säilyttää aiemman tokenin.
3. Odota, kunnes botin yhteystila on **Yhdistetty**. Lähetä botille Telegramissa yksityisviesti `/id` ja lisää sen palauttama numeerinen käyttäjätunniste sallittuihin tunnisteisiin asetussivulla. Useat tunnisteet erotetaan pilkuilla. Voit nimetä tunnisteen (esim. *Salioperaattori*). Nimi näkyy uusissa audit-merkinnöissä ja ilmoituksissa; vain numeerinen tunniste antaa käyttöoikeuden. Tyhjä lista estää muut komennot; `/id`-komennolla voi selvittää oman tunnisteen.
4. Halutessasi ota audit-ilmoitukset käyttöön ja anna vastaanottavan keskustelun numeerinen chat ID. Varmista, että botti voi lähettää sinne. Keskustelun jäsenet näkevät tapahtuman tekijän ja Taiston havaitseman lähde-IP:n, kun ne ovat tiedossa. Samat tiedot näkyvät kohdassa **Asetukset → Audit-loki**. Telegram-komennoista näytetään lähettäjän Telegram-tunniste, mutta ei IP-osoitetta, sillä Telegram ei välitä sitä botille.

Jos toinen palvelu jo vastaanottaa saman botin komennot, jätä **Ota Telegram-botti käyttöön** pois päältä Taistossa. Voit silti lähettää audit-ilmoituksia samalla tokenilla. Jos molempien palveluiden pitää vastaanottaa komentoja itsenäisesti, käytä niille omia botteja: [Telegramilla on yksi päivitysjono bottia kohti](https://core.telegram.org/bots/api#getupdates).

Ohjaukset hyväksytään vain sallittujen käyttäjien yksityisviesteistä, ei ryhmäkeskusteluista. Komennot:

- `/status [sivu]` — luettelee matriisit; ei näytä niiden yhteystilaa.
- `/oletustilat [sivu]` — luettelee oletustilat ja niiden ID:t.
- `/suorita ID` — suorittaa annetun oletustilan.
- `/nayttoryhmat [sivu]` — luettelee näyttöryhmät ja niiden ID:t.
- `/inputit RYHMA_ID [sivu]` — luettelee ryhmälle sallitut inputit ja niiden ID:t.
- `/ryhma RYHMA_ID INPUT_ID` — vaihtaa ryhmän annettuun inputiin. Käytä listauksen input-ID:tä, ei porttinumeroa.

Kytkentäkomennon hyväksyntä tarkoittaa, että komennot on asetettu jonoon; se ei takaa, että matriisi on vahvistanut tai toteuttanut kytkennän. Botti ohittaa käynnistyessä jonossa olevat viestit. Jos kytkentäkomento viivästyy yli kaksi minuuttia esimerkiksi verkkokatkon takia, sitä ei suoriteta. Lähetä komento uudelleen, jos haluat yhä tehdä vaihdon.

Bottitoken tallennetaan salattuna SQLite-tietokantaan eikä sitä näytetä asetussivulla. Telegram-asetuksia tai tokenia ei sisällytetä normaaliin JSON-vientiin, joten ne on asetettava uudelleen JSON-palautuksen jälkeen. Suojaa tietokantatiedosto ja sen varmuuskopiot sekä Taiston asetukset kirjautumisella. Audit-ilmoitukset lähetetään valittuun Telegram-keskusteluun, joten valitse vastaanottaja huolella.

### Drive-varmuuskopiot

**Taisto v0.1.42** tekee palautuspaketin kaikilla varmistustavoilla: ylläpitonäkymä, yöajo, komentorivi ja päivitysskripti. Taisto kopioi SQLite-kannan yhtenäisesti myös palvelun ollessa käynnissä, tarkistaa kopion eheyden ja salaa paketin. Drive-ajastus on oletuksena pois päältä.

**Mitä salattu `.tar.age`- tai `.tar.enc`-paketti sisältää?**

- `taisto.sqlite`: kaikki tietokantaan tallennetut tiedot, kuten käyttäjät, istunnot, laiteasetukset, API-avaimet, Telegram-asetukset ja koko jäljellä oleva audit-loki. Vanhaa `database.json`-tiedostoa tai erillisiä WAL/SHM-tiedostoja ei tarvita.
- `taisto-secrets.key`, jos käytössä. Myös `TAISTO_SECRET_KEY_FILE`-polusta luettu avain on paketissa tällä nimellä. Taisto keskeyttää varmistuksen, jos kannan salattuja tunnuksia ei voi avata.
- `recovery.json`: varmistustapa ja -aika, Taiston versio, SQLite-migraation numero, tietokannan SHA-256, audit-rivien määrä ja enintään 200 uusimman audit-tapahtuman yhteenveto. Yhteenveto sisältää ajan, tekijätyypin ja nimen, toiminnon sekä tuloksen, ei pyyntöjen sisältöä. Dockerin stdout/stderr-lokeja ei kopioida.
- Sama `recovery.json` sisältää asetetut arvot muuttujista `TAISTO_USER`, `TAISTO_PASSWORD`, `TAISTO_AUDIT_RETENTION_DAYS` ja `TAISTO_ALLOW_ANONYMOUS` sekä käytössä olevat Drive OAuth -tunnukset ja julkisen age-vastaanottajan. Älä julkaise purettua pakettia tai tulosta sen sisältöä lokiin.

**Säilytä erillään** yksityinen age-avain tai alkuperäinen AES-avain, paketin luotettava SHA-256-tarkiste sekä pääsy yhteensopivaan Docker-kuvaan. Purkuavainta ei tallenneta pakettiin. Pidä tallessa myös isäntäkoneen portti-, liitos- ja verkkoasetukset. Drive-kopion lataaminen vaatii pääsyn Driveen jo ennen purkamista.

**Vanhat kopiot:** v0.1.41:n kaksitiedostoisessa `.tar.*`-paketissa on kanta ja Taisto-avain, `.sqlite.age`- ja `.sqlite.enc`-tiedostoissa vain kanta. Näissä ei ole `recovery.json`-tietoja. Säilytä käynnistysasetukset, Drive-tiedostot ja tarvittaessa alkuperäinen Taisto-avain erillään. Käytä vanhoihin kopioihin palautuskomentoa **ilman** `--restore-runtime`-valitsinta. Jos vanhasta arkistosta ei ole luotettavaa tarkistetta, jätä myös `--sha256` ja sitä vastaava syöte pois.

**Käyttöönotto palvelimella:**

1. Luo Taistolle yksityinen Drive-kansio ja varmista, että varmistuksia tekevällä Google-käyttäjällä on kirjoitusoikeus siihen. Älä salli jakoa kaikille linkin saaneille. Taisto ei muuta kansion jakoasetuksia eikä poista vanhoja Drive-kopioita.
2. Ota projektissasi Google Drive API käyttöön ja luo OAuth-asiakas. Valtuuta varmistuskäyttäjä käyttämään kohdekansiota Drive API:n kautta. [Googlen OAuth-ohje](https://developers.google.com/identity/protocols/oauth2/web-server#offline) kuvaa suostumuksen antamisen ja `refresh_token`-tunnuksen hakemisen (`access_type=offline`). [Drive-oikeudet](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) määräävät, mihin kansioihin sovellus pääsee: suppea `drive.file` toimii vain sovellukselle erikseen avatussa tai sen luomassa kansiossa; itse annetun olemassa olevan kansion käyttö voi edellyttää `https://www.googleapis.com/auth/drive`-oikeutta. Käytä tähän tarkoitukseen omaa Google-käyttäjää. Tallenna palvelimelle yksityinen JSON-objekti, jonka kentät ovat `client_id`, `client_secret` ja `refresh_token`. Pelkkä Googlesta ladattu OAuth-asiakkaan JSON ei sisällä käyttäjän refresh tokenia.
3. Valitse **yksi** varmistusten salaustapa:

   **age — `BACKUP_AGE_RECIPIENT_FILE`.** Docker-kuva sisältää `age`-ohjelman. Muussa asennuksessa varmista, että `age` on palvelun hakupolulla (`PATH`). Käytä olemassa olevaa julkista age-avainta tai luo uusi avainpari turvallisella palautuskoneella:

   ```sh
   age-keygen -o /suojattu/taisto-age-identity.txt
   age-keygen -y /suojattu/taisto-age-identity.txt
   ```

   Tallenna palvelimelle tiedostoon `/suojattu/taisto-age-recipient.txt` vain jälkimmäisen komennon tulostama **yksi julkinen `age1…`-avain**. Säilytä yksityinen `taisto-age-identity.txt` salaisuusholvissa erillään Drivestä. Älä liitä sitä palvelua ajavaan Taisto-konttiin.

   **AES-256-GCM — `BACKUP_KEY_FILE`.** Käytä vanhaa avainta tai luo uusi 32 satunnaisen tavun binääriavain erilliseen tiedostoon. Tämä komento ei korvaa olemassa olevaa avainta:

   ```sh
   node -e "require('node:fs').writeFileSync(process.argv[1], require('node:crypto').randomBytes(32), {mode: 0o600, flag: 'wx'})" -- /suojattu/taisto-backup.key
   ```

   Säilytä AES-avaimesta palautuskopio toisella laitteella tai salaisuusholvissa erillään Drivestä.

4. Aseta `BACKUP_OAUTH_FILE` sekä joko `BACKUP_AGE_RECIPIENT_FILE` tai `BACKUP_KEY_FILE`. Anna `scripts/update-docker.sh`-skriptille tiedostojen absoluuttiset polut isäntäkoneessa. Skripti liittää ne konttiin vain luku -tilassa. Suorassa `docker run` -komennossa lisää muiden asetusten rinnalle esimerkiksi seuraavat age-asetukset:

   ```sh
   --mount type=bind,src=/suojattu/taisto-oauth.json,dst=/run/secrets/drive-oauth.json,readonly \
   --mount type=bind,src=/suojattu/taisto-age-recipient.txt,dst=/run/secrets/drive-age-recipient.txt,readonly \
   -e BACKUP_OAUTH_FILE=/run/secrets/drive-oauth.json \
   -e BACKUP_AGE_RECIPIENT_FILE=/run/secrets/drive-age-recipient.txt
   ```

   AES-asennuksessa korvaa age-tiedoston liitos AES-avaimen liitoksella ja käytä `BACKUP_KEY_FILE`-muuttujaa. Tarkista, että palvelukäyttäjällä on lukuoikeus liitettyihin tiedostoihin. Älä sijoita tunnuksia tai avaimia Git-repoon tai jaettuun tietokantahakemistoon.

   **Seuraavat päivitykset:** `scripts/update-docker.sh` tunnistaa nykyisen kontin vakioihin kohdepolkuihin liitetyt vain luku -tiedostot. Käytä AES-avaimelle polkua `/run/secrets/drive-backup.key` ja ulkoiselle Taisto-avaimelle polkua `/run/secrets/taisto-secrets.key`. Poikkeavat liitokset tai yritys vaihtaa käytössä oleva avaintiedosto eri tiedostoon keskeyttävät päivityksen.

#### Ylläpitonäkymä ja ajastus

Kirjaudu ylläpitäjänä ja avaa **Asetukset → Drive-varmuuskopiot**. Anna kansion tunniste (Drive-osoitteessa `/folders/`-osan jälkeen), tallenna ja valitse **Varmista nyt**. Odota onnistunutta tulosta: pyynnön hyväksyminen ei vielä tarkoita valmista kopiota. Taisto tarkistaa Drivestä tiedoston nimen, kohdekansion, koon ja tarkisteet, myös SHA-256:n.

**Varmistushistoria** näyttää 30 uusinta Taiston kirjaamaa tulosta paikallista aikaa. Kantaan jää enintään 100 tulosta. Näet varmistuksen syyn, kohteen, tiedostonimen, koon, Taiston ja tietokannan versiot, audit-rivien määrän, Taisto-avaimen mukanaolon sekä **salatun tiedoston SHA-256:n**, kun tiedot ovat saatavilla. Migraatio 17 tuo aiemmasta versiosta viimeisimmän onnistuneen Drive-varmistuksen nimen ja ajan. Lista ei seuraa tiedostojen myöhempiä muutoksia tai poistoja Drivessä. Historiaraja ei poista varmuuskopiotiedostoja.

Migraatiosta 18 alkaen **Tiedostot paketissa** näyttää uuden varmistuksen tiedostonimet. **Palautuksessa luotavat tiedostot** näyttää erikseen, mitä `--restore-runtime` muodostaa kyseisen kopion `recovery.json`-tiedoista. Esimerkiksi `drive-oauth.json` näkyy vain, jos tunnukset varmistettiin. Historiaan tallennetaan nimet, ei tiedostojen sisältöä tai palvelimen polkuja. Vanhoista varmistuksista näytetään vain tiedossa olevat tiedostot.

Manuaalinen varmistus toimii ilman ajastustakin. Kun ajastus on käytössä, Taisto varmistaa päivittäin klo **03.00 Suomen aikaa**. Katkon tai kesäaikasiirtymän vuoksi väliin jäänyttä ajoa yritetään saman päivän aikana klo 03:n jälkeen. Epäonnistunutta ajoa yritetään uudelleen aikaisintaan 15 minuutin kuluttua.

#### Varmistus komentoriviltä

```bash
docker exec taisto node scripts/backup.cjs --output-dir /usr/src/database/backups
```

`--output-dir`-valitsimen voi jättää pois: oletuskohde on SQLite-tiedoston rinnalla oleva `backups/`, tavallisessa Docker-asennuksessa isäntäkoneen `/home/taisto/database/backups/`. Käytä pysyvää, vain palvelukäyttäjän käytettävissä olevaa hakemistoa. Komento ja päivitysskripti tallentavat paikallisen salatun kopion ja lähettävät sen myös Driveen, kun kohdekansio ja tunnukset on määritetty. Paikallinenkin varmistus edellyttää julkista age-avainta tai AES-avainta. Tarkista komennon paluuarvo, tulostettu tiedostonimi ja SHA-256. Siirrä kopio myös toiselle laitteelle ja seuraa vapaata levytilaa.

#### Palautus Docker-kuvasta ja varmuuskopiosta

Tarvitset turvallisella palautuskoneella salatun arkiston, **erillisen purkuavaimen** ja kuvan, joka tukee arkiston muotoa. Lataa tiedosto ja vertaa `sha256sum /suojattu/kopio.tar.age` -tulosta etukäteen tallennettuun tarkisteeseen. Ero tarkoittaa, ettei tiedostoa pidä käyttää. Käytä tarkistetta salatusta tiedostosta, ei puretusta tietokannasta.

Alla oleva Linux/Bash-esimerkki käyttää uutta palautustyökalua ilman verkkoa. Aja muuna kuin rootina. Anna julkaistun palautuskuvan tarkka versio (ei `latest`), vaihda lähtötiedostojen polut ja pidä kohde uutena, tyhjänä hakemistona. Docker-kuva sisältää tarvittavat työkalut. Jos ajat komennot ilman Dockeria, tarvitset Node 24:n, `tar`-ohjelman ja age-kopioihin myös `age`-ohjelman.

```bash
set -eu
umask 077
read -rp "Palautustyökalun sisältävä versio ilman v-etuliitettä: " TAISTO_VERSION
IMAGE="ghcr.io/koodinikkarit/taisto2:${TAISTO_VERSION:?}"
docker pull "$IMAGE"
read -rp "Arkiston luotettava SHA-256 (64 heksamerkkiä): " ARCHIVE_SHA256
RESTORE_DIR=$(mktemp -d /suojattu/taisto-restore.XXXXXXXX)
docker run --rm --network none --user "$(id -u):$(id -g)" \
  --mount type=bind,src=/suojattu/kopio.tar.age,dst=/in/archive,readonly \
  --mount type=bind,src=/suojattu/taisto-age-identity.txt,dst=/in/identity,readonly \
  --mount "type=bind,src=$RESTORE_DIR,dst=/restore" \
  --entrypoint node "$IMAGE" scripts/restore-drive-backup.cjs \
  --archive /in/archive --identity /in/identity --sha256 "${ARCHIVE_SHA256:?}" \
  --output /restore/taisto.sqlite --restore-runtime
```

AES-kopiossa vaihda lähtötiedostoksi `.tar.enc`, liitä alkuperäinen 32 tavun AES-avain age-avaimen sijasta ja korvaa `--identity /in/identity` valitsimella `--key /in/identity`. Yksityinen age-avain kuuluu vain palautustyökalulle, ei käynnissä olevalle Taistolle.

Työkalu tarkistaa arkiston tarkisteen, salauksen, SQLite-kannan eheyden sekä uuden paketin tietokantatiivisteen, migraatioversion ja audit-rivien määrän. Se ei korvaa olemassa olevia tiedostoja. Hakemistoon (`0700`) palautuvat seuraavat tiedostot (`0600`):

- `taisto.sqlite` ja mukana ollut `taisto-secrets.key`.
- **Vain valitsimella `--restore-runtime`:** `taisto.env` Dockerin `--env-file`-käyttöön, `backup-info.json` varmistuksen tiedoille, `audit-recent.json` lokiyhteenvedolle sekä mahdolliset `drive-oauth.json` ja `drive-age-recipient.txt`. Tunnukset ovat nyt selväkielisiä. Älä suorita `taisto.env`-tiedostoa komentotulkissa.

**Ennen palvelun käynnistystä:** tarkista `backup-info.json`. Käytä sovellukselle paketin tietokantaa vastaavaa versiota; `pre-update`-kopio voi olla vanhemmasta sovellusversiosta kuin sen tehnyt palautustyökalu. Pidä uuden palvelun tietokanta erillään palautushakemiston tunnuksista ja vanhan asennuksen WAL/SHM-tiedostoista. Älä käytä olemassa olevaa hakemistoa. Testaa eristyksissä ennen verkon avaamista, sillä matriisi-, ajastus-, Telegram- ja Drive-asetukset ovat alkuperäiset.

Esimerkki käyttöönotosta tarkistuksen jälkeen, kun käytössä ovat age, Drive ja erillinen Taisto-avain. Pysäytä vanhat kirjoittavat palvelut ensin ja säilytä niiden hakemisto. Jätä puuttuvien tiedostojen liitokset ja vastaavat `-e`-valitsimet pois. Sovita portti ja nimi omaan ympäristöön.

```bash
read -rp "Palautettavan sovelluksen versio ilman v-etuliitettä: " APP_VERSION
DB_DIR=$(mktemp -d /home/taisto/database-restored.XXXXXXXX)
install -m 0600 "$RESTORE_DIR/taisto.sqlite" "$DB_DIR/taisto.sqlite"
docker run -d --name taisto-restored -p 127.0.0.1:1337:80 \
  --user "$(id -u):$(id -g)" --security-opt=no-new-privileges \
  --env-file "$RESTORE_DIR/taisto.env" \
  --mount "type=bind,src=$DB_DIR,dst=/usr/src/database" \
  --mount "type=bind,src=$RESTORE_DIR/taisto-secrets.key,dst=/run/secrets/taisto-secrets.key,readonly" \
  --mount "type=bind,src=$RESTORE_DIR/drive-oauth.json,dst=/run/secrets/drive-oauth.json,readonly" \
  --mount "type=bind,src=$RESTORE_DIR/drive-age-recipient.txt,dst=/run/secrets/drive-age-recipient.txt,readonly" \
  -e TAISTO_SECRET_KEY_FILE=/run/secrets/taisto-secrets.key \
  -e BACKUP_OAUTH_FILE=/run/secrets/drive-oauth.json \
  -e BACKUP_AGE_RECIPIENT_FILE=/run/secrets/drive-age-recipient.txt \
  "ghcr.io/koodinikkarit/taisto2:${APP_VERSION:?}"
```

Tarkista kirjautuminen ja laiteasetukset, varmista että Drive-valtuutus on voimassa ja tee uusi varmistus. Säilytä liitetyt tiedostot pysyvästi suojattuina. Esimerkin seuraavalla päivityskerralla anna `TAISTO_CONTAINER_NAME=taisto-restored` ja `TAISTO_DATABASE_DIR="$DB_DIR"`.

### Audit-loki

Tavalliset toimintotapahtumat kirjataan kuten ennenkin. Toistuvista luvattomista tai anonyymeistä hylkäyksistä tallennetaan rajattu otos ilman pyyntökehoa, eikä näitä otoksia lähetetä Telegramiin. Otoksille on oma 1 024 rivin yläraja myös silloin, kun lokin ikään perustuva poisto on pois käytöstä.

SQLite-tietokannan `audit_logs`-tauluun kirjataan muuttavat REST-pyynnöt, GraphQL-mutaatiot, API-avainasetusten muutokset, kirjautumisyritykset sekä käyttöliittymän WebSocketilla tekemät video- ja KVM-ohjaukset. Merkintä sisältää UTC-aikaleiman, toiminnon, kohteen, tekijän tai API-avaimen tunnisteen, IP-osoitteen ja onnistumistilan. Kun selaimessa on voimassa oleva käyttäjäistunto, myös anonyymisti sallitut REST-, GraphQL- ja WebSocket-toiminnot kirjataan kyseisen käyttäjän tekemiksi. Nimenomaisesti API-avaimella tehty pyyntö kirjataan edelleen API-avaimelle. API-avaimia, salasanoja ja Authorization-otsakkeita ei tallenneta.

Lokit näkyvät sivulla **Asetukset → Audit-loki** paikallisessa ajassa. Näkymä näyttää 200 uusinta suodatukseen sopivaa tapahtumaa. Lokia voi suodattaa vapaalla haulla, toiminnolla, onnistumistilalla, tekijätyypillä ja paikallisessa ajassa annetulla aikavälillä. Säilytysaika asetetaan ympäristömuuttujalla `TAISTO_AUDIT_RETENTION_DAYS`; oletus on `90` päivää ja arvo `0` estää automaattisen poistamisen. Sallitut arvot ovat kokonaislukuja väliltä 0–3650. Vanheneminen lasketaan tietokantaan tallennetusta UTC-ajasta. Audit-loki säilyy `database/taisto.sqlite`-tiedostossa muun pysyvän datan kanssa, eikä sitä sisällytetä JSON-vientiin.

Docker-esimerkki: `docker run -e TAISTO_AUDIT_RETENTION_DAYS=30 ...`

### Siirtyminen database.json-tiedostosta SQLiteen

Nykyisen SQLite-tietokannan täydellinen rakenne on tiedostossa [`backend/storage/schema.sql`](backend/storage/schema.sql). Se toimii luettavana skeemakuvauksena ja sillä voi alustaa uuden tyhjän SQLite-tietokannan. Sovelluksen käyttämät versioidut päivitysmigraatiot ovat edelleen `backend/storage/SqliteStorage.js`-tiedostossa ja ne suoritetaan automaattisesti käynnistyksen yhteydessä.

Jos `database/taisto.sqlite` ei ole vielä alustettu mutta `database/database.json` löytyy, sovellus tuo JSON-tietokannan automaattisesti SQLiteen ennen palvelimen käynnistymistä, kun alla kuvatut palautuksen suojausvaatimukset täyttyvät. Tuonti tehdään yhdessä tietokantatransaktiossa ja alkuperäisestä JSON-tiedostosta luodaan aikaleimattu `database.pre-sqlite-backup.*.json`-varmuuskopio. Vanhaa JSON-tiedostoa ei poisteta.

Migraation voi tehdä myös erikseen:

```powershell
npm run db:migrate
```

Omien polkujen käyttö:

```powershell
npm run db:migrate -- --json B:\database.json --sqlite B:\database\taisto.sqlite
```

SQLite-tietokannasta voi tehdä **osittaisen JSON-viennin**. Se ei korvaa täyttä Drive-varmistusta eikä sisällä `taisto-secrets.key`-avainta:

```powershell
npm run db:export-json
npm run db:export-json -- --sqlite B:\database\taisto.sqlite --output B:\backup\database.json
```

JSON-vienti sisältää sovelluksen asetusten ja API-avainten lisäksi käyttäjät ja niiden salasanatiivisteet. API-avaimia sisältävä vienti käyttää muotoa `taistoBackup.version = 2`, ja avaimet on salattu. Muu sisältö on luettavissa, joten suojaa myös vientitiedosto. Istunnot ja audit-loki eivät sisälly vientiin. Jos varmuuskopiossa ei ole admin-käyttäjää, `TAISTO_PASSWORD` on asetettava palautuksessa; salasanaa ei tallenneta varmuuskopioon. Näin toimitaan myös silloin, kun vientikomento suoritetaan erillisessä prosessissa ilman tuotannon ympäristösalasanaa. Jos haluat nimenomaisesti palauttaa käyttäjättömän varmuuskopion anonyymiksi, voit asettaa `TAISTO_ALLOW_UNPROTECTED_BACKUP_RESTORE=true` palautuksen ajaksi. Lisäksi palvelimen anonyymi käynnistys vaatii `TAISTO_ALLOW_ANONYMOUS=true`. Mock-käynnistyskomennot asettavat nämä automaattisesti. Varmuuskopion käyttäjät tuodaan vain alustettaessa tyhjää tietokantaa, ja aiemmat istunnot mitätöityvät.

Kirjautumisyrityksiä ja Basic-tunnistautumista rajoitetaan sovellusprosessissa: enintään 20 yritystä minuutissa samasta osoitteesta ja 200 yhteensä sekä neljä yhtäaikaista tarkistusta. Rajoitus nollautuu uudelleenkäynnistyksessä eikä ole jaettu usean palvelininstanssin kesken. Salasanan vaihto mitätöi käyttäjän kaikki istunnot ja uloskirjautuminen kyseisen istunnon. Päivitys tähän versioon kirjaa aiemmat istunnot ulos.

Vanhat JSON-tiedostot, jotka on luotu ennen käyttäjien varmistustukea, eivät sisällä käyttäjiä eikä niistä voi päätellä, oliko kirjautuminen käytössä. Vanhan JSONin tuonti pysähtyy oletuksena, ellei `TAISTO_PASSWORD` ole asetettu. Luo käyttäjät uudelleen ennen palvelun avaamista verkkoon. Jos haluat nimenomaan tuoda vanhan tiedoston ilman kirjautumissuojausta, voit erikseen asettaa `TAISTO_ALLOW_UNPROTECTED_LEGACY_IMPORT=true` tuonnin ajaksi. Tämä sallii vain tuonnin. Palvelimen käynnistys ilman käyttäjiä ja salasanaa vaatii lisäksi asetuksen `TAISTO_ALLOW_ANONYMOUS=true`.

Käytä täydelliseen varmistukseen mieluiten Drive-varmistusta. Jos kopioit tietokantahakemiston itse, pysäytä palvelin ensin ja varmista myös mahdollinen ulkoinen `TAISTO_SECRET_KEY_FILE`. Säilytä kopio salattuna.

### Näyttöryhmät

**Asetukset → Näyttöryhmät** -sivulla voidaan luoda ryhmä saman matriisin output-porteista sekä muokata myöhemmin ryhmään kuuluvia näyttöjä. Ryhmälle voidaan sallia kaikki matriisin inputit tai vain erikseen valitut inputit, kuten Kaavioissa. Suoritus valitulla inputilla vaihtaa kaikki ryhmän outputit siihen. Taisto lähettää yhden TCP-komennon outputtia kohden 10 ms välein ja pyytää lopuksi matriisilta tilapäivityksen. Ryhmän REST-rajapinta on `/rest/con-groups`; tarkat pyynnöt ovat [REST_API.md](REST_API.md)-tiedostossa ja OpenAPI-kuvauksessa.

## Deployment

Helm-julkaisu löytyy hakemistosta `deployment/`. Ympäristökohtaiset asetukset ovat tiedostossa `deployment/values.yaml`. Voit ottaa ylläpitäjän aloitustunnuksen käyttöön viittaamalla olemassa olevaan Kubernetes Secretiin samalla nimiavaruudella, esimerkiksi `--set adminPasswordSecret.name=taisto-admin`. Salasanan oletusavain Secretissä on `TAISTO_PASSWORD`; tarvittaessa vaihda se asetuksella `adminPasswordSecret.key`. Tyhjä asennus tarvitsee tämän salasanan tai tietoisen valinnan `allowAnonymous=true`. Sovita `runAsUser` ja `runAsGroup` tietokantahakemiston omistajaan. Ulkoisen salausavaimen voi liittää asetuksilla `encryptionKeySecret.name` ja `encryptionKeySecret.key` (oletus `taisto-secrets.key`).
