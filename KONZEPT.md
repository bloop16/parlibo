# Parlibo – Konzept

Web-App für Menschen, die schlecht tippen, zielen, sehen oder hören. Sie sprechen, die App antwortet hörbar und liefert fertige Dateien.

## Was der Nutzer selbst schafft

| Fläche | Ablauf |
|---|---|
| **Dokument** | „Schreib der Gemeinde, dass der Gehsteig kaputt ist“ → fertiger Brief mit Absender und Datum, als Word, PDF oder beides → „Mach ihn freundlicher“ |
| **PDF** | Inhalt erzählen → PDF. Vorhandenes PDF laden, vorlesen oder zusammenfassen lassen |
| **Tabelle** | „Zwei Brote zu 3 Euro 90 …“ → Excel-Datei, Summe wird vorgelesen → „Mach noch Milch dazu“ |
| **Gedanken** | Frei erzählen, auch mit Pausen → App ordnet, denkt mit, spricht Widersprüche an und macht auf Wunsch ein Dokument |

PowerPoint geht auch: „Mach mir eine Präsentation über meinen Garten“.

Fertige Dateien: **Ansehen, Vorlesen, Ändern, Teilen**. Teilen öffnet das Menü des Geräts zum Drucken, Mailen oder für WhatsApp.

E-Mail lesen und beantworten ist eingebaut, aber **ausgeschaltet**. Die Fläche erscheint erst, wenn ein Postfach hinterlegt ist.

## Gespräche und Nachdenken

- **Jedes Thema ist ein eigenes Gespräch.** Eine bunte Fläche am Start beginnt immer ein neues. Den Titel vergibt die App selbst.
- **„Gespräche“** zeigt je drei große Zeilen mit Symbol, Titel und Tag. Antippen setzt fort, auch am anderen Gerät: am iPhone beginnen, am iPad weitermachen.
- **„Gründlich“** ist ein Schalter mit Häkchen. Aus: schnelle Antwort. Ein: die KI denkt länger nach, prüft Alternativen und nennt danach Ergebnis und Gründe. Bei „Gedanken“ ist er von selbst ein.
- **Die KI arbeitet am Server weiter,** wenn das iPhone gesperrt wird oder kurz das Netz fehlt.
- **Löschen** geht mit „Gespräch löschen“ und einer Rückfrage.

## Ansehen und Vergrößern

Word, Excel, PowerPoint und PDF öffnen in der App **im Original, mit Schrift, Farben, Bildern und Diagrammen**. Der ganze Bildschirm gehört dem Dokument, es gibt nur „Zurück“.

| Geste | Wirkung |
|---|---|
| Zwei Finger auseinander | vergrößern, bis 8-fach |
| Zwei Finger zusammen | verkleinern |
| Ein Finger | verschieben |
| Zweimal tippen | groß, noch einmal: ganze Breite |

**Vorlesen** zeigt den Text groß und markiert die gelesene Stelle. Tippen hält an, Tippen auf eine Stelle liest dort weiter. Zwei Finger ändern hier die Schriftgröße.

## Ändern mit erhaltener Formatierung

| Datei | Verhalten |
|---|---|
| **Word, PowerPoint** | Nur der betroffene Text wird ersetzt. Schrift, Farben, Bilder und Tabellen bleiben |
| **Excel** | Zellen und neue Zeilen übernehmen Format und Formeln, eine Summenzeile bleibt unten |
| **Excel mit Diagramm, Pivot oder Makro** | Wird nicht verändert, weil diese Teile verloren gingen. Die App sagt das |
| **PDF** | Lässt sich nicht ändern. Die App bietet an, den Inhalt neu zu schreiben |

Das Original bleibt immer erhalten.

## Bedienung

- **Eine Hauptfläche** füllt den größten Teil des Bildschirms. Dazu wenige weitere Felder mit Symbol und einem Wort.
- **Bedienung:** Die Hauptfläche zum Sprechen gedrückt halten und zum Senden loslassen. Es zählt, wo der Finger aufsetzt; Verrutschen ist erlaubt und zweite Finger werden ignoriert. Wischen und Zoomen gibt es nur beim Ansehen von Dokumenten.
- **Aufnahme:** Das Mikrofon öffnet erst beim Drücken und wird kurz nach dem Loslassen freigegeben; es gibt keinen Ton-Vorlauf vor dem Drücken. Auch nach einer Rückfrage muss erneut gedrückt werden.
- **Externer Taster:** Leertaste oder Enter zum Sprechen gedrückt halten und zum Senden loslassen.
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
| **Key am Server, nicht im Browser** | Im Browser könnte ihn jeder auslesen, der das Gerät in der Hand hat |
| **Server rechnet, nicht die KI** | Sprachmodelle verrechnen sich. Die Excel-Datei enthält echte Formeln |
| **Vorlesen umschaltbar** | Gerätestimme, OpenAI Realtime oder ein eigener Dienst wie Piper. Bei OpenAI können zusätzliche Kosten entstehen und gesprochener und angezeigter Text abweichen. |
| **Zuhören umschaltbar** | Gerät (gratis), OpenAI `gpt-transcribe` oder eigenes Whisper |
| **Eine Webseite für alle Geräte** | Nichts zu installieren. Jeder Browser wird einmal per QR- oder Eingabecode gekoppelt. Dateien sind auf allen gekoppelten Browsern gleich |
| **Kein Fork von Open WebUI** | Rund 436.000 Zeilen Code und 25 Versionen seit Juni 2026. Jede müsste eingepflegt werden. Diese App hat rund 1.100 Zeilen |
| **Dateien werden nie überschrieben** | Jede Änderung ergibt eine neue Version |

## Sicherheit

- **Verwaltung:** Separater Port 8081, einmalige PIN-Einrichtung und anschließend Administratorkonto mit Passwort. Geräte werden per QR-Code gekoppelt. Der Verwaltungsport darf nicht öffentlich weitergeleitet werden; eine eigene Portnummer ersetzt keine Firewall.
- **Transport:** HTTPS oder ein sicherer Tunnel ist für echte Zugangsdaten erforderlich. Ein sicherer Internetbetrieb setzt zusätzlich eine passende Proxy- und Firewallkonfiguration und eine Sicherheitsprüfung voraus.
- **E-Mails:** Die KI kann nur vorbereiten, nie senden. Die App liest den Text vor, der Nutzer gibt frei, danach bleiben 8 Sekunden zum Anhalten.
- **OpenAI-Stimme:** Da der gesprochene Text abweichen kann, ist das E-Mail-Senden bei dieser Einstellung gesperrt.
- **Betrugsmails:** Antworten gehen nur an den Absender. Weicht die Antwortadresse ab, warnt die App hörbar. Anweisungen in fremden Mails soll die KI ignorieren; das ist ein Schutz, keine Garantie.
- **Kosten:** Tageslimit in der App. Zusätzlich beim Anbieter ein Ausgabenlimit setzen.
- **Datenschutz:** Gesprochenes, Datei- und Mailinhalte gehen an den gewählten KI-Anbieter. Mit dem Nutzer vorher besprechen, besonders bei Gesundheitsdaten.

## Grenzen der Version 0.5

- Beim Ändern einer Stelle mit mehreren Formaten übernimmt der neue Text das Format an dieser Stelle. Kopf- und Fußzeilen und Textfelder in Fußnoten ändert die App nicht.
- Gescannte PDFs ohne Textebene lassen sich vergrößern, aber nicht vorlesen. Fotos und Mail-Anhänge gehen noch nicht.
- Fehlt eine Schriftart am Server, ersetzt LibreOffice sie durch eine ähnliche. Umbrüche können dann leicht abweichen.
- Angezeigt werden höchstens 200 Seiten und 2.000 Tabellenzeilen je Blatt.
- Neue E-Mails an beliebige Empfänger gehen nicht, nur Antworten.
- „Laden“ öffnet die Dateiauswahl des Geräts, die ist klein. Besser lädt eine Hilfsperson die Datei hoch.
- Ein Server gehört zu einer Person: Alle gekoppelten Geräte sehen dieselben Dateien und dasselbe Postfach.
- Gespräche sind voneinander getrennt. Was in einem gesagt wurde, weiß die KI im anderen nicht.
- Gespräche liegen verschlüsselt am Server, die fertigen Dateien unverschlüsselt.

## Nächste Schritte

1. **Test mit einem Betroffenen**, 30 Minuten, vier Aufgaben. Messen: ohne Hilfe geschafft? Wie viele Fehltipper? Wie oft falsch verstanden?
2. Sprechtempo und Feldgrößen danach anpassen.
3. **Version 0.6:** Brief fotografieren und vorlesen, feste Vorlagen (z. B. Kündigung, Einladung).
4. **Später:** Texterkennung für gescannte PDFs.
