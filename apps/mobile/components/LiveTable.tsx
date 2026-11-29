import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Text, View, type ImageSourcePropType } from 'react-native';
import type { PublicSnapshot } from '@going-once/shared';
import { BlockCard, Masthead, fonts, styles as s, theme } from './table';
import { useFeedback } from './TableFeedback';
import { nativeDriver, useOscillator } from './motion';

type Player = PublicSnapshot['players'][number];

/** A small bidder paddle: the active bidder's paddle is inked and bobs; the leader's says LEADING. */
function BidPaddle({
  player,
  active,
  leading,
  you,
  still,
  source,
}: {
  player: Player;
  active: boolean;
  leading: boolean;
  you: boolean;
  still: boolean | null;
  source: ImageSourcePropType;
}) {
  const bob = useOscillator(active ? still : true, 900);
  const away = player.status !== 'connected';
  return (
    <View
      accessible
      accessibilityLabel={
        player.name +
        (you ? ' (you)' : '') +
        (active ? ', bidding now' : '') +
        (leading ? ', leading' : '') +
        ', ' +
        player.balance +
        ' dollars left' +
        (away ? ', ' + player.status : '')
      }
      style={{ flex: 1, maxWidth: 68, alignItems: 'center', opacity: away ? 0.5 : 1 }}
    >
      <Animated.View
        style={{
          alignItems: 'center',
          transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [active ? -8 : 0, active ? 0 : 0] }) }],
        }}
      >
        <View
          style={{
            width: 34,
            height: 31,
            borderRadius: 17,
            borderWidth: active ? 3 : 2,
            borderColor: theme.ink,
            backgroundColor: active ? theme.ink : leading ? theme.accent : theme.paper,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <Image source={source} style={{ width: 22, height: 22 }} />
        </View>
        <View style={{ width: 6, height: 9, marginTop: -1, backgroundColor: theme.ink }} />
      </Animated.View>
      <Text
        numberOfLines={1}
        style={[
          {
            color: theme.ink,
            fontSize: 11,
            fontWeight: active ? '900' : '700',
            marginTop: 2,
            paddingHorizontal: 4,
            borderRadius: 3,
            overflow: 'hidden',
          },
          active && { backgroundColor: theme.ink, color: theme.paper },
        ]}
      >
        {you ? 'You' : player.name}
      </Text>
      <Text numberOfLines={1} style={[s.mono, { fontSize: 8, letterSpacing: 0.4, marginTop: 1 }, !leading && { opacity: 0.75 }]}>
        {leading ? 'Leading' : '$' + (player.balance ?? 0)}
      </Text>
    </View>
  );
}

/** Marquee bidding screen: the lot gets top billing on a tilted card, with the table's paddles beneath it. */
export function LiveTable({
  room,
  me,
  time,
  leave,
  locked,
  message,
  avatar,
}: {
  room: PublicSnapshot;
  me: string;
  time: number;
  leave: () => void;
  locked: boolean;
  message: string;
  avatar: (id: string) => { name: string; source: ImageSourcePropType };
}) {
  const [height, measure] = useState(0);
  const { still } = useFeedback();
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
  const size = (headline.length <= 12 ? 58 : headline.length <= 22 ? 44 : 34) * (tight ? 0.7 : 1);
  const kicker = reveal
    ? 'Round ' + room.roundIndex + ' · New category'
    : sold
      ? last?.price
        ? 'Sold'
        : 'Free allocation'
      : 'On the block';

  // Each new lot (or category card) slides onto the block; the high bid bounces when it rises.
  const enter = useRef(new Animated.Value(1)).current;
  const bounce = useRef(new Animated.Value(1)).current;
  const card = auction?.id ?? (reveal ? 'reveal-' + room.roundId : 'sold-' + (last?.auctionId ?? ''));
  useEffect(() => {
    if (still !== false) {
      enter.setValue(1);
      return;
    }
    enter.setValue(0);
    const anim = Animated.spring(enter, { toValue: 1, speed: 10, bounciness: 7, useNativeDriver: nativeDriver });
    anim.start();
    return () => anim.stop();
  }, [card, still, enter]);
  const high = auction?.highBid ?? 0;
  useEffect(() => {
    if (still !== false || !high) return;
    bounce.setValue(0);
    const anim = Animated.spring(bounce, { toValue: 1, speed: 18, bounciness: 14, useNativeDriver: nativeDriver });
    anim.start();
    return () => anim.stop();
  }, [high, still, bounce]);

  const seated = [...room.players].sort((a, b) => a.seat - b.seat);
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
      <BlockCard
        grow
        shift={enter.interpolate({ inputRange: [0, 1], outputRange: [420, 0] })}
        rotate={enter.interpolate({ inputRange: [0, 1], outputRange: ['9deg', '-1.2deg'] })}
      >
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
        {auction && (
          <View style={{ alignItems: 'center' }}>
            <Text style={[s.mono, { fontSize: 10 }]}>{auction.leaderId ? 'High bid' : 'No bids yet'}</Text>
            <Animated.Text
              accessibilityLiveRegion="polite"
              style={[
                s.money,
                { fontSize: tight ? 24 : 30, fontFamily: fonts.mono },
                { transform: [{ scale: bounce.interpolate({ inputRange: [0, 1], outputRange: [1.4, 1] }) }] },
              ]}
            >
              {auction.leaderId ? '$' + auction.highBid : 'Opens at $1'}
            </Animated.Text>
          </View>
        )}
        {sold && last && (
          <Text style={[s.money, { fontSize: 20 }]}>
            {name(last.winnerId)} · ${last.price}
          </Text>
        )}
      </BlockCard>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 2, paddingTop: 6 }}>
        {seated.map((p) => (
          <BidPaddle
            key={p.id}
            player={p}
            you={p.id === me}
            active={auction?.activePlayerId === p.id}
            leading={!!auction?.leaderId && auction.leaderId === p.id}
            still={still}
            source={avatar(p.avatarId).source}
          />
        ))}
      </View>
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
      {!!message && (
        <Text accessibilityRole="alert" style={s.error}>
          {message}
        </Text>
      )}
    </View>
  );
}
