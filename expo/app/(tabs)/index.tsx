import React, { useEffect, useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Animated, Image } from 'react-native';
import { useRouter, useFocusEffect, Href } from 'expo-router';
import { Plus, Wallet, ChevronRight, Zap, Target, Users, Handshake } from 'lucide-react-native';
import colors from '@/constants/colors';
import { isBetExpired, isParticipant, getDueAction, getDeadlineLabel } from '@/utils/helpers';
import { useAuthStore } from '@/store/authStore';
import { useUserStore } from '@/store/userStore';
import { useBetStore } from '@/store/betStore';
import { useCrewStore } from '@/store/crewStore';
import BetCard from '@/components/BetCard';
import ZestCurrency from '@/components/ZestCurrency';

export default function HomeScreen() {
  const router = useRouter();
  const { userId } = useAuthStore();
  const { user, loadUser, claimDailyBonus } = useUserStore();
  const [bonus, setBonus] = useState(0);
  const { bets, fetchBets, isLoading, getBetsByUser } = useBetStore();
  const { crews, hasLoaded: crewsLoaded, fetchCrews } = useCrewStore();
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (userId) {
      loadUser(userId);
    }
    fetchBets();
    fetchCrews();
    Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }, [userId, loadUser, fetchBets, fetchCrews, fadeAnim]);

  // Serverseitig höchstens einmal pro Tag
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      claimDailyBonus().then((coins) => {
        if (coins > 0) {
          setBonus(coins);
          loadUser(userId);
        }
      });
    }, [userId, claimDailyBonus, loadUser])
  );

  const onRefresh = useCallback(() => {
    fetchBets();
    fetchCrews();
    if (userId) loadUser(userId);
  }, [fetchBets, fetchCrews, loadUser, userId]);

  const myActiveBets = userId ? getBetsByUser(userId).filter(b => b.status === 'active' || b.status === 'waiting_result' || b.status === 'disputed') : [];
  const openBets = bets.filter(b =>
    (b.status === 'pending' && !isBetExpired(b)) ||
    (b.kind === 'pool' && b.status === 'active' && new Date(b.expiresAt).getTime() > Date.now() && !isParticipant(b, userId))
  );
  const dueBets = bets.flatMap(bet => {
    const action = getDueAction(bet, userId, crews);
    return action ? [{ bet, action }] : [];
  });

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={onRefresh} tintColor={colors.primary} />}
        contentContainerStyle={styles.scrollContent}
      >
        {dueBets.slice(0, 3).map(({ bet, action }) => (
          <TouchableOpacity
            key={bet.id}
            style={styles.dueBanner}
            onPress={() => router.push(`/bet/${bet.id}` as Href)}
            accessibilityRole="button"
            testID="due-banner"
          >
            <View style={styles.dueText}>
              <Text style={styles.dueTitle} numberOfLines={1}>⏳ {action}: {bet.title}</Text>
              <Text style={styles.dueSub} numberOfLines={1}>{getDeadlineLabel(bet) ?? 'Tippe, um die Wette zu öffnen'}</Text>
            </View>
            <ChevronRight size={16} color={colors.primary} />
          </TouchableOpacity>
        ))}

        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>Hallo, {user?.username ?? 'Spieler'} 👋</Text>
            <Text style={styles.subGreeting}>Bereit für eine Wette?</Text>
          </View>
          <TouchableOpacity style={styles.walletButton} onPress={() => router.push('/wallet' as Href)}>
            <ZestCurrency amount={user?.zestCoins ?? 0} size="small" />
          </TouchableOpacity>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Zap size={18} color={colors.primary} />
            <Text style={styles.statValue}>{myActiveBets.length}</Text>
            <Text style={styles.statLabel}>Aktive Wetten</Text>
          </View>
          <View style={styles.statCard}>
            <Target size={18} color={colors.success} />
            <Text style={styles.statValue}>{user?.totalWins ?? 0}</Text>
            <Text style={styles.statLabel}>Gewonnen</Text>
          </View>
          <View style={styles.statCard}>
            <Handshake size={18} color={colors.accent} />
            <Text style={styles.statValue}>{user?.honorWins ?? 0}</Text>
            <Text style={styles.statLabel}>Şeref-Siege</Text>
          </View>
        </View>

        {bonus > 0 && (
          <Text style={styles.bonus}>🎁 +{bonus} Coins Tagesbonus gutgeschrieben</Text>
        )}

        <TouchableOpacity style={styles.createBetBanner} onPress={() => router.push('/propose-bet' as Href)} activeOpacity={0.8}>
          <View style={styles.bannerContent}>
            <View style={styles.bannerIcon}>
              <Plus size={24} color="#000" />
            </View>
            <View style={styles.bannerTextContainer}>
              <Text style={styles.bannerTitle}>Neue Wette erstellen</Text>
              <Text style={styles.bannerSub}>Fordere deine Freunde heraus!</Text>
            </View>
          </View>
          <ChevronRight size={20} color={colors.primary} />
        </TouchableOpacity>

        {myActiveBets.length > 0 ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Deine aktiven Wetten</Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)/bets' as Href)}>
                <Text style={styles.seeAll}>Alle →</Text>
              </TouchableOpacity>
            </View>
            {myActiveBets.slice(0, 3).map((bet) => (
              <BetCard key={bet.id} bet={bet} onPress={() => router.push(`/bet/${bet.id}` as Href)} compact />
            ))}
          </View>
        ) : null}

        {openBets.length > 0 ? (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Offene Wetten 🔥</Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)/bets' as Href)}>
                <Text style={styles.seeAll}>Alle →</Text>
              </TouchableOpacity>
            </View>
            {openBets.slice(0, 3).map((bet) => (
              <BetCard key={bet.id} bet={bet} onPress={() => router.push(`/bet/${bet.id}` as Href)} />
            ))}
          </View>
        ) : null}

        <TouchableOpacity
          style={styles.crewBanner}
          onPress={() => router.push({ pathname: '/(tabs)/bets', params: { section: 'crews' } })}
          activeOpacity={0.8}
          accessibilityRole="button"
          testID="home-crews"
        >
          <View style={styles.crewIcon}>
            <Users size={22} color={colors.accent} />
          </View>
          <View style={styles.crewTextContainer}>
            <Text style={styles.crewTitle}>
              Crews{crewsLoaded && crews.length > 0 ? ` · ${crews.length}` : ''}
            </Text>
            <Text style={styles.crewSub}>
              {crewsLoaded && crews.length === 0
                ? 'Gründe eine Gruppe für Büro- oder Freundes-Wetten'
                : 'Deine Büro- und Freundesgruppen'}
            </Text>
          </View>
          <ChevronRight size={18} color={colors.accent} />
        </TouchableOpacity>
      </ScrollView>
    </Animated.View>
  );
}


const styles = StyleSheet.create({
  bonus: { color: colors.success, fontSize: 14, fontWeight: '700', textAlign: 'center', marginBottom: 12 },
  dueBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, marginBottom: 6, backgroundColor: colors.primary + '12', borderWidth: 1, borderColor: colors.primary + '30' },
  dueText: { flex: 1, gap: 2 },
  dueTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  dueSub: { color: colors.textSecondary, fontSize: 12 },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    paddingTop: 8,
  },
  greeting: {
    fontSize: 22,
    fontWeight: '800' as const,
    color: colors.text,
  },
  subGreeting: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 2,
  },
  walletButton: {
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800' as const,
    color: colors.text,
  },
  statLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500' as const,
  },
  createBetBanner: {
    backgroundColor: colors.primary + '12',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: colors.primary + '30',
  },
  bannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  bannerIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bannerTextContainer: {
    gap: 2,
  },
  bannerTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: colors.text,
  },
  bannerSub: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: colors.text,
  },
  seeAll: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '600' as const,
  },
  crewBanner: {
    backgroundColor: colors.accent + '12',
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: colors.accent + '30',
  },
  crewIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent + '1F',
    justifyContent: 'center',
    alignItems: 'center',
  },
  crewTextContainer: {
    flex: 1,
    gap: 2,
  },
  crewTitle: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: colors.text,
  },
  crewSub: {
    fontSize: 12,
    color: colors.textSecondary,
  },
});
