import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_900Black,
  useFonts as useInterFonts,
} from '@expo-google-fonts/inter';
import {
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
  useFonts as useMonoFonts,
} from '@expo-google-fonts/jetbrains-mono';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { bootstrap } from '../services/bootstrap';
import { FONTS, SPACE, useIsDark, usePalette } from '../ui/theme';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const p = usePalette();
  const dark = useIsDark();
  const [error, setError] = useState<string | null>(null);

  const [interLoaded, interError] = useInterFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_900Black,
  });
  const [monoLoaded, monoError] = useMonoFonts({
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });

  const ready = (interLoaded || !!interError) && (monoLoaded || !!monoError);

  useEffect(() => {
    bootstrap().catch((e) => setError(String(e?.message ?? e)));
  }, []);

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [ready]);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: p.bg }]}>
      <SafeAreaProvider>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {error ? (
          <View style={[styles.errBanner, { backgroundColor: p.danger }]}>
            <Text style={[styles.errText, { color: p.onTally }]}>Start-up problem: {error}</Text>
          </View>
        ) : null}
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: p.bg },
            headerTintColor: p.ink,
            headerTitleStyle: { fontFamily: FONTS.monoBold, fontSize: 13 },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: p.bg },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="item/[id]" options={{ title: 'ITEM' }} />
          <Stack.Screen name="queue" options={{ title: 'QUEUE' }} />
          <Stack.Screen name="trash" options={{ title: 'TRASH' }} />
          <Stack.Screen name="sync" options={{ title: 'SYNC' }} />
          <Stack.Screen name="record" options={{ headerShown: false }} />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  errBanner: {
    padding: SPACE[4],
  },
  errText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
});
