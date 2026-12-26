import { Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { showAlert } from '@/utils/alert';

/** System-Teilen (dort ist WhatsApp wählbar); im Browser wird der Text kopiert */
export async function shareText(message: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(message);
      showAlert('Kopiert ✓', 'Füge den Text in WhatsApp ein.');
    } else {
      await Share.share({ message });
    }
  } catch (e) {
    console.warn('share failed:', e);
    showAlert('Teilen nicht möglich', 'Bitte versuche es erneut.');
  }
}
