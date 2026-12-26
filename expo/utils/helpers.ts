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
