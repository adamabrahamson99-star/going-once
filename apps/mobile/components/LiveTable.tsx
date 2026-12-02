import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View, useWindowDimensions } from 'react-native';
import type { PublicSnapshot } from '@going-once/shared';
import { BlockCard, Masthead, fonts, styles as s, theme } from './table';
import { useFeedback } from './feedback';
import { nativeDriver, useOscillator } from './motion';
import { AvatarIcon } from './AvatarIcon';
import type { AvatarOption } from './avatars';

type Player = PublicSnapshot['players'][number];

/** A small bidder paddle showing only public auction facts: high bid, dropped out and wallet. */
function BidPaddle({
  player,
  highest,
  dropped,
  you,
  still,
  avatar,
}: {
  player: Player;
  highest: boolean;
  dropped: boolean;
  you: boolean;
  still: boolean | null;
  avatar: AvatarOption;
}) {
  const bob = useOscillator(highest ? still : true, 900);
  const away = player.status !== 'connected';
  return (
    <View
      accessible
      accessibilityLabel={
        player.name +
        (you ? ' (you)' : '') +
        (highest ? ', holds the highest bid' : '') +
        (dropped ? ', dropped out of this lot' : '') +
        ', ' +
        player.balance +
        ' dollars left' +
        (away ? ', ' + player.status : '')
      }
      style={{ flex: 1, maxWidth: 68, alignItems: 'center', opacity: away || dropped ? 0.5 : 1 }}
    >
      <Animated.View
        style={{
          alignItems: 'center',
          transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [highest ? -8 : 0, 0] }) }],
        }}
      >
        <View
          style={{
            width: 34,
            height: 31,
            borderRadius: 17,
            borderWidth: highest ? 3 : 2,
            borderColor: theme.ink,
            backgroundColor: highest ? theme.accent : theme.paper,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <AvatarIcon avatar={avatar} size={24} />
        </View>
        <View style={{ width: 6, height: 9, marginTop: -1, backgroundColor: theme.ink }} />
      </Animated.View>
      <Text
        numberOfLines={1}
        style={[
          {
            color: theme.ink,
            fontSize: 11,
            fontWeight: highest ? '900' : '700',
            marginTop: 2,
            paddingHorizontal: 4,
            borderRadius: 3,
            overflow: 'hidden',
          },
          highest && { backgroundColor: theme.ink, color: theme.paper },
        ]}
      >
        {you ? 'You' : player.name}
      </Text>
      <Text
        numberOfLines={1}
        style={[s.mono, { fontSize: 8, letterSpacing: 0.4, marginTop: 1 }, !highest && !dropped && { opacity: 0.75 }]}
      >
        {highest ? 'High bid' : dropped ? 'Out' : '$' + (player.balance ?? 0)}
      </Text>
    </View>
  );
}

/** The back of the lot card: pick a player and see what they have collected this round. */
function CollectionsFace({ room, me }: { room: PublicSnapshot; me: string }) {
  const { play } = useFeedback();
  const seated = [...room.players].sort((a, b) => a.seat - b.seat);
  const [picked, pick] = useState(me);
  const index = Math.max(0, seated.findIndex((p) => p.id === picked));
  const shown = seated[index];
  const slots = room.settings.slots;
  const go = (step: number) => {
    play('tap');
    pick(seated[(index + step + seated.length) % seated.length]!.id);
  };
  const arrow = (step: number, label: string, glyph: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => go(step)}
      style={({ pressed }) => ({
        width: 44,
        minHeight: 40,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: theme.ink,
        backgroundColor: pressed ? theme.stripe : theme.paper,
      })}
    >
      <Text style={{ color: theme.ink, fontSize: 18, fontWeight: '900' }}>{glyph}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, alignSelf: 'stretch', padding: 10, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {arrow(-1, 'Previous player', '‹')}
        <View style={{ flex: 1, alignItems: 'center' }} accessibilityLiveRegion="polite">
          <Text numberOfLines={1} style={{ color: theme.ink, fontSize: 16, fontWeight: '900' }}>
            {shown?.id === me ? 'Your collection' : (shown?.name ?? '') + '’s collection'}
          </Text>
          <Text style={[s.mono, { fontSize: 10 }]}>
            {shown?.collection.length ?? 0}/{slots} filled · ${shown?.balance ?? 0} left · {index + 1} of {seated.length}
          </Text>
        </View>
        {arrow(1, 'Next player', '›')}
      </View>
      <View style={{ flex: 1, minHeight: 0, backgroundColor: theme.paper, borderWidth: 1.5, borderColor: theme.ink }}>
        {Array.from({ length: slots }, (_, i) => {
          const item = shown?.collection[i];
          return (
            <View
              key={i}
              style={{
                flex: 1,
                maxHeight: 34,
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 8,
                gap: 6,
                borderBottomWidth: i < slots - 1 ? 1 : 0,
                borderColor: 'rgba(33,21,44,0.25)',
                backgroundColor: i % 2 ? 'transparent' : theme.zebra,
              }}
            >
              <Text style={[s.mono, { width: 18 }]}>{i + 1}</Text>
              <Text numberOfLines={1} style={{ flex: 1, color: theme.ink, fontSize: 13, fontWeight: '600' }}>
                {item ? item.itemName : '—'}
              </Text>
              <Text style={{ color: theme.ink, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                {item ? (item.price ? '$' + item.price : 'Free') : ''}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function CategoryBanner({
  room,
  collections,
  narrow,
  tight,
  flip,
  pulse,
  highlight,
}: {
  room: PublicSnapshot;
  collections: boolean;
  narrow: boolean;
  tight: boolean;
  flip: () => void;
  pulse: Animated.Value;
  highlight: boolean;
}) {
  const scale = highlight ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1.025] }) : 1;
  const diamond = <View style={{ width: 6, height: 6, backgroundColor: theme.gold, transform: [{ rotate: '45deg' }] }} />;
  if (collections) {
    return (
      <View style={{ alignSelf: 'stretch', backgroundColor: theme.ink }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingLeft: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={[s.mono, { color: theme.gold, fontSize: 9, letterSpacing: 1.5 }]}>Around the table</Text>
            <Text
              accessibilityRole="header"
              numberOfLines={2}
              style={{ color: theme.paper, fontSize: narrow || tight ? 16 : 20, fontWeight: '900', letterSpacing: -0.3 }}
            >
              Collections · {room.categoryName}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show the item on the block"
            onPress={flip}
            style={({ pressed }) => ({ minHeight: 48, minWidth: 52, paddingHorizontal: 12, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}
          >
            <Text style={[s.mono, { color: theme.paper, textDecorationLine: 'underline' }]}>↻ Lot</Text>
          </Pressable>
        </View>
      </View>
    );
  }
  return (
    <View style={{ alignSelf: 'stretch', backgroundColor: theme.ink }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingLeft: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={[s.mono, { color: theme.gold, fontSize: 9, letterSpacing: 1.5 }]}>Tonight&apos;s category</Text>
          <Animated.Text
            accessibilityRole="header"
            numberOfLines={2}
            style={{
              color: theme.paper,
              fontSize: narrow || tight ? 16 : 20,
              fontWeight: '900',
              letterSpacing: -0.3,
              transformOrigin: 'left',
              transform: [{ scale }],
            }}
          >
            {room.categoryName}
          </Animated.Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show every player’s collection"
          onPress={flip}
          style={({ pressed }) => ({
            minHeight: 46,
            minWidth: 52,
            paddingHorizontal: 12,
            justifyContent: 'center',
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text style={[s.mono, { color: theme.paper, textDecorationLine: 'underline' }]}>
            {narrow ? '↻ Sets' : '↻ Collections'}
          </Text>
        </Pressable>
      </View>
      {room.categoryDescription && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12 }}>
            <View style={{ flex: 1, height: 1.5, backgroundColor: theme.gold }} />
            {diamond}
            <Text style={[s.mono, { color: theme.gold, fontSize: 8, letterSpacing: 1.7 }]}>The prompt</Text>
            {diamond}
            <View style={{ flex: 1, height: 1.5, backgroundColor: theme.gold }} />
          </View>
          <Text
            style={{
              color: theme.paper,
              paddingHorizontal: 15,
              paddingTop: 3,
              paddingBottom: tight ? 6 : 9,
              fontFamily: fonts.display,
              fontStyle: 'italic',
              fontSize: tight ? 13 : 15,
              lineHeight: tight ? 16 : 19,
              textAlign: 'center',
            }}
          >
            “{room.categoryDescription}”
          </Text>
        </>
      )}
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
  avatar: (id: string) => AvatarOption;
}) {
  const [height, measure] = useState(0);
  const viewport = useWindowDimensions();
  const narrow = viewport.width < 360;
  const { still, play } = useFeedback();
  const auction = room.auction,
    last = room.history.at(-1);
  const sold = room.phase === 'AUCTION_RESOLVED';
  const tossed = sold && last?.reason === 'tossed';
  const reveal = room.phase === 'CATEGORY_REVEAL';
  const opening = room.phase === 'LOT_COUNTDOWN';
  const name = (id: string | null | undefined) => room.players.find((p) => p.id === id)?.name ?? '';
  const lot = room.history.length + (sold ? 0 : 1);
  // Tossed lots make the total unpredictable, so count the slots still to fill instead.
  const slotsLeft = room.players
    .filter((p) => p.status !== 'departed')
    .reduce((n, p) => n + Math.max(0, room.settings.slots - p.collection.length), 0);
  const mine = room.players.find((p) => p.id === me);
  const seconds = auction?.deadline == null ? null : Math.max(0, Math.ceil((auction.deadline - time) / 1000));
  const headline = reveal ? (room.categoryName ?? '') : (auction?.itemName ?? last?.itemName ?? '');
  const tight = viewport.height < 650 || (height > 0 && height < 400);
  // Long catalog names (up to ~62 characters) must fit in three lines; web ignores adjustsFontSizeToFit.
  const lineWidth = Math.min(viewport.width, 480) - 70;
  const size = Math.min(
    (headline.length <= 12 ? 54 : headline.length <= 22 ? 42 : 32) * (tight ? 0.7 : 1),
    (4.6 * lineWidth) / Math.max(1, headline.length),
  );
  const kicker = reveal
    ? 'Round ' + room.roundIndex + ' · New category'
    : tossed
      ? 'Tossed · everyone dropped out'
      : sold
        ? last?.price
          ? 'Sold'
          : 'Free claim'
        : opening
          ? 'Get ready to bid'
          : 'On the block';

  // Each new lot (or category card) slides onto the block; the high bid bounces when it rises.
  const enter = useRef(new Animated.Value(1)).current;
  const bounce = useRef(new Animated.Value(1)).current;
  const turn = useRef(new Animated.Value(0)).current;
  const flipping = useRef(false);
  const [back, showBack] = useState(false);
  const revealPulse = useOscillator(reveal ? still : true, 720);
  const openingPulse = useOscillator(opening ? still : true, 440);
  const card = auction?.id ?? (reveal ? 'reveal-' + room.roundId : 'sold-' + (last?.auctionId ?? ''));
  useEffect(() => {
    showBack(false);
    flipping.current = false;
    turn.stopAnimation();
    turn.setValue(0);
    if (still !== false) {
      enter.setValue(1);
      return;
    }
    enter.setValue(0);
    const anim = Animated.spring(enter, { toValue: 1, speed: 10, bounciness: 7, useNativeDriver: nativeDriver });
    anim.start();
    return () => anim.stop();
  }, [card, still, enter, turn]);
  const high = auction?.highBid ?? 0;
  useEffect(() => {
    if (still !== false || !high) return;
    bounce.setValue(0);
    const anim = Animated.spring(bounce, { toValue: 1, speed: 18, bounciness: 14, useNativeDriver: nativeDriver });
    anim.start();
    return () => anim.stop();
  }, [high, still, bounce]);
  // Keep both faces mounted and ease one continuous half-turn; this avoids the old midpoint swap hitch.
  function flip() {
    play('tap');
    if (flipping.current) return;
    const next = !back;
    showBack(next);
    if (still !== false) {
      turn.setValue(next ? 1 : 0);
      return;
    }
    flipping.current = true;
    Animated.timing(turn, {
      toValue: next ? 1 : 0,
      duration: 520,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start(() => {
      flipping.current = false;
    });
  }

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
        Lot {lot} · {slotsLeft} {slotsLeft === 1 ? 'slot' : 'slots'} left to fill
      </Text>
      <BlockCard
        grow
        padded={false}
        color={theme.accent}
        backColor={theme.gold}
        shift={enter.interpolate({ inputRange: [0, 1], outputRange: [420, 0] })}
        rotate={enter.interpolate({ inputRange: [0, 1], outputRange: ['9deg', '-1.2deg'] })}
        turn={turn}
        flipped={back}
        back={
          <>
            <CategoryBanner
              room={room}
              collections
              narrow={narrow}
              tight={tight}
              flip={flip}
              pulse={revealPulse}
              highlight={reveal}
            />
            <CollectionsFace room={room} me={me} />
          </>
        }
      >
        <CategoryBanner
          room={room}
          collections={false}
          narrow={narrow}
          tight={tight}
          flip={flip}
          pulse={revealPulse}
          highlight={reveal}
        />
        <View style={{ flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: tight ? 3 : 8, padding: tight ? 4 : 14 }}>
          <Text style={[s.mono, { letterSpacing: 1.5 }]}>{kicker}</Text>
          <Animated.Text
            adjustsFontSizeToFit
            numberOfLines={3}
            style={{
              color: theme.ink,
              fontSize: size,
              lineHeight: size * 0.98,
              fontWeight: '900',
              letterSpacing: -size * 0.045,
              textAlign: 'center',
              textDecorationLine: tossed ? 'line-through' : 'none',
              opacity: tossed ? 0.6 : 1,
              transform: [
                { scale: reveal ? revealPulse.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.035] }) : 1 },
              ],
            }}
          >
            {headline}
          </Animated.Text>
          {auction && opening ? (
            <View style={{ alignItems: 'center' }} accessibilityLiveRegion="assertive">
              <Animated.Text
                style={[
                  s.money,
                  { fontSize: tight ? 36 : 48, fontFamily: fonts.mono },
                  { transform: [{ scale: openingPulse.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.12] }) }] },
                ]}
              >
                {seconds ?? 3}
              </Animated.Text>
              <Text style={[s.mono, { fontSize: 10 }]}>Bidding begins</Text>
            </View>
          ) : auction ? (
            <View style={{ alignItems: 'center' }}>
              <Text style={[s.mono, { fontSize: 10 }]}>{auction.highestBidderId ? 'Highest bid' : 'No bids yet'}</Text>
              <Animated.Text
                accessibilityLiveRegion="polite"
                style={[
                  s.money,
                  { fontSize: tight ? 24 : 30, fontFamily: fonts.mono },
                  { transform: [{ scale: bounce.interpolate({ inputRange: [0, 1], outputRange: [1.4, 1] }) }] },
                ]}
              >
                {auction.highestBidderId ? '$' + auction.highBid : 'Opens at $1'}
              </Animated.Text>
            </View>
          ) : null}
          {sold && last && !tossed && (
            <Text style={[s.money, { fontSize: 20 }]}>
              {name(last.winnerId)} · {last.price ? '$' + last.price : 'free'}
            </Text>
          )}
          {tossed && <Text style={[s.text, { fontWeight: '800' }]}>Nobody gets it. Next item!</Text>}
        </View>
      </BlockCard>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 2, paddingTop: 6 }}>
        {seated.map((p) => (
          <BidPaddle
            key={p.id}
            player={p}
            you={p.id === me}
            highest={!!auction?.highestBidderId && auction.highestBidderId === p.id}
            dropped={!!auction?.droppedOutIds.includes(p.id)}
            still={still}
            avatar={avatar(p.avatarId)}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <Text numberOfLines={1} style={[s.text, { fontWeight: '800', flexShrink: 1, fontSize: 16 }]}>
          {auction
            ? opening
              ? 'Bidding opens in ' + (seconds ?? 3) + 's'
              : auction.highestBidderId
                ? (seconds ?? 0) + 's until sold · resets on every bid'
                : 'Bidding open · waiting for the first bid'
            : reveal
              ? 'Budgets and shared lot passes reset'
              : 'Next lot coming up'}
        </Text>
        <Text style={[s.text, { fontSize: 15 }]}>
          Wallet ${mine?.balance ?? 0} · {mine?.collection.length ?? 0}/{room.settings.slots} · {room.lotPassesRemaining ?? 0} passes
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
