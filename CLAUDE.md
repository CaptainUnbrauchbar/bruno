# bye-bye-bambu (Hauptprojekt)

Klammer-Repo für die cloudfreie Steuerung eines Bambu Lab P2S mit AMS. Enthält keinen Laufzeitcode, nur
Übergreifendes, und bindet drei Repos als Submodule ein:

- `bonzai-backend/` – Bridge auf dem Raspberry Pi (noch kein Code)
- `printing-queue-app/` – Druckwarteschlange (PWA auf Cloudflare, v1.0.0)
- `inventory-app/` – Werkstatt-Inventar mit Filamentspulen (PWA auf Cloudflare, v1.0.0)

Jedes Submodul hat eine eigene `CLAUDE.md` mit Architektur und Konventionen. **Die gilt dort und geht dieser Datei
vor.**

> **Status (2026-12-13):** Planung. Scope geprüft, sechs Entscheidungen offen (`docs/SCOPE_REVIEW.md`, Abschnitt 5).
> Vor diesen Entscheidungen kein Backend-Code.

## Wo was steht

- `docs/SCOPE_REVIEW.md` – Prüfung des Scopes, Empfehlungen, offene Entscheidungen E1–E6, Phasen
- `docs/ARCHITECTURE.md` – was in welches Repo gehört, Datenhoheit, Verbindungen
- `docs/OPEN_SOURCE.md` – Arbeitspakete (AP-xx) mit vorhandenen Open-Source-Bausteinen, Lizenzregel
- `bonzai-backend/docs/PROJECT_SCOPE.md` – ursprünglicher Scope
- Issues und Meilensteine dieses Repos – die Arbeitspakete für alle drei Teile (Label `repo:…` sagt, wo die Arbeit
  anfällt)

## Arbeitsweise

- Mit dem Nutzer Deutsch sprechen.
- Entwicklungsrechner: Windows 11.
- **Bestehendes vor Eigenbau:** Vor jedem Arbeitspaket in `docs/OPEN_SOURCE.md` nachsehen, welcher Baustein
  vorgesehen ist, und bei neuen Paketen erst nach vorhandenen Projekten suchen. Forks nur, wo fremder Code geändert
  werden muss.
- **Lizenz:** Kein Code aus AGPL-/GPL-Projekten oder Projekten ohne Lizenz übernehmen (Details in
  `docs/OPEN_SOURCE.md`).
- **Änderungen über Repo-Grenzen:** im jeweiligen Submodul committen, nach dessen Regeln. In den beiden Apps ist
  `main` geschützt: Branch, Push und Pull Request nur nach Rückfrage. Erst danach hier den Zeiger des Submoduls
  nachziehen.
- Übergreifende Dokumente gehören hierher, nicht in ein Submodul.
- Keine Zugangsdaten und keine persönlichen Namen oder lokalen Pfade ins Repo.
- Die beiden neuen Repos (`bye-bye-bambu`, `bonzai-backend`) sind privat. Nicht ohne Rückfrage öffentlich machen.
