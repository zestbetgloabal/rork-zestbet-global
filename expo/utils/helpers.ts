import { Bet, BetStatus, Crew } from '@/types';

export function isParticipant(bet: Pick<Bet, 'creatorId' | 'opponentId' | 'entries'>, userId: string | null | undefined): boolean {
  if (!userId) return false;
  return bet.creatorId === userId || bet.opponentId === userId || bet.entries.some((e) => e.userId === userId);
}

/** Admin = Gründer, solange er Mitglied ist */
export function crewAdmin(crew: Crew | undefined): string | null {
  if (!crew?.creatorId) return null;
  return crew.members.some((m) => m.id === crew.creatorId) ? crew.creatorId : null;
}

/** Muss dieser Nutzer jetzt ein Ergebnis festlegen (Streit oder Gruppentopf)? */
export function needsMyDecision(bet: Bet, userId: string | null | undefined, crews: Crew[]): boolean {
  if (!userId || !bet.crewId) return false;
  const crew = crews.find((c) => c.id === bet.crewId);
  if (!crew) return false;
  const admin = crewAdmin(crew);
  if (bet.kind === 'pool') {
    return bet.status === 'active' && new Date(bet.expiresAt).getTime() <= Date.now() && (admin ?? bet.creatorId) === userId;
  }
  return bet.status === 'disputed' && admin === userId && !isParticipant(bet, userId);
}

export function isPast(date: string): boolean {
  return new Date(date).getTime() <= Date.now();
}

function timeLeft(from: string, hours: number): string {
  const ms = new Date(from).getTime() + hours * 3600000 - Date.now();
  if (ms <= 0) return 'wenigen Minuten';
  return ms >= 3600000 ? `${Math.ceil(ms / 3600000)}h` : `${Math.max(1, Math.ceil(ms / 60000))} Min.`;
}

/** Countdown bis zur automatischen Folge (Regeln wie in settle_due_bets) */
export function getDeadlineLabel(bet: Bet): string | null {
  if (bet.status === 'disputed' && bet.disputedAt) return `Noch ${timeLeft(bet.disputedAt, 48)} bis zur Entscheidung/Rückerstattung`;
  if (bet.status === 'waiting_result' && bet.claimedAt) return `Noch ${timeLeft(bet.claimedAt, 48)} für die zweite Meldung, sonst Streitfall`;
  if (bet.kind === 'pool' && bet.status === 'active' && isPast(bet.expiresAt)) return `Noch ${timeLeft(bet.expiresAt, 48)} bis zur Entscheidung/Rückerstattung`;
  if (bet.kind === 'duel' && bet.status === 'active' && isPast(bet.expiresAt)) return `Noch ${timeLeft(bet.expiresAt, 168)} für die Meldung, sonst Rückerstattung`;
  return null;
}

/** Was wird von diesem Nutzer jetzt erwartet? null = nichts */
export function getDueAction(bet: Bet, userId: string | null | undefined, crews: Crew[]): string | null {
  if (needsMyDecision(bet, userId, crews)) return 'Deine Entscheidung ist fällig';
  if (bet.kind !== 'duel' || (bet.creatorId !== userId && bet.opponentId !== userId)) return null;
  const mine = bet.creatorId === userId ? bet.creatorClaim : bet.opponentClaim;
  if (mine) return null;
  if (bet.status === 'waiting_result' || bet.status === 'disputed' || (bet.status === 'active' && isPast(bet.expiresAt))) {
    return 'Deine Meldung ist fällig';
  }
  return null;
}

/** Text zum Teilen einer abgeschlossenen Şeref-Wette */
export function getShareText(bet: Bet, debtOpen: boolean): string | null {
  if (bet.status !== 'completed' || bet.stakeType === 'coins') return null;
  const losers = bet.kind === 'pool'
    ? bet.entries.filter((e) => !bet.winners.some((w) => w.userId === e.userId)).map((e) => e.username)
    : [bet.winnerId === bet.creatorId ? bet.opponentName ?? 'Gegner' : bet.creatorName];
  if (losers.length === 0) return null;
  const who = `${losers.join(' und ')} ${losers.length > 1 ? 'haben' : 'hat'} die Şeref-Wette „${bet.title}“ verloren`;
  if (bet.stakeType !== 'honor_stake' || !bet.forfeit) return `${who} – es ging um die Ehre 🤝`;
  return `${who} – ${bet.forfeit} ${debtOpen ? 'offen' : 'eingelöst'} ${/kaffee|kahve|coffee/i.test(bet.forfeit) ? '☕' : '🤝'}`;
}

export function getStakeLabel(bet: Pick<Bet, 'stakeType' | 'amount' | 'forfeit'>): string {
  if (bet.stakeType === 'honor') return '🤝 Şeref';
  if (bet.stakeType === 'honor_stake') return `🤝 ${bet.forfeit ?? 'Şeref'}`;
  return `${bet.amount} 🪙`;
}

export function isBetExpired(bet: Pick<Bet, 'status' | 'expiresAt'>): boolean {
  return bet.status === 'pending' && new Date(bet.expiresAt).getTime() <= Date.now();
}

export function getEffectiveBetStatus(bet: Pick<Bet, 'status' | 'expiresAt'>): BetStatus {
  return isBetExpired(bet) ? 'expired' : bet.status;
}

export function formatCoins(amount: number): string {
  if (amount >= 1000) {
    return `${(amount / 1000).toFixed(1)}k`;
  }
  return amount.toString();
}

export function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Gerade eben';
  if (diffMins < 60) return `vor ${diffMins}m`;
  if (diffHours < 24) return `vor ${diffHours}h`;
  if (diffDays < 7) return `vor ${diffDays}d`;

  return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function formatTimeRemaining(expiresAt: string): string {
  const now = new Date();
  const end = new Date(expiresAt);
  const diffMs = end.getTime() - now.getTime();

  if (diffMs <= 0) return 'Abgelaufen';

  const days = Math.floor(diffMs / 86400000);
  const hours = Math.floor((diffMs % 86400000) / 3600000);

  if (days > 0) return `${days}d ${hours}h übrig`;
  if (hours > 0) return `${hours}h übrig`;

  const mins = Math.floor((diffMs % 3600000) / 60000);
  return `${mins}m übrig`;
}

export function getTimeLabel(bet: Pick<Bet, 'status' | 'expiresAt'>): string {
  const status = getEffectiveBetStatus(bet);
  if (status === 'completed') return 'Beendet';
  if (status === 'cancelled') return 'Storniert';
  if (status === 'expired') return 'Abgelaufen';
  const remaining = formatTimeRemaining(bet.expiresAt);
  return remaining === 'Abgelaufen' ? 'Zeit um' : remaining;
}

export function getCategoryEmoji(category: string): string {
  const map: Record<string, string> = {
    sports: '⚽',
    gaming: '🎮',
    fitness: '💪',
    knowledge: '🧠',
    fun: '🎲',
    custom: '✨',
  };
  return map[category] ?? '🎯';
}

export function getStatusLabel(status: string): string {
  const map: Record<string, string> = {
    pending: 'Offen',
    active: 'Aktiv',
    waiting_result: 'Ergebnis offen',
    disputed: 'Streitig',
    completed: 'Abgeschlossen',
    expired: 'Abgelaufen',
    cancelled: 'Storniert',
  };
  return map[status] ?? status;
}

export function getStatusColor(status: string): string {
  const map: Record<string, string> = {
    pending: '#FBBF24',
    active: '#34D399',
    waiting_result: '#F5A623',
    disputed: '#EF4444',
    completed: '#8E92A4',
    expired: '#5A5E6E',
    cancelled: '#5A5E6E',
  };
  return map[status] ?? '#8E92A4';
}
