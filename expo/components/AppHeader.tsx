import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ChevronLeft, X } from 'lucide-react-native';
import colors from '@/constants/colors';
import { useTopInset } from '@/hooks/useTopInset';

interface Props {
  options: { title?: string; presentation?: string };
  route: { name: string };
  navigation: { canGoBack: () => boolean; goBack: () => void };
  /** Tabs zeigen nie einen Zurück-Knopf */
  showBack?: boolean;
}

export default function AppHeader({ options, route, navigation, showBack = true }: Props) {
  const isModal = options.presentation === 'modal';
  const top = useTopInset(isModal);
  const Icon = isModal ? X : ChevronLeft;

  return (
    <View style={[styles.container, { paddingTop: top }]}>
      <View style={styles.row}>
        <View style={styles.side}>
          {showBack && navigation.canGoBack() && (
            <TouchableOpacity
              style={styles.back}
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel={isModal ? 'Schließen' : 'Zurück'}
              testID="header-back"
            >
              <Icon size={24} color={colors.text} />
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.title} numberOfLines={1} accessibilityRole="header">{options.title ?? route.name}</Text>
        <View style={styles.side} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: colors.background },
  row: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  side: { width: 44 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', color: colors.text, fontSize: 17, fontWeight: '700' },
});
