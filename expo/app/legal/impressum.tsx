import React from 'react';
import LegalPage from '@/components/LegalPage';
import { IMPRESSUM } from '@/constants/legal';

export default function ImpressumScreen() {
  return <LegalPage text={IMPRESSUM} />;
}
