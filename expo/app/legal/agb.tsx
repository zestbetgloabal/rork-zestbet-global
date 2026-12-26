import React from 'react';
import LegalPage from '@/components/LegalPage';
import { legal } from '@/constants/legal';

export default function AgbScreen() {
  return (
    <LegalPage
      title="AGB (Entwurf)"
      sections={[
        ['1. Anbieter und Geltung', `Diese Bedingungen gelten für die Nutzung von ZestBet, angeboten von ${legal.company}.`],
        ['2. Teilnahme', 'Die Nutzung ist ab 18 Jahren erlaubt. Pro Person ein Konto.'],
        ['3. Zest-Coins', 'Zest-Coins sind reine Spielwährung. Sie haben keinen Geldwert, können nicht ausgezahlt, getauscht oder übertragen werden. ZestBet ist kein Glücksspiel um Geld.'],
        ['4. Şeref-Wetten', 'Einsätze wie „1× Kaffee“ sind unverbindliche Ehrensache unter Freunden und nicht einklagbar. Verboten sind Geld, Alkohol, Drogen sowie gefährliche, erniedrigende oder rechtswidrige Einsätze.'],
        ['5. Ergebnisse', 'Beim Duell müssen beide Seiten das Ergebnis melden. Bei Widerspruch oder nur einer Meldung nach 48 Stunden entsteht ein Streitfall, den der Crew-Admin entscheiden kann; sonst wird nach weiteren 48 Stunden erstattet.'],
        ['6. Inhalte und Verhalten', 'Beleidigungen, Hass, Belästigung, sexuelle oder rechtswidrige Inhalte werden nicht geduldet. Du kannst Inhalte melden und Nutzer blockieren. Wir prüfen Meldungen in der Regel innerhalb von 24 Stunden, entfernen Verstöße und sperren Konten.'],
        ['7. Konto beenden', 'Du kannst dein Konto jederzeit in der App löschen. Coins verfallen dabei ersatzlos.'],
        ['8. Haftung', 'Wir haften unbeschränkt bei Vorsatz, grober Fahrlässigkeit und Verletzung von Leben, Körper oder Gesundheit, sonst nur bei Verletzung wesentlicher Vertragspflichten und begrenzt auf den vorhersehbaren Schaden.'],
        ['9. Schlussbestimmungen', `Es gilt deutsches Recht; zwingende Verbraucherschutzrechte bleiben unberührt. Kontakt: ${legal.email}`],
      ]}
    />
  );
}
