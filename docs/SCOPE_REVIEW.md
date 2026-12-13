# Prüfung des Project Scope

Stand: 2026-12-13. Geprüft wurde [`bonzai-backend/docs/PROJECT_SCOPE.md`](../bonzai-backend/docs/PROJECT_SCOPE.md)
gegen

- die beiden bestehenden Apps (`printing-queue-app`, `inventory-app`, jeweils v1.0.0 auf Cloudflare),
- öffentliche Protokoll-Dokumentation und Projekte, die auf einem P2S getestet sind (Quellen am Ende).

**Nicht geprüft:** das Verhalten am eigenen Drucker, am eigenen NFC-Leser und auf dem eigenen Pi. Alles, was hier
„bestätigt“ heißt, ist durch fremde Projekte belegt, nicht durch einen eigenen Versuch. Die Spikes in Phase 0 holen
das nach.

## Kurzfazit

| Frage | Urteil |
| --- | --- |
| Sinnvoll? | **Ja.** Ziel, Hardware-Vorgaben, Plattenfreigabe und „Out of Scope“ sind klar und richtig gesetzt. |
| Umsetzbar? | **Ja.** Jeder Baustein ist durch ein öffentliches Projekt belegt, das Wichtigste davon auf einem P2S. Ein Pi 3 reicht für eine schlanke Bridge mit Kamera-Durchleitung. |
| Vollständig? | **Nein.** Es fehlen vor allem: der Weg von den Cloudflare-Apps zur Bridge, das Verhältnis zu den vorhandenen Datenmodellen, Zugriffsschutz der Bridge, Betrieb auf dem Pi und Abnahmekriterien. Zwei Protokoll-Angaben sind falsch. |

Die größte offene Frage ist keine technische: Der Scope beschreibt fast genau das, was das Open-Source-Projekt
**Bambuddy** schon kann. Ob der Kern selbst gebaut oder Bambuddy genutzt wird, entscheidet über den Großteil des
Aufwands (Entscheidung E1).

## 1. Bestätigte Annahmen

| Annahme im Scope | Befund |
| --- | --- |
| LAN-Only + Entwicklermodus nötig für schreibende MQTT-Befehle | Bestätigt für den P2S. Der Entwicklermodus schaltet die Prüfung der MQTT-Befehle ab. |
| MQTTS 8883, Benutzer `bblp`, Access Code, Topics `device/{SN}/request` und `/report` | Bestätigt. |
| Implicit FTPS 990 mit TLS Session Reuse | Bestätigt. Zusätzlich: Der Drucker lehnt SNI bei lokalen IPs ab (TLS ohne Servernamen aufbauen). |
| FTPS schreibt nur auf den USB-Stick | Bestätigt. Der interne Speicher ist nur über ein eigenes Protokoll auf Port 6000 erreichbar. Ohne Stick kein Druckstart über FTPS. |
| `.gcode.3mf` + `project_file` mit `Metadata/plate_N.gcode` | Bestätigt. Bei falschem `ams_mapping` startet der Drucker nicht, sondern pausiert. |
| Kamera als RTSPS auf Port 322 | Bestätigt für den P2S (X1, P2S, H-Serie; P1/A1 nutzen stattdessen MJPEG auf Port 6000). |
| AMS liest nur signierte Bambu-Tags; Fremdspulen per `ams_filament_setting` setzen | Bestätigt, genau so arbeiten OpenSpool, SpoolEase und OpenSpoolMan. |
| OpenSpool-Format auf NTAG215/216 als NDEF `application/json` | Bestätigt, Felder stimmen. |
| Automatische Slot-Erkennung nach dem Scan | Machbar. SpoolEase macht genau das über die AMS-Meldungen. |
| Objekte überspringen | Bestätigt: `skip_objects` mit den Objekt-IDs aus `Metadata/slice_info.config`. |
| Upload aus OrcaSlicer über OctoPrint-kompatiblen Endpunkt | Im Quelltext von OrcaSlicer belegt: Druckeroptionen `bbl_use_printhost` (Bambu-Drucker über fremden Print-Host) und `use_3mf` (lädt `.gcode.3mf` hoch). Am eigenen Profil noch nicht ausprobiert → Spike. |

## 2. Korrekturen

1. **K-Faktor gehört nicht zu `ams_filament_setting`.** Der Befehl kennt nur `ams_id`, `tray_id`, `tray_info_idx`,
   `tray_color`, `nozzle_temp_min/max`, `tray_type`. Der K-Wert (Pressure Advance) ist ein im Drucker gespeichertes
   Kalibrierprofil und wird mit `extrusion_cali_sel` einem Slot zugewiesen. Der Drucker kann die Zuweisung
   verlieren (z. B. nach Neustart) – sie muss vor einem Druck erneut gesetzt werden können.
2. **`tray_info_idx` fehlt im Scope und im Datenmodell.** Das ist die Bambu-Filament-ID (z. B. `GFL99` für
   generisches PLA). Ohne passende ID behandeln Drucker und Slicer das Filament nicht richtig. Jede Spule braucht
   eine Zuordnung Material → Filament-ID.
3. **Kamera braucht „LAN Only Liveview“.** Das ist ein eigener Schalter am Drucker neben LAN-Only und
   Entwicklermodus. Ohne ihn bleibt Port 322 zu. Außerdem erlaubt der Drucker meist nur eine Kameraverbindung –
   go2rtc muss sie für mehrere Betrachter aufteilen.
4. **NFC-Hardware widerspricht sich.** Abschnitt 2 nennt den ACR1552U (USB, PC/SC), Phase 3 und Abschnitt 9 einen
   PN532 über I²C. Empfehlung: nur ACR1552U, dazu der Mock. Eine zweite Treiberschicht auf Vorrat ist unnötig.
5. **„100 % lokal“ passt nicht zu den Apps.** Beide PWAs laufen auf Cloudflare (Worker, D1, R2). Gemeint ist
   vermutlich „ohne Bambu Cloud“. Der Scope sollte das so sagen und festlegen, was ohne Internet noch gehen muss
   (Entscheidung E3).
6. **`Metadata/plate_1.gcode` ist nicht fest.** Eine Datei kann mehrere Platten enthalten; die Platte muss gewählt
   werden.
7. **`access_code` im Datenmodell.** Die Tabelle `Printer` führt den Access Code als Feld und verbietet ihn im
   selben Atemzug. Für einen einzelnen Drucker genügt die Konfiguration per `.env`; eine Tabelle `Printer` braucht
   es zunächst nicht.
8. **„Arbeitsweise“ gehört nicht in den Scope.** Der Absatz regelt, wie Agenten arbeiten (das steht in `CLAUDE.md`),
   und widerspricht den Regeln der beiden Apps: Dort ist `main` geschützt, Push und Pull Request nur nach
   Rückfrage. Der lokale Windows-Pfad sollte vor einer Veröffentlichung raus.

## 3. Lücken

**A. Wie erreichen die Apps die Bridge?** Das ist die wichtigste Lücke. Die PWAs kommen per HTTPS von Cloudflare.
Ein Browser darf von dort keine unverschlüsselte Adresse im Heimnetz aufrufen (Mixed Content), und ein Worker
erreicht den Pi gar nicht. Der Scope sagt nur „REST / WS“. Optionen und Empfehlung: Entscheidung E3.

**B. Verhältnis zu den vorhandenen Daten.** Der Scope legt `Spool` und `PrintJob` neu an, obwohl es beides schon
gibt:

- Spulen stehen in der Inventar-App (`items` mit `item_type = 'filament'`, Restgewicht in `quantity`, freie
  `attributes`). Eine zweite Spulentabelle in der Bridge würde auseinanderlaufen.
- Die Druckwarteschlange kennt „Aufträge“ von Freunden (`queued → printing → done → picked_up`) und zieht beim
  Fertigmelden bereits Filament im Inventar ab. Der Scope meint mit „Queue“ etwas anderes: geslicte Dateien, die
  nacheinander auf der Maschine laufen. Beides muss getrennt benannt und verknüpft werden, und es darf nur **eine**
  Stelle Filament abziehen. Vorschlag: Entscheidung E4.

**C. Zugriffsschutz der Bridge.** Wer die Bridge erreicht, kann heizen, Achsen fahren und Drucke starten. Der Scope
nennt keinerlei Anmeldung. Nötig: Token-Prüfung für jede Anfrage, Liste erlaubter Ursprünge (CORS), `gcode_line`
nur für den Admin.

**D. Plattenfreigabe ist zu schwach modelliert.** `WAITING_FOR_PLATE_CLEAR` hängt am Job. Sicherer ist ein Zustand
am Drucker (`frei` / `belegt` / `unbekannt`):

- Nach einem Neustart der Bridge ist die Platte `unbekannt` und die Queue gesperrt, bis jemand bestätigt.
- Ein Druck, der am Touchscreen oder direkt aus dem Slicer gestartet wurde, belegt die Platte ebenfalls.
- Ein fehlgeschlagener Druck wird nie automatisch wiederholt.

**E. Pre-Flight prüft nur Filamente.** Die Datei nennt auch Druckermodell, Düsendurchmesser und Plattentyp. Passt
einer davon nicht zum Drucker, muss der Start blockiert werden. Bei Filamenten: falsches Material blockiert,
abweichende Farbe warnt.

**F. Betrieb auf dem Pi.** Es fehlen: Installation (systemd oder Docker), Updates, Protokolle, Health-Endpunkt,
Sicherung der Bridge-Datenbank, Speicherort für hochgeladene Dateien (SD-Karten vertragen viele Schreibzugriffe
schlecht), Obergrenzen und Aufräumen – auf dem Pi und auf dem USB-Stick des Druckers.

**G. Tests und Abnahme.** Der Mock-Modus ist gefordert, aber nicht, womit er gefüttert wird. Vorschlag: echte
`report`-Nachrichten des eigenen P2S einmal aufzeichnen und im Mock abspielen. Jede Phase braucht
Abnahmekriterien, wie sie `inventory-app/docs/PLAN.md` schon vormacht.

**H. Firmware.** Bambu ändert das Protokoll mit Firmware-Updates. Der Scope sollte die getestete Firmware
festhalten und festlegen, dass der Drucker erst nach einem Test aktualisiert wird.

**I. Push-Weg.** Web Push ist in der Druckwarteschlange schon gebaut; die Schlüssel liegen in deren Datenbank. Die
Bridge muss Ereignisse also dorthin melden, statt Push ein zweites Mal zu bauen.

**J. HMS-Klartexte.** Der Drucker meldet nur Fehlercodes. Für lesbare Meldungen braucht es einen Katalog (z. B. den
aus `ha-bambulab`).

**K. Externe Spule und mehrere AMS.** Die externe Spule hat eigene IDs (`ams_id 255`, `tray_id 254`), ein AMS HT
ebenfalls. Der Scope erwähnt nur `use_ams: false`.

## 4. Empfehlungen

1. **Phase 0 vorschalten** (wenige Abende, kein Produktivcode): die drei Hardware-Annahmen am eigenen Gerät
   prüfen – Druckstart von Hand per Skript, NFC-Leser am Pi, Upload aus OrcaSlicer – und Bambuddy einen Abend auf
   dem Pi ausprobieren. Danach E1 entscheiden.
2. **Scope auf Version 2 bringen** mit den Korrekturen oben, und ihn in den Hauptordner verschieben: Er beschreibt
   alle drei Repos, nicht nur das Backend.
3. **Nichts doppelt speichern.** Spulen bleiben im Inventar, Aufträge in der Druckwarteschlange, die Bridge hält nur
   Maschinenzustand (siehe [ARCHITECTURE.md](ARCHITECTURE.md)).
4. **Phasen umsortieren.** Kamera (nur Konfiguration von go2rtc) und der Slicer-Upload (rund hundert Zeilen)
   bringen früh Nutzen und hängen an nichts – nach vorn ziehen. NFC (Phase 3) hängt nicht an der Queue (Phase 2)
   und kann parallel laufen.
5. **Open Source als Bausteine, nicht als Forks.** Fast alles Wiederverwendbare sind Bibliotheken, fertige
   Programme oder Spezifikationen. Ein Fork lohnt nur, wo fremder Code geändert werden muss; das trifft
   voraussichtlich auf keinen oder einen Baustein zu (siehe [OPEN_SOURCE.md](OPEN_SOURCE.md)).

## 5. Offene Entscheidungen

Jede mit Empfehlung. Erst danach lohnt Code.

### E1 – Kern selbst bauen oder Bambuddy nutzen?

[Bambuddy](https://github.com/maziggy/bambuddy) (AGPL-3.0, Python/FastAPI + React, sehr aktiv, P2S unterstützt)
deckt ab: Live-Status, Steuerung, Queue mit Plattenfreigabe, `.gcode.3mf`-Auswertung, AMS-Zuordnung, FTPS,
Historie, Spuleninventar mit Verbrauch, K-Profile, Objekte überspringen, HMS mit Klartext, Benachrichtigungen und
einen „virtuellen Drucker“, an den OrcaSlicer direkt sendet. Das sind die Module 1, 2 und 4 fast vollständig.

Nicht abgedeckt: der ACR1552U (Bambuddys NFC-Zubehör „SpoolBuddy“ setzt einen PN5180 an einem Pi 4/5 voraus),
OpenSpool-Tags schreiben, die Anbindung an Inventar-App und Druckwarteschlange, Web Push, Kamera ohne
Umkodierung (Bambuddy streamt MJPEG).

| | A: Bambuddy als Kern | B: eigene schlanke Bridge |
| --- | --- | --- |
| Aufwand | klein: nur NFC-Dienst und Abgleich mit den eigenen Apps | groß: Protokoll, Queue, Zuordnung selbst |
| Risiko am Drucker | gering, von vielen Nutzern erprobt | eigene Fehlersuche an echter Hardware |
| Oberfläche | Bambuddys eigene; die PWAs wären nur lose angebunden | alles in den eigenen PWAs |
| Daten | zweites Spuleninventar und zweite Queue, müssen abgeglichen werden | eine Quelle je Datenart |
| Pi 3 | nicht vorgesehen (Images für Pi 4/5), müsste man probieren | passt |
| Stack | Python + React, fremd | TypeScript wie die beiden Apps |
| Pflege | Updates von außen; eigene Änderungen nur per Fork (AGPL, tägliche Commits) | selbst, auch bei neuer Firmware |

**Empfehlung: B**, weil die eigenen PWAs die Steuerzentrale sein sollen und die Anbindung von Bambuddy an zwei
eigene Datenmodelle umständlicher ist als der schlanke Eigenbau für einen einzelnen Drucker. Aber vorher einen
Abend Variante A ausprobieren: Wenn Bambuddys Oberfläche reicht, spart das den größten Teil des Projekts. So oder
so dient Bambuddy als Vergleich und als Übergangslösung, bis die eigene Bridge druckt.

### E2 – Tech-Stack der Bridge

**Empfehlung:** Node.js (LTS) mit TypeScript, Hono, zod, SQLite, Vitest – derselbe Stack und dieselben Konventionen
wie in beiden Apps (Schichten `routes → services`, zod als einzige Quelle für Typen und OpenAPI). Bibliotheken:
`mqtt`, `basic-ftp`, ein ZIP-Leser mit wahlfreiem Zugriff, `fast-xml-parser`. Auf dem Pi ein 64-Bit-System.
Frontend bleibt React. Die Bridge-Datenbank ist eine lokale SQLite-Datei.

### E3 – Wie erreichen die PWAs die Bridge, und was heißt „lokal“?

| Weg | Wie | Folge |
| --- | --- | --- |
| 1. Browser → Bridge direkt | Bridge per Tailscale Serve unter HTTPS; die PWAs rufen sie mit Token auf | Steuerung läuft nie über fremde Server. Nur Geräte im eigenen VPN sehen den Drucker. |
| 2. Über Cloudflare | Cloudflare Tunnel zum Pi, der Worker reicht Anfragen durch | Keine VPN-App nötig, Freunde könnten Fortschritt sehen. Steuerung hängt an Cloudflare, braucht eine eigene Domain. |
| 3. Bridge liefert eigene Oberfläche | Dritte Oberfläche direkt vom Pi | Geht ohne Internet. Die beiden PWAs wären nicht mehr die Zentrale. |

**Empfehlung: Weg 1 für alles, was steuert**, passend zum Scope („VPN, keine eigene Cloud-Exposition“). Dazu ein
**ausgehender Status-Kanal**: Die Bridge meldet Ereignisse (gestartet, fertig, Fehler, Fortschritt) mit einem
API-Token an die Druckwarteschlange. Darüber laufen Web Push und der Auftragsstatus, ohne dass von außen etwas
auf den Pi zugreifen kann. „100 % lokal“ würde dann heißen: keine Bambu Cloud, Steuerung nur im eigenen Netz;
ohne Internet druckt die Bridge weiter, die Oberfläche ist aber nicht erreichbar.

### E4 – Wer besitzt welche Daten?

**Empfehlung:** siehe [ARCHITECTURE.md](ARCHITECTURE.md). Kurz: Spulen im Inventar, Aufträge in der
Druckwarteschlange, Maschinen-Jobs und AMS-Belegung in der Bridge. Filament zieht allein die Bridge ab; die
Druckwarteschlange meldet dann ohne eigenen Abzug fertig.

### E5 – Lizenz und Sichtbarkeit

**Empfehlung:** MIT wie die beiden Apps. Folge: kein Code aus AGPL-/GPL-Projekten (Bambuddy, OctoPrint-BambuPrinter,
bambu-printer-mcp) und keiner aus Projekten ohne Lizenz; Übernahmen aus MIT-Projekten mit Quellenangabe sind in
Ordnung. Die beiden neuen Repos sind vorerst **privat** angelegt.

### E6 – NFC-Leser

**Empfehlung:** ACR1552U über PC/SC, sonst nichts. Der Leser kann auch ISO 15693 und damit später Prusas
OpenPrintTag.

## 6. Phasen (Vorschlag)

| Phase | Inhalt | Abnahme (Kurzform) |
| --- | --- | --- |
| 0 Klärung | Entscheidungen E1–E6, drei Hardware-Spikes, Bambuddy-Probe, Scope v2 | Ein Druck per Skript gestartet; Tag gelesen und beschrieben; Datei aus OrcaSlicer empfangen |
| 1 Lesen | Bridge-Gerüst, MQTT-Zustand, Live-Ansicht in der PWA, Kamera, Erreichbarkeit und Betrieb | Status, AMS und Kamera live in der PWA; Mock läuft ohne Drucker; nach WLAN-Abbruch wieder synchron |
| 2 Drucken | Dateiauswertung, FTPS, Maschinen-Queue mit Plattenfreigabe, Pre-Flight, Slicer-Upload, Verknüpfung mit Aufträgen | Zwei Jobs nacheinander, der zweite startet erst nach Bestätigung, auch nach Neustart der Bridge |
| 3 Filament | NFC-Dienst, OpenSpool, Spulendaten im Inventar, Slot-Zuweisung mit K-Profil, Verbrauchsabzug | Spule scannen, einlegen, AMS zeigt Material und Farbe; nach dem Druck stimmt das Restgewicht |
| 4 Komfort | Push, Objekte überspringen, erweiterte Steuerung, HMS-Klartexte | Push bei „fertig“ kommt am Handy an; ein Objekt wird im laufenden Druck übersprungen |

Die Arbeitspakete dazu stehen als Issues im Hauptrepo und, mit dem jeweils vorhandenen Open-Source-Baustein, in
[OPEN_SOURCE.md](OPEN_SOURCE.md).

## Quellen

- Protokoll: [OpenBambuAPI](https://github.com/Doridian/OpenBambuAPI) (`mqtt.md`),
  [open-bamboo-networking](https://github.com/ClusterM/open-bamboo-networking) (auf einem P2S getestet),
  [ha-bambulab](https://github.com/greghesp/ha-bambulab)
- P2S-Eigenheiten: [BambuLab-P2S-Automation](https://github.com/sowmiksudo/BambuLab-P2S-Automation),
  [bambu-sprout](https://github.com/joberthel/bambu-sprout)
- Gesamtlösung: [Bambuddy](https://github.com/maziggy/bambuddy)
- Spulen und NFC: [OpenSpool](https://github.com/spuder/OpenSpool), [SpoolEase](https://github.com/yanshay/SpoolEase),
  [OpenSpoolMan](https://github.com/drndos/openspoolman)
- Slicer: [OrcaSlicer](https://github.com/OrcaSlicer/OrcaSlicer) (`src/slic3r/GUI/Plater.cpp`, `send_gcode_legacy`;
  Wiki „printer_basic_information_advanced“)
