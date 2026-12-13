import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { TOKENS } from '../core/design';

export function RecordWidget() {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'ideabucket://record' }}
      accessibilityLabel="Record a thought"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: TOKENS.light.bg,
        borderColor: TOKENS.light.lineStrong,
        borderWidth: 1,
        borderRadius: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
      }}
    >
      <FlexWidget
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: TOKENS.light.ink,
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: 12,
        }}
      />
      <TextWidget text="Record thought" style={{ fontSize: 16, color: TOKENS.light.ink, fontWeight: '500' }} />
    </FlexWidget>
  );
}
