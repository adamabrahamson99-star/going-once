import { useState } from 'react';
import { Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Button, styles as s, theme } from './table';
import { useFeedback } from './feedback';

/**
 * Bid dock: [-5][-1] $amount [+1][+5], then Pass and Bid. Amounts are totals, clamped to [high + 1, balance].
 * Declining a lot nobody has bid on costs one of the round's passes; with none left you must open the
 * bidding. Once someone is winning (contested), Drop out is free. A player with $0 on a lot nobody has
 * bid on can take it free or spend a pass.
 */
export function AuctionDock({
  high,
  balance,
  passes,
  contested,
  locked,
  play,
}: {
  high: number;
  balance: number;
  passes: number;
  contested: boolean;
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
  const narrow = useWindowDimensions().width < 360;
  const passLabel = contested
    ? 'Drop out'
    : passes > 0
      ? 'Pass · ' + passes + (narrow ? '' : ' left')
      : narrow
        ? 'Pass · 0'
        : 'No passes left';
  const pass = (
    <Button
      flex={1}
      label={passLabel}
      accessibilityLabel={
        contested
          ? 'Drop out, free, someone else is winning'
          : passes > 0
            ? 'Pass, ' + passes + ' left this round'
            : 'No passes left this round'
      }
      disabled={locked || (!contested && passes <= 0)}
      sound={false}
      onPress={() => {
        sound('down');
        play();
      }}
    />
  );
  if (balance === 0 && high === 0) {
    return (
      <View style={s.dock}>
        <Text style={[s.text, { fontSize: 15 }]}>You have $0. Take it free, or spend a pass to skip it.</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {pass}
          <Button
            flex={2}
            selected
            label="Take it free"
            disabled={locked}
            sound={false}
            onPress={() => {
              sound('bid');
              play(0);
            }}
          />
        </View>
      </View>
    );
  }
  return (
    <View style={s.dock}>
      {!contested && passes <= 0 && (
        <Text style={[s.mono, { textAlign: 'center' }]}>
          {narrow ? 'No passes · open the bidding' : 'Out of passes · you must open the bidding'}
        </Text>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Button sound={false} label="−5" accessibilityLabel="Lower bid by five dollars" onPress={() => step(-5)} disabled={lower} />
        <Button sound={false} label="−1" accessibilityLabel="Lower bid by one dollar" onPress={() => step(-1)} disabled={lower} />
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
        <Button sound={false} label="+1" accessibilityLabel="Raise bid by one dollar" onPress={() => step(1)} disabled={raise} />
        <Button sound={false} label="+5" accessibilityLabel="Raise bid by five dollars" onPress={() => step(5)} disabled={raise} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {pass}
        <Button
          flex={2}
          selected
          label={'Bid $' + (input || '—')}
          disabled={locked || !valid}
          sound={false}
          onPress={() => {
            sound('bid');
            play(total);
          }}
        />
      </View>
    </View>
  );
}
