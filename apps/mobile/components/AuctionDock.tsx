import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button, styles as s, theme } from './table';
import { useFeedback } from './TableFeedback';

/** Bid dock: [-5][-1] $amount [+1][+5], then Pass and Bid. Amounts are totals, clamped to [high + 1, balance]. */
export function AuctionDock({
  high,
  balance,
  locked,
  play,
}: {
  high: number;
  balance: number;
  locked: boolean;
  play: (amount?: number) => void;
}) {
  const { play: sound } = useFeedback();
  const min = high + 1;
  const [input, set] = useState(String(min));
  const total = Number(input);
  const valid = /^\d+$/.test(input) && total >= min && total <= balance;
  const step = (n: number) => {
    sound(n > 0 ? 'up' : 'down');
    set(String(Math.min(balance, Math.max(min, (Number.isSafeInteger(total) ? total : min) + n))));
  };
  const lower = locked || !(total > min),
    raise = locked || !(total < balance);
  return (
    <View style={s.dock}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Button label="−5" accessibilityLabel="Lower bid by five dollars" onPress={() => step(-5)} disabled={lower} />
        <Button label="−1" accessibilityLabel="Lower bid by one dollar" onPress={() => step(-1)} disabled={lower} />
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: theme.ink, fontSize: 28, fontWeight: '900' }}>$</Text>
          <TextInput
            accessibilityLabel="Total bid in dollars"
            keyboardType="number-pad"
            value={input}
            onChangeText={(v) => set(v.replace(/\D/g, ''))}
            editable={!locked}
            maxLength={5}
            selectTextOnFocus
            style={{
              color: theme.ink,
              fontSize: 28,
              fontWeight: '900',
              fontVariant: ['tabular-nums'],
              minWidth: 44,
              maxWidth: 96,
              minHeight: 48,
              paddingHorizontal: 2,
              textAlign: 'center',
              borderBottomWidth: 1.5,
              borderColor: valid || !input ? 'transparent' : theme.error,
            }}
          />
        </View>
        <Button label="+1" accessibilityLabel="Raise bid by one dollar" onPress={() => step(1)} disabled={raise} />
        <Button label="+5" accessibilityLabel="Raise bid by five dollars" onPress={() => step(5)} disabled={raise} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button flex={1} label="Pass" disabled={locked} onPress={() => play()} />
        <Button
          flex={2}
          selected
          label={'Bid $' + (input || '—')}
          disabled={locked || !valid}
          onPress={() => {
            sound('bid');
            play(total);
          }}
        />
      </View>
    </View>
  );
}
