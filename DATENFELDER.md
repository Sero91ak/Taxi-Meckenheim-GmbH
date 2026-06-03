# Datenfelder – Taxi Meckenheim GmbH Arbeitszeiterfassung

## Mitarbeiter

- Name
- Rolle
- Stundenlohn brutto
- PIN/Kürzel
- Notiz

## Schicht

- Mitarbeiter-ID
- Schichtbeginn Datum/Uhrzeit
- Schichtende Datum/Uhrzeit
- Schichtart
- Fahrzeug
- Kennzeichen
- Kilometerstand Start
- Kilometerstand Ende
- Pausenblöcke mit Start/Ende
- Anzahl Fahrten optional
- Notiz zur Schicht
- automatische Bruttoarbeitszeit
- automatische Pausenzeit
- automatische Nettoarbeitszeit

## Admin-Korrektur

- Admin-Freischaltung per PIN
- Bearbeiter/Admin-Name
- Korrekturgrund
- Änderungszeitpunkt
- geänderte Felder als Zusammenfassung
- Vorher-Daten der Schicht
- Nachher-Daten der Schicht
- lokale Audit-Log-Liste

## Prüfhinweise

- Pause unter 30 Minuten bei mehr als 6 bis 9 Stunden Arbeitszeit
- Pause unter 45 Minuten bei mehr als 9 Stunden Arbeitszeit
- mehr als 10 Stunden tägliche Arbeitszeit prüfen
- weniger als 11 Stunden Ruhezeit zwischen zwei Schichten prüfen

## Exporte

- CSV Monats-/Zeitraumsexport
- CSV mit Korrekturhinweis und letzter Korrektur
- Monatsbericht als Druck/PDF
- Backup als JSON inklusive Audit-Log
