import type { ReactNode } from 'react';
import { Animated, Image, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import type { PublicSnapshot } from '@going-once/shared';
import { BlockCard, Button, Masthead, fonts, styles as s, theme } from './table';
import { useFeedback } from './TableFeedback';
import { sway, useOscillator } from './motion';

const SEATS = 8;
const tilts = [-6, 4, -3, 5, 3, -5, 4, -4];
const fills = [theme.accent, theme.paper, theme.mint, theme.paper];

/** A raised paddle that sways from the hand on its own rhythm. */
function SwayingPaddle({ tilt, index, still, children }: { tilt: number; index: number; still: boolean | null; children: ReactNode }) {
  const osc = useOscillator(still, 2100 + index * 170, index * 230);
  return (
    <Animated.View style={{ alignItems: 'center', transformOrigin: 'bottom', transform: [{ rotate: sway(osc, tilt, 4) }] }}>
      {children}
    </Animated.View>
  );
}

/** Lobby A · Paddle Wall: the room code on the block card, joined players raise bidder paddles. */
export function LobbyPaddles({
  room,
  me,
  host,
  locked,
  message,
  avatar,
  leave,
  copy,
  share,
  settings,
  start,
}: {
  room: PublicSnapshot;
  me: string;
  host: boolean;
  locked: boolean;
  message: string;
  avatar: (id: string) => { name: string; source: ImageSourcePropType };
  leave: () => void;
  copy: () => void;
  share: () => void;
  settings: () => void;
  start: () => void;
}) {
  const compact = useWindowDimensions().height < 720;
  const { still } = useFeedback();
  const signSway = useOscillator(still, 3000);
  const head = compact ? { w: 46, h: 40, img: 30, stick: 12 } : { w: 58, h: 52, img: 38, stick: 22 };
  const bySeat = [...room.players].sort((a, b) => a.seat - b.seat);
  const seats = Array.from({ length: SEATS }, (_, i) => bySeat[i] ?? null);
  const ready = room.players.filter((p) => p.status === 'connected').length;
  const cfg = room.settings;
  const facts: [string, string][] = [
    ['Budget', '$' + cfg.budget],
    ['Slots', String(cfg.slots)],
    ['Timer', cfg.turnSeconds === null ? 'Off' : cfg.turnSeconds + 's'],
    ['Rounds', String(cfg.rounds)],
  ];
  return (
    <View style={{ flex: 1, minHeight: 0, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 10, gap: compact ? 7 : 10 }}>
      <Masthead label={compact ? 'Lobby' : 'Private lobby'} leave={leave} locked={locked} />

      <BlockCard rotate={sway(signSway, -1.2, 1.1)}>
        <Text style={[s.mono, { letterSpacing: 1.5 }]}>Room code · tell your friends</Text>
        <Text
          selectable
          accessibilityLabel={'Room code ' + room.lobby.code.split('').join(' ')}
          style={{
            color: theme.ink,
            fontFamily: fonts.mono,
            fontWeight: '900',
            fontSize: compact ? 44 : 64,
            lineHeight: compact ? 48 : 70,
            letterSpacing: 6,
          }}
        >
          {room.lobby.code}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button label="Copy code" onPress={copy} />
          <Button selected label="Share invite" onPress={share} />
        </View>
      </BlockCard>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={[s.title, { fontSize: compact ? 23 : 28 }]}>Grab a paddle</Text>
        <Text style={s.mono}>
          {room.players.length} of {SEATS} in
        </Text>
      </View>

      <View
        style={{
          flex: 1,
          minHeight: compact ? 0 : 150,
          marginHorizontal: -18,
          borderTopWidth: 3,
          borderBottomWidth: 3,
          borderColor: theme.ink,
          backgroundColor: theme.stripe,
          overflow: 'hidden',
          justifyContent: 'center',
        }}
      >
        <View pointerEvents="none" style={{ position: 'absolute', top: -60, bottom: -60, left: -40, right: -40 }}>
          {Array.from({ length: 18 }, (_, i) => (
            <View
              key={i}
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: i * 36,
                width: 18,
                backgroundColor: theme.gold,
                transform: [{ rotate: '10deg' }],
              }}
            />
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: compact ? 4 : 10, paddingHorizontal: 8, paddingVertical: 4 }}>
          {seats.map((p, i) => {
            const away = p && p.status !== 'connected';
            const tag = !p
              ? ''
              : p.id === room.lobby.hostId
                ? 'Host'
                : p.id === me
                  ? 'You'
                  : away
                    ? p.status === 'departed'
                      ? 'Left'
                      : 'Reconnecting'
                    : '';
            return (
              <View
                key={p?.id ?? 'open' + i}
                accessible
                accessibilityLabel={
                  p ? 'Seat ' + (i + 1) + ', ' + p.name + (tag ? ', ' + tag : '') : 'Seat ' + (i + 1) + ', open'
                }
                style={{ width: '25%', alignItems: 'center', opacity: !p ? 0.7 : away ? 0.55 : 1 }}
              >
                <SwayingPaddle tilt={tilts[i]!} index={i} still={p ? still : true}>
                  <View
                    style={{
                      width: head.w,
                      height: head.h,
                      borderRadius: head.w / 2,
                      borderWidth: 2,
                      borderStyle: p ? 'solid' : 'dashed',
                      borderColor: theme.ink,
                      backgroundColor: p ? fills[i % fills.length] : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    {p ? (
                      <Image source={avatar(p.avatarId).source} style={{ width: head.img, height: head.img }} />
                    ) : (
                      <Text style={{ color: theme.ink, fontSize: 24, fontWeight: '900' }}>+</Text>
                    )}
                  </View>
                  <View
                    style={{
                      width: 10,
                      height: head.stick,
                      marginTop: -1,
                      backgroundColor: p ? theme.ink : 'transparent',
                      borderWidth: p ? 0 : 2,
                      borderTopWidth: 0,
                      borderStyle: 'dashed',
                      borderColor: theme.ink,
                    }}
                  />
                </SwayingPaddle>
                <Text numberOfLines={1} style={[s.text, { fontSize: compact ? 13 : 14, fontWeight: '700', marginTop: compact ? 2 : 4 }]}>
                  {p ? p.name : 'Open'}
                </Text>
                <Text style={[s.mono, { fontSize: 9, minHeight: 12 }]}>{tag}</Text>
              </View>
            );
          })}
        </View>
      </View>

      {compact ? (
        <Text numberOfLines={1} style={[s.mono, { fontSize: 10 }]}>
          {facts.map(([k, v]) => k + ' ' + v).join(' · ')} · Voting {cfg.votingEnabled ? 'on' : 'off'}
        </Text>
      ) : (
      <>
      <View
        style={{ flexDirection: 'row', borderWidth: 1.5, borderColor: theme.ink, borderRadius: 8, overflow: 'hidden' }}
      >
        {facts.map(([k, v], i) => (
          <View
            key={k}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: 6,
              borderLeftWidth: i ? 1.5 : 0,
              borderColor: theme.ink,
            }}
          >
            <Text style={[s.mono, { fontSize: 9 }]}>{k}</Text>
            <Text style={[s.text, { fontSize: 14, fontWeight: '800' }]}>{v}</Text>
          </View>
        ))}
      </View>
      <Text numberOfLines={1} style={[s.mono, { fontSize: 10 }]}>
        Voting {cfg.votingEnabled ? 'on' : 'off'} · {cfg.enabledPackSlugs.map((x) => x.replace('-', ' & ')).join(', ')}
      </Text>
      </>
      )}

      {!!message && (
        <Text accessibilityRole="alert" style={s.error}>
          {message}
        </Text>
      )}
      {host ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button flex={1} label="Settings" disabled={locked} onPress={settings} />
          <Button flex={2} selected label="Start auction" disabled={locked || ready < 2} onPress={start} />
        </View>
      ) : (
        <View style={[s.button, { borderStyle: 'dashed' }]}>
          <Text style={s.label}>Waiting for the host to start</Text>
        </View>
      )}
    </View>
  );
}
