# bye-bye-bambu

Eigene, cloudfreie Steuerung für einen Bambu Lab P2S mit AMS: Druckwarteschlange, Live-Status, Kamera und
Filamentverwaltung per NFC – ohne Bambu Cloud und ohne die Bambu-Handy-App.

Dieses Repository ist die Klammer des Projekts. Es enthält keinen Laufzeitcode, sondern bindet die drei Teile als
Git-Submodule ein und hält alles, was mehr als einen Teil betrifft.

> **Status:** Planung. Die beiden Apps laufen (v1.0.0), das Backend ist noch nicht begonnen. Der Scope ist geprüft,
> vor dem ersten Code stehen sechs Entscheidungen aus: [docs/SCOPE_REVIEW.md](docs/SCOPE_REVIEW.md).

## Teile

| Ordner | Repo | Rolle |
| --- | --- | --- |
| [`bonzai-backend/`](https://github.com/CaptainUnbrauchbar/bonzai-backend) | Backend | Bridge auf einem Raspberry Pi: MQTT/FTPS zum Drucker, NFC-Leser, API für die Apps |
| [`printing-queue-app/`](https://github.com/CaptainUnbrauchbar/printing-queue-app) | Frontend | Druckaufträge von Freunden, künftig auch die Druckeransicht |
| [`inventory-app/`](https://github.com/CaptainUnbrauchbar/inventory-app) | Frontend | Werkstatt-Inventar mit den Filamentspulen |

Was genau in welches Repo gehört und wer welche Daten besitzt: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Klonen

```bash
git clone https://github.com/CaptainUnbrauchbar/bye-bye-bambu.git
cd bye-bye-bambu
git submodule update --init
```

Ohne `--recursive`: Die Druckwarteschlange bindet die Inventar-App selbst noch einmal ein, das braucht es hier
nicht.

## Mit Submodulen arbeiten

Jeder Teil bleibt ein eigenes Repo mit eigener CI und eigenen Releases. Geändert und committet wird im jeweiligen
Unterordner. Das Hauptrepo merkt sich nur, welche Stände zusammenpassen:

```bash
git submodule update --remote          # alle drei auf den neuesten Stand ihres main holen
git add bonzai-backend inventory-app printing-queue-app
git commit -m "chore: Submodule aktualisiert"
```

## Dokumentation

- [docs/SCOPE_REVIEW.md](docs/SCOPE_REVIEW.md) – Prüfung des Scopes: Korrekturen, Lücken, Empfehlungen, offene
  Entscheidungen, Phasen
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – Repo-Zuschnitt, Datenhoheit, Verbindungen
- [docs/OPEN_SOURCE.md](docs/OPEN_SOURCE.md) – Arbeitspakete und was davon schon öffentlich existiert
- [bonzai-backend/docs/PROJECT_SCOPE.md](https://github.com/CaptainUnbrauchbar/bonzai-backend/blob/main/docs/PROJECT_SCOPE.md)
  – ursprünglicher Scope
- [Issues](https://github.com/CaptainUnbrauchbar/bye-bye-bambu/issues) – Arbeitspakete, nach Phasen in
  Meilensteinen

## Lizenz

[MIT](LICENSE) © 2026 Florian Frankreiter
