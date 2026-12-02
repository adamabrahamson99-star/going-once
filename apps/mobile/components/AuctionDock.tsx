import { useState } from 'react';
import { Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Button, styles as s, theme } from './table';
import { useFeedback } from './feedback';

/** Simultaneous bid dock. Bids are totals; Drop Out permanently removes this player from the lot. */
export function AuctionDock({
  high,
  balance,
  hasBid,
  holdingHighBid,
  lotPassesRemaining,
  dropDisabled,
  locked,
  play,
}: {
  high: number;
  balance: number;
  hasBid: boolean;
  holdingHighBid: boolean;
  lotPassesRemaining: number;
  dropDisabled: boolean;
  locked: boolean;
  play: (amount?: number) => void;
}) {
  const { play: sound } = useFeedback();
  const min = hasBid ? high + 1 : balance === 0 ? 0 : 1;
  const [input, set] = useState(String(min));
  const total = Number(input);
  const valid = !holdingHighBid && /^\d+$/.test(input) && total >= min && total <= balance;
  const step = (n: number) => {
    sound(n > 0 ? 'up' : 'down');
    set(String(Math.min(balance, Math.max(min, (Number.isSafeInteger(total) ? total : min) + n))));
  };
  const lower = locked || holdingHighBid || !(total > min);
  const raise = locked || holdingHighBid || !(total < balance);
  const narrow = useWindowDimensions().width < 360;
  const drop = (
    <Button
      flex={1}
      label={dropDisabled ? 'Must Bid' : 'Drop Out'}
      accessibilityLabel={
        dropDisabled
          ? 'Drop out unavailable. The lobby used all shared passes, so you must bid.'
          : hasBid
          ? 'Drop out of this lot permanently. Accepted bids remain binding.'
          : 'Drop out permanently. If everyone drops out, the lobby passes this lot.'
      }
      disabled={locked || dropDisabled}
      sound={false}
      onPress={() => {
        sound('down');
        play();
      }}
    />
  );

  if (!hasBid && balance === 0) {
    return (
      <View style={s.dock}>
        <Text style={[s.text, { fontSize: 15 }]}>You have $0. Claim it free or drop out of this lot.</Text>
        <Text style={[s.mono, { textAlign: 'center' }]}>{lotPassesRemaining} shared lot passes left</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {drop}
          <Button
            flex={2}
            selected
            label="Claim for $0"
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
      <Text style={[s.mono, { textAlign: 'center' }]}>
        {holdingHighBid
          ? 'Your bid is highest · it remains binding if you drop out'
          : !hasBid
            ? lotPassesRemaining + ' shared lot passes left'
            : narrow
              ? 'Timer resets after every bid'
              : 'The inactivity timer resets after every accepted bid'}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Button sound={false} label="−5" accessibilityLabel="Lower bid by five dollars" onPress={() => step(-5)} disabled={lower} />
        <Button sound={false} label="−1" accessibilityLabel="Lower bid by one dollar" onPress={() => step(-1)} disabled={lower} />
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: theme.ink, fontSize: 28, fontWeight: '900' }}>$</Text>
          <TextInput
            accessibilityLabel="Total bid in dollars"
            keyboardType="number-pad"
            value={input}
            onChangeText={(value) => set(value.replace(/\D/g, ''))}
            editable={!locked && !holdingHighBid}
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
        {drop}
        <Button
          flex={2}
          selected
          label={holdingHighBid ? 'Highest bid is yours' : 'Bid $' + (input || '—')}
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
