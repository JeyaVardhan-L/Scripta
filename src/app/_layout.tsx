import {
  HankenGrotesk_400Regular,
  HankenGrotesk_500Medium,
  HankenGrotesk_600SemiBold,
  HankenGrotesk_700Bold,
  HankenGrotesk_800ExtraBold,
  useFonts as useBodyFonts,
} from '@expo-google-fonts/hanken-grotesk';
import {
  SourceSerif4_400Regular,
  SourceSerif4_400Regular_Italic,
  SourceSerif4_500Medium,
  SourceSerif4_600SemiBold,
} from '@expo-google-fonts/source-serif-4';
import {
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
  useFonts as useMonoFonts,
} from '@expo-google-fonts/jetbrains-mono';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { UndoBar } from '../ui/UndoBar';
import { Image, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { bootstrap } from '../services/bootstrap';
import { FONTS, SPACE, useIsDark, usePalette } from '../ui/theme';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const p = usePalette();
  const dark = useIsDark();
  const [error, setError] = useState<string | null>(null);

  const [bodyLoaded, bodyError] = useBodyFonts({
    HankenGrotesk_400Regular,
    HankenGrotesk_500Medium,
    HankenGrotesk_600SemiBold,
    HankenGrotesk_700Bold,
    HankenGrotesk_800ExtraBold,
    SourceSerif4_400Regular,
    SourceSerif4_400Regular_Italic,
    SourceSerif4_500Medium,
    SourceSerif4_600SemiBold,
  });
  const [monoLoaded, monoError] = useMonoFonts({
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });

  const ready = (bodyLoaded || !!bodyError) && (monoLoaded || !!monoError);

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
            <Text style={[styles.errText, { color: p.bg }]}>Start-up problem: {error}</Text>
          </View>
        ) : null}
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: p.bg },
            headerTintColor: p.ink,
            headerTitleStyle: { fontFamily: FONTS.serif, fontSize: 22 },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: p.bg },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
          <Stack.Screen name="item/[id]" options={{ title: 'Item' }} />
          <Stack.Screen name="queue" options={{ title: 'Queue' }} />
          <Stack.Screen name="trash" options={{ title: 'Trash' }} />
          <Stack.Screen name="sync" options={{ title: 'Sync' }} />
          <Stack.Screen name="settings/ai" options={{ title: 'AI provider' }} />
          <Stack.Screen name="settings/keys" options={{ title: 'How to get a key' }} />
          <Stack.Screen name="settings/speech" options={{ title: 'Speech' }} />
          <Stack.Screen name="settings/digest" options={{ title: 'Evening digest' }} />
          <Stack.Screen name="settings/resort" options={{ title: 'AI re-sort' }} />
          <Stack.Screen name="settings/data" options={{ title: 'Storage and backup' }} />
          <Stack.Screen name="settings/updates" options={{ title: 'Updates' }} />
          <Stack.Screen name="record" options={{ headerShown: false }} />
        </Stack>
        {/* Cloth: a faint woven tile over every screen; it never takes touches. */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image source={dark ? TEXTURE_DARK : TEXTURE_LIGHT} resizeMode="repeat" style={styles.texture} />
        </View>
        <UndoBar />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const TEXTURE_LIGHT = require('../../assets/texture-light.png') // resolves the @2x file;
const TEXTURE_DARK = require('../../assets/texture-dark.png');

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  texture: {
    width: '100%',
    height: '100%',
  },
  errBanner: {
    padding: SPACE[4],
  },
  errText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
});
