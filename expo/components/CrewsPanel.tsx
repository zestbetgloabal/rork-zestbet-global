import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, RefreshControl, Keyboard, Image, ActivityIndicator } from 'react-native';
import { useRouter, Href } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import colors from '@/constants/colors';
import { useCrewStore } from '@/store/crewStore';
import { showAlert } from '@/utils/alert';

export default function CrewsPanel() {
  const router = useRouter();
  const { crews, isLoading, hasLoaded, loadError, fetchCrews, createCrew, joinCrew } = useCrewStore();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);

  useEffect(() => {
    fetchCrews();
  }, [fetchCrews]);

  const submit = useCallback(async (kind: 'create' | 'join') => {
    const value = (kind === 'create' ? name : code).trim();
    if (!value || busy) return;
    Keyboard.dismiss();
    setBusy(kind);
    const result = kind === 'create' ? await createCrew(value) : await joinCrew(value);
    setBusy(null);
    if ('error' in result) {
      showAlert(kind === 'create' ? 'Crew nicht erstellt' : 'Beitreten nicht möglich', result.error);
      return;
    }
    if (kind === 'create') setName('');
    else setCode('');
    router.push(`/crew/${result.crewId}` as Href);
  }, [name, code, busy, createCrew, joinCrew, router]);

  const form = (kind: 'create' | 'join', value: string, onChange: (v: string) => void, placeholder: string, label: string) => (
    <View style={styles.row}>
      <TextInput
        style={styles.input}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={() => submit(kind)}
        autoCapitalize={kind === 'join' ? 'characters' : 'words'}
        autoCorrect={false}
        maxLength={kind === 'join' ? 14 : 30}
        testID={`crew-${kind}-input`}
      />
      <TouchableOpacity
        style={[styles.button, (!value.trim() || busy !== null) && styles.buttonDisabled]}
        onPress={() => submit(kind)}
        disabled={!value.trim() || busy !== null}
        accessibilityRole="button"
        testID={`crew-${kind}-submit`}
      >
        <Text style={styles.buttonText}>{busy === kind ? '…' : label}</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={isLoading && hasLoaded} onRefresh={fetchCrews} tintColor={colors.primary} />}
    >
      {form('create', name, setName, 'Name deiner Crew', 'Gründen')}
      {form('join', code, setCode, 'Code eingeben (CREW-…)', 'Beitreten')}

      <Text style={styles.heading}>Deine Crews</Text>
      {loadError && <Text style={styles.emptySub}>{loadError} Zum Wiederholen nach unten ziehen.</Text>}
      {!hasLoaded && <ActivityIndicator color={colors.primary} />}
      {hasLoaded && !loadError && crews.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyEmoji}>👥</Text>
          <Text style={styles.emptyTitle}>Noch keine Crew</Text>
          <Text style={styles.emptySub}>Gründe eine Crew für deine Freunde oder tritt mit einem Code bei.</Text>
        </View>
      )}
      {crews.map((crew) => (
        <TouchableOpacity
          key={crew.id}
          style={styles.card}
          onPress={() => router.push(`/crew/${crew.id}` as Href)}
          activeOpacity={0.7}
          testID={`crew-${crew.id}`}
        >
          <View style={styles.info}>
            <Text style={styles.name} numberOfLines={1}>{crew.name}</Text>
            <View style={styles.members}>
              {crew.members.slice(0, 5).map((m, i) => (
                <Image key={m.id} source={{ uri: m.avatar }} style={[styles.avatar, i > 0 && styles.overlap]} />
              ))}
              <Text style={styles.count}>{crew.members.length === 1 ? '1 Mitglied' : `${crew.members.length} Mitglieder`}</Text>
            </View>
          </View>
          <ChevronRight size={20} color={colors.textMuted} />
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 40, gap: 10 },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  button: { backgroundColor: colors.primary, borderRadius: 12, width: 100, alignItems: 'center', justifyContent: 'center' },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: '#000', fontWeight: '700', fontSize: 14 },
  heading: { color: colors.textSecondary, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 14 },
  empty: { alignItems: 'center', paddingTop: 40, gap: 8 },
  emptyEmoji: { fontSize: 48 },
  emptyTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  emptySub: { color: colors.textSecondary, fontSize: 14, textAlign: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  info: { flex: 1, gap: 8 },
  name: { color: colors.text, fontSize: 17, fontWeight: '700' },
  members: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.surfaceLight },
  overlap: { marginLeft: -8 },
  count: { color: colors.textSecondary, fontSize: 12, marginLeft: 8 },
});
