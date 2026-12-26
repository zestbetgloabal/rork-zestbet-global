import React, { useMemo, useCallback, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { View, Text, StyleSheet, ScrollView, Image } from 'react-native';
import { Stack, useLocalSearchParams, useFocusEffect, useRouter } from 'expo-router';
import { Clock, Coins, CheckCircle, AlertTriangle, Handshake, Users } from 'lucide-react-native';
import colors from '@/constants/colors';
import Button from '@/components/Button';
import InviteCodeCard from '@/components/InviteCodeCard';
import ZestCurrency from '@/components/ZestCurrency';
import { useBetStore } from '@/store/betStore';
import { useAuthStore } from '@/store/authStore';
import { useUserStore } from '@/store/userStore';
import { useCrewStore } from '@/store/crewStore';
import HonorDebts from '@/components/HonorDebts';
import { getCategoryEmoji, getStatusLabel, getStatusColor, getTimeLabel, formatDate, getEffectiveBetStatus, getStakeLabel, needsMyDecision, crewAdmin, getDeadlineLabel, getShareText, isParticipant as isBetParticipant } from '@/utils/helpers';
import { showAlert } from '@/utils/alert';
import TopUpModal from '@/components/TopUpModal';
import ModerationModal, { ModerationTarget } from '@/components/ModerationModal';
import { shareText } from '@/utils/share';

export default function BetDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { bets, debts, invitedBet, fetchBets, acceptBet, reportResult, adminDecide, joinPool, decidePool, cancelBet } = useBetStore();
  const { userId } = useAuthStore();
  const { user, loadUser } = useUserStore();
  const [isProcessing, setIsProcessing] = useState(false);
  const crews = useCrewStore((s) => s.crews);
  const fetchCrews = useCrewStore((s) => s.fetchCrews);
  const [showTopUp, setShowTopUp] = useState(false);
  const [reminderCopied, setReminderCopied] = useState(false);
  const [moderation, setModeration] = useState<ModerationTarget | null>(null);
  // Countdown minütlich neu zeichnen
  const [, setTick] = useState(0);
  React.useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 60000);
    return () => clearInterval(timer);
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchBets();
      fetchCrews();
    }, [fetchBets, fetchCrews])
  );

  const bet = useMemo(
    () => bets.find(b => b.id === id) ?? (invitedBet?.id === id ? invitedBet : undefined),
    [bets, invitedBet, id]
  );

  const isCreator = bet?.creatorId === userId;
  const isOpponent = bet?.opponentId === userId;
  const isParticipant = bet ? isBetParticipant(bet, userId) : false;
  const effectiveStatus = bet ? getEffectiveBetStatus(bet) : undefined;
  const isExpired = effectiveStatus === 'expired';

  const handleAcceptBet = useCallback(() => {
    if (!bet || !userId || !user) return;
    if ((user.zestCoins ?? 0) < bet.amount) {
      setShowTopUp(true);
      return;
    }

    showAlert(
      'Wette annehmen?',
      bet.stakeType === 'coins'
        ? `Du setzt ${bet.amount} Zest-Coins auf diese Wette.`
        : `Einsatz: ${getStakeLabel(bet)}. Es werden keine Coins abgezogen.`,
      [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Annehmen',
          onPress: async () => {
            const error = await acceptBet(bet.id, bet.inviteCode);
            if (error) {
              showAlert('Beitreten nicht möglich', error);
            } else {
              // Einsatz wurde serverseitig abgezogen — Profil neu laden
              await loadUser(userId);
            }
          },
        },
      ]
    );
  }, [bet, userId, user, acceptBet, loadUser]);

  /** Rückfrage, Aktion ausführen, Guthaben neu laden */
  const confirmAction = useCallback(
    (title: string, message: string, action: () => Promise<string | null>) => {
      showAlert(title, message, [
        { text: 'Abbrechen', style: 'cancel' },
        {
          text: 'Bestätigen',
          onPress: async () => {
            setIsProcessing(true);
            const error = await action();
            setIsProcessing(false);
            if (error) showAlert('Nicht möglich', error);
            else if (userId) await loadUser(userId);
          },
        },
      ]);
    },
    [userId, loadUser]
  );

  const handleCancel = useCallback(() => {
    if (!bet) return;
    showAlert('Wette stornieren?', bet.stakeType === 'coins' ? 'Dein Einsatz wird zurückerstattet.' : 'Die Wette wird storniert.', [
      { text: 'Nein', style: 'cancel' },
      {
        text: 'Stornieren',
        style: 'destructive',
        onPress: async () => {
          if (await cancelBet(bet.id)) {
            if (userId) await loadUser(userId);
            router.back();
          } else {
            showAlert('Fehler', 'Die Wette konnte nicht storniert werden.');
          }
        },
      },
    ]);
  }, [bet, userId, cancelBet, loadUser, router]);

  if (!bet) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ title: 'Wette' }} />
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyEmoji}>🤷</Text>
          <Text style={styles.emptyTitle}>Wette nicht gefunden</Text>
        </View>
      </View>
    );
  }

  const isPool = bet.kind === 'pool';
  const crew = crews.find((c) => c.id === bet.crewId);
  const statusColor = getStatusColor(effectiveStatus ?? bet.status);
  const myClaim = isCreator ? bet.creatorClaim : isOpponent ? bet.opponentClaim : null;
  const claimName = (claim: 'creator_won' | 'opponent_won') => (claim === 'creator_won' ? bet.creatorName : bet.opponentName ?? 'Gegner');
  const otherName = isCreator ? bet.opponentName : bet.creatorName;
  const admin = crewAdmin(crew);
  const myDecision = needsMyDecision(bet, userId, crews);
  const canReport = !isPool && isParticipant && ['active', 'waiting_result', 'disputed'].includes(bet.status);
  const winnerName = bet.winnerId === bet.creatorId ? bet.creatorName : bet.opponentName;
  const myWin = bet.winners.find((w) => w.userId === userId);
  const poolWinnerNames = bet.entries.filter((e) => bet.winners.some((w) => w.userId === e.userId)).map((e) => e.username);
  const myEntry = bet.entries.find((e) => e.userId === userId);
  const poolOpen = isPool && bet.status === 'active' && new Date(bet.expiresAt).getTime() > Date.now();
  const pot = isPool ? bet.amount * bet.entries.length : bet.opponentId ? bet.amount * 2 : bet.amount;
  const betDebts = debts.filter((d) => d.betId === bet.id);

  const deadline = getDeadlineLabel(bet);
  const shareMessage = getShareText(bet, betDebts.length > 0);
  const others = (isPool
    ? [{ userId: bet.creatorId, username: bet.creatorName }, ...bet.entries]
    : [{ userId: bet.creatorId, username: bet.creatorName }, ...(bet.opponentId ? [{ userId: bet.opponentId, username: bet.opponentName ?? 'Gegner' }] : [])]
  ).filter((p, i, all) => p.userId !== userId && all.findIndex((x) => x.userId === p.userId) === i);

  const handleJoinPool = (option: string) => {
    if (bet.amount > (user?.zestCoins ?? 0)) {
      setShowTopUp(true);
      return;
    }
    confirmAction(
      'Tipp abgeben?',
      `„${option}“ – Einsatz: ${getStakeLabel(bet)}. Der Tipp kann nicht geändert werden.`,
      () => joinPool(bet.id, option)
    );
  };

  const copyReminder = async () => {
    const ok = await Clipboard.setStringAsync(
      `Hey ${otherName}, ich habe das Ergebnis für „${bet.title}“ eingetragen. Bitte trag deins in ZestBet ein. 🎯`
    ).catch(() => false);
    if (ok) setReminderCopied(true);
    else showAlert('Kopieren nicht möglich', 'Bitte schreib deinem Gegner selbst.');
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Wette Details' }} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.categoryRow}>
          <Text style={styles.categoryEmoji}>{getCategoryEmoji(bet.category)}</Text>
          <Text style={styles.categoryText}>{bet.category}</Text>
          <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.statusText, { color: statusColor }]}>{getStatusLabel(effectiveStatus ?? bet.status)}</Text>
          </View>
        </View>

        {bet.visibility === 'crew' && (
          <Text style={styles.crewHint}>👥 {crews.find((c) => c.id === bet.crewId)?.name ?? 'Crew-Wette'}</Text>
        )}
        <Text style={styles.title}>{bet.title}</Text>
        <Text style={styles.description}>{bet.description}</Text>

        {deadline && <Text style={styles.deadline}>⏳ {deadline}</Text>}

        {!isPool && (
        <View style={styles.playersSection}>
          <View style={styles.playerCard}>
            <Image source={{ uri: bet.creatorAvatar }} style={styles.playerAvatar} />
            <Text style={styles.playerName}>{bet.creatorName}</Text>
            {isCreator && <Text style={styles.youBadge}>DU</Text>}
            {bet.creatorClaim && <CheckCircle size={16} color={colors.success} />}
          </View>

          <View style={styles.vsCircle}>
            <Text style={styles.vsText}>VS</Text>
          </View>

          {bet.opponentId ? (
            <View style={styles.playerCard}>
              <Image source={{ uri: bet.opponentAvatar ?? '' }} style={styles.playerAvatar} />
              <Text style={styles.playerName}>{bet.opponentName}</Text>
              {isOpponent && <Text style={styles.youBadge}>DU</Text>}
              {bet.opponentClaim && <CheckCircle size={16} color={colors.success} />}
            </View>
          ) : (
            <View style={[styles.playerCard, styles.emptyPlayer]}>
              <Text style={styles.emptyPlayerEmoji}>❓</Text>
              <Text style={styles.emptyPlayerText}>{isExpired ? 'Abgelaufen' : 'Wartet auf Gegner'}</Text>
            </View>
          )}
        </View>
        )}

        <View style={styles.infoGrid}>
          <View style={styles.infoItem}>
            {bet.stakeType === 'coins' ? <Coins size={18} color={colors.zest} /> : <Handshake size={18} color={colors.zest} />}
            <Text style={styles.infoLabel}>Einsatz</Text>
            <Text style={styles.infoValue}>{getStakeLabel(bet)}</Text>
          </View>
          {bet.stakeType === 'coins' && (
            <View style={styles.infoItem}>
              <Coins size={18} color={colors.success} />
              <Text style={styles.infoLabel}>Pot (100 % an Gewinner)</Text>
              <ZestCurrency amount={pot} size="medium" />
            </View>
          )}
          {isPool && (
            <View style={styles.infoItem}>
              <Users size={18} color={colors.accent} />
              <Text style={styles.infoLabel}>Dabei</Text>
              <Text style={styles.infoValue}>{bet.entries.length}</Text>
            </View>
          )}
          <View style={styles.infoItem}>
            <Clock size={18} color={colors.textSecondary} />
            <Text style={styles.infoLabel}>{isPool ? 'Tippschluss' : 'Ablauf'}</Text>
            <Text style={styles.infoValue}>{getTimeLabel(bet)}</Text>
          </View>
        </View>

        {isPool && (
          <View style={styles.entries}>
            {bet.entries.map((e) => (
              <View key={e.userId} style={styles.entry}>
                <Image source={{ uri: e.avatar }} style={styles.entryAvatar} />
                <Text style={styles.entryName} numberOfLines={1}>{e.username}{e.userId === userId ? ' (du)' : ''}</Text>
                <Text style={styles.entryTip}>{e.tip}{bet.winners.some((w) => w.userId === e.userId) ? ' 🏆' : ''}</Text>
              </View>
            ))}
          </View>
        )}

        {bet.status === 'completed' && (
          <View style={styles.resultCard}>
            <Text style={styles.resultEmoji}>{myWin ? '🏆' : isParticipant ? '😔' : '🏁'}</Text>
            <Text style={styles.resultTitle}>
              {myWin ? 'Du hast gewonnen!' : isParticipant ? 'Leider verloren' : isPool ? 'Entschieden' : `${winnerName} hat gewonnen`}
            </Text>
            {isPool && <Text style={styles.resultSub}>Richtig: {bet.poolResult} · {poolWinnerNames.join(', ')}</Text>}
            {myWin && myWin.payout > 0 && <Text style={styles.resultSub}>+{myWin.payout} 🪙</Text>}
          </View>
        )}

        <View style={styles.actions}>
          <HonorDebts debts={betDebts} title="Offene Şeref-Schuld" />

          {shareMessage && <Button title="Ergebnis teilen" onPress={() => shareText(shareMessage)} size="large" testID="share-result" />}

          {bet.status === 'cancelled' && (
            <Text style={styles.expiredNotice}>
              Storniert. {bet.stakeType === 'coins' ? 'Die Einsätze wurden zurückerstattet.' : 'Es ist keine Schuld entstanden.'}
            </Text>
          )}

          {bet.status === 'pending' && !isExpired && isCreator && bet.inviteCode && (
            <InviteCodeCard code={bet.inviteCode} message={`Ich fordere dich heraus: „${bet.title}“ 🎯\n\nÖffne ZestBet → Wetten → Code eingeben: ${bet.inviteCode}`} />
          )}

          {bet.status === 'pending' && !isExpired && !isCreator && userId && (
            <Button title="Wette annehmen" onPress={handleAcceptBet} size="large" />
          )}

          {isExpired && (
            <Text style={styles.expiredNotice}>⌛ Diese Wette ist abgelaufen und kann nicht mehr angenommen werden.</Text>
          )}

          {((bet.status === 'pending' && !isExpired) || (isPool && bet.status === 'active' && bet.entries.length <= 1)) && isCreator && (
            <Button title="Wette stornieren" onPress={handleCancel} variant="danger" size="large" />
          )}

          {poolOpen && !myEntry && (
            <View style={styles.resultActions}>
              <Text style={styles.resultActionTitle}>Dein Tipp</Text>
              {bet.poolOptions.map((option) => (
                <Button key={option} title={option} variant="outline" onPress={() => handleJoinPool(option)} disabled={isProcessing} />
              ))}
            </View>
          )}

          {isPool && bet.status === 'active' && !myDecision && (
            <Text style={styles.expiredNotice}>
              {admin ? 'Der Crew-Admin' : 'Der Ersteller'} trägt nach Tippschluss das Ergebnis ein. Passiert das nicht innerhalb von 48 Stunden, gibt es alle Einsätze zurück.
            </Text>
          )}

          {isPool && myDecision && (
            <View style={styles.confirmSection}>
              <Text style={styles.resultActionTitle}>Was ist richtig?</Text>
              {bet.poolOptions.map((option) => (
                <View key={option} style={styles.fullWidth}>
                  <Button
                    title={option}
                    variant="outline"
                    disabled={isProcessing}
                    onPress={() => confirmAction('Ergebnis festlegen?', `„${option}“ ist richtig? Das ist endgültig.`, () => decidePool(bet.id, option))}
                  />
                </View>
              ))}
            </View>
          )}

          {bet.status === 'disputed' && (
            <View style={styles.confirmSection}>
              <AlertTriangle size={20} color={colors.warning} />
              <Text style={styles.confirmText}>
                {bet.creatorClaim && bet.opponentClaim
                  ? 'Streitfall: Ihr habt verschiedene Ergebnisse gemeldet.'
                  : 'Streitfall: Es wurde 48 Stunden lang nur ein Ergebnis gemeldet.'}
              </Text>
              {bet.creatorClaim && <Text style={styles.claim}>{bet.creatorName} meldet: {claimName(bet.creatorClaim)}</Text>}
              {bet.opponentClaim && <Text style={styles.claim}>{bet.opponentName} meldet: {claimName(bet.opponentClaim)}</Text>}
              <Text style={styles.confirmText}>
                {admin && admin !== bet.creatorId && admin !== bet.opponentId
                  ? 'Der Crew-Admin kann entscheiden. '
                  : ''}
                Ohne Einigung wird die Wette nach 48 Stunden storniert.
              </Text>
              {myDecision && (
                <View style={styles.confirmButtons}>
                  {(['creator_won', 'opponent_won'] as const).map((result) => (
                    <View key={result} style={styles.resultButton}>
                      <Button
                        title={claimName(result)}
                        disabled={isProcessing}
                        onPress={() => confirmAction('Als Admin entscheiden?', `${claimName(result)} hat gewonnen? Das ist endgültig.`, () => adminDecide(bet.id, result))}
                      />
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

          {canReport && (
            <View style={styles.resultActions}>
              <Text style={styles.resultActionTitle}>
                {myClaim ? `Deine Meldung: ${claimName(myClaim)}` : 'Wer hat gewonnen?'}
              </Text>
              <View style={styles.resultButtons}>
                {(['creator_won', 'opponent_won'] as const).map((result) => (
                  <View key={result} style={styles.resultButton}>
                    <Button
                      title={claimName(result)}
                      variant={myClaim === result ? 'primary' : 'outline'}
                      disabled={isProcessing || myClaim === result}
                      onPress={() => confirmAction('Ergebnis eintragen', `${claimName(result)} hat gewonnen?`, () => reportResult(bet.id, result))}
                    />
                  </View>
                ))}
              </View>
            </View>
          )}

          {bet.status === 'waiting_result' && (
            <>
              <View style={styles.waitingCard}>
                <Clock size={20} color={colors.textSecondary} />
                <Text style={styles.waitingText}>
                  {myClaim
                    ? `Warte auf ${otherName}. Erst wenn ihr beide dasselbe meldet, wird ausgezahlt.`
                    : isParticipant
                      ? `${otherName} hat ein Ergebnis gemeldet – melde jetzt deins.`
                      : 'Ein Spieler hat ein Ergebnis gemeldet.'}
                </Text>
              </View>
              {myClaim && (
                <Button title={reminderCopied ? 'Erinnerung kopiert ✓' : 'Erinnerung kopieren'} onPress={copyReminder} variant="outline" />
              )}
            </>
          )}
        </View>

        {others.length > 0 && (
          <View style={styles.reportRow}>
            {others.map((p) => (
              <Text
                key={p.userId}
                style={styles.reportLink}
                accessibilityRole="button"
                onPress={() => setModeration({ userId: p.userId, username: p.username, betId: bet.id })}
              >
                ⚑ {p.username} melden / blockieren
              </Text>
            ))}
          </View>
        )}

        <Text style={styles.createdAt}>Erstellt {formatDate(bet.createdAt)}</Text>
      </ScrollView>
      <ModerationModal target={moderation} onClose={() => setModeration(null)} />
      <TopUpModal visible={showTopUp} onClose={() => setShowTopUp(false)} missing={Math.max(0, bet.amount - (user?.zestCoins ?? 0))} />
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
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  emptyEmoji: {
    fontSize: 48,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
    color: colors.text,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 16,
    marginBottom: 12,
  },
  categoryEmoji: {
    fontSize: 20,
  },
  categoryText: {
    color: colors.textSecondary,
    fontSize: 14,
    textTransform: 'capitalize' as const,
    flex: 1,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600' as const,
  },
  crewHint: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700' as const,
    marginBottom: 6,
  },
  title: {
    fontSize: 24,
    fontWeight: '900' as const,
    color: colors.text,
    marginBottom: 8,
    lineHeight: 30,
  },
  description: {
    fontSize: 15,
    color: colors.textSecondary,
    lineHeight: 22,
    marginBottom: 24,
  },
  playersSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 24,
  },
  playerCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  playerAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.surfaceLight,
  },
  playerName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600' as const,
    textAlign: 'center' as const,
  },
  youBadge: {
    fontSize: 10,
    fontWeight: '800' as const,
    color: colors.primary,
    backgroundColor: colors.primary + '20',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  vsCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  vsText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '900' as const,
  },
  emptyPlayer: {
    borderStyle: 'dashed',
    borderColor: colors.textMuted,
  },
  emptyPlayerEmoji: {
    fontSize: 28,
  },
  emptyPlayerText: {
    color: colors.textMuted,
    fontSize: 12,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 24,
  },
  infoItem: {
    flex: 1,
    minWidth: '45%' as unknown as number,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  infoLabel: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  infoValue: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700' as const,
  },
  resultCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  resultEmoji: {
    fontSize: 40,
  },
  resultTitle: {
    fontSize: 20,
    fontWeight: '800' as const,
    color: colors.text,
  },
  resultSub: { fontSize: 14, color: colors.textSecondary, textAlign: 'center' },
  entries: { gap: 10, marginBottom: 24, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  entryAvatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.surfaceLight },
  entryName: { flex: 1, color: colors.text, fontSize: 14, fontWeight: '600' },
  entryTip: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  deadline: { color: colors.warning, fontSize: 14, fontWeight: '700', textAlign: 'center', marginBottom: 16 },
  reportRow: { gap: 4, marginBottom: 16, alignItems: 'center' },
  reportLink: { color: colors.textMuted, fontSize: 13, paddingVertical: 8 },
  claim: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  fullWidth: { width: '100%' },
  actions: {
    gap: 16,
    marginBottom: 24,
  },
  resultActions: {
    gap: 12,
  },
  resultActionTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: colors.text,
    textAlign: 'center' as const,
  },
  resultButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    justifyContent: 'center',
  },
  expiredNotice: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: 'center' as const,
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  resultButton: {
    flex: 1,
  },
  confirmSection: {
    backgroundColor: colors.warning + '10',
    borderRadius: 16,
    padding: 18,
    gap: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.warning + '30',
  },
  confirmText: {
    color: colors.text,
    fontSize: 14,
    textAlign: 'center' as const,
  },
  confirmButtons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  waitingCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  waitingText: {
    color: colors.textSecondary,
    fontSize: 14,
    flex: 1,
  },
  createdAt: {
    textAlign: 'center' as const,
    color: colors.textMuted,
    fontSize: 12,
  },
});
