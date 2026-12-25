import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Stack } from 'expo-router';
import colors from '@/constants/colors';
import InviteCodeCard from '@/components/InviteCodeCard';
import { useUserStore } from '@/store/userStore';

export default function InviteScreen() {
  const { user } = useUserStore();
  const inviteCode = user?.inviteCode ?? '';
  const message = `Komm zu ZestBet und wette mit mir! 🎯\n\nRegistriere dich in der App, dann schicke ich dir einen Wett- oder Crew-Code.\n\nMein Freunde-Code: ${inviteCode}`;

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Freunde einladen' }} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.heroSection}>
          <Text style={styles.heroEmoji}>🤝</Text>
          <Text style={styles.heroTitle}>Freunde einladen</Text>
          <Text style={styles.heroSub}>Hol deine Freunde dazu und wettet gegeneinander.</Text>
        </View>

        <InviteCodeCard code={inviteCode} message={message} label="Dein Freunde-Code" />

        <View style={styles.howItWorks}>
          <Text style={styles.howTitle}>So geht's</Text>
          {[
            'Lade deine Freunde ein',
            'Sie registrieren sich in ZestBet',
            'Erstelle eine Wette oder Crew und schick ihnen deren Code',
          ].map((step, i) => (
            <View key={step} style={styles.step}>
              <Text style={styles.stepNumber}>{i + 1}</Text>
              <Text style={styles.stepText}>{step}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 16,
  },
  heroSection: {
    alignItems: 'center',
    paddingTop: 16,
    paddingBottom: 8,
    gap: 8,
  },
  heroEmoji: {
    fontSize: 56,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '900' as const,
    color: colors.text,
  },
  heroSub: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center' as const,
    lineHeight: 20,
  },
  howItWorks: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 18,
    gap: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  howTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: colors.text,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary + '20',
    color: colors.primary,
    fontSize: 14,
    fontWeight: '800' as const,
    textAlign: 'center' as const,
    lineHeight: 28,
  },
  stepText: {
    color: colors.textSecondary,
    fontSize: 14,
    flex: 1,
  },
});
