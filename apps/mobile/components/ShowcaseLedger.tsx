import { useState } from 'react';
import { Image, Pressable, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { rules, type PublicSnapshot } from '@going-once/shared';
import { Button, Masthead, styles as s, theme } from './table';
import { useFeedback } from './TableFeedback';

/** Showcase A · Ledger: pick a collector, then read their whole collection as a table without scrolling. */
export function ShowcaseLedger({
  room,
  me,
  host,
  locked,
  message,
  avatar,
  leave,
  advance,
}: {
  room: PublicSnapshot;
  me: string;
  host: boolean;
  locked: boolean;
  message: string;
  avatar: (id: string) => { name: string; source: ImageSourcePropType };
  leave: () => void;
  advance: (openVoting: boolean) => void;
}) {
  const { play } = useFeedback();
  const tap = <T extends unknown[]>(fn: (...args: T) => void) => (...args: T) => {
    play('tap');
    fn(...args);
  };
  const players = [...room.players].sort((a, b) => a.seat - b.seat);
  const [picked, pick] = useState(me);
  const [bodyHeight, measure] = useState(0);
  const narrow = useWindowDimensions().width < 360;
  const shown = players.find((p) => p.id === picked) ?? players[0];
  const slots = room.settings.slots;
  const rows = Array.from({ length: slots }, (_, i) => shown?.collection[i] ?? null);
  const spent = shown?.collection.reduce((t, x) => t + x.price, 0) ?? 0;
  const rowHeight = bodyHeight / slots;
  const rowFont = !bodyHeight || rowHeight >= 24 ? 14 : rowHeight >= 18 ? 12 : 11;
  // Voting is automatic with 3+ players still in the game; two-player games go straight to scores.
  const open = room.players.filter((p) => p.status !== 'departed').length >= rules.minVotingPlayers;
  return (
    <View style={{ flex: 1, minHeight: 0, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 10, gap: 10 }}>
      <Masthead
        label={'Round ' + room.roundIndex + ' of ' + room.settings.rounds}
        leave={tap(leave)}
        locked={locked}
      />
      <Text numberOfLines={1} style={s.mono}>
        Showcase · {room.categoryName} · Pick a collector
      </Text>

      <View
        accessibilityLabel="Choose whose collection to view"
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}
      >
        {players.map((p) => {
          const on = p.id === shown?.id;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={p.name + (p.id === me ? ' (you)' : '') + '’s collection'}
              accessibilityState={{ selected: on }}
              onPress={tap(() => pick(p.id))}
              style={({ pressed }) => ({
                width: '23%',
                justifyContent: narrow ? 'center' : 'flex-start',
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 5,
                borderRadius: 8,
                borderWidth: 1.5,
                borderColor: theme.ink,
                backgroundColor: on ? theme.ink : 'transparent',
                opacity: pressed ? 0.75 : p.status === 'departed' ? 0.55 : 1,
              })}
            >
              {!narrow && (
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  borderWidth: 1.5,
                  borderColor: on ? theme.paper : theme.ink,
                  backgroundColor: theme.gold,
                  overflow: 'hidden',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Image source={avatar(p.avatarId).source} style={{ width: 20, height: 20 }} />
              </View>
              )}
              <Text
                numberOfLines={1}
                style={{ flexShrink: 1, color: on ? theme.paper : theme.ink, fontSize: 13, fontWeight: '700' }}
              >
                {p.id === me ? 'You' : p.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flex: 1, minHeight: 0, marginRight: 6, marginBottom: 6 }}>
        <View
          style={{ position: 'absolute', top: 5, left: 5, right: -5, bottom: -5, backgroundColor: theme.ink }}
        />
        <View style={{ flex: 1, borderWidth: 2, borderColor: theme.ink, backgroundColor: theme.paper }}>
          <View
            style={{
              backgroundColor: theme.accent,
              borderBottomWidth: 2,
              borderColor: theme.ink,
              paddingHorizontal: 12,
              paddingVertical: narrow ? 4 : 8,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              gap: 8,
            }}
          >
            <View style={{ flexShrink: 1 }}>
              <Text style={[s.mono, { fontSize: 10 }]}>Collection</Text>
              <Text
                accessibilityRole="header"
                numberOfLines={1}
                style={{ color: theme.ink, fontSize: narrow ? 20 : 24, fontWeight: '900', letterSpacing: -0.8 }}
              >
                {shown ? shown.name + '’s' : ''}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={s.mono}>
                {shown?.collection.length ?? 0} / {slots} filled
              </Text>
              <Text style={s.mono}>${shown?.balance ?? 0} left</Text>
            </View>
          </View>

          <View
            accessibilityRole="none"
            style={{ flexDirection: 'row', borderBottomWidth: 2, borderColor: theme.ink, paddingVertical: 5 }}
          >
            <Text style={[s.mono, { fontSize: 10, width: 40, paddingLeft: 8 }]}>No.</Text>
            <Text style={[s.mono, { fontSize: 10, flex: 1 }]}>Item</Text>
            <Text style={[s.mono, { fontSize: 10, width: 64, textAlign: 'right', paddingRight: 8 }]}>Paid</Text>
          </View>
          <View style={{ flex: 1, minHeight: 0 }} onLayout={(e) => measure(e.nativeEvent.layout.height)}>
            {rows.map((r, i) => (
              <View
                key={r?.auctionId ?? 'empty' + i}
                accessible
                accessibilityLabel={
                  'Slot ' +
                  (i + 1) +
                  ', ' +
                  (r ? r.itemName + ', ' + (r.price ? r.price + ' dollars' : 'free') : 'empty')
                }
                style={{
                  flex: 1,
                  maxHeight: 38,
                  flexDirection: 'row',
                  alignItems: 'center',
                  backgroundColor: i % 2 ? 'transparent' : theme.zebra,
                  borderBottomWidth: 1,
                  borderColor: 'rgba(33,21,44,0.25)',
                }}
              >
                <Text style={[s.mono, { width: 40, paddingLeft: 8 }]}>{String(i + 1).padStart(2, '0')}</Text>
                <Text numberOfLines={1} style={{ flex: 1, color: theme.ink, fontSize: rowFont, fontWeight: '600' }}>
                  {r ? r.itemName : '—'}
                </Text>
                <Text
                  style={{
                    width: 64,
                    paddingRight: 8,
                    textAlign: 'right',
                    color: theme.ink,
                    fontSize: rowFont,
                    fontWeight: '800',
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {r ? (r.price ? '$' + r.price : 'Free') : ''}
                </Text>
              </View>
            ))}
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: theme.ink,
              paddingHorizontal: 8,
              minHeight: 34,
            }}
          >
            <Text style={[s.mono, { color: theme.paper }]}>Total spent</Text>
            <Text style={{ color: theme.paper, fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
              ${spent}
            </Text>
          </View>
        </View>
      </View>

      {!!message && (
        <Text accessibilityRole="alert" style={s.error}>
          {message}
        </Text>
      )}
      {host ? (
        <Button selected disabled={locked} label={open ? 'Open voting' : 'Reveal scores'} onPress={tap(() => advance(open))} />
      ) : (
        <View style={[s.button, { borderStyle: 'dashed' }]}>
          <Text style={s.label}>Waiting for the host</Text>
        </View>
      )}
    </View>
  );
}
