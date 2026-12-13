# Architektur und Repo-Zuschnitt

Stand: 2026-12-13. Das ist ein **Vorschlag**, er setzt die Empfehlungen aus [SCOPE_REVIEW.md](SCOPE_REVIEW.md)
voraus (eigene Bridge, direkter Zugriff über das VPN, ausgehender Status-Kanal). Fällt eine Entscheidung anders
aus, ändert sich vor allem der Abschnitt „Verbindungen“, kaum der Zuschnitt der Repos.

## Die vier Repos

| Repo | Rolle | Läuft auf | Sichtbarkeit |
| --- | --- | --- | --- |
| `bye-bye-bambu` (dieser Ordner) | Klammer: bindet die drei anderen als Submodule ein, hält alles Übergreifende | – | privat |
| `bonzai-backend` | Bridge zum Drucker | Raspberry Pi im Heimnetz | privat |
| `printing-queue-app` | Oberfläche für Aufträge und Drucker | Cloudflare Worker | öffentlich |
| `inventory-app` | Oberfläche für Inventar und Spulen | Cloudflare Worker | öffentlich |

## Was gehört wohin

### `bye-bye-bambu` – übergreifend, kein Laufzeitcode

- Scope, Architektur, Entscheidungen, Open-Source-Übersicht (`docs/`)
- Einrichtung der Hardware: Druckereinstellungen, Pi, NFC-Leser, VPN
- Arbeitspakete (Issues, Meilensteine) für alle drei Repos
- Regeln für die Arbeit über Repo-Grenzen (`CLAUDE.md`)
- Später: ein Skript, das alle drei lokal startet

### `bonzai-backend` – alles, was den Drucker oder den NFC-Leser anfasst

- `PrinterService`: MQTT-Verbindung, Zustandsmodell, Steuerbefehle, FTPS-Upload; Mock mit aufgezeichneten Meldungen
- `QueueService`: Maschinen-Warteschlange, Zustandsautomat, Plattenfreigabe
- Auswertung von `.gcode.3mf`, Pre-Flight, AMS-Zuordnung
- `NfcService`: PC/SC-Leser, OpenSpool lesen und schreiben; Mock
- Slot-Zuweisung: `ams_filament_setting`, K-Profil, automatische Slot-Erkennung
- Verbrauch je Spule berechnen und ans Inventar melden (mit Zwischenspeicher, falls das Internet fehlt)
- Upload-Endpunkt für OrcaSlicer
- Ereignisse an die Druckwarteschlange melden
- Konfiguration für go2rtc, Einrichtung und Betrieb auf dem Pi
- REST- und WebSocket-API mit OpenAPI-Beschreibung – der Vertrag für beide Apps

### `printing-queue-app` – Aufträge und Druckeransicht

Bleibt, was sie ist (Aufträge von Freunden). Neu, nur für den Admin:

- Bereich „Drucker“: Live-Status, AMS, Kamera, Steuerung, HMS-Meldungen
- Maschinen-Warteschlange: geslicte Datei einem Auftrag zuordnen, Zuordnung der Filamente, Start,
  Plattenfreigabe, Objekte überspringen
- Endpunkt für Ereignisse der Bridge → Auftragsstatus und Web Push (Push gibt es dort schon)
- Einstellungen: Adresse und Token der Bridge

### `inventory-app` – Spulen

Bleibt die einzige Quelle für Spulen. Neu:

- Felder an der Spule: NFC-UID, Bambu-Filament-ID, K-Profil, Temperaturen (als `attributes`, ohne Schemaänderung
  möglich)
- „Tag verknüpfen / beschreiben“ über den Leser am Pi, optional Web NFC auf Android
- „In AMS-Slot laden“ und Anzeige, welche Spule in welchem Slot steckt
- Verbrauchsbuchungen der Bridge über die vorhandene Schnittstelle `POST /api/items/:id/adjust`

## Datenhoheit

Jede Datenart hat genau einen Besitzer. Die anderen fragen ab oder halten höchstens eine Kopie zum Nachschlagen.

| Daten | Besitzer | Bemerkung |
| --- | --- | --- |
| Spule: Material, Farbe, Restgewicht, NFC-UID, Filament-ID, K-Profil | `inventory-app` | Die Bridge hält eine Kopie, damit Scan und Druck auch ohne Internet gehen. |
| Auftrag eines Freundes, Verlauf, Nutzer, Push-Abos | `printing-queue-app` | Unverändert. |
| Maschinen-Job (eine Platte einer `.gcode.3mf`), Reihenfolge, Plattenzustand | `bonzai-backend` | Kann auf einen Auftrag verweisen; ein Auftrag kann mehrere Jobs haben. |
| AMS-Belegung (Slot → Spule), Druckhistorie der Maschine | `bonzai-backend` | |
| Druckerzustand | Drucker | Die Bridge hält ihn nur im Speicher. |
| Zugangsdaten des Druckers | `.env` auf dem Pi | Nie in einer Datenbank, nie im Repo. |

**Begriffe:** „Auftrag“ = Wunsch eines Freundes in der Druckwarteschlange. „Job“ = ein Lauf auf der Maschine in der
Bridge. Der Scope nennt beides „Queue“; das führt sonst zu Verwechslungen.

**Filamentabzug:** Nur die Bridge zieht ab, je Spule und auch bei Abbruch. Die Druckwarteschlange meldet einen
Auftrag danach mit `deduct: false` fertig und zeigt nur noch Gramm und Kosten.

## Verbindungen

```text
                          Internet
   ┌───────────────────────────┴───────────────────────────┐
   │  Cloudflare                                           │
   │  [printing-queue-app]  ──(Service Binding)──►  [inventory-app]
   └────▲──────────────────────────▲───────────────────────┘
        │ (3) Ereignisse,          │ (4) Verbrauch buchen,
        │     Auftragsstatus       │     Spulen abrufen
        │     HTTPS + API-Token    │     HTTPS + API-Token
        │                          │
   ┌────┴──────────────────────────┴────┐         Heimnetz
   │  Raspberry Pi                      │
   │  [bonzai-backend]   [go2rtc]       │◄──(1) HTTPS + Token über VPN──  Browser des Admins
   │       │  ▲              │          │        (REST, WebSocket, Kamera)   (PWA von Cloudflare)
   │   USB │  │              │          │
   │  [NFC-Leser]            │          │◄──(2) HTTP im LAN──  OrcaSlicer (Upload)
   └───────┼─────────────────┼──────────┘
           │ MQTTS 8883      │ RTSPS 322
           │ FTPS 990        │
       [Bambu Lab P2S + AMS]
```

1. **Steuern und Ansehen:** Der Browser des Admins spricht direkt mit der Bridge. Nur Geräte im eigenen VPN kommen
   dorthin. Freunde sehen den Drucker nie.
2. **Slicer:** OrcaSlicer lädt im Heimnetz auf die Bridge hoch; die Datei landet als Job in der Warteschlange und
   startet nicht von selbst.
3. **Status nach außen:** Die Bridge meldet Ereignisse an die Druckwarteschlange. Die Verbindung geht immer vom Pi
   aus; von außen ist nichts geöffnet.
4. **Inventar:** Die Bridge holt Spulen und bucht Verbrauch. Fehlt das Internet, wartet die Buchung in der Bridge.

## Arbeitsordner

```text
bye-bye-bambu/            Hauptrepo
├─ README.md  CLAUDE.md  LICENSE
├─ docs/                  SCOPE_REVIEW.md, ARCHITECTURE.md, OPEN_SOURCE.md
├─ bonzai-backend/        Submodul
├─ inventory-app/         Submodul
└─ printing-queue-app/    Submodul (enthält selbst noch ein leeres Submodul inventory-app/)
```

Jedes Submodul bleibt ein eigenständiges Repo mit eigener CI und eigenen Releases. Das Hauptrepo merkt sich nur,
welcher Stand der drei zusammenpasst.

**Offen:** `printing-queue-app` bindet `inventory-app` selbst als Submodul ein. Mit dem Hauptrepo ist das doppelt.
Es kann bleiben (für Leute, die nur die Druckwarteschlange klonen) oder dort entfernt werden.
