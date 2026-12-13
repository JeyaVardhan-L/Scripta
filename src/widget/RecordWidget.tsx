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
        backgroundColor: TOKENS.dark.bg,
        borderRadius: 24,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
      }}
    >
      <FlexWidget
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: TOKENS.dark.tally,
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: 12,
        }}
      >
        <TextWidget text="●" style={{ fontSize: 20, color: TOKENS.dark.onTally }} />
      </FlexWidget>
      <TextWidget text="Record thought" style={{ fontSize: 16, color: TOKENS.dark.ink, fontWeight: '600' }} />
    </FlexWidget>
  );
}
