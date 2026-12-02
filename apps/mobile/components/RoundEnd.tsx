import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { rules, type Command, type PublicSnapshot } from '@going-once/shared';
import { AvatarIcon } from './AvatarIcon';
import type { AvatarOption } from './avatars';
import { useFeedback } from './feedback';
import { nativeDriver } from './motion';
import { Button, Card, fonts, styles as s, theme } from './table';

type ResultPlayer = NonNullable<PublicSnapshot['revealedResults']>['players'][number];

type Props = {
  room: PublicSnapshot;
  me: string;
  host: boolean;
  locked: boolean;
  avatar: (id: string) => AvatarOption;
  send: (event: Command, payload: Record<string, string>) => void;
};

const podiumColors = [theme.gold, '#C8CED8', '#C9855A'] as const;

function placeLabel(rank: number) {
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return '#' + rank;
}

/** Fisher-Yates presentation shuffle. Results and ranks remain untouched and server-authoritative. */
function shuffled(players: readonly ResultPlayer[], ranked: readonly ResultPlayer[]) {
  const rows = [...players];
  for (let index = rows.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    const held = rows[index]!;
    rows[index] = rows[other]!;
    rows[other] = held;
  }
  // Avoid the rare no-op shuffle so the requested settling move is always visible with 2+ players.
  if (rows.length > 1 && rows.every((row, index) => row.playerId === ranked[index]?.playerId)) {
    rows.push(rows.shift()!);
  }
  return rows;
}

function Medal({ rank }: { rank: number }) {
  if (rank > 3) {
    return (
      <View style={{ width: 26, alignItems: 'center' }}>
        <Text style={[s.mono, { fontSize: 9 }]}>{placeLabel(rank)}</Text>
      </View>
    );
  }
  const color = podiumColors[rank - 1]!;
  return (
    <View accessible accessibilityLabel={placeLabel(rank) + ' place medal'} style={{ width: 26, height: 28, alignItems: 'center' }}>
      <View
        style={{
          position: 'absolute',
          bottom: 0,
          width: 14,
          height: 13,
          backgroundColor: theme.accent,
          transform: [{ rotate: '45deg' }],
        }}
      />
      <View
        style={{
          width: 23,
          height: 23,
          borderRadius: 12,
          borderWidth: 1.5,
          borderColor: theme.ink,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: theme.ink, fontFamily: fonts.mono, fontSize: 11, fontWeight: '900' }}>{rank}</Text>
      </View>
    </View>
  );
}

function ScoreResults({ room, me, host, locked, avatar, send }: Props) {
  const { height } = useWindowDimensions();
  const { still, play } = useFeedback();
  const results = room.revealedResults!;
  const final = room.phase === 'GAME_RESULTS';
  const compact = height < 700;
  const rowHeight = compact ? 58 : 64;
  const rowGap = compact ? 5 : 7;
  const scoreOf = (player: ResultPlayer) => (final ? player.total : player.score);
  const rankOf = (player: ResultPlayer) => (final ? player.overallRank : player.rank);
  const seatOf = (player: ResultPlayer) => room.players.find((member) => member.id === player.playerId)?.seat ?? 99;
  const officialRows = useMemo(
    () =>
      [...results.players].sort(
        (left, right) =>
          (rankOf(left) ?? 99) - (rankOf(right) ?? 99) ||
          scoreOf(right) - scoreOf(left) ||
          seatOf(left) - seatOf(right),
      ),
    // A result payload is immutable once revealed; phase selects its round or overall rank.
    [results.players, final],
  );
  const [randomRows] = useState(() => shuffled(results.players, officialRows));
  const [ranked, setRanked] = useState(false);
  const [showRanks, setShowRanks] = useState(false);
  const [showScores, setShowScores] = useState(false);
  const [showWinner, setShowWinner] = useState(false);
  const [detail, inspect] = useState<string | null>(null);
  const fills = useRef(new Map(randomRows.map((player) => [player.playerId, new Animated.Value(0)]))).current;
  const order = useRef(new Animated.Value(0)).current;
  const winnerEntrance = useRef(new Animated.Value(0)).current;
  const maxScore = Math.max(1, ...results.players.map(scoreOf));
  const winners = officialRows.filter((player) => rankOf(player) === 1);
  const winnerNames = winners
    .map((player) => room.players.find((member) => member.id === player.playerId)?.name ?? 'Guest')
    .join(winners.length === 2 ? ' & ' : ', ');
  const selected = results.players.find((player) => player.playerId === detail);

  useEffect(() => {
    const fillAnimations = randomRows.map((player) =>
      Animated.timing(fills.get(player.playerId)!, {
        toValue: 1,
        duration: 720,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: nativeDriver,
      }),
    );
    let live = true;
    let pause: ReturnType<typeof setTimeout> | undefined;
    let winnerAnimation: Animated.CompositeAnimation | undefined;
    let orderAnimation: Animated.CompositeAnimation | undefined;
    const fillAnimation = Animated.stagger(85, fillAnimations);

    fills.forEach((value) => value.setValue(still === true ? 1 : 0));
    order.setValue(still === true ? 1 : 0);
    winnerEntrance.setValue(still === true ? 1 : 0);

    if (still === null) return () => fillAnimation.stop();
    if (still) {
      setShowScores(true);
      setShowWinner(true);
      setShowRanks(true);
      setRanked(true);
      return () => fillAnimation.stop();
    }

    setShowScores(false);
    setShowWinner(false);
    setShowRanks(false);
    setRanked(false);
    fillAnimation.start(({ finished }) => {
      if (!finished || !live) return;
      setShowScores(true);
      setShowWinner(true);
      play('up');
      winnerAnimation = Animated.spring(winnerEntrance, {
        toValue: 1,
        speed: 16,
        bounciness: 9,
        useNativeDriver: nativeDriver,
      });
      winnerAnimation.start(({ finished: winnerFinished }) => {
        if (!winnerFinished || !live) return;
        pause = setTimeout(() => {
          if (!live) return;
          setShowRanks(true);
          orderAnimation = Animated.timing(order, {
            toValue: 1,
            duration: 520,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: nativeDriver,
          });
          orderAnimation.start(({ finished: orderFinished }) => {
            if (orderFinished && live) setRanked(true);
          });
        }, 360);
      });
    });

    return () => {
      live = false;
      fillAnimation.stop();
      winnerAnimation?.stop();
      orderAnimation?.stop();
      if (pause) clearTimeout(pause);
    };
  }, [fills, order, play, randomRows, still, winnerEntrance]);

  const visibleRows = ranked ? officialRows : randomRows;
  return (
    <View style={{ flex: 1, minHeight: 0, gap: compact ? 5 : 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
        <View style={{ flexShrink: 1 }}>
          <Text style={s.mono}>{final ? 'The auction is complete' : 'The scorecards are in'}</Text>
          <Text accessibilityRole="header" style={[s.money, { fontSize: compact ? 25 : 29 }]}>
            {final ? 'Final standings' : 'Round ' + room.roundIndex + ' results'}
          </Text>
        </View>
        <Text style={[s.mono, { textAlign: 'right' }]}>{final ? 'Total points' : 'Round points'}</Text>
      </View>

      <View
        style={{
          height: compact ? 42 : 48,
          borderWidth: 1.5,
          borderStyle: 'dashed',
          borderColor: theme.ink,
          backgroundColor: showWinner ? theme.gold : theme.zebra,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 8,
          overflow: 'hidden',
        }}
      >
        {showWinner ? (
          <Animated.View
            accessibilityLiveRegion="polite"
            style={{
              alignItems: 'center',
              opacity: winnerEntrance,
              transform: [{ scale: winnerEntrance.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }],
            }}
          >
            <Text style={[s.mono, { fontSize: 9 }]}>{winners.length > 1 ? 'Joint top score' : 'Top score'}</Text>
            <Text numberOfLines={1} style={{ color: theme.ink, fontSize: compact ? 15 : 17, fontWeight: '900' }}>
              {winners[0] ? winnerNames + ' · ' + scoreOf(winners[0]) + ' points' : 'No eligible players'}
            </Text>
          </Animated.View>
        ) : (
          <Text style={[s.mono, { letterSpacing: 1.6 }]}>Tallying the scorecards…</Text>
        )}
      </View>

      <ScrollView
        style={{ flex: 1, minHeight: 0 }}
        contentContainerStyle={{ gap: rowGap, paddingVertical: 2 }}
        showsVerticalScrollIndicator={false}
      >
        {visibleRows.map((player) => {
          const member = room.players.find((candidate) => candidate.id === player.playerId);
          const score = scoreOf(player);
          const rank = rankOf(player);
          const startIndex = randomRows.findIndex((candidate) => candidate.playerId === player.playerId);
          const finishIndex = officialRows.findIndex((candidate) => candidate.playerId === player.playerId);
          const translateY = order.interpolate({
            inputRange: [0, 1],
            outputRange: [0, (finishIndex - startIndex) * (rowHeight + rowGap)],
          });
          const fill = fills.get(player.playerId)!;
          const barColor = showRanks && rank && rank <= 3 ? podiumColors[rank - 1]! : theme.accent;
          const label =
            (member?.name ?? 'Guest') +
            ', ' +
            (rank ? placeLabel(rank) + ' place, ' : 'forfeited, ') +
            score +
            (final ? ' total points' : ' round points');
          return (
            <Animated.View
              key={player.playerId}
              style={{
                height: rowHeight,
                transform: ranked ? undefined : [{ translateY }],
                zIndex: showRanks ? results.players.length - finishIndex : 0,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={label + '. Show score details'}
                accessibilityState={{ expanded: detail === player.playerId }}
                onPress={() => inspect(detail === player.playerId ? null : player.playerId)}
                style={({ pressed }) => ({
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: compact ? 7 : 9,
                  paddingHorizontal: compact ? 7 : 9,
                  paddingVertical: 5,
                  borderWidth: detail === player.playerId ? 2 : 1.5,
                  borderColor: theme.ink,
                  borderRadius: 9,
                  backgroundColor: startIndex % 2 ? theme.paper : theme.zebra,
                  opacity: pressed ? 0.76 : member?.status === 'departed' ? 0.62 : 1,
                })}
              >
                <View
                  style={{
                    width: compact ? 36 : 42,
                    height: compact ? 36 : 42,
                    borderRadius: 22,
                    borderWidth: 2,
                    borderColor: theme.ink,
                    backgroundColor: theme.paper,
                    overflow: 'hidden',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {member && <AvatarIcon avatar={avatar(member.avatarId)} size={compact ? 33 : 39} animate={showRanks && rank === 1} />}
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <View style={{ width: 26, alignItems: 'center' }}>{showRanks && rank ? <Medal rank={rank} /> : null}</View>
                    <Text numberOfLines={1} style={{ flex: 1, color: theme.ink, fontSize: compact ? 14 : 16, fontWeight: '900' }}>
                      {member?.id === me ? 'You · ' : ''}
                      {member?.name ?? 'Guest'}
                    </Text>
                  </View>
                  <View
                    style={{
                      height: 10,
                      borderWidth: 1,
                      borderColor: theme.ink,
                      borderRadius: 5,
                      backgroundColor: theme.paper,
                      overflow: 'hidden',
                    }}
                  >
                    <Animated.View
                      testID={'score-fill-' + player.playerId}
                      style={{
                        width: Math.max(4, (score / maxScore) * 100) + '%',
                        height: '100%',
                        backgroundColor: barColor,
                        transformOrigin: 'left',
                        transform: [{ scaleX: fill }],
                      }}
                    />
                  </View>
                </View>
                <View style={{ width: compact ? 48 : 56, alignItems: 'flex-end' }}>
                  <Text style={{ color: theme.ink, fontSize: compact ? 19 : 22, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
                    {showScores ? score : '—'}
                  </Text>
                  <Text style={[s.mono, { fontSize: 8 }]}>{final ? 'total' : 'points'}</Text>
                </View>
              </Pressable>
            </Animated.View>
          );
        })}
      </ScrollView>

      <View style={{ minHeight: compact ? 30 : 36, justifyContent: 'center' }}>
        {selected ? (
          <Text numberOfLines={compact ? 2 : 3} style={[s.muted, { fontSize: compact ? 11 : 13 }]}>
            {selected.base} item points + {selected.bonus} for {selected.votes}{' '}
            {selected.votes === 1 ? 'vote' : 'votes'} + {selected.money} leftover dollars ·{' '}
            {selected.items.map((item) => item.name + ' ' + item.rating).join(', ')}
          </Text>
        ) : (
          <Text style={[s.mono, { textAlign: 'center', fontSize: 9 }]}>Tap a player for their scorecard</Text>
        )}
      </View>

      {host && (
        <Button
          label={final ? 'Return to lobby' : 'Start next round'}
          disabled={locked}
          onPress={() => send(final ? 'game:rematch' : 'round:start', {})}
        />
      )}
    </View>
  );
}

export function RoundEnd(props: Props) {
  const { room, me, host, locked, send } = props;
  const [choice, choose] = useState<string | null>(null);
  const [detail, inspect] = useState<string | null>(null);
  const eligible = room.players.filter((player) => player.status !== 'departed');
  const vote = room.voting;
  const results = room.revealedResults;
  if (results) return <ScoreResults {...props} />;
  if (vote) {
    const target = eligible.find((player) => player.id === choice && player.id !== me);
    return (
      <Card>
        <Text style={s.title}>Vote for a collection</Text>
        <Text style={s.muted}>
          {vote.submittedCount} of {vote.requiredCount} votes submitted
        </Text>
        {vote.mySubmitted && <Text style={s.text}>Your vote is locked.</Text>}
        <View style={s.row}>
          {!vote.mySubmitted &&
            vote.requiredCount > 0 &&
            eligible
              .filter((player) => player.id !== me)
              .map((player) => (
                <Button key={player.id} label={player.name} selected={choice === player.id} onPress={() => choose(player.id)} />
              ))}
        </View>
        {target && <Text style={s.muted}>{target.collection.map((item) => item.itemName).join(', ')}</Text>}
        {!vote.mySubmitted && target && (
          <Button
            label={'Confirm vote for ' + target.name}
            disabled={locked}
            onPress={() => send('vote:submit', { targetPlayerId: target.id })}
          />
        )}
        {host && (
          <Button
            label="Reveal scores"
            disabled={locked || vote.submittedCount !== vote.requiredCount}
            onPress={() => send('round:reveal', {})}
          />
        )}
      </Card>
    );
  }
  const open = eligible.length >= rules.minVotingPlayers;
  return (
    <Card>
      <Text style={s.text}>Compare collections</Text>
      <View style={s.row}>
        {room.players.map((player) => (
          <Button key={player.id} label={player.name} selected={detail === player.id} onPress={() => inspect(player.id)} />
        ))}
      </View>
      <Text style={s.muted}>
        {room.players
          .find((player) => player.id === (detail ?? me))
          ?.collection.map((item) => item.itemName + ' $' + item.price)
          .join(', ')}
      </Text>
      {host ? (
        <Button
          disabled={locked}
          label={open ? 'Open voting' : 'Reveal scores'}
          onPress={() => send(open ? 'voting:open' : 'round:reveal', {})}
        />
      ) : (
        <Text style={s.muted}>Waiting for the host.</Text>
      )}
    </Card>
  );
}
