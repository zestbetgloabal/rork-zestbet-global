import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { DEFAULT_AVATAR } from '@/store/userStore';
import { Crew, CrewRankingEntry } from '@/types';

interface CrewRow {
  id: string;
  name: string;
  invite_code: string;
  creator_id: string | null;
  crew_members: {
    user_id: string;
    joined_at: string;
    profiles: { username: string | null; avatar_url: string | null } | null;
  }[];
}

function mapCrew(row: CrewRow): Crew {
  return {
    id: row.id,
    name: row.name,
    inviteCode: row.invite_code,
    creatorId: row.creator_id,
    members: [...row.crew_members]
      .sort((a, b) => a.joined_at.localeCompare(b.joined_at))
      .map((m) => ({
        id: m.user_id,
        username: m.profiles?.username ?? 'Spieler',
        avatar: m.profiles?.avatar_url ?? DEFAULT_AVATAR,
      })),
  };
}

function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String(e.message);
  return 'Bitte versuche es erneut.';
}

type CrewResult = { crewId: string } | { error: string };

interface CrewState {
  crews: Crew[];
  isLoading: boolean;
  hasLoaded: boolean;
  loadError: string | null;
  fetchCrews: () => Promise<void>;
  createCrew: (name: string) => Promise<CrewResult>;
  joinCrew: (code: string) => Promise<CrewResult>;
  /** null bei Erfolg, sonst Fehlermeldung */
  leaveCrew: (crewId: string) => Promise<string | null>;
  /** Nur Crew-Admin; null bei Erfolg */
  removeMember: (crewId: string, memberId: string) => Promise<string | null>;
  regenerateCode: (crewId: string) => Promise<string | null>;
  /** null = konnte nicht geladen werden */
  fetchRanking: (crewId: string, thisMonth: boolean) => Promise<CrewRankingEntry[] | null>;
  reset: () => void;
}

export const useCrewStore = create<CrewState>()((set, get) => ({
  crews: [],
  isLoading: false,
  hasLoaded: false,
  loadError: null,

  fetchCrews: async () => {
    set({ isLoading: true, loadError: null });
    try {
      const { data, error } = await supabase
        .from('crews')
        .select('id, name, invite_code, creator_id, crew_members(user_id, joined_at, profiles(username, avatar_url))')
        .order('created_at', { ascending: false });
      if (error) throw error;
      set({ crews: ((data ?? []) as unknown as CrewRow[]).map(mapCrew), isLoading: false, hasLoaded: true });
    } catch (e) {
      console.warn('fetchCrews failed:', e);
      set({ isLoading: false, hasLoaded: true, loadError: 'Crews konnten nicht geladen werden.' });
    }
  },

  createCrew: async (name) => {
    try {
      const { data, error } = await supabase.rpc('create_crew', { p_name: name });
      if (error) throw error;
      await get().fetchCrews();
      return { crewId: String(data) };
    } catch (e) {
      console.warn('createCrew failed:', e);
      return { error: errorMessage(e) };
    }
  },

  joinCrew: async (input) => {
    const raw = input.trim().toUpperCase().replace(/\s/g, '');
    const code = raw.startsWith('CREW-') ? raw : `CREW-${raw.replace(/^CREW/, '')}`;
    try {
      const { data, error } = await supabase.rpc('join_crew', { p_code: code });
      if (error) throw error;
      await get().fetchCrews();
      return { crewId: String(data) };
    } catch (e) {
      console.warn('joinCrew failed:', e);
      return { error: errorMessage(e) };
    }
  },

  leaveCrew: async (crewId) => {
    try {
      const { error } = await supabase.rpc('leave_crew', { p_crew: crewId });
      if (error) throw error;
      await get().fetchCrews();
      return null;
    } catch (e) {
      console.warn('leaveCrew failed:', e);
      return errorMessage(e);
    }
  },

  removeMember: async (crewId, memberId) => {
    const { error } = await supabase.rpc('remove_member', { p_crew: crewId, p_user: memberId });
    if (error) return errorMessage(error);
    await get().fetchCrews();
    return null;
  },

  regenerateCode: async (crewId) => {
    const { error } = await supabase.rpc('regenerate_crew_code', { p_crew: crewId });
    if (error) return errorMessage(error);
    await get().fetchCrews();
    return null;
  },

  fetchRanking: async (crewId, thisMonth) => {
    const { data, error } = await supabase.rpc('crew_ranking', { p_crew: crewId, p_month: thisMonth });
    if (error) {
      console.warn('crew_ranking failed:', error.message);
      return null;
    }
    return ((data ?? []) as { user_id: string; username: string | null; avatar_url: string | null; wins: number; honor_wins: number; net_coins: number }[]).map((r) => ({
      userId: r.user_id,
      username: r.username ?? 'Spieler',
      avatar: r.avatar_url ?? DEFAULT_AVATAR,
      wins: r.wins,
      honorWins: r.honor_wins,
      netCoins: r.net_coins,
    }));
  },

  reset: () => set({ crews: [], isLoading: false, hasLoaded: false, loadError: null }),
}));
