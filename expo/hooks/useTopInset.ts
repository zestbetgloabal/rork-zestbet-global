import { Platform, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Oberer Sicherheitsabstand. Die eingebettete Web-Vorschau im Handy-Rahmen
 * meldet 0, obwohl dort Statusleiste/Notch über dem Inhalt liegen.
 */
export function useTopInset(isModal = false): number {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // iOS-Modals beginnen bereits unterhalb der Statusleiste
  if (Platform.OS === 'ios' && isModal) return 12;

  const embeddedPhone =
    Platform.OS === 'web' && typeof window !== 'undefined' && window.self !== window.top && width < 500;
  return embeddedPhone && insets.top === 0 ? 47 : insets.top;
}
