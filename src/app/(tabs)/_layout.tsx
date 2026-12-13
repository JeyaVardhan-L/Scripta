import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SPECTRUM } from '../../core/design';
import { FONTS, MOTION, usePalette } from '../../ui/theme';

const TAB_ICONS: Record<string, { active: keyof typeof Ionicons.glyphMap; idle: keyof typeof Ionicons.glyphMap; label: string }> = {
  index: { active: 'radio-button-on', idle: 'radio-button-off', label: 'CAPTURE' },
  items: { active: 'list', idle: 'list-outline', label: 'ITEMS' },
  graph: { active: 'git-network', idle: 'git-network-outline', label: 'GRAPH' },
  settings: { active: 'settings', idle: 'settings-outline', label: 'SETTINGS' },
};

function SignalTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const p = usePalette();
  const reducedMotion = useReducedMotion();
  const [barWidth, setBarWidth] = useState(0);
  const tabCount = state.routes.length;
  const tabWidth = tabCount > 0 && barWidth > 0 ? barWidth / tabCount : 0;
  const indicatorX = useSharedValue(0);

  useEffect(() => {
    if (tabWidth <= 0) return;
    const target = state.index * tabWidth;
    if (reducedMotion) {
      indicatorX.value = target;
    } else {
      indicatorX.value = withSpring(target, MOTION.spring);
    }
  }, [indicatorX, reducedMotion, state.index, tabWidth]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
    width: tabWidth,
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && w !== barWidth) setBarWidth(w);
  };

  return (
    <View
      onLayout={onLayout}
      style={[
        styles.bar,
        {
          backgroundColor: p.bg,
          borderTopColor: p.line,
          paddingBottom: Math.max(insets.bottom, 6),
        },
      ]}
    >
      {tabWidth > 0 ? (
        <Animated.View style={[styles.indicatorWrap, indicatorStyle]}>
          <View style={styles.spectrumBar}>
            {SPECTRUM.map((c) => (
              <View key={c} style={{ flex: 1, height: 2, backgroundColor: c }} />
            ))}
          </View>
        </Animated.View>
      ) : null}

      {state.routes.map((route, idx) => {
        const focused = state.index === idx;
        const meta = TAB_ICONS[route.name] ?? {
          active: 'ellipse',
          idle: 'ellipse-outline',
          label: (descriptors[route.key]?.options.title ?? route.name).toUpperCase(),
        };
        const tint = focused ? p.ink : p.faint;

        const onPress = () => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            void Haptics.selectionAsync();
            navigateToTab(route.key);
          }
        };

        const onLongPress = () => {
          emitter.emit({ type: 'tabLongPress', target: route.key });
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            onLongPress={onLongPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={meta.label}
            style={styles.tabBtn}
          >
            <Ionicons name={focused ? meta.active : meta.idle} size={20} color={route.name === 'index' && focused ? p.tally : tint} />
            <Text style={[styles.tabLabel, { color: tint }]} numberOfLines={1}>
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabLayout() {
  const p = usePalette();
  return (
    <Tabs
      tabBar={(props) => <SignalTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: p.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Capture' }} />
      <Tabs.Screen name="items" options={{ title: 'Items' }} />
      <Tabs.Screen name="graph" options={{ title: 'Graph' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    position: 'relative',
  },
  indicatorWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    paddingHorizontal: 16,
  },
  spectrumBar: {
    flexDirection: 'row',
    height: 2,
    borderRadius: 1,
    overflow: 'hidden',
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 2,
  },
  tabLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 1.0,
  },
});
