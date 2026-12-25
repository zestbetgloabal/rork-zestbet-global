import { Alert, Platform } from 'react-native';
import { create } from 'zustand';

export interface AlertButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

interface AlertState {
  current: { title: string; message?: string; buttons: AlertButton[] } | null;
  close: () => void;
}

export const useAlertStore = create<AlertState>()((set) => ({
  current: null,
  close: () => set({ current: null }),
}));

/** Wie Alert.alert – funktioniert aber auch im Web, wo Alert.alert nichts tut. */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]) {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }
  useAlertStore.setState({ current: { title, message, buttons: buttons ?? [{ text: 'OK' }] } });
}
