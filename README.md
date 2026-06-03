# Taxi Meckenheim GmbH – Arbeitszeiterfassung

Professionelle lokale Web-App/PWA für Schichtbeginn, Schichtende, Pausen, Mitarbeiterverwaltung, Admin-Korrekturen, Monatsberichte, CSV-Export und Druck/PDF.

## Start lokal

1. Ordner entpacken.
2. `index.html` im Browser öffnen.
3. Demo-Mitarbeiter löschen oder ersetzen.
4. In den Einstellungen den Admin-Bereich öffnen.
5. Standard-Admin-PIN `9999` eingeben und danach direkt eine eigene Admin-PIN setzen.
6. Auf Smartphone über Browser öffnen und „Zum Startbildschirm hinzufügen“ verwenden.

## Admin-Korrekturen

Normale Mitarbeiter können Schichten starten, Pausen buchen und Schichten beenden. Nach Admin-Freischaltung können gespeicherte Schichten in den Schichtdetails korrigiert werden.

Bearbeitbar sind:

- Mitarbeiter
- Schichtbeginn
- Schichtende
- Pausenblöcke
- Schichtart
- Fahrzeug und Kennzeichen
- Kilometerstand Start/Ende
- Anzahl Fahrten
- Notizen

Jede Korrektur verlangt einen Korrekturgrund und wird mit Zeitpunkt, Bearbeiter und geänderten Feldern im Änderungsprotokoll gespeichert. Gelöschte Schichten werden ebenfalls im Audit-Log vermerkt.

## GitHub Pages Deployment

1. Neues Repository anlegen, z. B. `taxi-meckenheim-zeiterfassung`.
2. Alle Dateien aus diesem Ordner hochladen.
3. In GitHub: Settings → Pages → Deploy from branch → main → root.
4. Link öffnen und auf Handys als App installieren.

## Wichtig zur Datenspeicherung

Diese Version speichert Daten lokal im Browser (`localStorage`). Das ist gut für ein einzelnes Bürogerät oder einen ersten Prototyp.
Für echte Nutzung mit mehreren Fahrern auf verschiedenen Handys braucht man eine zentrale Datenbank, z. B. Supabase/Firebase/Server mit Login.

## Enthaltene Funktionen

- Mitarbeiter anlegen mit Rolle, Stundenlohn, PIN/Kürzel
- Schicht starten und beenden
- Pausen starten und beenden, auch mehrere Pausenblöcke
- Admin-Freischaltung per PIN
- nachträgliche Admin-Korrektur von Start, Ende, Pausen und Schichtdaten
- verpflichtender Korrekturgrund bei Admin-Änderungen
- Änderungsprotokoll / Audit-Log
- Fahrzeug, Kennzeichen, Kilometerstand Start/Ende
- Schichtart: Tag, Spät, Nacht, Bereitschaft, Büro
- Tageskontrolle aktiver Schichten
- Dashboard mit Filter nach Zeitraum und Mitarbeiter
- automatische Nettoarbeitszeit
- Prüfhinweise: Pausen, mehr als 10 Stunden, Ruhezeit unter 11 Stunden
- CSV-Export für Steuerberater/Lohnabrechnung inklusive Korrekturhinweis
- Monatsbericht pro Mitarbeiter mit Unterschriftsbereich
- JSON-Backup und Import inklusive Audit-Log

## Empfehlung für Version 2 mit Datenbank

- echter Admin-Login und Mitarbeiter-Login
- zentrale Speicherung aller Schichten
- Rollen/Rechte: Admin, Disposition, Fahrer
- Server-seitiges Änderungsprotokoll, das nicht lokal manipulierbar ist
- Geräte-Tracking und Export DATEV/Lohnbüro
- DSGVO-konforme Lösch- und Aufbewahrungslogik
