import React from 'react';
import { Text, StyleSheet, ScrollView } from 'react-native';
import colors from '@/constants/colors';

/** Erste Zeile = Titel; nummerierte Zeilen und Zeilen mit „:“ am Ende = Zwischenüberschriften */
export default function LegalPage({ text }: { text: string }) {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {text.split('\n').map((line, i) => (
        <Text
          key={i}
          selectable
          style={i === 0 ? styles.title : /^\d\. /.test(line) || line.endsWith(':') ? styles.heading : styles.body}
        >
          {line || ' '}
        </Text>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 16, paddingBottom: 48 },
  title: { fontSize: 22, fontWeight: '900', color: colors.text, marginTop: 8 },
  heading: { fontSize: 15, fontWeight: '700', color: colors.text, lineHeight: 22 },
  body: { fontSize: 14, color: colors.textSecondary, lineHeight: 22 },
});
