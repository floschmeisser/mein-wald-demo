# Mein Wald

React/Vite-Web-App fuer eine einfache Forstverwaltung mit Firebase Hosting und Firestore-Sync.
PDF-Abrechnungen werden lokal im Browser ausgelesen; gespeichert werden nur die erkannten Text- und Buchungsdaten in Firestore.

## Entwicklung

```powershell
npm install
npm run dev
```

## Firebase einrichten

1. Firebase-Projekt erstellen.
2. In Firebase Authentication die Anmeldung "E-Mail/Passwort" aktivieren.
3. Firestore Database erstellen.
4. `.env.example` nach `.env` kopieren und die Firebase-Web-App-Konfiguration eintragen.
5. In `.firebaserc` `mein-wald` durch deine echte Firebase-Projekt-ID ersetzen.

## Production-Build

```powershell
npm run build
```

## Deployment

```powershell
firebase login
firebase deploy
```
