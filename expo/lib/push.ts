import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from '@/lib/supabase';

type Notifications = typeof import('expo-notifications');

/** Server-Push gibt es nur in der installierten App – nicht in Expo Go oder im Browser */
export const pushSupported = Platform.OS !== 'web' && Constants.executionEnvironment !== 'storeClient';

function load(): Notifications | null {
  // erst bei Bedarf laden: in Expo Go wirft das Modul schon beim Import
  return pushSupported ? (require('expo-notifications') as Notifications) : null;
}

/** Token beim Server speichern. null = ok, sonst Hinweis für den Nutzer */
export async function registerPush(): Promise<string | null> {
  const N = load();
  if (!N) return 'Push-Nachrichten kommen erst in der installierten App an.';
  try {
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('default', { name: 'Wetten', importance: N.AndroidImportance.DEFAULT });
    }
    let { status } = await N.getPermissionsAsync();
    if (status !== 'granted') status = (await N.requestPermissionsAsync()).status;
    if (status !== 'granted') return 'Erlaube Mitteilungen für ZestBet in den Geräte-Einstellungen.';
    const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId;
    const { data } = await N.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc('set_push', { p_enabled: true, p_token: data });
    if (error) throw error;
    return null;
  } catch (e) {
    console.warn('registerPush failed:', e);
    return 'Dieses Gerät konnte nicht für Push registriert werden.';
  }
}

/** Tipp auf eine Mitteilung öffnet die Wette. Gibt die Abmelde-Funktion zurück */
export function listenForPushTaps(open: (betId: string) => void): () => void {
  const N = load();
  if (!N) return () => {};
  N.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  const handle = (data: unknown) => {
    const betId = (data as { betId?: unknown } | undefined)?.betId;
    if (typeof betId === 'string') open(betId);
  };
  const last = N.getLastNotificationResponse();
  if (last) {
    handle(last.notification.request.content.data);
    N.clearLastNotificationResponse();
  }
  const sub = N.addNotificationResponseReceivedListener((r) => handle(r.notification.request.content.data));
  return () => sub.remove();
}
