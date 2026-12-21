import { router } from 'expo-router';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KEY_TROUBLESHOOTING, PROVIDER_GUIDES } from '../../core/providerGuides';
import { Button } from '../../ui/components';
import { Guide } from '../../ui/Guide';
import { FONTS, RADIUS, SPACE, usePalette } from '../../ui/theme';

export default function KeysGuideScreen() {
  const p = usePalette();
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: p.bg }}
      contentContainerStyle={{ padding: SPACE[4], paddingBottom: insets.bottom + SPACE[12] }}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.lead, { color: p.ink }]}>What an AI key is</Text>
      <Text style={[styles.body, { color: p.muted }]}>
        A key is a long password that lets Scripta ask an AI company to sort your notes. You make it for free on the
        company’s website and paste it into the app once. It is stored only on this phone. Scripta works without one,
        and keeps your recordings as plain notes.
      </Text>

      <Text style={[styles.lead, { color: p.ink, marginTop: SPACE[5] }]}>Set up two so it never stops</Text>
      <Text style={[styles.body, { color: p.muted }]}>
        Any company can have a bad hour. Put one key in as the main provider and a second company’s key as the backup. A
        good pair is NVIDIA as main and Groq as backup, because both are free and fast. Tap a title below to fold or
        open its steps.
      </Text>

      {PROVIDER_GUIDES.map((g) => (
        <View key={g.id} style={styles.provider}>
          <Text style={[styles.name, { color: p.ink }]}>{g.name}</Text>
          <Text style={[styles.body, { color: p.muted }]}>{g.summary}</Text>
          <Guide id={`keys-${g.id}`} title="Steps" steps={g.steps} style={styles.guide} />
          <View style={[styles.settingsBox, { backgroundColor: p.panelHi, borderColor: p.line }]}>
            <Text style={[styles.mono, { color: p.ink }]}>Base URL {g.baseUrl}</Text>
            <Text style={[styles.mono, { color: p.ink }]}>Model {g.model}</Text>
          </View>
          <View style={styles.row}>
            <Button
              label={g.siteLabel}
              variant="line"
              size="sm"
              icon="open-outline"
              onPress={() => void Linking.openURL(g.site)}
            />
            <Button label="Go to AI settings" variant="quiet" size="sm" onPress={() => router.push('/settings/ai')} />
          </View>
        </View>
      ))}

      <Text style={[styles.lead, { color: p.ink, marginTop: SPACE[6] }]}>If something goes wrong</Text>
      {KEY_TROUBLESHOOTING.map((t) => (
        <View key={t.problem} style={[styles.trouble, { borderTopColor: p.line }]}>
          <Text style={[styles.problem, { color: p.ink }]}>{t.problem}</Text>
          <Text style={[styles.body, { color: p.muted }]}>{t.meaning}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  lead: { fontFamily: FONTS.serif, fontSize: 22, lineHeight: 28, marginBottom: SPACE[2] },
  body: { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 21 },
  provider: { marginTop: SPACE[6], gap: SPACE[2] },
  name: { fontFamily: FONTS.serif, fontSize: 20, lineHeight: 26 },
  guide: { marginTop: SPACE[1] },
  settingsBox: { padding: SPACE[3], borderRadius: RADIUS.sm, borderWidth: 1, gap: 2 },
  mono: { fontFamily: FONTS.mono, fontSize: 12, lineHeight: 18 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE[2], marginTop: SPACE[1] },
  trouble: { paddingVertical: SPACE[3], borderTopWidth: StyleSheet.hairlineWidth, gap: 4 },
  problem: { fontFamily: FONTS.medium, fontSize: 14, lineHeight: 20 },
});
