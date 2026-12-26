import React from 'react';
import LegalPage from '@/components/LegalPage';
import { DATENSCHUTZ } from '@/constants/legal';

export default function DatenschutzScreen() {
  return <LegalPage text={DATENSCHUTZ} />;
}
