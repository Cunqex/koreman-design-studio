# Koreman Design Studio

Frontend-prototype van de tapijtconfigurator van Koreman Exclusive Carpets (vervanger van ExploRUG).
Geen build-stap en geen server: statische bestanden, alle gegevens staan in de browser (localStorage + IndexedDB).

## Functies
- Collectie met zoeken, collecties en favorieten
- Studio: kleur per kleurvlak (garenpalet, vergelijkbare kleuren, eigen kleur, kleurstellingen), poolhoogte, gesneden pool of luspool en materiaal per vlak, carving, vorm en vrije maat
- Ruimteweergave: vier getekende ruimtes op ware schaal en eigen foto's (perspectief, schaal, schaduw, meubels vóór het kleed)
- Opslaan, deellink, afbeelding, specificatieblad (print/pdf), offerteaanvraag, prijsindicatie
- Beheer (admin): ontwerpen invoeren met automatische kleurherkenning, kleurenpalet (CSV), gedeelde ruimtes, prijzen, accounts, back-up

## Demo-accounts
- Admin: `admin@koreman.nl` / `admin`
- Gebruiker: `gebruiker@koreman.nl` / `demo`
- Eigen admin-account: het wachtwoord wordt bij de eerste keer inloggen per browser ingesteld en staat niet in de code

Dit is een prototype: de login is niet beveiligd en wijzigingen gelden alleen voor de browser waarin ze zijn gemaakt.

## Lokaal draaien
Serveer de map met een willekeurige statische webserver en open `index.html`.

## Opbouw
- `js/engine.js` kleurvlakken, herkleuren en reliëf uit poolhoogtes
- `js/room.js` camera, perspectief en ruimtes
- `js/studio.js` de configurator
- `js/admin.js` beheer
- `js/store.js` opslag en startgegevens
