import React from 'react';
import { Text, StyleSheet, ScrollView } from 'react-native';
import colors from '@/constants/colors';
import { legal } from '@/constants/legal';

export default function LegalPage({ title, sections }: { title: string; sections: [string, string][] }) {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{title}</Text>
      {sections.map(([heading, body]) => (
        <React.Fragment key={heading}>
          <Text style={styles.heading}>{heading}</Text>
          <Text style={styles.body} selectable>{body}</Text>
        </React.Fragment>
      ))}
      <Text style={styles.footer}>Stand: {legal.updated}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 16, paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '900', color: colors.text, marginBottom: 4, marginTop: 8 },
  heading: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 20, marginBottom: 8 },
  body: { fontSize: 14, color: colors.textSecondary, lineHeight: 22 },
  footer: { textAlign: 'center', color: colors.textMuted, fontSize: 12, marginTop: 32 },
});
