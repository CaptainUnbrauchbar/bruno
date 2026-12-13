# Arbeitspakete und vorhandene Open-Source-Bausteine

Stand: 2026-12-13. Lizenzen und Aktivität stammen von GitHub an diesem Tag. Die Nummern (AP-xx) entsprechen den
Issues im Hauptrepo.

## Ergebnis in einem Satz

Es gibt ein Projekt, das fast den ganzen Scope abdeckt (Bambuddy), und für jedes einzelne Arbeitspaket eine
Bibliothek, ein fertiges Programm oder eine Vorlage – aber kaum etwas, das sich als **Fork** lohnt. Forken heißt,
fremden Code selbst zu pflegen; das ist nur nötig, wo er geändert werden muss.

## Wie ein Baustein eingebunden wird

| Art | Bedeutung | Pflege |
| --- | --- | --- |
| **Programm** | Fertig installieren und konfigurieren | Version festhalten, Updates einspielen |
| **Bibliothek** | Als Abhängigkeit in `package.json` | Dependabot |
| **Vorlage** | Verhalten oder Code nachlesen und selbst schreiben | keine; Lizenz beachten |
| **Fork** | Eigene Kopie mit Änderungen | selbst, laufend mit dem Original abgleichen |
| **Eigenbau** | Nichts Passendes vorhanden oder Einbindung umständlicher als Schreiben | selbst |

## Lizenzregel

Die Bridge soll wie die Apps unter MIT stehen (Entscheidung E5). Daraus folgt:

- **Code übernehmen erlaubt** (mit Quellenangabe): MIT, Apache-2.0.
- **Nur als Vorlage für das Verhalten, kein Code:** AGPL, GPL (Bambuddy, OctoPrint-BambuPrinter, bambu-printer-mcp,
  open-bamboo-networking), Apache mit Commons Clause (SpoolEase), ohne Lizenz (bambu-sprout).
- **Als Programm nutzen** geht unabhängig von der Lizenz.

## Arbeitspakete

### Phase 0 – Klärung

| AP | Inhalt | Baustein | Art |
| --- | --- | --- | --- |
| AP-00 | Entscheidungen E1–E6, Scope v2 | – | – |
| AP-01 | Spike Drucker: Status lesen, Datei hochladen, Druck starten, Meldungen aufzeichnen | `curl`, `mosquitto_pub/sub`; Ablauf aus BambuLab-P2S-Automation (MIT) | Vorlage |
| AP-02 | Spike NFC: ACR1552U am Pi, UID lesen, NDEF schreiben | `pcscd`, `pcsc-tools`, ACS-Treiber `acsccid` | Programm |
| AP-03 | Spike OrcaSlicer: Upload als `.gcode.3mf` an einen Test-Endpunkt | OrcaSlicer-Optionen `bbl_use_printhost`, `use_3mf` | Programm |
| AP-04 | Bambuddy einen Abend auf dem Pi 3 ausprobieren | Bambuddy (AGPL-3.0) | Programm |

### Phase 1 – Lesen

| AP | Inhalt | Baustein | Art |
| --- | --- | --- | --- |
| AP-10 | Bridge-Gerüst: Server, Konfiguration, Token-Prüfung, Datenbank, CI | Hono, zod, SQLite – wie in den Apps | Bibliothek |
| AP-11 | Druckerverbindung und Zustandsmodell, Wiederverbinden, Mock | `mqtt` (MIT); Feldbedeutungen aus ha-bambulab (MIT) und OpenBambuAPI | Bibliothek + Vorlage |
| AP-12 | Live-API (WebSocket, Momentaufnahme per REST) | Hono | Bibliothek |
| AP-13 | Erreichbarkeit und Betrieb: HTTPS über VPN, Dienst auf dem Pi, Sicherung | Tailscale Serve, systemd | Programm |
| AP-14 | Druckeransicht in der Druckwarteschlange | – | Eigenbau |
| AP-15 | Kamera | go2rtc (MIT): RTSPS durchreichen als WebRTC/MSE, ohne Umkodieren | Programm |

### Phase 2 – Drucken

| AP | Inhalt | Baustein | Art |
| --- | --- | --- | --- |
| AP-20 | `.gcode.3mf` auswerten: Platten, Vorschaubild, Zeit, Filamente, Objekte, Düse, Plattentyp | ZIP-Leser, `fast-xml-parser` | Bibliothek + Eigenbau |
| AP-21 | FTPS-Upload mit Session Reuse, gestreamt, mit Prüfung und Aufräumen | `basic-ftp` (MIT) | Bibliothek |
| AP-22 | Maschinen-Warteschlange, Zustandsautomat, Plattenfreigabe | – (sicherheitskritische Kernlogik) | Eigenbau |
| AP-23 | Pre-Flight und AMS-Zuordnung | Regeln aus OpenBambuAPI | Eigenbau |
| AP-24 | Druckstart und Grundsteuerung (Pause, Fortsetzen, Abbruch, Tempo, Licht) | Befehle aus OpenBambuAPI | Eigenbau |
| AP-25 | Upload-Endpunkt für OrcaSlicer (Teilmenge der OctoPrint-API) | – | Eigenbau |
| AP-26 | Oberfläche: Warteschlange, Zuordnung, Plattenfreigabe, Verknüpfung mit Aufträgen | – | Eigenbau |
| AP-27 | Druckhistorie und Statusmeldung an die Druckwarteschlange | vorhandene API der App | Eigenbau |

### Phase 3 – Filament

| AP | Inhalt | Baustein | Art |
| --- | --- | --- | --- |
| AP-30 | NFC-Dienst für PC/SC-Leser, Mock | `nfc-pcsc` (MIT, seit 2024 ohne Commit) oder kleiner Python-Dienst mit `pyscard` | Bibliothek, evtl. Fork |
| AP-31 | OpenSpool-Tag lesen und schreiben | OpenSpool-Format (Spezifikation) | Eigenbau |
| AP-32 | Spulenfelder im Inventar: NFC-UID, Filament-ID, K-Profil | vorhandene `attributes` | Eigenbau |
| AP-33 | Slot-Zuweisung, `ams_filament_setting`, K-Profil, automatische Slot-Erkennung | Ablauf aus OpenSpoolMan (MIT); Idee aus SpoolEase | Vorlage |
| AP-34 | Verbrauch je Spule abziehen, auch bei Abbruch, mit Zwischenspeicher | Rechenweg aus OpenSpoolMan (MIT) | Vorlage |
| AP-35 | Oberfläche im Inventar: Tag verknüpfen, in Slot laden, AMS-Ansicht | – | Eigenbau |
| AP-36 | Optional: Web NFC auf Android | Browser-API | Eigenbau |

### Phase 4 – Komfort

| AP | Inhalt | Baustein | Art |
| --- | --- | --- | --- |
| AP-40 | Ereignisse → Web Push | Web Push der Druckwarteschlange (vorhanden) | Eigenbau, klein |
| AP-41 | Objekte überspringen | Befehl aus OpenBambuAPI | Eigenbau |
| AP-42 | Erweiterte Steuerung: Temperaturen, Lüfter, Achsen, `gcode_line` | Befehle aus OpenBambuAPI | Eigenbau |
| AP-43 | HMS-Meldungen im Klartext | Fehlerkatalog aus ha-bambulab (MIT) | Vorlage (Daten) |

## Fork-Kandidaten

- **`nfc-pcsc`** (AP-30): einziger wahrscheinlicher Fork. Das Paket hängt an einem nativen Modul und wurde seit Ende
  2024 nicht mehr angefasst. Baut es auf aktuellem Node und dem Pi nicht, ist ein kleiner Python-Dienst mit
  `pyscard` der einfachere Ausweg als ein Fork.
- **Bambuddy**: nur in Variante A (Entscheidung E1) und auch dann besser unverändert als Docker-Image. Ein Fork
  mit eigenen Änderungen müsste gegen tägliche Commits nachgezogen werden und stünde unter AGPL.
- Alles andere läuft unverändert als Programm oder Bibliothek.

Sollte doch ein Fork nötig werden: als eigenes Repo unter dem eigenen GitHub-Konto, eingebunden als Abhängigkeit
des Backends (Git-URL in `package.json`), nicht als weiteres Submodul im Hauptordner.

## Projekte im Überblick

### Gesamtlösungen

| Projekt | Lizenz | Stand | Für uns |
| --- | --- | --- | --- |
| [Bambuddy](https://github.com/maziggy/bambuddy) | AGPL-3.0 | 3.500 Sterne, täglich Commits | Deckt Module 1, 2, 4 fast ganz ab. Python/FastAPI + React, Images für Pi 4/5. Kandidat für Variante A, sonst Vergleich. |
| [bambu-sprout](https://github.com/joberthel/bambu-sprout) | keine | neu, 0 Sterne | Gleiche Idee wie unser Projekt für den P2S (TypeScript, go2rtc, Mock). Ohne Lizenz – nur ansehen. |
| [BambuLab-P2S-Automation](https://github.com/sowmiksudo/BambuLab-P2S-Automation) | MIT | klein | Python. Dokumentiert die FTPS- und JSON-Eigenheiten des P2S. Code darf übernommen werden. |
| [OctoPrint-BambuPrinter](https://github.com/jneilliii/OctoPrint-BambuPrinter) | AGPL-3.0 | aktiv | Bringt OctoPrint mit, zu schwer für den Zweck. |
| [bambu-farm](https://github.com/TFyre/bambu-farm) | Apache-2.0 | aktiv | Java, für mehrere Drucker. Nicht passend. |

### Protokoll

| Projekt | Lizenz | Für uns |
| --- | --- | --- |
| [OpenBambuAPI](https://github.com/Doridian/OpenBambuAPI) | GFDL-1.3 | Beste Befehlsreferenz (`mqtt.md`). |
| [ha-bambulab](https://github.com/greghesp/ha-bambulab) | MIT | Am besten gepflegtes Zustandsmodell (Python), dazu HMS-Katalog. Vorlage für AP-11 und AP-43. |
| [open-bamboo-networking](https://github.com/ClusterM/open-bamboo-networking) | AGPL-3.0 | Vom Autor auf einem P2S getestet; dokumentiert auch Port 6000. Nur lesen. |
| [bambu-printer-mcp](https://github.com/DMontgomery40/bambu-printer-mcp) | GPL-2.0 | TypeScript, FTPS und Druckstart. Nur lesen. |

### Filament und NFC

| Projekt | Lizenz | Für uns |
| --- | --- | --- |
| [OpenSpool](https://github.com/spuder/OpenSpool) | eigene (siehe Repo) | Liefert das Tag-Format. Die Firmware ist für ESP32 und hier nicht brauchbar. |
| [OpenSpoolMan](https://github.com/drndos/openspoolman) | MIT | Python. Slot-Zuweisung und Verbrauchsabzug am Bambu-Drucker; setzt Spoolman voraus. Vorlage für AP-33/34. |
| [SpoolEase](https://github.com/yanshay/SpoolEase) | Apache-2.0 + Commons Clause | ESP32/Rust. Vorbild für automatische Slot-Erkennung und K-Profil-Sicherung. Kein Code. |
| [Spoolman](https://github.com/Donkie/Spoolman) | MIT | Verbreitetes Spuleninventar. Nicht nötig, weil die Inventar-App das schon ist. |
| [OpenPrintTag](https://github.com/OpenPrintTag/openprinttag-specification) | MIT | Prusas Tag-Standard (ISO 15693). Der ACR1552U kann ihn lesen – später möglich. |

### Bausteine

| Projekt | Lizenz | Für uns |
| --- | --- | --- |
| [go2rtc](https://github.com/AlexxIT/go2rtc) | MIT | Kamera-Proxy, fertiges Programm (AP-15). |
| [MQTT.js](https://github.com/mqttjs/MQTT.js) | MIT | MQTT-Client (AP-11). |
| [basic-ftp](https://github.com/patrickjuchli/basic-ftp) | MIT | FTPS-Client (AP-21). |
| [nfc-pcsc](https://github.com/pokusew/nfc-pcsc) | MIT | NFC über PC/SC (AP-30), wenig gepflegt. |
