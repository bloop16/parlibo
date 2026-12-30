# Parlibo – Konzept

Web-App für Menschen, die schlecht tippen, zielen, sehen oder hören. Sie sprechen, die App antwortet hörbar und liefert fertige Dateien.

> **Erste Entwicklungsversion:** Dieses Dokument beschreibt Ziel und aktuellen Entwicklungsstand, keine Zusage über Zuverlässigkeit, Barrierefreiheit oder Sicherheit. Nur mit Testdaten erproben; nicht produktiv einsetzen. Die bekannten Einschränkungen stehen in der [README](README.md#bekannte-einschränkungen).

## Aktuelle Menüführung

| Fläche | Ablauf |
|---|---|
| **Neues Gespräch** | Antippen öffnet ein neues Gespräch; darin **Sprechen** gedrückt halten und zum Senden loslassen |
| **Gespräche** | Vergangene Gespräche auswählen, den Verlauf lesen und bei Bedarf fortsetzen |
| **Dokumente** | Erstellen, Vorlesen, Bearbeiten, Dateien ansehen oder eine Datei laden. Beim Erstellen stehen Dokument, PDF, Tabelle und Präsentation zur Auswahl |
| **Gedanken** | Frei erzählen, auch mit Pausen → App ordnet, denkt mit, spricht Widersprüche an und macht auf Wunsch ein Dokument |

Beispiele: Einen Testbrief an die Gemeinde schreiben, ein vorhandenes PDF vorlesen oder eine Excel-Tabelle erstellen. KI-Ausgaben und Berechnungen müssen überprüft werden.

Fertige Dateien bieten **Ansehen, Vorlesen, Ändern und Teilen**, soweit Browser und Dateiformat dies unterstützen. Teilen öffnet das Menü des Geräts.

E-Mail ist experimentell und erscheint nur bei eingerichtetem Postfach. Wegen der bekannten Einschränkungen derzeit kein echtes Postfach verbinden.

## Gespräche und Nachdenken

- **Jedes Thema ist ein eigenes Gespräch.** Eine bunte Fläche am Start beginnt immer ein neues. Den Titel vergibt die App selbst.
- **„Gespräche“** zeigt je drei große Zeilen mit Symbol, Titel und Tag. Antippen öffnet den Verlauf; **Fortsetzen** führt das Gespräch weiter, auch in einem anderen gekoppelten Browser.
- **„Gründlich“** ist ein Schalter mit Häkchen. Aus: schnelle Antwort. Ein: die KI denkt länger nach, prüft Alternativen und nennt danach Ergebnis und Gründe. Bei „Gedanken“ ist er von selbst ein.
- **Die KI-Anfrage läuft am Server weiter,** wenn das iPhone gesperrt wird oder kurz das Netz fehlt, solange der Server läuft.
- **Löschen** geht mit „Gespräch löschen“ und einer Rückfrage.

## Ansehen und Vergrößern

Word, Excel, PowerPoint und PDF können als gerenderte Seiten angezeigt werden. Die Darstellung hängt von LibreOffice, den installierten Schriften und der jeweiligen Datei ab. In der Originalansicht gibt es nur „Zurück“.

| Geste | Wirkung |
|---|---|
| Zwei Finger auseinander | vergrößern, bis 8-fach |
| Zwei Finger zusammen | verkleinern |
| Ein Finger | verschieben |
| Zweimal tippen | groß, noch einmal: ganze Breite |

**Vorlesen** zeigt erkannten Text groß und markiert die gelesene Stelle. Tippen hält an, Tippen auf eine Stelle liest dort weiter. Zwei Finger ändern hier die Schriftgröße. Bilder und gescannte PDFs ohne Textebene werden nicht erkannt.

## Ändern mit erhaltener Formatierung

| Datei | Verhalten |
|---|---|
| **Word, PowerPoint** | Die Bearbeitung versucht Formatierung und Bilder zu erhalten; das Ergebnis muss geprüft werden |
| **Excel** | Beim Setzen von Zellen oder Anhängen von Zeilen sollen Format und Formeln erhalten bleiben |
| **Excel mit Diagramm, Pivot oder Makro** | Wird nicht verändert, weil diese Teile verloren gingen. Die App sagt das |
| **PDF** | Lässt sich nicht ändern. Die App bietet an, den Inhalt neu zu schreiben |

Änderungen werden als neue Datei gespeichert; das Original wird nicht überschrieben.

## Bedienung

- **Eine Hauptfläche** füllt den größten Teil des Bildschirms. Dazu wenige weitere Felder mit Symbol und einem Wort.
- **Bedienung:** Die Hauptfläche zum Sprechen gedrückt halten und zum Senden loslassen. Es zählt, wo der Finger aufsetzt; Verrutschen ist erlaubt und zweite Finger werden ignoriert. Wischen und Zoomen gibt es nur beim Ansehen von Dokumenten.
- **Aufnahme:** Das Mikrofon öffnet erst beim Drücken und wird kurz nach dem Loslassen freigegeben; es gibt keinen Ton-Vorlauf vor dem Drücken. Auch nach einer Rückfrage muss erneut gedrückt werden.
- **Externer Taster:** Auf der Startseite öffnet Leertaste oder Enter ein neues Gespräch. Darin zum Sprechen gedrückt halten und zum Senden loslassen.
- **Sprachbefehle:** Stopp, Nochmal, Langsamer, Schneller, Denk gründlich, Antworte schnell, Neues Gespräch, Gespräche, Dateien, Zurück.
- **Ohne Sehen:** Eigene Töne für Zuhören, Verstanden, Arbeiten, Fertig, Fehler.
- **Ohne Hören:** Der gerade gesprochene Satz steht groß am Bildschirm. Abschaltbar.

## Aufbau

```
Handy, Tablet, PC ──HTTPS──> Parlibo-Server ──> Claude oder OpenAI
  Mikrofon, Vorlesen          API-Key verschlüsselt     (denkt und formuliert)
  große Flächen               Word, PDF, Excel, PowerPoint
                              E-Mail (optional)
```

| Entscheidung | Grund |
|---|---|
| **Key am Server, nicht im Browser** | API-Schlüssel werden serverseitig aufbewahrt |
| **Server rechnet, nicht die KI** | Die Excel-Datei enthält echte Formeln; die bekannten Probleme mit fehlenden Werten und Division durch null bleiben zu beheben |
| **Vorlesen umschaltbar** | Gerätestimme, OpenAI Realtime oder ein eigener Dienst wie Piper. Bei OpenAI können zusätzliche Kosten entstehen und gesprochener und angezeigter Text abweichen. |
| **Zuhören umschaltbar** | Gerät, OpenAI `gpt-transcribe` oder eigener Whisper-kompatibler Dienst |
| **Eine Webseite für alle Geräte** | Nichts zu installieren. Jeder Browser wird einmal per QR- oder Eingabecode gekoppelt. Dateien sind auf allen gekoppelten Browsern gleich |
| **Dateien werden nie überschrieben** | Jede Änderung ergibt eine neue Version |

## Sicherheit

- **Verwaltung:** Separater Port 8081, einmalige PIN-Einrichtung und anschließend Administratorkonto mit Passwort. Browser werden per QR- oder Eingabecode gekoppelt. Der Verwaltungsport darf nicht öffentlich weitergeleitet werden; eine eigene Portnummer ersetzt keine Firewall.
- **Transport:** HTTPS oder ein sicherer Tunnel ist für echte Zugangsdaten erforderlich. Ein sicherer Internetbetrieb setzt zusätzlich eine passende Proxy- und Firewallkonfiguration und eine Sicherheitsprüfung voraus.
- **E-Mails:** Die KI bereitet eine Antwort vor; die App sieht eine Freigabe und acht Sekunden zum Anhalten vor. Diese Wartezeit wird derzeit nur im Browser durchgesetzt, nicht serverseitig. Kein echtes Postfach verwenden.
- **OpenAI-Stimme:** Da der gesprochene Text abweichen kann, ist das E-Mail-Senden bei dieser Einstellung gesperrt.
- **Antwortadresse:** Eine Antwort kann an die `Reply-To`-Adresse statt an den Absender gehen. Bei Abweichung ist eine Warnung vorgesehen; eine Beschränkung auf den Absender ist nicht implementiert.
- **Kosten:** Das Tageslimit wird bei Neustart zurückgesetzt und erfasst nicht alle externen Anfragen. Zusätzlich beim Anbieter ein Ausgabenlimit setzen.
- **Datenschutz:** Gesprächs- und gegebenenfalls Datei- und Mailinhalte können an den gewählten KI-Anbieter gehen. Für Spracherkennung und Sprachausgabe können weitere Dienste ausgewählt sein. Keine vertraulichen Daten für diese Entwicklungsversion verwenden.
- **Diagnose:** Optional und für höchstens 24 Stunden aktiv. Technische Ereignisse werden ohne Gesprächs- oder Dokumenttexte, Audiodaten und Schlüssel verschlüsselt gespeichert und automatisch gelöscht.

## Grenzen der ersten Entwicklungsversion

- Beim Ändern einer Stelle mit mehreren Formaten übernimmt der neue Text das Format an dieser Stelle. Kopf- und Fußzeilen und Textfelder in Fußnoten ändert die App nicht.
- Gescannte PDFs ohne Textebene lassen sich vergrößern, aber nicht vorlesen. Fotos und Mail-Anhänge gehen noch nicht.
- Fehlt eine Schriftart am Server, ersetzt LibreOffice sie durch eine ähnliche. Umbrüche können dann leicht abweichen.
- Angezeigt werden höchstens 200 Seiten und 2.000 Tabellenzeilen je Blatt.
- Neue E-Mails an beliebige Empfänger gehen nicht, nur Antworten.
- „Laden“ öffnet die Dateiauswahl des Geräts, die ist klein. Besser lädt eine Hilfsperson die Datei hoch.
- Ein Server gehört zu einer Person: Alle gekoppelten Geräte sehen dieselben Dateien und dasselbe Postfach.
- Gespräche sind voneinander getrennt. Was in einem gesagt wurde, weiß die KI im anderen nicht.
- Gespräche liegen verschlüsselt am Server, die fertigen Dateien unverschlüsselt.
- Aufnahme, Antwort und Wiedergabe sind auf echten iPhones und iPads noch nicht ausreichend getestet. Die App nicht als alleinige Hilfe verwenden.
- Fehlende Zahlen und Division durch null können in Tabellen als `0` erscheinen. Für wichtige Berechnungen nicht verwenden.

## Nächste Schritte

1. **Test mit einem Betroffenen**, 30 Minuten, vier Aufgaben. Messen: ohne Hilfe geschafft? Wie viele Fehltipper? Wie oft falsch verstanden?
2. Sprechtempo und Feldgrößen danach anpassen.
3. Sprachwiedergabe, E-Mail-Schutz und Tabellenberechnungen auf echten Geräten und mit gezielten Tests absichern.
4. Später: Brief fotografieren, Texterkennung für gescannte PDFs und feste Vorlagen prüfen.
