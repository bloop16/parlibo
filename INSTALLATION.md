# Installation und Einrichtung

> **Erste Entwicklungsversion:** Nur mit Testdaten in einem geschützten LAN oder VPN erproben. Nicht produktionsreif und nicht ohne Sicherheitsprüfung öffentlich betreiben. Sprache und Bedienbarkeit müssen auf den eigenen Geräten geprüft werden. Bekannte Einschränkungen stehen in der [README](README.md#bekannte-einschränkungen).

## 1. Voraussetzungen

- Linux-Server mit Docker und Docker Compose, etwa 1 GB freiem Arbeitsspeicher sowie ausreichend Speicherplatz. Das Image enthält LibreOffice und Poppler; der erste Build kann dauern.
- Die lokale IP-Adresse des Servers, z. B. `192.168.1.10` als Platzhalter.
- Für die KI ein eigener API-Schlüssel von Claude oder OpenAI. Für OpenAI-Spracherkennung ist zusätzlich ein OpenAI-Schlüssel nötig. Alternativ können Gerätestimmen und eigene Sprachdienste verwendet werden.
- Für iPhone/iPad und den sicheren Betrieb: eine vertrauenswürdige HTTPS-Adresse. Diese Anleitung richtet weder eine Domain noch HTTPS automatisch ein.

## 2. Konfiguration und Start

Im Projektordner:

```bash
test -e .env || cp .env.example .env
chmod 600 .env
nano .env
```

Eine bereits vorhandene `.env` bleibt dabei erhalten. In `.env` setzen:

1. `ADMIN_PIN`: eine einmalige Server-PIN mit mindestens acht Zeichen. Sie wird für die erste Einrichtung und gegebenenfalls die lokale Wiederherstellung benötigt.
2. `MASTER_KEY`: einen zufälligen, dauerhaft unveränderten Schlüssel. Erzeuge ihn z. B. mit `openssl rand -hex 32` und übertrage das Ergebnis in die Datei.
3. `ADMIN_BIND_ADDRESS`: für den Zugriff im Heimnetz die **eigene lokale IP des Servers** eintragen. Der Standard `127.0.0.1` erlaubt den Zugriff nur direkt am Server bzw. über einen SSH-Tunnel.
4. `PUBLIC_ORIGIN`: zunächst leer lassen. Wenn später eine öffentliche HTTPS-Adresse eingerichtet ist, diese ohne abschließenden Schrägstrich eintragen, z. B. `https://parlibo.example`. Sie wird für App-Links und QR-Codes verwendet.

PIN, Schlüssel und Passwörter nicht weitergeben oder ins Repository einchecken. Insbesondere `MASTER_KEY` nach der Einrichtung nicht ändern. Die Datei `.env` und das Datenvolume sicher und getrennt sichern.

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=50 sprachhelfer
```

Die App ist jetzt unter `http://<server-ip>:8080/` erreichbar, die Verwaltung unter `http://<server-ip>:8081/admin`. Bei der Standardbindung `127.0.0.1` ist die Verwaltung nur am Server selbst erreichbar. Ein Neustart des Servers startet den Container normalerweise automatisch.

**Achtung:** HTTP ist unverschlüsselt, auch im Heimnetz. Beim Testen keine produktiven Zugangsdaten oder vertraulichen Inhalte verwenden. Für das iPhone-Mikrofon und einen sicheren Betrieb zuerst HTTPS bzw. einen sicheren Tunnel einrichten.

## 3. Administratorkonto

1. Die Verwaltungsseite auf Port 8081 öffnen und mit der in `.env` gesetzten `ADMIN_PIN` anmelden.
2. Benutzername oder E-Mail und ein Passwort mit mindestens zwölf Zeichen eingeben. Es gibt keine Pflicht zu Sonderzeichen oder Zahlen; verwende trotzdem ein einzigartiges, schwer zu erratendes Passwort.
3. Nach dem Anlegen funktioniert die PIN nicht mehr zur Anmeldung. Bereits gekoppelte Geräte werden abgemeldet und müssen erneut gekoppelt werden. Gespräche, Dateien und Einstellungen bleiben erhalten.
4. Unter **Administratorkonto ändern** lassen sich Benutzername und Passwort mit dem aktuellen Passwort ändern. Andere Admin-Sitzungen werden dadurch abgemeldet. Die Sitzung endet nach 30 Minuten; **Abmelden** beendet sie sofort.
5. Nach fünf falschen Anmeldeversuchen wird die Anmeldung für fünf Minuten gesperrt. Die Sperre gilt für alle Benutzer zusammen und bleibt auch nach einem Neustart bestehen.

## 4. KI, Sprache und Geräte

1. In der Verwaltung Anbieter, Modell und API-Schlüssel eintragen; **Speichern** und **Verbindung testen** wählen.
2. Für Testbriefe Namen und Absender hinterlegen. Das optionale E-Mail-Postfach für echte Nachrichten **nicht einrichten**: Antwortadresse und Wartezeit haben bekannte Sicherheitslücken. OAuth-only-Postfächer werden nicht unterstützt.
3. Bei **Geräte** einen Kopplungscode erstellen. Den QR-Code mit dem iPhone oder iPad scannen oder den zwölfstelligen Code auf der App-Seite eingeben. Groß- und Kleinschreibung beachten; Bindestriche dürfen weggelassen werden. Beide Varianten gehören zu derselben Einladung: Sie gilt insgesamt einmal und 15 Minuten.
4. Bei Bedarf **Alle Geräte abmelden** wählen. Bereits gespeicherte Gespräche und Dateien bleiben erhalten.

Solange `PUBLIC_ORIGIN` leer ist, verwendet der QR-Code die Hostadresse der Verwaltungsseite und den App-Port 8080. Steht dort später eine HTTPS-Adresse, verwendet er diese. Nach Änderungen an `.env` den Container mit `docker compose up -d` neu erstellen.

Die Kopplung gilt für den **jeweiligen Browser**, nicht für das gesamte Gerät. Safari und Edge brauchen daher jeweils eine eigene Einladung. Nach zehn falschen Eingabecodes muss eine Minute gewartet werden; QR-Codes bleiben nutzbar.

Für iPhone/iPad die Mikrofonberechtigung erteilen und HTTPS verwenden. Bei **Teilen > Zum Home-Bildschirm** gegebenenfalls **„Als Web-App öffnen“ ausschalten**. Für längere Spracheingaben kann OpenAI oder ein eigener mehrsprachiger Whisper-Dienst zuverlässiger sein als die geräteeigene Erkennung.

Für **Vorlesen** kann neben der Gerätestimme und einem eigenen Dienst auch OpenAI mit den Stimmen `marin`, `cedar` oder `alloy` gewählt werden. Dafür ist der OpenAI-API-Schlüssel erforderlich. Parlibo verwendet `gpt-realtime-2.1-mini`, nicht die auslaufenden `tts-1`- oder `gpt-4o-mini-tts`-Modelle. Die vorgelesenen Texte werden an OpenAI übertragen; es entstehen zusätzliche Kosten. Die Stimme ist künstlich erzeugt und kann vom Text abweichen, insbesondere beim Vorlesen von Dokumenten. E-Mail-Senden ist deshalb bei OpenAI-Sprachausgabe gesperrt. Ein Wechsel der Sprachausgabe verwirft offene E-Mail-Freigaben.

Nach Änderungen an der Sprachausgabe die App in allen verwendeten Browsern neu laden. Auch bei erfolgreichem Verbindungstest muss die Wiedergabe auf dem iPhone oder iPad selbst geprüft werden.

Parlibo versieht JavaScript und Stylesheets automatisch mit einer Inhaltsversion, damit Browser und Reverse-Proxys nach Aktualisierungen keine veralteten Dateien verwenden. Die HTML-Seiten dürfen vom Proxy nicht zwischengespeichert werden; Query-Parameter müssen für den Cache-Schlüssel berücksichtigt werden.

## 5. Netzwerk und HTTPS

- Port **8081 ist ausschließlich für die Verwaltung**; auf App-Port 8080 werden weder `/admin` noch die Verwaltungs-API bereitgestellt.
- Den Verwaltungsport **nicht im Router weiterleiten und nicht über einen öffentlichen Reverse Proxy veröffentlichen**. Eine Bindung an die lokale IP allein beweist keine Sicherheit gegen weitergeleitete oder geroutete Zugriffe. Router, Host-Firewall und Docker-Netzwerke kontrollieren; Docker-Portfreigaben können übliche Firewall-Regeln umgehen. Nur vertrauenswürdigen LAN- bzw. VPN-Geräten Zugriff erlauben.
- Für einen späteren externen App-Zugang nur Port 8080 hinter einem korrekt eingerichteten HTTPS-Reverse-Proxy betreiben. Der Proxy muss `Host` erhalten und `X-Forwarded-Proto` selbst setzen sowie von außen mitgelieferte Forwarding-Header entfernen. Direkten Zugriff auf Port 8080 am Host auf vertrauenswürdige Quellen bzw. den Proxy beschränken.
- Ein gültiges Zertifikat, sichere Proxy- und Routerkonfiguration sowie eine unabhängige Sicherheitsprüfung sind erforderlich. Die App besitzt keine Mehrfaktor-Authentifizierung; ein offener Internetbetrieb ist nicht allein durch diese Anleitung abgesichert. Bis dahin LAN oder VPN verwenden.
- Das Tageslimit wird im Arbeitsspeicher gezählt und nach einem Neustart zurückgesetzt. Zusätzlich ein Ausgabenlimit beim KI-Anbieter setzen.

## 6. Backup und Updates

Das Docker-Volume `daten` enthält Einstellungen, Gespräche und Dateien. Einstellungen und Gespräche sind verschlüsselt; Dateien und Teile ihrer Metadaten liegen unverschlüsselt vor. Sichere das Volume und separat den `MASTER_KEY` aus `.env` an geschützten Orten. Ohne den ursprünglichen Schlüssel lassen sich die verschlüsselten Daten nicht wiederherstellen.

Die optionale Diagnose speichert höchstens 500 technische Ereignisse verschlüsselt im Volume. Sie enthält keine Gesprächs- oder Dokumenttexte, Audiodaten oder Schlüssel. In der Verwaltung unter **Diagnose** starten, nach dem Test **Aktualisieren** wählen und das Protokoll bei Bedarf löschen; der Modus und die Einträge laufen nach 24 Stunden ab. Ist der Server dabei ausgeschaltet, werden abgelaufene Einträge beim nächsten Start bereinigt.

Für Updates vorher ein geprüftes Backup erstellen, anschließend:

```bash
git pull --ff-only
docker compose up -d --build
docker compose ps
```

`docker compose down -v` nicht verwenden: `-v` löscht das Datenvolume. `.env` bei Updates nicht durch `.env.example` ersetzen.

## 7. Zugang wiederherstellen

Nur eine Person mit Server- und Docker-Zugriff kann das Konto zurücksetzen. Der Dienst muss währenddessen gestoppt sein, damit keine parallel laufende Instanz die Konfiguration überschreibt:

```bash
docker compose stop sprachhelfer
docker compose run --rm --no-deps sprachhelfer node lib/reset-admin.js
docker compose up -d
```

Danach `/admin` auf Port 8081 öffnen, die aktuelle `ADMIN_PIN` aus `.env` verwenden und ein neues Administratorkonto anlegen. Alle Geräte müssen erneut gekoppelt werden. Gespräche, Dateien, API-Schlüssel und der unveränderte `MASTER_KEY` bleiben erhalten. Ist nur die PIN verloren, kann sie in `.env` vor dem Neustart neu gesetzt werden. Ist der `MASTER_KEY` verloren, hilft dieser Vorgang nicht.

## 8. Häufige Probleme

- **Verwaltung nicht erreichbar:** `docker compose ps` prüfen; `ADMIN_BIND_ADDRESS` muss eine IP des Servers sein. Nach einer Änderung `docker compose up -d` ausführen. Für Zugriff über das Netzwerk darf nicht `127.0.0.1` gesetzt sein.
- **Mikrofon auf dem iPhone funktioniert nicht:** vertrauenswürdiges HTTPS verwenden, Mikrofonberechtigung prüfen und die Seite nach Freigabe neu öffnen.
- **Keine Antwort oder kein Ton:** In der Verwaltung die Diagnose starten, die App neu laden und den Fehler erneut auslösen. Danach in der Verwaltung **Aktualisieren** wählen. Prüfen, ob beim Vorlesen der gewünschte Dienst gespeichert ist. Die Diagnose ist technisch und zeigt keine Gesprächsinhalte.
- **Kopplungscode wird nicht angezeigt:** Die Eingabe erscheint nur in einem noch nicht gekoppelten Browser. In der Verwaltung unter **Geräte** eine neue Einladung erzeugen; QR-Code und Eingabecode gelten zusammen einmalig.
- **QR-Code zeigt die falsche Adresse:** `PUBLIC_ORIGIN` in `.env` prüfen und den Container neu erstellen. Kein Pfad und kein abschließender Schrägstrich.
- **Anmeldung gesperrt:** fünf Minuten warten; ein Neustart verkürzt die Sperre nicht.
- **Container startet nicht / Konfiguration nicht lesbar:** Compose-Logs prüfen. Den ursprünglichen `MASTER_KEY` verwenden; keine Volumes löschen.
