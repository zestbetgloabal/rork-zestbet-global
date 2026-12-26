import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, Switch } from 'react-native';
import { useRouter, Href } from 'expo-router';
import { Edit3, Wallet, Shield, LogOut, ChevronRight, Bell, Trash2, FileText, ScrollText, Ban, Mail, Trophy, Target, Handshake } from 'lucide-react-native';
import colors from '@/constants/colors';
import { useAuthStore } from '@/store/authStore';
import { useUserStore } from '@/store/userStore';
import { useBetStore } from '@/store/betStore';
import ZestCurrency from '@/components/ZestCurrency';
import { showAlert } from '@/utils/alert';
import HonorDebts from '@/components/HonorDebts';
import { useSettingsStore } from '@/store/settingsStore';
import { pushSupported } from '@/lib/push';

export default function ProfileScreen() {
  const router = useRouter();
  const { userId, logout, deleteAccount } = useAuthStore();
  const { pushEnabled, blocked, setPush, setBlocked, load: loadSettings } = useSettingsStore();
  const [deleting, setDeleting] = useState(false);
  const { user, loadUser } = useUserStore();
  const { debts, fetchBets } = useBetStore();

  useEffect(() => {
    if (userId) loadUser(userId);
    fetchBets();
    loadSettings();
  }, [userId, loadUser, fetchBets, loadSettings]);

  const myDebts = debts.filter(d => d.debtorId === userId || d.creditorId === userId);

  const handleLogout = () => {
    showAlert(
      'Abmelden',
      'Möchtest du dich wirklich abmelden?',
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Abmelden',
          style: 'destructive',
          onPress: async () => {
            await logout();
            router.replace('/(auth)/login' as Href);
          },
        },
      ]
    );
  };

  const togglePush = async (value: boolean) => {
    const hint = await setPush(value);
    if (hint) showAlert('Push-Benachrichtigungen', hint);
  };

  const unblock = (id: string, username: string) => {
    showAlert(`${username} nicht mehr blockieren?`, undefined, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Freigeben',
        onPress: async () => {
          const error = await setBlocked(id, false);
          if (error) showAlert('Fehler', error);
          else await fetchBets();
        },
      },
    ]);
  };

  const confirmDelete = () => {
    showAlert('Konto löschen?', 'Dein Profil, Bild, Coins und Verlauf werden gelöscht. Offene Wetten werden storniert und die Einsätze zurückerstattet.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Weiter',
        style: 'destructive',
        onPress: () => {
          // zweite Rückfrage, sobald die erste geschlossen ist
          setTimeout(() => showAlert('Wirklich endgültig löschen?', 'Das kann nicht rückgängig gemacht werden.', [
            { text: 'Abbrechen', style: 'cancel' },
            {
              text: 'Endgültig löschen',
              style: 'destructive',
              onPress: async () => {
                setDeleting(true);
                const error = await deleteAccount();
                setDeleting(false);
                if (error) showAlert('Fehler', error);
                else router.replace('/(auth)/login' as Href);
              },
            },
          ]), 300);
        },
      },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.profileHeader}>
        <Image
          source={{ uri: user?.avatar ?? 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&h=200&fit=crop' }}
          style={styles.avatar}
        />
        <Text style={styles.username}>{user?.username ?? 'Spieler'}</Text>
        <Text style={styles.bio}>{user?.bio ?? 'ZestBet Spieler'}</Text>
        <TouchableOpacity style={styles.editButton} onPress={() => router.push('/profile-edit' as Href)}>
          <Edit3 size={14} color={colors.primary} />
          <Text style={styles.editText}>Profil bearbeiten</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statsGrid}>
        <View style={styles.statItem}>
          <Trophy size={18} color={colors.primary} />
          <Text style={styles.statValue}>{user?.totalWins ?? 0}</Text>
          <Text style={styles.statLabel}>Siege</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Target size={18} color={colors.accent} />
          <Text style={styles.statValue}>{user?.totalBets ?? 0}</Text>
          <Text style={styles.statLabel}>Wetten</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Handshake size={18} color={colors.success} />
          <Text style={styles.statValue}>{user?.honorWins ?? 0}</Text>
          <Text style={styles.statLabel}>Şeref-Siege</Text>
        </View>
      </View>

      <View style={styles.walletCard}>
        <View style={styles.walletLeft}>
          <Text style={styles.walletLabel}>Dein Guthaben</Text>
          <ZestCurrency amount={user?.zestCoins ?? 0} size="large" />
        </View>
        <TouchableOpacity style={styles.walletAction} onPress={() => router.push('/wallet' as Href)}>
          <Wallet size={18} color="#000" />
          <Text style={styles.walletActionText}>Aufladen</Text>
        </TouchableOpacity>
      </View>

      <HonorDebts debts={myDebts} title="Offene Şeref-Schulden" />

      <View style={styles.menuSection}>
        <MenuItem icon={<Wallet size={20} color={colors.primary} />} label="Wallet & Coins" onPress={() => router.push('/wallet' as Href)} />
      </View>

      <Text style={styles.sectionLabel}>Einstellungen</Text>
      <View style={styles.menuSection}>
        <View style={styles.menuItem}>
          <Bell size={20} color={colors.primary} />
          <View style={styles.menuText}>
            <Text style={styles.menuTitle}>Push-Benachrichtigungen</Text>
            {!pushSupported && <Text style={styles.menuHint}>Kommen erst in der installierten App an</Text>}
          </View>
          <Switch value={pushEnabled} onValueChange={togglePush} trackColor={{ true: colors.primary, false: colors.border }} testID="push-switch" />
        </View>
        {blocked.map((b) => (
          <View key={b.id} style={styles.menuItem}>
            <Ban size={20} color={colors.textSecondary} />
            <Text style={styles.menuLabel}>{b.username} (blockiert)</Text>
            <Text style={styles.unblock} onPress={() => unblock(b.id, b.username)} accessibilityRole="button">Freigeben</Text>
          </View>
        ))}
        <MenuItem icon={<Trash2 size={20} color={colors.error} />} label={deleting ? 'Konto wird gelöscht…' : 'Konto löschen'} onPress={deleting ? () => {} : confirmDelete} />
      </View>

      <Text style={styles.sectionLabel}>Rechtliches & Kontakt</Text>
      <View style={styles.menuSection}>
        <MenuItem icon={<FileText size={20} color={colors.textSecondary} />} label="Impressum" onPress={() => router.push('/legal/impressum' as Href)} />
        <MenuItem icon={<Shield size={20} color={colors.textSecondary} />} label="Datenschutzerklärung" onPress={() => router.push('/legal/datenschutz' as Href)} />
        <MenuItem icon={<ScrollText size={20} color={colors.textSecondary} />} label="AGB" onPress={() => router.push('/legal/agb' as Href)} />
        <MenuItem icon={<Mail size={20} color={colors.textSecondary} />} label="Kontakt" onPress={() => router.push('/contact' as Href)} />
      </View>

      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} testID="logout-button">
        <LogOut size={18} color={colors.error} />
        <Text style={styles.logoutText}>Abmelden</Text>
      </TouchableOpacity>

      <Text style={styles.version}>ZestBet v1.0 — Made with 🎯</Text>
    </ScrollView>
  );
}

function MenuItem({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress} activeOpacity={0.7}>
      {icon}
      <Text style={styles.menuLabel}>{label}</Text>
      <ChevronRight size={18} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  profileHeader: {
    alignItems: 'center',
    paddingTop: 20,
    paddingBottom: 24,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.surface,
    borderWidth: 3,
    borderColor: colors.primary,
    marginBottom: 14,
  },
  username: {
    fontSize: 22,
    fontWeight: '800' as const,
    color: colors.text,
  },
  bio: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 4,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.primary + '15',
  },
  editText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '600' as const,
  },
  statsGrid: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  statDivider: {
    width: 1,
    backgroundColor: colors.border,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800' as const,
    color: colors.text,
  },
  statLabel: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  walletCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  walletLeft: {
    gap: 6,
  },
  walletLabel: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  walletAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  walletActionText: {
    color: '#000',
    fontWeight: '700' as const,
    fontSize: 14,
  },
  menuSection: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  sectionLabel: { color: colors.textSecondary, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
  menuText: { flex: 1, gap: 2 },
  menuTitle: { color: colors.text, fontSize: 15, fontWeight: '500' },
  menuHint: { color: colors.textMuted, fontSize: 12 },
  unblock: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  menuLabel: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    fontWeight: '500' as const,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: colors.error + '10',
    borderWidth: 1,
    borderColor: colors.error + '25',
    marginBottom: 16,
  },
  logoutText: {
    color: colors.error,
    fontSize: 15,
    fontWeight: '600' as const,
  },
  version: {
    textAlign: 'center' as const,
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 8,
  },
});
