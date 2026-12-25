import React, { useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, ActivityIndicator, RefreshControl } from 'react-native';
import { Stack, useLocalSearchParams, useRouter, Href } from 'expo-router';
import colors from '@/constants/colors';
import Button from '@/components/Button';
import BetCard from '@/components/BetCard';
import InviteCodeCard from '@/components/InviteCodeCard';
import { useBetStore } from '@/store/betStore';
import { useCrewStore } from '@/store/crewStore';
import { useAuthStore } from '@/store/authStore';
import { showAlert } from '@/utils/alert';

export default function CrewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { userId } = useAuthStore();
  const { crews, hasLoaded, isLoading, fetchCrews, leaveCrew } = useCrewStore();
  const { bets, fetchBets } = useBetStore();
  const crew = crews.find((c) => c.id === id);
  const crewBets = bets.filter((b) => b.crewId === id);

  const refresh = useCallback(() => {
    fetchCrews();
    fetchBets();
  }, [fetchCrews, fetchBets]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const confirmLeave = useCallback(() => {
    if (!crew) return;
    showAlert('Crew verlassen?', 'Du siehst dann keine offenen Wetten dieser Crew mehr. Wetten, an denen du teilnimmst, bleiben.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Verlassen',
        style: 'destructive',
        onPress: async () => {
          const error = await leaveCrew(crew.id);
          if (error) {
            showAlert('Fehler', error);
            return;
          }
          await fetchBets();
          router.back();
        },
      },
    ]);
  }, [crew, leaveCrew, fetchBets, router]);

  if (!crew) {
    return (
      <View style={[styles.container, styles.center]}>
        <Stack.Screen options={{ title: 'Crew' }} />
        {hasLoaded && !isLoading ? <Text style={styles.muted}>Crew nicht gefunden</Text> : <ActivityIndicator color={colors.primary} />}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: crew.name }} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refresh} tintColor={colors.primary} />}
      >
        <Button title="Wette in dieser Crew" size="large" onPress={() => router.push(`/propose-bet?crewId=${crew.id}` as Href)} />

        <Text style={styles.heading}>Wetten</Text>
        {crewBets.length === 0 ? (
          <Text style={styles.muted}>Noch keine Wetten. Fordere deine Crew heraus!</Text>
        ) : (
          <View>
            {crewBets.map((bet) => (
              <BetCard key={bet.id} bet={bet} compact onPress={() => router.push(`/bet/${bet.id}` as Href)} />
            ))}
          </View>
        )}

        <Text style={styles.heading}>Mitglieder ({crew.members.length})</Text>
        <View style={styles.list}>
          {crew.members.map((m) => (
            <View key={m.id} style={styles.member}>
              <Image source={{ uri: m.avatar }} style={styles.avatar} />
              <Text style={styles.memberName} numberOfLines={1}>{m.username}{m.id === userId ? ' (du)' : ''}</Text>
              {m.id === crew.creatorId && <Text style={styles.badge}>GRÜNDER</Text>}
            </View>
          ))}
        </View>

        <InviteCodeCard
          code={crew.inviteCode}
          label="Crew-Code – damit kann jeder beitreten"
          message={`Komm in meine Crew „${crew.name}“ 👥\n\nÖffne ZestBet → Wetten → Crews und gib den Code ein: ${crew.inviteCode}`}
        />
        <Button title="Crew verlassen" variant="ghost" onPress={confirmLeave} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { justifyContent: 'center', alignItems: 'center' },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  heading: { color: colors.textSecondary, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 12 },
  muted: { color: colors.textSecondary, fontSize: 14 },
  list: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 12 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceLight },
  memberName: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '600' },
  badge: { color: colors.primary, fontSize: 10, fontWeight: '800' },
});
