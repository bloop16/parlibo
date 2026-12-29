# Sprachhelfer – Installation

## Start

```bash
cp .env.example .env      # ADMIN_PIN und MASTER_KEY eintragen
docker compose up -d --build
```

Der erste Build lädt LibreOffice mit und dauert einige Minuten. Rechne mit einem Image von mehreren hundert MB und gib dem Container mindestens 1 GB RAM.

Ohne Docker (Node 22+): `npm ci && ADMIN_PIN=... MASTER_KEY=... npm start`. Zum Ansehen im Original müssen `soffice`, `pdftoppm` und `pdfinfo` installiert sein, sonst zeigt die App nur den Text.

## HTTPS ist Pflicht

Browser geben das Mikrofon nur über HTTPS frei. Reverse Proxy davor (z. B. Zoraxy), Ziel `http://<host>:8080`.
Das gilt auch für Microsoft Edge auf dem iPhone: Eine Adresse wie `http://192.168.0.99:8080` reicht für die Mikrofonaufnahme nicht.

- `X-Forwarded-Proto: https` weitergeben, sonst fehlt dem Cookie das `Secure`-Attribut.
- Proxy-Timeout auf mindestens 100 Sekunden, Upload-Limit auf 25 MB.
- Nur im LAN oder über VPN erreichbar machen. **Nicht offen ins Internet stellen.** Port 8080 per Firewall auf den Proxy begrenzen.

## Einrichten

1. `https://<adresse>/admin` am eigenen PC öffnen und mit der Admin-PIN anmelden.
2. API-Key, Name der App, Name des Nutzers und Absender für Briefe eintragen, **Verbindung testen**.
3. **QR-Code für ein Gerät** anzeigen und mit Handy oder Tablet scannen. Am PC den Link darunter öffnen. Je Gerät ein neuer Code.

## iPhone und iPad

1. QR-Code mit der Kamera scannen, die Seite öffnet in **Safari**.
2. Im Seitenmenü von Safari unter **Website-Einstellungen** das Mikrofon auf **Erlauben** stellen.
3. **Teilen > Zum Home-Bildschirm.** Dabei **„Als Web-App öffnen“ ausschalten** (ab iOS 26). Als Web-App fragt iOS sonst bei jedem Start erneut nach dem Mikrofon.
4. In der Einrichtung **Zuhören** auf **OpenAI** oder **eigener Dienst** (Whisper) stellen. Die Geräte-Erkennung von Safari ist für lange Sätze mit Pausen zu unzuverlässig.
5. Empfehlenswert: **Geführter Zugriff** (Bedienungshilfen). Damit verlässt niemand versehentlich die Seite.

Mit Claude als Anbieter und OpenAI zum Zuhören werden beide Schlüssel gebraucht. Mit eigenem Whisper genügt der von Claude.

## Sprechen

Halte **Sprechen** gedrückt, sprich und lass die Fläche zum Senden los. Auch Leertaste oder Enter können gehalten werden. Nach dem Loslassen werden noch 200 Millisekunden aufgenommen, danach wird das Mikrofon freigegeben und die Aufnahme zur Spracherkennung gesendet. Vor dem Drücken wird nichts aufgenommen; erlaube den Mikrofonzugriff gegebenenfalls und halte danach erneut gedrückt. Nach einer Antwort oder Rückfrage musst du zum Antworten erneut drücken.

E-Mail ist optional. Dafür ein App-Passwort verwenden. Anbieter, die nur noch OAuth zulassen (z. B. Microsoft 365), funktionieren in dieser Version nicht. Übliche Ports: IMAP 993, SMTP 465 oder 587.

**Bei eigenem Whisper:** mehrsprachiges Modell verwenden, nicht die `.en`-Variante.

## Backup

Volume `daten` **und** `MASTER_KEY` sichern. Ohne den Schlüssel lassen sich die Einstellungen nicht mehr öffnen. Gespräche sind verschlüsselt, die Dateien des Nutzers liegen unverschlüsselt im Volume.

## Test

`npm test` prüft Anmeldung, Schlüsselablage, Claude und OpenAI, Gespräche nach einem Serverneustart, Word, PDF, Excel und PowerPoint, QR-Kopplung sowie Limits mit simulierten KI-Diensten, ohne Kosten. Excel-Text, der mit `=` beginnt, bleibt beim Ändern Text. Der Test wartet auf die tatsächliche Erreichbarkeit des Servers statt auf eine feste Startzeit.
