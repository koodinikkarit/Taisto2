import React, { createContext, useContext, useEffect, useState } from "react";

const messages = {
  fi: {
    editOrder: "Painota järjestystä", weightedOrder: "Muokkaa painotusta", resetOrder: "Palauta A–Ö",
    weightHint: "Suurempi luku nostaa kohteen ylemmäs. Samalla painolla järjestys on A–Ö. Oletuspaino on 0.",
    weightDisplays: "Näytöt", weightSources: "Lähteet", weightOutputs: "Ulostulot", weightTelegram: "Telegram-käyttäjät",
    moveDiagram: "Siirrä kaaviota", diagramOrderHint: "Järjestä vetämällä kahvasta tai nuolilla ↑ ↓.",
    orderSaving: "Tallennetaan…", orderSaved: "Järjestys tallennettu", orderSavedLocally: "Tallennettu tähän selaimeen",
    orderLoadFailed: "Omaa järjestystä ei voitu ladata. Päivitä sivu ja yritä uudelleen.",
    orderSaveFailed: "Tallennus epäonnistui. Edellinen järjestys palautettiin.",
    diagramsIntro: "Avaa kaavio ja valitse, mitä sen näytöillä näkyy.", noDiagrams: "Kaavioita ei ole vielä määritetty.",
    display: "Näyttö", oneDisplay: "näyttö", manyDisplays: "näyttöä", diagram: "Kaavio",
    diagramIntro: "Valitse lähde kullekin näytölle. Valinta tulee voimaan heti.", noDisplays: "Kaaviossa ei ole vielä näyttöjä.",
    currentSource: "Aktiivinen lähde", changeSource: "Vaihda lähde", noSource: "Ei valittua lähdettä",
    displayUnavailable: "Näytön tietoja ei ole saatavilla.", diagramMissing: "Kaaviota ei löytynyt.",
    defaultsIntro: "Ota tallennetut kytkennät käyttöön yhdellä painalluksella.", noDefaults: "Oletustiloja ei ole vielä määritetty.",
    proIntro: "Hallitse matriisin video- ja KVM-yhteyksiä.", quickSelect: "Pikavalinta", refreshState: "Päivitä tilanne",
    devicesSection: "Laitteet ja ohjaus", administration: "Hallinta", integrations: "Integraatiot",
    noMatrices: "Et ole vielä yhdistänyt yhtäkään matriisia.",
    matrixHint: "Vasen klikkaus vaihtaa videon. Oikea klikkaus vaihtaa KVM-yhteyden.", matrixAxes: "Näyttö / lähde",
    projector: "Tykki", projectorSettings: "Tykin asetukset", projectorIntro: "Ohjaa tykin virtaa, kuvalähdettä ja kuvaa. Tila päivittyy laitteelta automaattisesti.",
    projectorGuestIntro: "Tykin virtatila ja aktiivinen kuvalähde päivittyvät automaattisesti.", projectorSignIn: "Kirjaudu sisään ohjataksesi tykkiä",
    projectorConfigIntro: "Taisto ottaa yhteyden tykkiin palvelimelta. Anna laitteen HTTP-ohjauksen verkko-osoite.",
    projectorLoading: "Haetaan tietoja…", projectorLogin: "Toiminto edellyttää kirjautumista ja riittäviä käyttöoikeuksia.",
    projectorDisabled: "Tykin ohjaus ei ole käytössä.", projectorUnreachable: "Tykin tila ei ole tiedossa. Yhteyttä yritetään uudelleen.",
    projectorSent: "Komento lähetetty. Näytetty tila perustuu tykin vastaukseen.", projectorWait: "Odota hetki ennen seuraavaa komentoa.",
    projectorCommandError: "Komentoa ei voitu vahvistaa. Tarkista tykin tila ennen uutta yritystä.",
    projectorPower: "Virta", projectorOn: "Päällä", projectorOff: "Pois päältä", projectorUnknown: "Ei tiedossa",
    projectorTurnOn: "Käynnistä", projectorTurnOff: "Sammuta", projectorToggle: "Vaihda virtatilaa",
    projectorConfirmOn: "Käynnistetäänkö tykki?", projectorConfirmOff: "Sammutetaanko tykki?", projectorConfirmToggle: "Vaihda tykin virtatilaa? Komento sammuttaa päällä olevan tykin tai käynnistää sammutetun.",
    projectorInput: "Tulo", projectorPicture: "Kuvan ohjaus", projectorFreeze: "Pysäytä / vapauta kuva", projectorBlank: "Pimennä / näytä kuva",
    projectorEnable: "Ota tykin hallinta käyttöön", projectorHost: "IP-osoite tai laitenimi", projectorPort: "Portti", projectorPath: "Ohjauspolku",
    projectorDiscrete: "Virtakomentojen koodit", projectorDiscreteHelp: "Virtatilan vaihdon oletus on 4054/15. Erillinen käynnistys- tai sammutuspainike vaatii mallille sopivan koodin; pelkkä kategoria ei ota painiketta käyttöön. Jätä erillisen komennon kategoria tyhjäksi, jos se on sama kuin virtatilan vaihdossa.",
    projectorCategory: "Kategoria (4 heksamerkkiä)", projectorCode: "Koodi (2 heksamerkkiä)", projectorOpen: "Avaa tykin hallinta",
    projectorSaved: "Tykin asetukset tallennettu.", projectorLoadError: "Tykin asetusten lataus epäonnistui.", projectorSaveError: "Tykin asetusten tallennus epäonnistui.",
    projectorInvalid: "Tarkista tykin osoite, portti, ohjauspolku ja mahdolliset virtakoodit.",
    matrixConnectionUnknown: "Tila ei tiedossa", matrixConnectionConnecting: "Yhdistetään…",
    driveBackups: "Drive-varmuuskopiot", driveSettings: "Kohde ja ajastus", driveStatus: "Varmistuksen tila",
    driveHistory: "Varmistushistoria", driveHistoryHint: "Taiston kirjaamat varmistukset paikallista aikaa. Lista ei seuraa Driven muutoksia. SHA-256 koskee salattua tiedostoa.",
    driveEmptyHistory: "Varmistuksia ei ole vielä kirjattu.", driveShowAll: "Näytä kaikki", driveShowFewer: "Näytä vähemmän",
    driveManual: "Manuaalinen", driveScheduled: "Ajastettu", driveCli: "Komentoriviltä", driveLegacy: "Aiempi varmistus",
    drivePreUpdate: "Ennen päivitystä", drivePostUpdate: "Päivityksen jälkeen", driveOpenFile: "Avaa Drivessa", driveLocal: "Palvelimella",
    driveFileSize: "Tiedoston koko", driveSchema: "Kannan migraatioversio", driveAuditCount: "Audit-lokin rivejä",
    driveArchiveFiles: "Tiedostot paketissa", driveKnownFiles: "Tiedossa olevat tiedostot", driveNoFileList: "Täydellistä tiedostoluetteloa ei tallennettu.",
    driveRuntimeFiles: "Palautuksessa luotavat tiedostot", driveRuntimeHint: "Valinta --restore-runtime muodostaa nämä tiedostot recovery.json-tiedostosta.",
    driveCopy: "Kopioi", driveCopied: "Kopioitu", driveCopyManually: "Kopioi valittu teksti",
    driveIntro: "Salattu paketti sisältää tietokannan, audit-lokin, Taiston salausavaimen sekä käytössä olevat Drive-tunnukset ja käynnistysasetukset. Säilytä purkuavain erikseen.",
    driveAdminRequired: "Kirjaudu ylläpitäjänä nähdäksesi ja hallitaksesi Drive-varmistuksia.",
    driveLoading: "Haetaan varmistusten tilaa…", driveLoadError: "Varmistusten tilaa ei saatu. Yritetään uudelleen.",
    driveSnapshotFailed: "Tietokantakopion luonti tai salaus epäonnistui. Tarkista salausavain ja vapaa levytila.",
    driveMissingFiles: "OAuth-tiedosto tai salausavaintiedosto ei ole luettavissa palvelimella.",
    driveUploadFailed: "Lähetys Driveen tai kopion tarkistus epäonnistui. Tarkista tunnukset, verkkoyhteys ja kansion oikeudet.",
    driveUnknownFailure: "Varmistus epäonnistui. Tarkista palvelimen asetukset.",
    driveSaveError: "Tallennus ei onnistunut. Tarkista kansion tunniste ja palvelimen asetukset.",
    driveRunError: "Varmistusta ei voitu käynnistää. Tarkista kohdekansio ja palvelimen asetukset.",
    driveConflict: "Varmistus on jo käynnissä tai asetukset eivät ole valmiit. Tarkista tila.",
    driveSaved: "Drive-asetukset tallennettu.", driveAccepted: "Varmistuspyyntö hyväksyttiin. Tarkista valmistuminen alla olevasta tilasta.",
    driveFolder: "Drive-kansion tunniste", driveFolderHint: "Anna tunniste Drive-osoitteen /folders/-osan jälkeen, ei koko linkkiä. Käytä yksityistä kansiota, johon varmistustilillä on kirjoitusoikeus.",
    driveSchedule: "Varmista päivittäin klo 03.00 Suomen aikaa", driveOAuth: "Google OAuth -tunnukset", driveKey: "Salausavain",
    driveEncryption: "Uusien varmuuskopioiden salaus", driveAgeRecipient: "Vastaanottajan julkinen age-avain",
    driveConfigured: "Määritetty", driveMissing: "Puuttuu", driveLastAttempt: "Viimeisin yritys", driveLastSuccess: "Viimeisin onnistunut varmistus",
    driveLastFile: "Viimeisin varmistustiedosto", driveLastError: "Viimeisin virhe", driveRunNow: "Varmista nyt", driveRunning: "Varmistus käynnissä…",
    driveSaveFirst: "Tallenna muutokset ennen varmistuksen käynnistämistä.",
    driveSetupHint: "Liitä palvelimelle OAuth-tiedosto ja joko julkinen age-avain tai AES-avain. Säilytä yksityinen age-avain erillään palvelimesta. Katso README-tiedoston kohta Drive-varmuuskopiot.",
    telegramDisplayNames: "Nimet audit-lokissa",
    telegramDisplayNamesHint: "Voit antaa jokaiselle tunnisteelle nimen. Nimi näkyy vain uusissa lokimerkinnöissä ja ilmoituksissa. Vain numeerinen Telegram-tunniste antaa käyttöoikeuden.",
    telegramDisplayNamePlaceholder: "Valinnainen nimi, esim. Salioperaattori",
    telegramSenderIpUnavailable: "Telegram ei välitä lähettäjän IP-osoitetta.",
    telegramAuditPrivacy: "Valitse luotettu keskustelu: ilmoituksissa näkyvät tapahtuman tekijä ja lähde-IP, kun ne ovat tiedossa.",
    telegramStatusErrorHint: "Tarkista bottitoken ja verkkoyhteys.",
    telegramStatus: "Botin yhteystila", telegramStatus_disabled: "Pois käytöstä", telegramStatus_connecting: "Yhdistetään", telegramStatus_connected: "Yhdistetty", telegramStatus_error: "Yhteysvirhe", telegramStatus_unknown: "Tuntematon",
    telegram: "Telegram", telegramIntro: "Hallitse Telegram-bottia ja audit-ilmoituksia.", telegramSecurityHint: "Salli komennot vain luotettujen käyttäjien Telegram-tunnisteille. Bottiavain antaa pääsyn bottiin: älä jaa sitä, ja suojaa Taiston asetukset kirjautumisella.", telegramLoadFailed: "Telegram-asetuksia ei voitu ladata.", telegramSaveFailed: "Telegram-asetuksia ei voitu tallentaa.", telegramSaved: "Telegram-asetukset tallennettu.", telegramLoading: "Ladataan Telegram-asetuksia…", telegramConfiguration: "Botin asetukset", telegramEnable: "Ota Telegram-botti käyttöön", telegramToken: "Botin token", telegramTokenConfigured: "Token on tallennettu. Jätä kenttä tyhjäksi, jos et halua vaihtaa sitä.", telegramTokenMissing: "Lisää BotFatherilta saamasi token. Tallennettua tokenia ei näytetä uudelleen.", telegramAllowedUsers: "Sallitut Telegram-käyttäjätunnisteet", telegramAllowedUsersHint: "Anna numeeriset käyttäjätunnisteet pilkuilla erotettuina. Käytä käyttäjätunnisteita, älä käyttäjänimiä.", telegramAuditEnable: "Lähetä audit-ilmoituksia Telegramiin", telegramAuditChat: "Ilmoitusten chat ID", telegramAuditHint: "Sen keskustelun numeerinen chat ID, johon ilmoitukset lähetetään. Ryhmän tunniste alkaa yleensä miinusmerkillä.", telegramSaving: "Tallennetaan…",
    wait: "Odota…",
    outputListLabel: "Ryhmän outputit", currentActiveInputLabel: "Nyt aktiivinen input",
    newDiagram: "Uusi kaavio", diagramName: "Kaavion nimi", createDiagram: "Luo kaavio", editDiagram: "Muokkaa", cancel: "Peruuta",
    groupDisplays: "Ryhmän näytöt", newSource: "Uusi lähde", selectSource: "Valitse lähde", selectedSource: "Valittu lähde",
    mixedSources: "Eri lähteitä", unknownSource: "Ei tiedossa", onSource: "valitulla lähteellä", noInputs: "Ei lähteitä",
    diagrams: "Kaaviot", defaults: "Oletustilat", settings: "Asetukset", help: "Apua", login: "Kirjaudu", logout: "Kirjaudu ulos", matrices: "Matriisit", timers: "Ajastimet", locks: "Lukot", translations: "Käännökset", connectMatrix: "Yhdistä uusi matriisi", remove: "Poista", save: "Tallenna", connected: "Yhdistetty", disconnected: "Katkaistu", invalidAddress: "Osoite on virheellinen", auditLog: "Audit-loki", auditIntro: "Muuttavat REST- ja GraphQL-pyynnöt sekä API-avainasetusten muutokset.", refresh: "Päivitä", refreshing: "Päivitetään…", time: "Aika", status: "Tila", action: "Toiminto", actor: "Tekijä", target: "Kohde", ipAddress: "IP-osoite", succeeded: "Onnistui", error: "Virhe", details: "Lisätiedot", noAuditEvents: "Audit-lokissa ei ole vielä tapahtumia.", auditRetention: "Näytetään 200 uusinta ympäristömuuttujan määrittämän säilytysajan sisällä olevaa tapahtumaa. Salaisuudet peitetään automaattisesti.", auditFetchError: "Audit-lokia ei voitu hakea.", auditRetentionLabel: "Säilytysaika", auditRetentionForever: "Ei automaattista poistoa", days: "päivää", eventCount: "tapahtumaa", users: "Käyttäjät", usersIntro: "Admin voi luoda käyttäjiä ja määrittää heidän käyttöoikeustasonsa.", environmentFallbackInfo: "Ympäristömuuttujan admin-tunnus on käytössä, koska tietokannassa ei ole admin-käyttäjää.", newUser: "Uusi käyttäjä", username: "Käyttäjätunnus", password: "Salasana", role: "Rooli", createUser: "Luo käyttäjä", existingUsers: "Käyttäjät", userCount: "Käyttäjiä", noDatabaseUsers: "Tietokannassa ei ole vielä käyttäjiä.", newPassword: "Uusi salasana", leaveBlankPassword: "Jätä tyhjäksi, jos salasana ei muutu", removeUserConfirm: "Poistetaanko käyttäjä", lastLogin: "Viimeisin kirjautuminen", loginCount: "Kirjautumisia", lastLoginIp: "Viimeisin IP-osoite", createdAt: "Luotu", updatedAt: "Muokattu", never: "Ei koskaan", lastAdminProtected: "Viimeinen admin tarvitaan, koska ympäristömuuttujan admin-tunnusta ei ole asetettu.",
    outputGroups: "Näyttöryhmät", outputGroupsIntro: "Valitse lähde ja paina Suorita. Kuva vaihtuu ryhmän kaikilla näytöillä.", selectInput: "Valitse input", execute: "Suorita", executing: "Suoritetaan…", on: "Päällä", off: "Ei päällä", output: "output", outputs: "outputia", input: "input", inputs: "inputia", noOutputGroups: "Näyttöryhmiä ei ole vielä määritetty.", executionFailed: "Näyttöryhmän suoritus epäonnistui.", apiKeys: "API-avaimet", outputGroupSettingsIntro: "Kokoa usein yhdessä vaihtuvat näytöt ryhmäksi. Ryhmän suoritus vaihtaa kaikki sen outputit samaan inputiin.", newOutputGroup: "Uusi näyttöryhmä", selectMatrixAndOutputs: "Valitse matriisi ja siihen kuuluvat outputit.", groupName: "Ryhmän nimi", groupNamePlaceholder: "Esim. Sali ja aula", matrix: "Matriisi", selected: "valittu", inputsInUse: "Käytettävät inputit", allInputs: "Kaikki inputit", allInputsHint: "Myös myöhemmin lisättävät inputit ovat käytettävissä.", selectedInputs: "Valitut inputit", selectedInputsHint: "Näytä käyttäjälle vain valitut inputit.", selectAtLeastOneOutput: "Valitse vähintään yksi output.", selectAtLeastOneInput: "Valitse vähintään yksi input.", createOutputGroup: "Luo näyttöryhmä", runOutputGroup: "Suorita näyttöryhmä", switchToInput: "Vaihda inputiin", allowedInputs: "Sallitut inputit", editGroupOutputsHint: "Valitse ryhmään kuuluvat näytöt. Ryhmässä on oltava vähintään yksi näyttö.", saveOutputs: "Tallenna näytöt", saveInputs: "Tallenna inputit", requestFailed: "Pyyntö epäonnistui.", selectInputForGroup: "Valitse ensin input ryhmälle.", removeOutputGroupConfirm: "Poistetaanko ryhmä", noOutputGroupsSettings: "Ei näyttöryhmiä vielä. Luo ensimmäinen ryhmä yllä.", auditSearch: "Haku", auditSearchPlaceholder: "Toiminto, käyttäjä, kohde tai IP", auditActionFilter: "Toiminto", auditResultFilter: "Lopputulos", auditActorTypeFilter: "Tekijän tyyppi", auditFrom: "Alkaen", auditTo: "Päättyen", all: "Kaikki", failed: "Epäonnistui", applyFilters: "Suodata", clearFilters: "Tyhjennä", auditActorUser: "Käyttäjä", auditActorApiKey: "API-avain", auditActorAnonymous: "Anonyymi", auditActorInvalidKey: "Virheellinen API-avain", auditActorUnauthenticated: "Tunnistamaton"
  },
  en: {
    editOrder: "Set priorities", weightedOrder: "Edit priorities", resetOrder: "Reset to A–Z",
    weightHint: "Higher numbers come first. Ties are sorted by name. Default priority is 0.",
    weightDisplays: "Displays", weightSources: "Sources", weightOutputs: "Outputs", weightTelegram: "Telegram users",
    moveDiagram: "Move diagram", diagramOrderHint: "Drag a handle or use ↑ ↓ to reorder.",
    orderSaving: "Saving…", orderSaved: "Order saved", orderSavedLocally: "Saved in this browser",
    orderLoadFailed: "Could not load your order. Refresh the page to try again.",
    orderSaveFailed: "Could not save your order. The previous order was restored.",
    diagramsIntro: "Open a diagram to choose what each display shows.", noDiagrams: "No diagrams have been configured yet.",
    display: "Display", oneDisplay: "display", manyDisplays: "displays", diagram: "Diagram",
    diagramIntro: "Choose a source for each display. Changes take effect immediately.", noDisplays: "This diagram has no displays yet.",
    currentSource: "Active source", changeSource: "Change source", noSource: "No source selected",
    displayUnavailable: "Display information is unavailable.", diagramMissing: "Diagram not found.",
    defaultsIntro: "Apply saved connections with a single click.", noDefaults: "No default states have been configured yet.",
    proIntro: "Control video and KVM connections on the matrix.", quickSelect: "Quick select", refreshState: "Refresh status",
    devicesSection: "Devices and controls", administration: "Administration", integrations: "Integrations",
    noMatrices: "You have not connected any matrices yet.",
    matrixHint: "Left-click to switch video. Right-click to switch KVM.", matrixAxes: "Display / source",
    projector: "Projector", projectorSettings: "Projector settings", projectorIntro: "Control power, select a source and adjust the picture. Status updates automatically from the projector.",
    projectorGuestIntro: "Projector power and the active input update automatically.", projectorSignIn: "Sign in to control the projector",
    projectorConfigIntro: "The Taisto server connects to the projector. Enter the address of its HTTP control interface.",
    projectorLoading: "Loading…", projectorLogin: "Sign in with the required permissions to use this feature.",
    projectorDisabled: "Projector control is disabled.", projectorUnreachable: "Projector status is unknown. Retrying the connection.",
    projectorSent: "Command sent. The displayed status comes from the projector.", projectorWait: "Wait a moment before sending another command.",
    projectorCommandError: "The command could not be confirmed. Check the projector before trying again.",
    projectorPower: "Power", projectorOn: "On", projectorOff: "Off", projectorUnknown: "Unknown",
    projectorTurnOn: "Turn on", projectorTurnOff: "Turn off", projectorToggle: "Toggle power",
    projectorConfirmOn: "Turn on the projector?", projectorConfirmOff: "Turn off the projector?", projectorConfirmToggle: "Toggle projector power? This will turn it off if it is on, or turn it on if it is off.",
    projectorInput: "Input", projectorPicture: "Picture controls", projectorFreeze: "Freeze / unfreeze picture", projectorBlank: "Blank / show picture",
    projectorEnable: "Enable projector control", projectorHost: "IP address or hostname", projectorPort: "Port", projectorPath: "Control path",
    projectorDiscrete: "Power command codes", projectorDiscreteHelp: "Toggle power defaults to 4054/15. A separate on or off button needs a code documented for your model; a category alone does not enable the button. Leave its category blank to inherit the toggle category.",
    projectorCategory: "Category (4 hex digits)", projectorCode: "Code (2 hex digits)", projectorOpen: "Open projector controls",
    projectorSaved: "Projector settings saved.", projectorLoadError: "Could not load projector settings.", projectorSaveError: "Could not save projector settings.",
    projectorInvalid: "Check the host, port, control path and optional power codes.",
    matrixConnectionUnknown: "Status unknown", matrixConnectionConnecting: "Connecting…",
    driveBackups: "Drive backups", driveSettings: "Destination and schedule", driveStatus: "Backup status",
    driveHistory: "Backup history", driveHistoryHint: "Backups recorded by Taisto in local time. Changes in Drive are not reflected here. SHA-256 is for the encrypted file.",
    driveEmptyHistory: "No backups recorded yet.", driveShowAll: "Show all", driveShowFewer: "Show fewer",
    driveManual: "Manual", driveScheduled: "Scheduled", driveCli: "Command line", driveLegacy: "Earlier backup",
    drivePreUpdate: "Before update", drivePostUpdate: "After update", driveOpenFile: "Open in Drive", driveLocal: "On server",
    driveFileSize: "File size", driveSchema: "DB migration version", driveAuditCount: "Audit log rows",
    driveArchiveFiles: "Files in the archive", driveKnownFiles: "Known files", driveNoFileList: "No complete file list was recorded.",
    driveRuntimeFiles: "Files created during restore", driveRuntimeHint: "The --restore-runtime option creates these files from recovery.json.",
    driveCopy: "Copy", driveCopied: "Copied", driveCopyManually: "Copy the selected text",
    driveIntro: "The encrypted archive includes the database, audit log and any configured credential key, Drive credentials and runtime settings. Store the decryption key separately.",
    driveAdminRequired: "Sign in as an administrator to view and manage Drive backups.",
    driveLoading: "Loading backup status…", driveLoadError: "Could not load backup status. Retrying.",
    driveSnapshotFailed: "Database snapshot or encryption failed. Check the encryption key and available disk space.",
    driveMissingFiles: "The server cannot read the OAuth credentials or encryption key file.",
    driveUploadFailed: "The Drive upload or verification failed. Check the credentials, network and folder permissions.",
    driveUnknownFailure: "The backup failed. Check the server configuration.",
    driveSaveError: "Could not save. Check the folder ID and server configuration.",
    driveRunError: "Could not start the backup. Check the destination folder and server configuration.",
    driveConflict: "A backup is already running or the configuration is incomplete. Check the status.",
    driveSaved: "Drive settings saved.", driveAccepted: "Backup request accepted. Check the status below for completion.",
    driveFolder: "Drive folder ID", driveFolderHint: "Enter the ID after /folders/ in the Drive address, not the whole link. Use a private folder writable by the backup account.",
    driveSchedule: "Back up daily at 03:00 Helsinki time", driveOAuth: "Google OAuth credentials", driveKey: "Encryption key",
    driveEncryption: "Encryption for new backups", driveAgeRecipient: "Recipient’s public age key",
    driveConfigured: "Configured", driveMissing: "Missing", driveLastAttempt: "Last attempt", driveLastSuccess: "Last successful backup",
    driveLastFile: "Latest backup file", driveLastError: "Last error", driveRunNow: "Back up now", driveRunning: "Backup in progress…",
    driveSaveFirst: "Save your changes before starting a backup.",
    driveSetupHint: "Mount the OAuth credentials and either a public age key or an AES key. Keep the private age key off the server. See Drive-varmuuskopiot in the project README.",
    telegramDisplayNames: "Names in the audit log",
    telegramDisplayNamesHint: "You can give each ID a name. It appears only in new audit entries and notifications. Only the numeric Telegram ID grants access.",
    telegramDisplayNamePlaceholder: "Optional name, e.g. Room operator",
    telegramSenderIpUnavailable: "Telegram does not provide the sender’s IP address.",
    telegramAuditPrivacy: "Choose a trusted chat: notifications include the actor and source IP address when known.",
    telegramStatusErrorHint: "Check the bot token and network connection.",
    telegramStatus: "Bot connection status", telegramStatus_disabled: "Disabled", telegramStatus_connecting: "Connecting", telegramStatus_connected: "Connected", telegramStatus_error: "Connection error", telegramStatus_unknown: "Unknown",
    telegram: "Telegram", telegramIntro: "Manage the Telegram bot and audit notifications.", telegramSecurityHint: "Allow commands only from trusted Telegram user IDs. The bot token grants access to the bot: do not share it, and protect Taisto settings with sign-in.", telegramLoadFailed: "Telegram settings could not be loaded.", telegramSaveFailed: "Telegram settings could not be saved.", telegramSaved: "Telegram settings saved.", telegramLoading: "Loading Telegram settings…", telegramConfiguration: "Bot settings", telegramEnable: "Enable Telegram bot", telegramToken: "Bot token", telegramTokenConfigured: "A token is configured. Leave this field empty to keep it.", telegramTokenMissing: "Enter the token received from BotFather. The saved token will not be displayed again.", telegramAllowedUsers: "Allowed Telegram user IDs", telegramAllowedUsersHint: "Enter numeric user IDs separated by commas, not usernames.", telegramAuditEnable: "Send audit notifications to Telegram", telegramAuditChat: "Notification chat ID", telegramAuditHint: "Numeric ID of the chat to receive notifications. Group IDs usually start with a minus sign.", telegramSaving: "Saving…",
    wait: "Wait…",
    outputListLabel: "Group outputs", currentActiveInputLabel: "Currently active input",
    newDiagram: "New diagram", diagramName: "Diagram name", createDiagram: "Create diagram", editDiagram: "Edit", cancel: "Cancel",
    groupDisplays: "Group displays", newSource: "New source", selectSource: "Select source", selectedSource: "Selected source",
    mixedSources: "Multiple sources", unknownSource: "Unknown", onSource: "on selected source", noInputs: "No sources",
    diagrams: "Diagrams", defaults: "Default states", settings: "Settings", help: "Help", login: "Sign in", logout: "Sign out", matrices: "Matrices", timers: "Timers", locks: "Locks", translations: "Translations", connectMatrix: "Connect a new matrix", remove: "Remove", save: "Save", connected: "Connected", disconnected: "Disconnected", invalidAddress: "Invalid address", auditLog: "Audit log", auditIntro: "Mutating REST and GraphQL requests and API key setting changes.", refresh: "Refresh", refreshing: "Refreshing…", time: "Time", status: "Status", action: "Action", actor: "Actor", target: "Target", ipAddress: "IP address", succeeded: "Succeeded", error: "Error", details: "Details", noAuditEvents: "The audit log does not contain any events yet.", auditRetention: "The newest 200 events within the retention period configured by the environment variable are shown. Secrets are redacted automatically.", auditFetchError: "The audit log could not be loaded.", auditRetentionLabel: "Retention", auditRetentionForever: "No automatic deletion", days: "days", eventCount: "events", users: "Users", usersIntro: "Admins can create users and assign their access level.", environmentFallbackInfo: "The environment admin credential is active because the database has no admin user.", newUser: "New user", username: "Username", password: "Password", role: "Role", createUser: "Create user", existingUsers: "Users", userCount: "User count", noDatabaseUsers: "No database users have been created yet.", newPassword: "New password", leaveBlankPassword: "Leave blank to keep the current password", removeUserConfirm: "Remove user", lastLogin: "Last sign-in", loginCount: "Sign-ins", lastLoginIp: "Last IP address", createdAt: "Created", updatedAt: "Updated", never: "Never", lastAdminProtected: "The final admin is required because no environment admin credential is configured.",
    outputGroups: "Output groups", outputGroupsIntro: "Select a source and press Execute to switch every display in the group.", selectInput: "Select input", execute: "Execute", executing: "Executing…", on: "On", off: "Not active", output: "output", outputs: "outputs", input: "input", inputs: "inputs", noOutputGroups: "No output groups have been configured.", executionFailed: "Output group execution failed.", apiKeys: "API keys", outputGroupSettingsIntro: "Group displays that are often switched together. Running a group switches all its outputs to the same input.", newOutputGroup: "New output group", selectMatrixAndOutputs: "Select a matrix and its outputs.", groupName: "Group name", groupNamePlaceholder: "For example, Hall and lobby", matrix: "Matrix", selected: "selected", inputsInUse: "Available inputs", allInputs: "All inputs", allInputsHint: "Inputs added later will also be available.", selectedInputs: "Selected inputs", selectedInputsHint: "Only show the selected inputs to users.", selectAtLeastOneOutput: "Select at least one output.", selectAtLeastOneInput: "Select at least one input.", createOutputGroup: "Create output group", runOutputGroup: "Run output group", switchToInput: "Switch to input", allowedInputs: "Allowed inputs", editGroupOutputsHint: "Select the displays in this group. A group must contain at least one display.", saveOutputs: "Save displays", saveInputs: "Save inputs", requestFailed: "Request failed.", selectInputForGroup: "Select an input for the group first.", removeOutputGroupConfirm: "Remove group", noOutputGroupsSettings: "No output groups yet. Create the first group above.", auditSearch: "Search", auditSearchPlaceholder: "Action, user, target or IP", auditActionFilter: "Action", auditResultFilter: "Result", auditActorTypeFilter: "Actor type", auditFrom: "From", auditTo: "To", all: "All", failed: "Failed", applyFilters: "Apply filters", clearFilters: "Clear", auditActorUser: "User", auditActorApiKey: "API key", auditActorAnonymous: "Anonymous", auditActorInvalidKey: "Invalid API key", auditActorUnauthenticated: "Unauthenticated"
  }
};

const uiTranslations = {
  "Tunniste": "Identifier", "Matriisi": "Matrix", "Näyttölaite": "Display device", "Näyttö": "Display", "Laitteet": "Devices", "Nimi": "Name",
  "Lisää": "Add", "Lisää laite": "Add device", "Lisää näyttö": "Add display", "Lisää Suoritettavat komento": "Add command", "Luo uusi kaavio.": "Create a new diagram", "Luo uusi ajastin": "Create a new timer",
  "Peruuta": "Cancel", "Tallenna": "Save", "Päivitä": "Refresh", "Poista": "Remove", "Yhdistä": "Connect", "Yhdistä uusi matriisi": "Connect a new matrix",
  "Con porttien määrä": "Number of Con ports", "Cpu porttien määrä": "Number of CPU ports", "Con port": "Con port", "Cpu port": "CPU port", "Con ports": "Con ports", "Cpu ports": "CPU ports", "Portit": "Ports", "Yhteys": "Connection",
  "Kaaviot": "Diagrams", "Kaaviolista": "Diagram list", "Kaavion näytöt": "Diagram displays", "Oletustilat": "Default states", "Matriisit": "Matrices", "Ajastimet": "Timers", "Viikkoajastin": "Weekly timer", "Viikottaiset ajastimet.": "Weekly timers.",
  "Suoritettavat komennot": "Commands to run", "Kommennon tyyppi": "Command type", "Valitse matriisi": "Select matrix", "Valitse oletustila": "Select default state", "Videoyhteys": "Video connection", "Kwmyhteys": "KVM connection", "Näppäimistöyhteydet": "Keyboard connections", "Näppäimistö:": "Keyboard:",
  "Maanantai": "Monday", "Tiistai": "Tuesday", "Keskiviikko": "Wednesday", "Torstai": "Thursday", "Perjantai": "Friday", "Lauantai": "Saturday", "Sunnuntai": "Sunday",
  "Osoite on virheellinen": "Invalid address", "Yhdistetty": "Connected", "Katkaistu": "Disconnected", "Virheelliset parametrit": "Invalid parameters", "Et ole vielä yhdistänyt yhtäkään matriisia.": "You have not connected any matrices yet.",
  "Ei olee": "Nothing found", "ei oo": "Nothing found", "Ei mittaa": "No measurement", "DefaultStates": "Default states", "LockList": "Locks", "TranslationList": "Translations", "Hei": "Hello", "hoii": "Hello"
};

function translatedText(text, language) {
  const source = language === "en" ? uiTranslations : Object.fromEntries(Object.entries(uiTranslations).map(([fi, en]) => [en, fi]));
  const leading = text.match(/^\s*/)[0];
  const trailing = text.match(/\s*$/)[0];
  const value = text.trim();
  if (source[value]) return `${leading}${source[value]}${trailing}`;
  const prefixes = language === "en" ? { "Matriisi:": "Matrix:", "Näyttö:": "Display:" } : { "Matrix:": "Matriisi:", "Display:": "Näyttö:" };
  const prefix = Object.keys(prefixes).find(key => value.startsWith(key));
  return prefix ? `${leading}${prefixes[prefix]}${value.slice(prefix.length)}${trailing}` : text;
}

function translatePage(language) {
  const root = document.getElementById("root");
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(node => { node.nodeValue = translatedText(node.nodeValue, language); });
}

const I18nContext = createContext({ language: "fi", setLanguage: () => {}, t: key => key });

export function I18nProvider({ children }) {
  const [language, setLanguage] = useState(() => localStorage.getItem("taisto-language") || "fi");
  useEffect(() => {
    localStorage.setItem("taisto-language", language);
    document.documentElement.lang = language;
    translatePage(language);
    const observer = new MutationObserver(() => translatePage(language));
    observer.observe(document.getElementById("root"), { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [language]);
  return <I18nContext.Provider value={{ language, setLanguage, t: key => messages[language][key] || key }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
export { I18nContext };
