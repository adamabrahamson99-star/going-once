import asset0 from '../assets/table/cue.wav';
import asset1 from '../assets/table/music.wav';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Platform, Text, View } from 'react-native';
import { useAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as Store from 'expo-secure-store';
import type { PublicSnapshot } from '@going-once/shared';
import { Button, styles as s } from './table';

const defaults = { Sound: true, Music: false, Haptics: true, 'Reduce motion': false };
const key = 'table-feedback-v1';
export function TableFeedback({
  room,
  online,
  compact = false,
}: {
  room: PublicSnapshot | null;
  online: boolean;
  compact?: boolean;
}) {
  const [prefs, set] = useState(defaults),
    [loaded, ready] = useState(false),
    [expanded, expand] = useState(false);
  const [systemReduce, reduce] = useState(true),
    [foreground, focus] = useState(AppState.currentState === 'active');
  const cue = useAudioPlayer(asset0),
    music = useAudioPlayer(asset1);
  const pulse = useRef(new Animated.Value(1)).current;
  const prior = useRef(''),
    priorLobby = useRef(''),
    [notice, announce] = useState('');
  useEffect(() => {
    let live = true;
    const read = async () => {
      try {
        const raw = Platform.OS === 'web' ? localStorage.getItem(key) : await Store.getItemAsync(key);
        if (raw && live) {
          const saved = JSON.parse(raw);
          set(
            Object.fromEntries(
              Object.entries(defaults).map(([k, v]) => [k, typeof saved?.[k] === 'boolean' ? saved[k] : v]),
            ) as typeof defaults,
          );
        }
      } catch {
        /* Storage may be unavailable. */
      } finally {
        if (live) ready(true);
      }
    };
    void read();
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (live) reduce(v);
      })
      .catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', reduce);
    const app = AppState.addEventListener('change', (v) => focus(v === 'active'));
    return () => {
      live = false;
      motion.remove();
      app.remove();
    };
  }, []);
  useEffect(() => {
    if (!loaded) return;
    if (Platform.OS === 'web') {
      try {
        localStorage.setItem(key, JSON.stringify(prefs));
      } catch {
        /* Private mode. */
      }
    } else void Store.setItemAsync(key, JSON.stringify(prefs)).catch(() => {});
  }, [prefs, loaded]);
  useEffect(() => {
    music.loop = true;
    music.volume = 0.24;
    if (loaded && prefs.Music && foreground && online) music.play();
    else music.pause();
  }, [music, prefs.Music, loaded, foreground, online]);
  const last = room?.history.at(-1);
  const phase = room?.phase;
  const text =
    phase === 'LOBBY'
      ? (room?.players.length ?? 0) + ' at the table'
      : phase === 'CATEGORY_REVEAL'
        ? 'New category'
        : phase === 'AUCTION_RESOLVED'
          ? last?.price
            ? 'Sold'
            : 'Free allocation'
          : phase === 'SHOWCASE'
            ? 'Collections complete'
            : phase === 'AUCTION_ACTIVE'
              ? room?.auction?.highBid
                ? 'Bid placed'
                : 'Bidding open'
              : phase === 'VOTING'
                ? 'Voting open'
                : room?.revealedResults
                  ? 'Standings ready'
                  : '';
  const event = [room?.roundId, phase, room?.auction?.turnId, room?.players.length, last?.auctionId].join(
    '/',
  );
  useEffect(() => {
    const lobby = room?.lobby.id ?? '';
    const fresh = priorLobby.current === lobby && prior.current !== event;
    prior.current = event;
    priorLobby.current = lobby;
    pulse.stopAnimation();
    pulse.setValue(1);
    if (!loaded || !foreground || !online || !text || !fresh) {
      if (!lobby) announce('');
      return;
    }
    announce(text);
    if (prefs.Sound) {
      void cue
        .seekTo(0)
        .then(() => cue.play())
        .catch(() => {});
    }
    if (prefs.Haptics && Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {});
    if (!systemReduce && !prefs['Reduce motion']) {
      pulse.setValue(0.95);
      Animated.timing(pulse, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    }
  }, [event, room?.lobby.id, text, loaded, foreground, online, prefs, systemReduce, cue, pulse]);
  if (compact) return null;
  return (
    <View style={{ gap: 8 }}>
      {room && notice && (
        <Animated.View style={{ transform: [{ scale: pulse }] }}>
          <Text accessibilityLiveRegion="polite" style={s.muted}>
            {notice}
          </Text>
        </Animated.View>
      )}
      <Button label={expanded ? 'Close preferences' : 'Preferences'} onPress={() => expand(!expanded)} />
      {expanded && (
        <View style={s.row}>
          {(Object.keys(defaults) as (keyof typeof defaults)[]).map((k) => (
            <Button
              key={k}
              disabled={!loaded}
              label={k + (prefs[k] ? ' on' : ' off')}
              selected={prefs[k]}
              onPress={() => set((p) => ({ ...p, [k]: !p[k] }))}
            />
          ))}
        </View>
      )}
    </View>
  );
}
