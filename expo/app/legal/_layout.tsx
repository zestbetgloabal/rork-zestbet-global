import { Stack } from 'expo-router';
import colors from '@/constants/colors';
import AppHeader from '@/components/AppHeader';

export default function LegalLayout() {
  return (
    <Stack
      screenOptions={{
        header: (props) => <AppHeader {...props} />,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Rechtliches' }} />
      <Stack.Screen name="impressum" options={{ title: 'Impressum' }} />
      <Stack.Screen name="datenschutz" options={{ title: 'Datenschutz' }} />
      <Stack.Screen name="agb" options={{ title: 'AGB' }} />
    </Stack>
  );
}
