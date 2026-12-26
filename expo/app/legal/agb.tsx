import React from 'react';
import LegalPage from '@/components/LegalPage';
import { AGB } from '@/constants/legal';

export default function AgbScreen() {
  return <LegalPage text={AGB} />;
}
