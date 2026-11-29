import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button, styles as s } from './table';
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
  const min = high + 1;
  const [input, set] = useState(String(min));
  const total = Number(input);
  const step = (n: number) =>
    set(String(Math.min(balance, Math.max(min, (Number.isSafeInteger(total) ? total : min) + n))));
  return (
    <View style={s.dock}>
      <Text style={s.text}>Your turn · balance ${balance}</Text>
      <View style={s.row}>
        <Button label="−1" onPress={() => step(-1)} disabled={locked || total <= min} />
        <TextInput
          accessibilityLabel="Total bid in dollars"
          keyboardType="number-pad"
          value={input}
          onChangeText={set}
          style={[s.input, { minWidth: 64 }]}
          maxLength={5}
        />
        {[1, 5, 10].map((n) => (
          <Button key={n} label={'+' + n} onPress={() => step(n)} disabled={locked || total >= balance} />
        ))}
      </View>
      <View style={s.row}>
        <Button
          selected
          label={'Bid $' + input}
          disabled={locked || !/^\d+$/.test(input) || total < min || total > balance}
          onPress={() => play(total)}
        />
        <Button label="Pass" disabled={locked} onPress={() => play()} />
      </View>
    </View>
  );
}
