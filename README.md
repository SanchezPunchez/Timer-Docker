# Arbeitszeit Timer für Docker und Unraid

Dieses Projekt ist eine eigenständige Docker-Variante von `Timer-HTML`. Die React-/TypeScript-Oberfläche und alle Timer-Funktionen bleiben erhalten. Das Backend läuft weiterhin mit Node.js, speichert die Daten aber relational und transaktional in SQLite.

`Timer-HTML` und `Timer-WPF` werden von diesem Projekt nicht benötigt und nicht verändert.

## Enthalten

- React 19, TypeScript und Vite
- Node.js-HTTP-Server
- SQLite über `better-sqlite3`
- Multi-Stage-Docker-Build auf Node.js 24
- persistentes Datenverzeichnis `/data`
- Healthcheck unter `/api/health`
- Unterstützung für Unraid-PUID/PGID (standardmäßig `99:100`)
- Docker Compose für Unraid
- optionales Unraid-Docker-Template
- automatischer Import einer bisherigen `app-data.json`
- Online-Backup für SQLite
- automatischer Test und Image-Build über GitHub Actions
- Veröffentlichung als `ghcr.io/sanchezpunchez/timer-docker:latest`

## Schnellstart auf Unraid mit Docker Compose

Sobald das öffentliche Image auf GitHub Container Registry verfügbar ist, genügt im Ordner mit der `docker-compose.yml`:

```sh
docker compose pull
docker compose up -d
```

Anschließend ist der Timer erreichbar unter:

```text
http://UNRAID-IP:4174
```

Die Daten liegen unabhängig vom Container unter:

```text
/mnt/user/appdata/timer
```

Falls der Port `4174` bereits verwendet wird, ändere nur die linke Zahl in `docker-compose.yml`, beispielsweise auf `4180:4174`.

## Installation über die Unraid-Weboberfläche

Es gibt zwei Möglichkeiten:

1. Über **Docker → Add Container** einen Container mit dem Repository `ghcr.io/sanchezpunchez/timer-docker:latest` anlegen.
2. Die Datei `unraid/my-arbeitszeit-timer.xml` als Benutzer-Template unter `/boot/config/plugins/dockerMan/templates-user/` ablegen und anschließend das Template **Arbeitszeit-Timer** auswählen.

Benötigte Zuordnungen:

| Typ | Container | Unraid/Host |
| --- | --- | --- |
| Port | `4174/tcp` | `4174` oder ein anderer freier Port |
| Pfad | `/data` | `/mnt/user/appdata/timer` |
| Variable | `TZ` | `Europe/Berlin` |
| Variable | `PUID` | `99` |
| Variable | `PGID` | `100` |

Als Netzwerkmodus genügt `bridge`. Der Container benötigt weder `privileged` noch Zugriff auf den Docker-Socket.

Da das Template ein Registry-Image verwendet, kann Unraid neue Versionen wie bei anderen Docker-Apps erkennen und über **Update Ready → Update** installieren.

## Lokales Image ohne GitHub bauen

Für Entwicklung oder Tests kann weiterhin direkt aus dem Quellcode gebaut werden:

```sh
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build
```

Dabei wird das lokale Image `timer:local` verwendet. Für dieses lokale Image kann Unraid keine Registry-Updates erkennen.

## Persistenz und SQLite

Die produktiven Dateien werden ausschließlich unter `/data` erzeugt:

```text
/data/timer.sqlite
/data/timer.sqlite-wal
/data/timer.sqlite-shm
/data/backups/
```

Das Unraid-`appdata`-Share sollte auf einem SSD-/NVMe-Pool liegen und während des Betriebs nicht vom Mover auf das Array verschoben werden. Container und SQLite-Datei müssen auf demselben lokalen Unraid-Host laufen; `/data` darf kein SMB- oder NFS-Mount sein.

## Vorhandene Daten aus Timer-HTML importieren

Vor dem ersten Start kann die bisherige Datei `app-data.json` in das neue Appdata-Verzeichnis kopiert werden:

```text
/mnt/user/appdata/timer/app-data.json
```

Beim ersten Start wird sie automatisch und vollständig nach SQLite importiert. Nach erfolgreichem Import wird sie in `app-data.imported.json` umbenannt. Die ursprüngliche `Timer-HTML`-Installation wird dabei nicht verändert.

Der Import wird nur durchgeführt, wenn die SQLite-Datenbank noch keine Timer-Daten enthält.

## Backup

Ein konsistentes Online-Backup lässt sich bei laufendem Container erstellen:

```sh
docker exec --user 99:100 timer node server/backup.mjs
```

Das Backup landet als datierte SQLite-Datei unter:

```text
/mnt/user/appdata/timer/backups
```

Wenn andere Werte für `PUID` und `PGID` verwendet werden, müssen sie beim Backup-Befehl ebenfalls angepasst werden.

Zusätzlich sollte das gesamte Appdata-Verzeichnis in die reguläre Unraid-Backupstrategie aufgenommen werden. Für ein einfaches Dateisystem-Backup sollte der Container vorher gestoppt werden, damit Datenbank-, WAL- und SHM-Datei zusammen konsistent gesichert werden.

## Aktualisierung

Bei Installation über das Unraid-Template erscheint eine neue Registry-Version als **Update Ready** und kann direkt über den Docker-Tab installiert werden.

Bei Docker Compose:

```sh
docker compose pull
docker compose up -d
```

Das neue Image ersetzt nur den Container; `/data` bleibt erhalten. Vor größeren Updates empfiehlt sich ein SQLite-Backup.

## Veröffentlichung über GitHub

Der Workflow `.github/workflows/docker-publish.yml` führt bei jedem Push auf `main` die Datenbanktests und den Frontend-Build aus. Sind beide erfolgreich, veröffentlicht er:

```text
ghcr.io/sanchezpunchez/timer-docker:latest
```

Tags wie `v1.2.0` erzeugen zusätzlich die Image-Tags `1.2.0` und `1.2`.

Nach der ersten erfolgreichen Veröffentlichung muss das Container-Paket einmalig in GitHub unter **Packages → timer-docker → Package settings → Change visibility** auf **Public** gesetzt werden. Danach kann Unraid das Image ohne GitHub-Anmeldung laden und Updates erkennen.

## Lokale Entwicklung

```sh
npm install
npm run dev
```

Frontend: `http://localhost:5173`  
Backend: `http://localhost:4174`

Lokale Entwicklungsdaten landen in `server/data` und werden nicht versioniert.

Prüfungen:

```sh
npm run build
npm run test:database
```

## Sicherheit

Die Anwendung besitzt derzeit keine eigene Benutzeranmeldung. Sie sollte daher nur im vertrauenswürdigen LAN oder hinter einem Reverse Proxy mit HTTPS und Authentifizierung veröffentlicht werden. Port `4174` sollte nicht ungefiltert aus dem Internet erreichbar sein.

Cross-Origin-Zugriffe sind standardmäßig deaktiviert. Falls sie ausdrücklich benötigt werden, kann genau ein Ursprung über `CORS_ORIGIN`, beispielsweise `https://timer.example.de`, freigeschaltet werden.
