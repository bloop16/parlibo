# Parlibo

Eine selbst gehostete, deutschsprachige Sprach-Web-App für Menschen, die schlecht tippen, zielen, sehen oder hören. Große Flächen führen zu Gesprächen, Dokumenten, Tabellen und Dateien. Antworten werden vorgelesen; die Bedienung ist für iPhone und iPad gedacht.

> **Erste Entwicklungsversion – nicht produktionsreif.** Funktionen, Barrierefreiheit und Sicherheit werden noch erprobt. Insbesondere Aufnahme und Sprachausgabe auf iPhone/iPad sind noch nicht zuverlässig auf echten Geräten nachgewiesen. Nicht für vertrauliche Daten, wichtige Entscheidungen oder als alleinige Hilfe verwenden.

Der technische Versionsstand im Paket ist `0.5.0`; daraus folgt keine stabile oder fertige Veröffentlichung.

## Aktueller Funktionsumfang

- Kann Word-, PDF-, Excel- und PowerPoint-Dateien erstellen und Text aus unterstützten Dateien vorlesen.
- Nutzt wahlweise Claude oder OpenAI. Die Zugangsschlüssel bleiben am Server.
- Koppelt Browser mit einem einmaligen QR- oder Eingabecode. Alle gekoppelten Browser verwenden denselben Datenbestand.
- Bietet experimentell E-Mail-Antworten an. **Für echte E-Mails derzeit nicht verwenden:** Die Antwortadresse und die Wartezeit haben bekannte Einschränkungen; siehe unten. Bei OpenAI-Sprachausgabe ist das Senden gesperrt.

## Start und Einrichtung

Voraussetzungen sind Docker mit Compose und ausreichend Speicherplatz für LibreOffice. Die vollständigen Schritte, einschließlich Updates, Sicherung und Wiederherstellung, stehen in der **[Installations- und Einrichtungsanleitung](INSTALLATION.md)**.

```bash
git clone https://github.com/bloop16/parlibo.git
cd parlibo
test -e .env || cp .env.example .env
chmod 600 .env
# .env bearbeiten: ADMIN_PIN, MASTER_KEY und ADMIN_BIND_ADDRESS setzen
docker compose up -d --build
```

Danach die Verwaltungsseite auf **Port 8081** unter `http://<server-ip>:8081/admin` öffnen. Dafür muss `ADMIN_BIND_ADDRESS` in `.env` auf die lokale IP des Servers gesetzt sein; standardmäßig ist der Port nur direkt am Server erreichbar. Die App selbst läuft auf **Port 8080**.

Parlibo hieß bisher Sprachhelfer. Der bisherige Standard-App-Name wird beim Update einmalig angepasst; individuell eingestellte App-Namen bleiben erhalten. Docker-Dienst und Datenvolume behalten ihre bisherigen technischen Namen.

Bei der ersten Anmeldung mit der Server-PIN wird ein Administratorkonto mit Benutzername oder E-Mail und einem Passwort mit mindestens zwölf Zeichen angelegt. Bestehende Geräte werden dabei abgemeldet und müssen erneut gekoppelt werden. Vorhandene Gespräche und Dateien bleiben erhalten.

Für die OpenAI-Stimme in der Verwaltung unter **Vorlesen** „OpenAI“ und eine Stimme wählen. Das benötigt den OpenAI-API-Schlüssel und verursacht zusätzliche Kosten. Der vorzulesende Text wird an OpenAI gesendet; die künstlich erzeugte Stimme kann vom Text abweichen. Deshalb ist E-Mail-Senden bei dieser Einstellung gesperrt.

## Wichtige Sicherheitshinweise

- **Nicht ungeprüft im Internet veröffentlichen.** Port 8081 niemals im Router oder öffentlichen Reverse Proxy freigeben. Ein anderer Port allein ist keine Firewall; Router, Firewall, Docker-Netzwerke und Reverse Proxy müssen entsprechend abgesichert werden.
- Eine HTTP-Verbindung verschlüsselt weder PIN noch Passwort. Auch im Heimnetz nur zum Testen verwenden und keine echten Zugangsdaten über unsichere Netze eingeben. Für den Betrieb ist vertrauenswürdiges HTTPS oder ein abgesicherter Tunnel erforderlich.
- Auf iPhone und iPad funktioniert das Mikrofon nur in einem sicheren Kontext, normalerweise über **HTTPS**. Eine lokale HTTP-Adresse genügt dafür nicht.
- Gespräche und Einstellungen sind verschlüsselt, erzeugte und hochgeladene Dateien im Datenvolume jedoch nicht. `MASTER_KEY` und Datenvolume getrennt und sicher sichern; ein verlorener Schlüssel macht die verschlüsselten Daten unlesbar.
- Die Anmeldesperre gilt für alle Administrationsversuche gemeinsam und kann daher auch den rechtmäßigen Administrator vorübergehend aussperren. Für einen öffentlichen Betrieb sind weitere Schutzmaßnahmen und eine Sicherheitsprüfung erforderlich.
- Das Tageslimit ist kein verlässliches Kostenlimit: Es wird bei einem Neustart zurückgesetzt und erfasst nicht alle externen Anfragen. Ein separates Ausgabenlimit beim Anbieter setzen.

## Bekannte Einschränkungen

- **Sprache:** Aufnahme, Antwort und Tonwiedergabe können insbesondere auf iPhone/iPad noch fehlschlagen. Eine erfolgreiche Simulation ersetzt keinen Test auf dem verwendeten Gerät.
- **Tabellen:** Fehlende Zahlen und Division durch null können derzeit als `0` erscheinen. Berechnungen und Ergebnisse unbedingt unabhängig prüfen; nicht für wichtige Berechnungen verwenden.
- **E-Mail:** Eine Antwort kann an eine abweichende `Reply-To`-Adresse gehen; die App warnt davor, erzwingt aber nicht den ursprünglichen Absender. Die acht Sekunden Wartezeit werden nur im Browser und nicht serverseitig durchgesetzt. Postfach für reale Nachrichten nicht einrichten, bis diese Punkte behoben sind.
- **Dateien:** Gescannte PDFs ohne Textebene können nicht vorgelesen werden. Formatierung und Darstellung hängen vom Dateiformat und den am Server verfügbaren Schriften ab.
- **KI:** Antworten und erstellte Dokumente können Fehler enthalten. OpenAI-Realtime kann beim Vorlesen vom Text abweichen; Ergebnisse durch eine Person prüfen.

## Bedienung

Auf **Neues Gespräch** tippen. Darin **Sprechen** gedrückt halten, sprechen und zum Senden loslassen. Die Aufnahme läuft noch 200 Millisekunden nach und das Mikrofon wird anschließend freigegeben. Vor dem Drücken wird nichts aufgenommen. Nach einer Antwort oder Rückfrage erneut drücken. Auch Leertaste oder Enter können als Taster gehalten werden.

Unter **Gespräche** zeigt eine Auswahl den bisherigen Verlauf; mit **Fortsetzen** geht das Gespräch weiter. Unter **Dokumente** lassen sich Dateien erstellen, vorlesen, bearbeiten oder laden. PDFs können nicht direkt geändert werden; stattdessen kann eine neue Fassung erstellt werden.

Auf iPhone/iPad die Mikrofonberechtigung erlauben. Bei „Zum Home-Bildschirm“ die Option **„Als Web-App öffnen“ ausschalten**, sofern verfügbar: Als eigenständige Web-App kann iOS bei jedem Start erneut nach dem Mikrofon fragen.

## Diagnose

In der Verwaltung unter **Diagnose** kann die Betreuungsperson die Aufzeichnung für höchstens 24 Stunden starten, aktualisieren, stoppen und löschen. Sie zeigt technische Zustände, HTTP-Status und Dauer, aber keine Gesprächs- oder Dokumenttexte, Audiodaten oder Schlüssel. Die letzten höchstens 500 Einträge liegen verschlüsselt auf dem Server und werden nach 24 Stunden automatisch bereinigt, spätestens beim nächsten Serverstart. Bestehende verschlüsselte Gesprächsverläufe sind davon getrennt.

## Entwicklung und Tests

Node.js 22 oder neuer und die Abhängigkeiten installieren: `npm ci`. Mit `npm test` laufen Tests mit simulierten KI-Diensten, ohne echte API-Schlüssel. `npm audit` prüft bekannte Schwachstellen in Abhängigkeiten. Die Tests ersetzen keine Prüfung auf echten Geräten oder eine unabhängige Sicherheitsprüfung.

Weitere Details und Einschränkungen stehen im [Konzept](KONZEPT.md).
