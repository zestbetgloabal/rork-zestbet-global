import React from 'react';
import LegalPage from '@/components/LegalPage';
import { legal } from '@/constants/legal';

export default function ImpressumScreen() {
  return (
    <LegalPage
      title="Impressum"
      sections={[
        ['Angaben gemäß § 5 DDG', `${legal.company}\n${legal.street}\n${legal.city}`],
        ['Kontakt', `E-Mail: ${legal.email}`],
        ['Vertreten durch', legal.representative],
        ['Registereintrag', legal.register],
        ['Umsatzsteuer-ID', legal.vatId],
        ['Verantwortlich für den Inhalt (§ 18 Abs. 2 MStV)', `${legal.representative}\n${legal.street}\n${legal.city}`],
        ['Streitbeilegung', 'Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.'],
      ]}
    />
  );
}
