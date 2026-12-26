<!-- fi -->
# Apua

## Valitse tehtävä

- **Listojen järjestys:** Nimet ovat oletuksena aakkosjärjestyksessä. Avaa **Painota järjestystä**, anna tärkeälle kohteelle esimerkiksi paino 10 ja valitse **Tallenna**. Suurin paino näkyy ensin, oletus on 0 ja tasatilanteessa ratkaisee nimi. **Palauta A–Ö** poistaa näkyvien kohteiden painot. Lähteiden painot ovat yhteiset eri näkymissä.
- **Kaavioiden järjestys:** Vedä riviä vasemman reunan pistekahvasta tai valitse kahva sarkaimella ja paina ↑ tai ↓. Järjestys tallentuu automaattisesti omalle tunnuksellesi. Ilman kirjautumista se säilyy vain tässä selaimessa.
- **Yksi näyttö:** Avaa **Kaaviot** ja valitse kaavio. Luettelossa näet näyttöjen määrän ja enintään kolmen näytön nimet. Tarkista näytön numero ja nimi. Valinta kohdassa **Vaihda lähde** lähettää komennon heti. **Aktiivinen lähde** näyttää viimeksi tunnetun lähteen numeron ja nimen.
- **Sama lähde usealle näytölle:** Avaa **Näyttöryhmät** ja tarkista ryhmän näytöt. **Aktiivinen lähde** kertoo, mitä näytöillä näkyy. **Eri lähteitä** tarkoittaa, ettei kaikille näytöille ole tiedossa samaa lähdettä. Valitse uusi lähde ja paina **Suorita**. Pelkkä valinta ei vaihda kuvaa. Esimerkiksi **2/7 valitulla lähteellä** tarkoittaa, että kaksi ryhmän seitsemästä näytöstä käyttää jo valitsemaasi lähdettä.
- **Tallennetut kytkennät:** Avaa **Oletustilat**. Tarkista tilan nimen alla näkyvä matriisi ja paina **Suorita**. Saman oletustilan tai näyttöryhmän painiketta voi käyttää uudelleen kahden sekunnin kuluttua.

## Promode

Jos kirjautuminen on käytössä, kirjaudu sisään. Avaa **Promode** ja valitse matriisi.

- **Matriisi:** Etsi näytön rivi ja lähteen sarake. Napsauta niiden leikkauskohtaa vasemmalla hiiren painikkeella videota varten tai oikealla KVM-yhteyttä varten. Jos kyseinen yhteys on jo aktiivinen, sama painike katkaisee sen.
- **Pikavalinta:** Valitse näyttö kohdasta **Output**, valitse **Video** tai **KVM** ja napauta lähdettä. Tämä toimii myös kosketusnäytöllä.
- **Päivitä tilanne:** Pyydä matriisilta uudet tilatiedot. Ruudukossa oranssi **Video** ja punainen **KVM** ilmaisevat yksittäisen yhteyden. Vihreä **Video + KVM** tarkoittaa, että molemmat ovat aktiivisia.

## Navigointi ja asetukset

Taisto-logo vie takaisin kaavioluetteloon. Puhelimessa päävalikko avautuu oikeasta yläkulmasta. Asetuksissa voit vaihtaa sivua napauttamalla nykyisen sivun nimeä, esimerkiksi **Asetukset / Matriisit**.

- **Laitteet ja ohjaus:** Yhdistä laite kohdassa **Matriisit → Yhdistä uusi matriisi**. Avaa laitteen asetukset sen nimestä. Täällä määrität myös kaaviot, näyttöryhmät, oletustilat, ajastimet ja lukot sekä tykin asetukset.
- **Hallinta:** Käyttäjät, audit-loki ja käännökset.
- **Integraatiot:** API-avaimet, Telegram ja Drive-varmuuskopiot.

Jos **Asetukset** ei näy, kirjaudu ylläpitäjänä. Voit vaihtaa kielen yläpalkin valikosta.

## Linkit ja tuki

Projektin lähdekoodi: [GitHub / koodinikkarit / Taisto2](https://github.com/koodinikkarit/Taisto2)

Muutokset: [Changelog](https://github.com/koodinikkarit/Taisto2/blob/master/CHANGELOG.md)

Tuki: [atk-tuki@turunhelluntaisrk.fi](mailto:atk-tuki@turunhelluntaisrk.fi)

Rajapintadokumentaatio: [API-dokumentaatio](/api-docs)

## Chrome-lisäosa

[Lataa Taisto Chrome -lisäosa (ZIP)](/static/taisto-chrome-extension.zip)

**Kaaviot** ohjaa yksittäisiä näyttöjä ja **Näyttöryhmät** vaihtaa valittuun ryhmään kuuluvien näyttöjen lähteen kerralla. **Tykki** näyttää virtatilan ja aktiivisen lähteen sekä ohjaa virtaa, kuvalähdettä, pysäytystä ja pimennystä suoraan lisäosasta. Ota tykin hallinta käyttöön Taistossa. Valitse lisäosan avaimelle **Asetukset → API-avaimet → Oikeudet → Lue virtatila ja aktiivinen lähde** sekä haluamasi tykin komennot. Anonyymi käyttö ei mahdollista tykin ohjausta.

Pura ZIP, avaa Chromessa `chrome://extensions`, kytke **Kehittäjätila** ja valitse **Lataa pakkaamaton**. Valitse purettu kansio, jonka juuressa on `manifest.json`. Määritä lisäosassa Taiston osoite ja tarvittaessa API-avain. Anna avaimelle **Kytke video** kaavioita ja **Suorita näyttöryhmä** näyttöryhmiä varten. Avain säilyy vain selaimen istunnon ajan. Ilman avainta vaihto onnistuu vain, jos matriisin anonyymi ohjaus on väliaikaisesti sallittu. Sisäverkon HTTP-yhteys ei salaa avainta. ZIP sisältyy tagijulkaisun Docker-imageen ja GitHub Releaseen.

Paikallisessa lähdekoodikäynnistyksessä latauslinkki toimii vain, jos ZIP on erikseen luotu `public`-kansioon. Kehityksessä Chromelle voi osoittaa suoraan projektin `chrome-extension`-kansion.

Vaihtokomennon lähetyksen jälkeen lisäosa seuraa Taiston viimeksi tuntemaa tilaa. Rajapinta ei kerro tilan ikää, joten vastaava tila ei takaa tuoretta laitevahvistusta.

## Bitfocus Companion

[Lataa Taisto Companion -moduuli (ZIP)](/downloads/taisto-companion.zip)

Pura ZIP-tiedosto ja valitse Companionissa **Settings → Modules → Install module from local folder**. Moduulin asetuksiin annetaan Taisto-palvelimen osoite, portti ja Asetukset-sivulla luotu REST API-avain. Anna avaimelle **Kytke video** ja **Suorita näyttöryhmä**, jos käytät näitä toimintoja. Companionin suorat projektorikomennot käyttävät sen omia projektoriasetuksia.

## Tykki

Avaa yläpalkista **Tykki** (`/projector`). Näet virtatilan ja aktiivisen kuvalähteen ilman kirjautumista. Voit vain katsella tietoja, kunnes kirjaudut sisään.

Kirjaudu käyttäjänä tai ylläpitäjänä, kun haluat vaihtaa tuloa, pysäyttää tai pimentää kuvan tai ohjata virtaa. Virtapainikkeessa lukee tykin ilmoittaman tilan mukaan **Käynnistä** tai **Sammuta**. Jos tilaa ei tiedetä eikä erillisiä virtakoodeja ole määritetty, painikkeessa lukee **Vaihda virtatilaa**. Tarkista tila ennen vahvistamista. Selain ei lähetä ohjauskomentoja itsestään.

Vain ylläpitäjä voi määrittää tykin kohdassa **Asetukset → Tykki**. Käytä Companionin projektoriasetuksista laitteen osoitetta, porttia ja ohjauspolkua. Osoitteen pitää toimia Taisto-palvelimelta.

## Telegram

Luo botti [BotFatherilla](https://t.me/BotFather), lisää sen token sivulla **Asetukset → Telegram** ja ota botti käyttöön. Odota yhteystilaksi **Yhdistetty**, lähetä botille yksityisviestinä `/id`, lisää saatu numeerinen käyttäjätunniste asetusten sallittujen listaan ja tallenna. Useat tunnisteet erotetaan pilkuilla. Tyhjä sallittujen lista estää muut komennot. Ohjauskomennot toimivat vain sallittujen käyttäjien yksityisviesteissä.

`/status [sivu]` listaa matriisit (ei yhteystilaa), `/oletustilat [sivu]` listaa oletustilat ja `/suorita ID` suorittaa oletustilan. `/nayttoryhmat [sivu]` listaa ryhmät, `/inputit RYHMA_ID [sivu]` ryhmän sallitut input-ID:t ja `/ryhma RYHMA_ID INPUT_ID` vaihtaa ryhmän lähteen. Käytä listauksen input-ID:tä, ei porttinumeroa. Kytkentöjen hyväksyminen kertoo komentojen jonotuksesta, ei matriisin laitevahvistuksesta. Botti ohittaa käynnistyessä jonossa olevat viestit eikä tee yli kaksi minuuttia viivästyneitä vaihtoja.

Audit-ilmoitukset voi ottaa erikseen käyttöön ja ohjata haluttuun keskusteluun chat ID:n avulla. Bottitoken säilytetään salattuna SQLite-tietokannassa, mutta sitä ei näytetä asetuksissa. Telegram-asetukset eivät sisälly normaaliin JSON-vientiin, ja ne on määritettävä uudelleen JSON-palautuksen jälkeen. Suojaa tietokanta ja sen varmuuskopiot sekä asetussivu kirjautumisella; älä jaa tokenia.

Valitse ilmoituksille luotettu keskustelu. Sekä ilmoituksesta että kohdasta **Asetukset → Audit-loki** näet tekijän ja Taiston havaitseman lähde-IP:n, kun ne ovat tiedossa. Telegram-komennosta näet lähettäjän Telegram-tunnisteen, mutta et IP-osoitetta: Telegram ei välitä sitä botille.

Sivulla **Asetukset → Telegram** voit antaa sallitulle tunnisteelle oman nimen, kuten *Salioperaattori*. Nimen muuttaminen tai tyhjentäminen vaikuttaa vain tuleviin lokimerkintöihin ja ilmoituksiin. Nimi ei anna käyttöoikeutta: sen ratkaisee aina numeerinen Telegram-tunniste.

## Drive-varmuuskopiot

Kirjaudu ylläpitäjänä ja avaa **Asetukset → Drive-varmuuskopiot**. Tarkista varmistuksen tilasta Google OAuth -tunnukset ja uusien varmuuskopioiden salaus. Anna yksityisen Drive-kansion tunniste, tallenna ja valitse **Varmista nyt**. Tarkista onnistumisaika ja tiedostonimi; hyväksytty pyyntö ei vielä ole valmis varmistus. Päivittäinen ajo klo 03.00 Suomen aikaa valitaan erikseen.

Manuaalinen ja ajastettu varmistus sisältävät koko tietokannan, myös käyttäjät ja audit-lokin. Kun Taiston tunnusten salausavain on käytössä, se tallentuu nimellä `taisto-secrets.key` samaan salattuun pakettiin (`.tar.age` tai `.tar.enc`). Jos avain puuttuu tai on väärä ja kannassa on salattuja tunnuksia, varmistus keskeytyy. Vanhat `.sqlite.age`- ja `.sqlite.enc`-kopiot sisältävät vain tietokannan.

Säilytä palautukseen tarvittava yksityinen **age**-avain erillään palvelimesta ja Drivestä. **AES**-kopion purkuun tarvitaan alkuperäinen AES-avain. Uudet paketit sisältävät myös Drive-tunnukset ja käynnistysasetukset. Säilytä vanhojen kopioiden tarvitsemat avaimet ja asetukset. Varmistushistoriasta näet SHA-256-tarkisteen, tiedostokoon, migraatioversion sekä päivitystä edeltävät ja seuraavat kopiot. Katso README-tiedoston kohta **Drive-varmuuskopiot**.

## Audit-loki

**Asetukset → Audit-loki** näyttää REST- ja käyttöliittymämuutokset, matriisin video- ja KVM-ohjaukset, API-avaimen nimen, lähdeosoitteen sekä pyynnön onnistumisen. Säilytysaika asetetaan palvelimen ympäristömuuttujalla `TAISTO_AUDIT_RETENTION_DAYS`; oletus on 90 päivää ja arvo `0` estää automaattisen poistamisen. Ajat näytetään selaimen paikallisessa ajassa. Salasanoja tai API-avainten sisältöä ei tallenneta lokiin.

## Käyttäjät

Admin hallitsee käyttäjiä sivulla **Asetukset → Käyttäjät**. Jos tietokannassa ei vielä ole käyttäjiä, aseta `TAISTO_PASSWORD` palvelimella ja kirjaudu aloitustunnuksella. `admin` voi muuttaa asetuksia, kun taas `user` voi käyttää kaavioita, näyttöryhmiä, oletustiloja ja Promodea ilman pääsyä asetuksiin. Viimeistä tietokannan adminia ei voi poistaa tai muuttaa käyttäjäksi ilman korvaavaa ympäristötunnusta. Ilman adminia tai salasanaa palvelin ei käynnisty, ellei käyttäjättömässä asennuksessa erikseen sallita anonyymitilaa (`TAISTO_ALLOW_ANONYMOUS=true`). Käyttäjähallinta ja Telegram eivät ole siinä käytössä.

## Ongelmien ratkaisu

- **Lähde puuttuu valikosta:** Pyydä ylläpitäjää tarkistamaan kaavion näytölle tai näyttöryhmälle sallitut lähteet.
- **Katkaistu:** Tarkista matriisin osoite, portti ja verkkoyhteys palvelimelta. Taisto yrittää yhdistää uudelleen.
- **Tila ei tiedossa:** Tarkista selaimen yhteys Taistoon. Tämä ilmoitus ei yksin tarkoita, että matriisi on irti verkosta.

Ilmoita tukipyynnössä sivun alareunasta löytyvä versio ja koontitunniste. Tämän version muutosloki avautuu alta kohdasta **Changelog**.

<!-- en -->
# Help

## Choose a task

- **List order:** Names are alphabetical by default. Open **Set priorities**, give an important item a priority such as 10 and select **Save**. Higher numbers appear first, with names breaking ties. The default is 0. **Reset to A–Z** clears priorities for the items shown. Source priorities apply across views.
- **Reorder diagrams:** Drag the dotted handle on the left of a row, or focus it with Tab and press ↑ or ↓. Your order is saved automatically to your account. When signed out, it is saved only in this browser.
- **One display:** Open **Diagrams** and select a diagram. The list shows the display count and up to three display names. Check the display number and name. Selecting an input under **Change source** sends the command immediately. **Active source** shows the last known input number and name.
- **One source for several displays:** Open **Output groups** and check the displays in the group. **Active source** shows the current source, or **Multiple sources** if the displays do not report a shared source. Select a source and press **Execute**. Selecting a source alone does not switch the displays. For example, **2/7 on selected source** means two of the seven displays already use the source you selected.
- **Saved connections:** Open **Default states**. Check the matrix name below the preset name and press **Execute**. Wait two seconds before running the same default state or output group again.

## Promode

Sign in if authentication is enabled. Open **Promode** and select the matrix you want to control.

- **Matrix:** Find the display row and source column. Left-click the cell to switch video or right-click to switch KVM. Clicking an active connection with the same mouse button disconnects it.
- **Quick select:** Choose the display under **Output**, select **Video** or **KVM**, then tap the source. This also works on a touchscreen.
- **Refresh status:** Request an update from the matrix. Amber **Video** and red **KVM** indicate individual connections. Green **Video + KVM** means both are active.

## Navigation and settings

Select the Taisto logo to return to the diagram list. On a phone, open the main menu in the top right. In Settings, tap the current page name, such as **Settings / Matrices**, to switch sections.

- **Devices and controls:** Select **Matrices → Connect a new matrix** to add a device. Select a matrix name to open its settings. This section also contains the projector, diagrams, output groups, default states, timers and locks.
- **Administration:** Users, audit log and translations.
- **Integrations:** API keys, Telegram and Drive backups.

If **Settings** is missing, sign in as an administrator. Use the language selector in the main menu to switch languages.

## Links and support

Project source code: [GitHub / koodinikkarit / Taisto2](https://github.com/koodinikkarit/Taisto2)

Changes: [Changelog](https://github.com/koodinikkarit/Taisto2/blob/master/CHANGELOG.md)

Support: [atk-tuki@turunhelluntaisrk.fi](mailto:atk-tuki@turunhelluntaisrk.fi)

API reference: [API documentation](/api-docs)

## Chrome extension

[Download the Taisto Chrome extension (ZIP)](/static/taisto-chrome-extension.zip)

Use **Diagrams** to control individual displays or **Output groups** to switch every display in a group to the same source. **Projector** shows power and the active source, and lets you control power, switch inputs, freeze or blank the picture inside the extension. Enable the projector in Taisto and grant the extension’s API key permission to read projector status and send the commands you need under **Settings → API keys → Permissions**. Anonymous access cannot control the projector.

Extract the ZIP, open `chrome://extensions` in Chrome, enable **Developer mode**, and select **Load unpacked**. Choose the extracted folder containing `manifest.json`. Enter the Taisto server address and, if needed, a REST API key. Grant **Connect video** for diagrams and **Execute output group** for groups. The key is stored only for the browser session. Switching without a key requires temporarily enabled anonymous matrix control. HTTP on a local network does not encrypt the key. The ZIP is included in tag-release Docker images and GitHub Releases.

For a local source checkout, the download link works only if the ZIP has separately been created in `public`. During development, select the project's `chrome-extension` folder directly.

After sending a switch command, the extension monitors the last state known to Taisto. The API does not provide its age, so a matching state does not guarantee a fresh device confirmation.

## Bitfocus Companion

[Download the Taisto Companion module (ZIP)](/downloads/taisto-companion.zip)

Extract the ZIP and select **Settings → Modules → Install module from local folder** in Companion. Configure the Taisto server address, port and a REST API key created in Settings. Grant **Connect video** and **Execute output group** if you use those actions. Companion's direct projector commands use its own projector settings.

## Projector

Open **Projector** (`/projector`) in the top navigation to see the reported power and active source without signing in. The page is read-only until you sign in.

Sign in as a user or admin to switch inputs, freeze or blank the picture, or control power. The power button says **Turn on** or **Turn off** based on the state reported by the projector. If the state is unknown and no separate power codes are configured, it says **Toggle power**. Check the state before confirming. Opening the page never sends a control command.

Only an admin can configure the device under **Settings → Projector**. Use the projector host, port and control path from Companion, and make sure the Taisto server can reach that address.

## Telegram

Create a bot with [BotFather](https://t.me/BotFather), enter its token under **Settings → Telegram**, and enable the bot. Wait for the status to show **Connected**, send `/id` to the bot in a private message, add the returned numeric user ID to the allowed users in settings, and save. Separate multiple IDs with commas. An empty allowlist blocks other commands. Control commands work only in private messages from allowed users.

`/status [page]` lists matrices (not their connection status), `/oletustilat [page]` lists default states, and `/suorita ID` executes one. `/nayttoryhmat [page]` lists groups, `/inputit GROUP_ID [page]` lists their allowed input IDs, and `/ryhma GROUP_ID INPUT_ID` switches the group to an input. Use the input ID from the listing, not the port number. A successful command means switching requests were queued, not that the matrix confirmed them. The bot skips messages queued at startup and does not execute switching commands delayed by more than two minutes.

Audit notifications can optionally be sent to a specified chat ID. The bot token is encrypted in SQLite, but is not displayed in settings. Telegram settings are excluded from normal JSON exports and must be configured again after a JSON restore. Protect the database and its backups and secure settings with sign-in; never share the token.

Choose a trusted chat. Both the notifications and **Settings → Audit log** show who performed the action and the source IP seen by Taisto, when known. For Telegram commands, the sender’s Telegram ID is available, but Telegram does not provide the sender’s IP address to the bot.

Under **Settings → Telegram**, you can give an allowed ID a name such as *Room operator*. Changing or clearing the name affects only future audit entries and notifications. A name does not grant access: only the numeric Telegram ID does.

## Drive backups

Sign in as an administrator and open **Settings → Drive backups**. Check the Google OAuth credentials and the encryption format for new backups under Backup status. Enter a private Drive folder ID, save, and select **Back up now**. Check the time and filename of the last successful backup; an accepted request does not mean the upload has finished. Enable the daily 03:00 Helsinki-time schedule separately.

Manual and scheduled backups contain the full database, including users and the audit log. When a Taisto credential key is in use, the encrypted archive (`.tar.age` or `.tar.enc`) also contains `taisto-secrets.key`. If encrypted credentials exist and the key is missing or incorrect, the backup stops. Legacy backups (`.sqlite.age` or `.sqlite.enc`) contain only the database.

Keep the private **age** identity for recovery off the server and outside Drive. **AES** backups require the original AES key for recovery. New archives include configured Drive credentials and runtime settings. Retain the settings and keys needed by older backups. Check backup history for SHA-256, file size, schema version and pre- and post-update copies. See **Drive-varmuuskopiot** in the project README for setup and restore instructions.

## Audit log

**Settings → Audit log** shows REST and UI changes, matrix video and KVM commands, the API key name, source address and request result. Retention is configured with the server environment variable `TAISTO_AUDIT_RETENTION_DAYS`; it defaults to 90 days and `0` disables automatic deletion. Times are displayed in the browser's local timezone. Passwords and API key values are never stored in the log.

## Users

Admins manage accounts under **Settings → Users**. If the database has no users, set `TAISTO_PASSWORD` on the server and sign in with the bootstrap credential. An `admin` can change settings, while a `user` can operate diagrams, output groups, default states and Promode without access to Settings. The final database admin cannot be removed or demoted without a replacement environment credential. Starting without an admin or password requires an empty user list and explicit opt-in (`TAISTO_ALLOW_ANONYMOUS=true`). User management and Telegram are disabled in this mode.

## Troubleshooting

- **Missing source:** Ask an administrator to check which inputs are allowed for that display or output group.
- **Disconnected:** Check the matrix address, port and network connectivity from the server. Taisto retries automatically.
- **Status unknown:** Check your browser’s connection to Taisto. This message alone does not mean the matrix is offline.

Include the version and build identifier from the bottom of the page when contacting support. Expand **Changelog** below to see the changes included in this build.
