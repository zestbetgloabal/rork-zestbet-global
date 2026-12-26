import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useFonts } from "expo-font";
import { Stack, useRouter, useSegments, Href } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { View, Text, StyleSheet, Platform } from 'react-native';
import colors from "@/constants/colors";
import { useAuthStore } from "@/store/authStore";
import ErrorBoundary from "@/components/ErrorBoundary";
import AppHeader from "@/components/AppHeader";
import AlertHost from "@/components/AlertHost";
import { useSettingsStore } from "@/store/settingsStore";
import { listenForPushTaps } from "@/lib/push";

export const unstable_settings = {
  initialRouteName: "(auth)",
};

if (Platform.OS !== 'web') {
  SplashScreen.preventAutoHideAsync();
}

function RootLayoutComponent() {
  const [loaded, error] = useFonts({
    ...FontAwesome.font,
  });

  useEffect(() => {
    if (error && __DEV__) {
      console.error('Font loading error:', error);
    }
  }, [error]);

  useEffect(() => {
    if (loaded || error) {
      if (Platform.OS !== 'web') {
        SplashScreen.hideAsync();
      }
    }
  }, [loaded, error]);

  if (!loaded && !error) {
    return (
      <View style={styles.loading}>
        <Text style={styles.loadingEmoji}>🎯</Text>
        <Text style={styles.loadingText}>ZestBet</Text>
      </View>
    );
  }

  return (
    <ErrorBoundary>
      <RootLayoutNav />
    </ErrorBoundary>
  );
}

function RootLayoutNav() {
  const { isAuthenticated, _hasHydrated, setHasHydrated, init } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();
  const [hydrationTimeout, setHydrationTimeout] = useState(false);

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    if (!isAuthenticated) return;
    useSettingsStore.getState().syncPush();
    return listenForPushTaps((betId) => router.push(`/bet/${betId}` as Href));
  }, [isAuthenticated, router]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (!_hasHydrated) {
        console.warn('Hydration timeout - forcing continue');
        setHydrationTimeout(true);
        setHasHydrated(true);
      }
    }, 3000);
    return () => clearTimeout(timeout);
  }, [_hasHydrated, setHasHydrated]);

  useEffect(() => {
    if (!_hasHydrated && !hydrationTimeout) return;

    const isInAuthGroup = segments?.[0] === '(auth)' as string;

    const currentSegment = segments?.[0] as string | undefined;

    if (isAuthenticated && isInAuthGroup) {
      console.log('Redirecting authenticated user to tabs');
      router.replace('/(tabs)' as Href);
    } else if (!isAuthenticated && !isInAuthGroup && currentSegment !== 'legal' && segments.length > 0) {
      console.log('Redirecting unauthenticated user to login');
      router.replace('/(auth)/login' as Href);
    }
  }, [isAuthenticated, _hasHydrated, hydrationTimeout, segments, router]);

  if (!_hasHydrated && !hydrationTimeout) {
    return (
      <View style={styles.loading}>
        <Text style={styles.loadingEmoji}>🎯</Text>
        <Text style={styles.loadingText}>ZestBet</Text>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          header: (props) => <AppHeader {...props} />,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="bet/[id]" options={{ title: "Wette" }} />
        <Stack.Screen name="crew/[id]" options={{ title: "Crew" }} />
        <Stack.Screen name="propose-bet" options={{ title: "Neue Wette", presentation: "modal" }} />
        <Stack.Screen name="wallet" options={{ title: "Wallet" }} />
        <Stack.Screen name="profile-edit" options={{ title: "Profil bearbeiten" }} />
        <Stack.Screen name="contact" options={{ title: "Kontakt" }} />
        <Stack.Screen name="profile" options={{ headerShown: false }} />
        <Stack.Screen name="legal" options={{ headerShown: false }} />
      </Stack>
      <AlertHost />
    </>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
    gap: 12,
  },
  loadingEmoji: {
    fontSize: 48,
  },
  loadingText: {
    fontSize: 24,
    fontWeight: '900' as const,
    color: colors.primary,
  },
});

export default RootLayoutComponent;
