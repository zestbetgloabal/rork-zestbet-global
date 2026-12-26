import React from 'react';
import LegalPage from '@/components/LegalPage';
import { legal } from '@/constants/legal';

export default function DatenschutzScreen() {
  return (
    <LegalPage
      title="Datenschutzerklärung"
      sections={[
        ['1. Verantwortliche Stelle', `${legal.company}\n${legal.street}\n${legal.city}\n${legal.email}`],
        ['2. Welche Daten wir verarbeiten', '• E-Mail-Adresse und Passwort (verschlüsselt gespeichert) für die Anmeldung\n• Benutzername, Profiltext und optional ein Profilbild\n• Wetten, Tipps, Crews, Şeref-Schulden und Coin-Buchungen\n• Meldungen und Blockierungen\n• Push-Token deines Geräts, wenn du Mitteilungen erlaubst\n• technische Verbindungsdaten wie die IP-Adresse'],
        ['3. Was andere sehen', 'Benutzername, Profilbild, Profiltext und Statistiken sind für andere Nutzer sichtbar, Profilbilder sind über ihren Link öffentlich abrufbar. Wetten sehen je nach Einstellung alle, deine Crew oder nur die Beteiligten.'],
        ['4. Zwecke und Rechtsgrundlagen', 'Bereitstellung der App (Art. 6 Abs. 1 lit. b DSGVO), Sicherheit und Bearbeitung von Meldungen (lit. f), Push-Mitteilungen und Profilbild (lit. a, jederzeit widerrufbar).'],
        ['5. Dienstleister', '• Supabase: Anmeldung, Datenbank und Bildspeicher\n• Expo sowie Apple (APNs) bzw. Google (FCM): Zustellung von Push-Mitteilungen\n\nDabei können Daten außerhalb der EU verarbeitet werden, abgesichert durch Angemessenheitsbeschluss oder Standardvertragsklauseln.'],
        ['6. Speicherdauer und Löschung', 'Du kannst dein Konto jederzeit unter Profil → Einstellungen → „Konto löschen“ löschen. Profil, Profilbild, Buchungen, Schulden, Crew-Mitgliedschaften und deine Wetten werden entfernt; bei fremden Gruppenwetten wird deine Teilnahme gelöscht. Meldungen bleiben ohne Bezug zu dir als Melder zur Missbrauchsprüfung gespeichert.'],
        ['7. Deine Rechte', 'Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch (Art. 15–21 DSGVO) sowie Beschwerde bei einer Datenschutzaufsichtsbehörde.'],
        ['8. Kein Tracking', 'Die App nutzt keine Werbe- oder Analyse-Tracker. Die Anmeldung wird lokal auf deinem Gerät gespeichert.'],
      ]}
    />
  );
}
