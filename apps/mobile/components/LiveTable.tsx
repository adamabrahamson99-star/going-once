import { useState } from 'react';
import { Text, View } from 'react-native';
import type { PublicSnapshot } from '@going-once/shared';
import { BlockCard, Masthead, styles as s, theme } from './table';

/** Marquee bidding screen: the lot gets top billing on a tilted card, with status lines beneath it. */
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
  const reveal = room.phase === 'CATEGORY_REVEAL';
  const name = (id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? '';
  const lot = room.history.length + (sold ? 0 : 1);
  const lots = room.players.length * room.settings.slots;
  const mine = room.players.find((p) => p.id === me);
  const timer =
    auction?.deadline == null ? '' : ' · ' + Math.max(0, Math.ceil((auction.deadline - time) / 1000)) + 's';
  const headline = reveal ? (room.categoryName ?? '') : (auction?.itemName ?? last?.itemName ?? '');
  const tight = height > 0 && height < 400;
  const size = (headline.length <= 12 ? 58 : headline.length <= 22 ? 44 : 34) * (tight ? 0.72 : 1);
  const kicker = reveal
    ? 'Round ' + room.roundIndex + ' · New category'
    : sold
      ? last?.price
        ? 'Sold'
        : 'Free allocation'
      : 'On the block';
  return (
    <View
      onLayout={(e) => measure(e.nativeEvent.layout.height)}
      style={{ flex: 1, minHeight: 0, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 4, gap: tight ? 6 : 10 }}
    >
      <Masthead
        label={'Round ' + room.roundIndex + ' of ' + room.settings.rounds}
        leave={leave}
        locked={locked}
      />
      <Text numberOfLines={1} style={s.mono}>
        {room.categoryName} · Lot {Math.min(lot, lots)} of {lots}
      </Text>
      <BlockCard grow>
        <Text style={[s.mono, { letterSpacing: 1.5 }]}>{kicker}</Text>
        <Text
          accessibilityRole="header"
          adjustsFontSizeToFit
          numberOfLines={3}
          style={{
            color: theme.ink,
            fontSize: size,
            lineHeight: size * 0.98,
            fontWeight: '900',
            letterSpacing: -size * 0.045,
            textAlign: 'center',
          }}
        >
          {headline}
        </Text>
        {sold && last && (
          <Text style={[s.money, { fontSize: 20 }]}>
            {name(last.winnerId)} · ${last.price}
          </Text>
        )}
      </BlockCard>
      {auction && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={s.text}>{auction.leaderId ? 'Leading · ' + name(auction.leaderId) : 'No bids yet'}</Text>
          <Text style={[s.money, { fontSize: 20 }]}>
            {auction.leaderId ? '$' + auction.highBid : 'Opens at $1'}
          </Text>
        </View>
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <Text numberOfLines={1} style={[s.text, { fontWeight: '800', flexShrink: 1, fontSize: 16 }]}>
          {auction
            ? (auction.activePlayerId === me ? 'Your turn' : name(auction.activePlayerId) + '’s turn') + timer
            : reveal
              ? 'Budgets reset'
              : 'Next lot coming up'}
        </Text>
        <Text style={[s.text, { fontSize: 15 }]}>
          Wallet ${mine?.balance ?? 0} · {mine?.collection.length ?? 0}/{room.settings.slots} filled
        </Text>
      </View>
      {height >= 470 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {room.players.map((p) => {
            const active = auction?.activePlayerId === p.id;
            return (
              <Text
                key={p.id}
                numberOfLines={1}
                accessibilityLabel={
                  p.name +
                  (active ? ', bidding now' : '') +
                  ', ' +
                  p.balance +
                  ' dollars, ' +
                  p.collection.length +
                  ' items' +
                  (p.status === 'connected' ? '' : ', ' + p.status)
                }
                style={[
                  s.mono,
                  {
                    fontSize: 10,
                    paddingHorizontal: 6,
                    paddingVertical: 3,
                    borderWidth: 1,
                    borderColor: theme.ink,
                    borderRadius: 4,
                    overflow: 'hidden',
                    opacity: p.status === 'connected' ? 1 : 0.55,
                  },
                  active && { backgroundColor: theme.ink, color: theme.paper },
                ]}
              >
                {p.name} ${p.balance} {p.collection.length}/{room.settings.slots}
              </Text>
            );
          })}
        </View>
      )}
      {!!message && (
        <Text accessibilityRole="alert" style={s.error}>
          {message}
        </Text>
      )}
    </View>
  );
}
