import { useState } from 'react';
import { Text, View } from 'react-native';
import type { PublicSnapshot } from '@going-once/shared';
import { Button, styles as s } from './table';

export function LiveTable({
  room,
  me,
  time,
  leave,
  locked,
  message,
}: {
  room: PublicSnapshot;
  me: string;
  time: number;
  leave: () => void;
  locked: boolean;
  message: string;
}) {
  const [height, measure] = useState(0);
  const auction = room.auction,
    last = room.history.at(-1);
  const sold = room.phase === 'AUCTION_RESOLVED';
  const name = (id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? '';
  const lot = room.history.length + (sold ? 0 : 1);
  const mine = room.players.find((p) => p.id === me);
  const timer =
    auction?.deadline == null ? 'Untimed' : Math.max(0, Math.ceil((auction.deadline - time) / 1000)) + 's';
  return (
    <View
      onLayout={(e) => measure(e.nativeEvent.layout.height)}
      style={{
        flex: 1,
        minHeight: 0,
        paddingHorizontal: 14,
        paddingVertical: 4,
        justifyContent: 'space-between',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ flex: 1 }}>
          <Text style={s.muted}>
            Round {room.roundIndex}/{room.settings.rounds} · Lot {lot}/
            {room.players.length * room.settings.slots}
          </Text>
          <Text style={s.text}>Category · {room.categoryName}</Text>
        </View>
        <Button label="Leave" onPress={leave} disabled={locked} />
      </View>
      <View>
        <Text accessibilityRole="header" style={[s.title, { fontSize: height < 250 ? 22 : 30 }]}>
          {auction?.itemName ?? (sold ? last?.itemName : 'Category reveal')}
        </Text>
        {auction && (
          <>
            <Text style={s.money}>
              {auction.leaderId ? '$' + auction.highBid + ' · ' + name(auction.leaderId) : 'Opening bid · $1'}
            </Text>
            <Text style={s.text}>
              {auction.activePlayerId === me ? 'Your turn' : name(auction.activePlayerId) + '’s turn'} ·{' '}
              {timer}
            </Text>
          </>
        )}
        {sold && last && (
          <Text style={s.money}>
            {last.price ? 'Sold' : 'Free allocation'} · {name(last.winnerId)} · ${last.price}
          </Text>
        )}
      </View>
      {height >= 310 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {room.players.map((p) => (
            <Text
              key={p.id}
              numberOfLines={1}
              accessibilityLabel={p.name + ', ' + p.balance + ' dollars, ' + p.collection.length + ' items'}
              style={[s.muted, { width: '50%', paddingVertical: 2 }]}
            >
              {p.name} · ${p.balance} · {p.collection.length}/{room.settings.slots}
            </Text>
          ))}
        </View>
      )}
      <Text style={message ? s.error : s.muted}>
        {message ||
          'Your budget $' +
            (mine?.balance ?? 0) +
            ' · Collection ' +
            (mine?.collection.length ?? 0) +
            '/' +
            room.settings.slots}
      </Text>
    </View>
  );
}
