import { useState, type ReactNode } from 'react';
import { Animated, Image, Pressable, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import {
  budgetPresets,
  nextPreset,
  roundPresets,
  rules,
  slotPresets,
  timerPresets,
  type Catalog,
  type LobbySettings,
  type PublicSnapshot,
} from '@going-once/shared';
import { packLabel } from '../services/catalog';
import { ThemePicker } from './ThemePicker';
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
  update,
  kick,
  catalog,
  catalogFailed,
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
  /** Host only: save new lobby settings. */
  update: (settings: LobbySettings) => void;
  /** Host only: remove a player from the lobby (the caller confirms). */
  kick: (player: PublicSnapshot['players'][number]) => void;
  catalog: Catalog | null;
  catalogFailed: boolean;
  start: () => void;
}) {
  const compact = useWindowDimensions().height < 720;
  const { still, play } = useFeedback();
  const [themesOpen, openThemes] = useState(false);
  const signSway = useOscillator(still, 3000);
  const head = compact ? { w: 46, h: 40, img: 30, stick: 12 } : { w: 58, h: 52, img: 38, stick: 22 };
  const bySeat = [...room.players].sort((a, b) => a.seat - b.seat);
  const seats = Array.from({ length: SEATS }, (_, i) => bySeat[i] ?? null);
  const ready = room.players.filter((p) => p.status === 'connected').length;
  const cfg = room.settings;
  const active = room.players.filter((p) => p.status !== 'departed').length;
  const themeValue =
    cfg.enabledPackSlugs.length === 1 ? packLabel(cfg.enabledPackSlugs[0]!, catalog) : cfg.enabledPackSlugs.length + ' packs';
  // Each button cycles its own presets; Theme opens the picker.
  const controls: { key: string; value: string; press: () => void; hint: string }[] = [
    { key: 'Theme', value: themeValue, press: () => openThemes(true), hint: 'Opens the theme picker' },
    {
      key: 'Budget',
      value: '$' + cfg.budget,
      press: () => update({ ...cfg, budget: nextPreset(budgetPresets, cfg.budget) }),
      hint: 'Cycles $10 to $50',
    },
    {
      key: 'Slots',
      value: String(cfg.slots),
      press: () => update({ ...cfg, slots: nextPreset(slotPresets, cfg.slots) }),
      hint: 'Cycles 3 to 5 items each',
    },
    {
      key: 'Timer',
      value: cfg.turnSeconds === null ? 'Off' : cfg.turnSeconds === 60 ? '1m' : cfg.turnSeconds + 's',
      press: () => update({ ...cfg, turnSeconds: nextPreset(timerPresets, cfg.turnSeconds) }),
      hint: 'Cycles off, 30 seconds, 1 minute',
    },
    {
      key: 'Rounds',
      value: String(cfg.rounds),
      press: () => update({ ...cfg, rounds: nextPreset(roundPresets, cfg.rounds) }),
      hint: 'Cycles 1 to 5 rounds',
    },
  ];
  const toggleTheme = (slug: string) => {
    const on = cfg.enabledPackSlugs.includes(slug);
    if (on && cfg.enabledPackSlugs.length === 1) return;
    update({
      ...cfg,
      enabledPackSlugs: on ? cfg.enabledPackSlugs.filter((x) => x !== slug) : [...cfg.enabledPackSlugs, slug],
    });
  };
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
            const removable = host && !!p && p.id !== me;
            return (
              <Pressable
                key={p?.id ?? 'open' + i}
                accessible
                accessibilityRole={removable ? 'button' : undefined}
                accessibilityLabel={
                  p ? 'Seat ' + (i + 1) + ', ' + p.name + (tag ? ', ' + tag : '') : 'Seat ' + (i + 1) + ', open'
                }
                accessibilityHint={removable ? 'Remove this player from the lobby' : undefined}
                disabled={!removable || locked}
                onPress={() => p && kick(p)}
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
              </Pressable>
            );
          })}
        </View>
      </View>

      <View
        style={{ flexDirection: 'row', borderWidth: 1.5, borderColor: theme.ink, borderRadius: 8, overflow: 'hidden' }}
      >
        {controls.map((c, i) => {
          const enabled = c.key === 'Theme' || (host && !locked);
          return (
            <Pressable
              key={c.key}
              accessibilityRole="button"
              accessibilityLabel={c.key + ', ' + c.value}
              accessibilityHint={host ? c.hint : c.key === 'Theme' ? 'Shows the themes the host picked' : undefined}
              disabled={!enabled}
              onPress={() => {
                play('tap');
                c.press();
              }}
              style={({ pressed }) => ({
                flex: c.key === 'Theme' ? 1.5 : 1,
                minHeight: 46,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 2,
                borderLeftWidth: i ? 1.5 : 0,
                borderColor: theme.ink,
                backgroundColor: pressed ? theme.stripe : 'transparent',
              })}
            >
              <Text style={[s.mono, { fontSize: 9 }]}>{c.key}</Text>
              <Text numberOfLines={1} style={[s.text, { fontSize: compact ? 13 : 14, fontWeight: '800' }]}>
                {c.value}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text numberOfLines={1} style={[s.mono, { fontSize: 10 }]}>
        {active >= rules.minVotingPlayers
          ? 'Voting on · ' + rules.passesPerRound + ' passes each round'
          : 'Voting needs ' + rules.minVotingPlayers + '+ players · ' + rules.passesPerRound + ' passes each round'}
      </Text>
      <ThemePicker
        open={themesOpen}
        close={() => openThemes(false)}
        catalog={catalog}
        failed={catalogFailed}
        selected={cfg.enabledPackSlugs}
        editable={host && !locked}
        toggle={toggleTheme}
      />

      {!!message && (
        <Text accessibilityRole="alert" style={s.error}>
          {message}
        </Text>
      )}
      {host ? (
        <Button selected label="Start auction" disabled={locked || ready < 2} onPress={start} />
      ) : (
        <View style={[s.button, { borderStyle: 'dashed' }]}>
          <Text style={s.label}>Waiting for the host to start</Text>
        </View>
      )}
    </View>
  );
}
