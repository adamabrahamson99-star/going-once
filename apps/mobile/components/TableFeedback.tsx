import cueAsset from '../assets/table/cue.wav';
import lotAsset from '../assets/table/lot.wav';
import upAsset from '../assets/table/up.wav';
import downAsset from '../assets/table/down.wav';
import bidAsset from '../assets/table/bid.wav';
import tapAsset from '../assets/table/tap.wav';
import tap2Asset from '../assets/table/tap2.wav';
import tap3Asset from '../assets/table/tap3.wav';
import musicAsset from '../assets/table/music.wav';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, AppState, Platform, View } from 'react-native';
import { useAudioPlayer, useAudioPlaylist, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as Store from 'expo-secure-store';
import type { PublicSnapshot } from '@going-once/shared';
import { Button, styles as s } from './table';
import {
  FeedbackContext,
  feedbackDefaults as defaults,
  useFeedback,
  type FeedbackPref as Pref,
  type FeedbackPrefs as Prefs,
  type Sound,
} from './feedback';

// v2 turns background music on by default (owner decision). Other choices carry over from v1.
const key = 'table-feedback-v2';
const legacyKey = 'table-feedback-v1';

async function readStored(name: string) {
  return Platform.OS === 'web' ? localStorage.getItem(name) : Store.getItemAsync(name);
}
function sanitize(raw: string | null, keepMusic: boolean): Prefs | null {
  if (!raw) return null;
  const saved = JSON.parse(raw);
  return Object.fromEntries(
    (Object.keys(defaults) as Pref[]).map((k) => [
      k,
      typeof saved?.[k] === 'boolean' && (keepMusic || k !== 'Music') ? saved[k] : defaults[k],
    ]),
  ) as Prefs;
}

/**
 * One app-wide owner of sound, music, haptics and motion preferences. Mounted once above every screen so
 * music continues between pages and any page can play a cue.
 */
export function FeedbackProvider({
  room,
  me,
  online,
  children,
}: {
  room: PublicSnapshot | null;
  me: string;
  online: boolean;
  children: ReactNode;
}) {
  const [prefs, set] = useState(defaults),
    [loaded, ready] = useState(false);
  const [systemKnown, know] = useState(false),
    [systemReduce, reduce] = useState(true),
    [foreground, focus] = useState(AppState.currentState === 'active');
  // Browsers only allow audio after the first tap or key press.
  const [gesture, allow] = useState(Platform.OS !== 'web');
  type PlayerSound = Sound | 'tap2' | 'tap3';
  const players: Record<PlayerSound, AudioPlayer> = {
    cue: useAudioPlayer(cueAsset),
    lot: useAudioPlayer(lotAsset),
    up: useAudioPlayer(upAsset),
    down: useAudioPlayer(downAsset),
    bid: useAudioPlayer(bidAsset),
    tap: useAudioPlayer(tapAsset),
    tap2: useAudioPlayer(tap2Asset),
    tap3: useAudioPlayer(tap3Asset),
  };
  // Two preloaded copies use expo-audio's gapless playlist transition instead of restarting one media element.
  const music = useAudioPlaylist({ sources: [musicAsset, musicAsset], loop: 'all', updateInterval: 1000 });
  const latest = useRef({ players, sound: prefs.Sound, ready: loaded && foreground });
  const tapIndex = useRef(0);
  latest.current = { players, sound: prefs.Sound, ready: loaded && foreground };

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const next = sanitize(await readStored(key), true) ?? sanitize(await readStored(legacyKey), false);
        if (next && live) set(next);
      } catch {
        /* Storage may be unavailable. */
      } finally {
        if (live) ready(true);
      }
    })();
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (live) reduce(v);
      })
      .catch(() => {})
      .finally(() => {
        if (live) know(true);
      });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', reduce);
    const app = AppState.addEventListener('change', (v) => focus(v === 'active'));
    return () => {
      live = false;
      motion.remove();
      app.remove();
    };
  }, []);
  useEffect(() => {
    if (gesture) return;
    const unlock = () => allow(true);
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [gesture]);
  useEffect(() => {
    if (!loaded) return;
    const raw = JSON.stringify(prefs);
    if (Platform.OS === 'web') {
      try {
        localStorage.setItem(key, raw);
      } catch {
        /* Private mode. */
      }
    } else void Store.setItemAsync(key, raw).catch(() => {});
  }, [prefs, loaded]);
  useEffect(() => {
    music.volume = 0.2;
    try {
      if (loaded && prefs.Music && foreground && online && gesture) music.play();
      else music.pause();
    } catch {
      /* Playback can be refused; music is optional. */
    }
  }, [music, prefs.Music, loaded, foreground, online, gesture]);

  const play = useCallback((sound: Sound) => {
    const { players: all, sound: enabled, ready: ok } = latest.current;
    if (!ok || !enabled) return;
    const clickSounds = ['tap', 'tap2', 'tap3'] as const;
    const selected = sound === 'tap' ? clickSounds[tapIndex.current++ % clickSounds.length]! : sound;
    const player = all[selected];
    try {
      void player
        .seekTo(0)
        .then(() => player.play())
        .catch(() => {});
    } catch {
      /* Ignore refused playback. */
    }
  }, []);
  const toggle = useCallback((pref: Pref) => set((p) => ({ ...p, [pref]: !p[pref] })), []);

  // Table events: a cue starts the three-second lot countdown, a bell opens simultaneous bidding,
  // and a knock marks someone else's accepted bid. Local controls play their own tap sounds.
  const last = room?.history.at(-1);
  const phase = room?.phase;
  const a = room?.auction;
  const text =
    phase === 'LOBBY'
      ? (room?.players.length ?? 0) + ' at the table'
      : phase === 'CATEGORY_REVEAL'
        ? 'New category'
        : phase === 'LOT_COUNTDOWN'
          ? 'Bidding begins in three seconds'
        : phase === 'AUCTION_RESOLVED'
          ? last?.reason === 'tossed'
            ? 'Tossed. Everyone passed'
            : last?.price
              ? 'Sold'
              : 'Free claim'
          : phase === 'SHOWCASE'
            ? 'Collections complete'
            : phase === 'AUCTION_ACTIVE'
              ? a?.highBid
                ? 'Bid placed. Timer reset'
                : 'Bidding open'
              : phase === 'VOTING'
                ? 'Voting open'
                : room?.revealedResults
                  ? 'Standings ready'
                  : '';
  const event = [room?.roundId, phase, a?.id, a?.bidSequence, room?.players.length, last?.auctionId].join('/');
  const prior = useRef(''),
    priorLobby = useRef(''),
    priorAuction = useRef<{ id: string; high: number } | null>(null);
  useEffect(() => {
    const lobby = room?.lobby.id ?? '';
    const fresh = priorLobby.current === lobby && prior.current !== event;
    const before = priorAuction.current;
    prior.current = event;
    priorLobby.current = lobby;
    priorAuction.current = a ? { id: a.id, high: a.highBid } : null;
    if (!fresh || !loaded || !foreground || !online || !text) return;
    let sound: Sound | null = phase === 'AUCTION_RESOLVED' && last?.reason === 'tossed' ? 'down' : 'cue';
    if (phase === 'LOT_COUNTDOWN') sound = 'cue';
    if (phase === 'AUCTION_ACTIVE' && a) {
      if (!before || before.id !== a.id || a.bidSequence === 0) sound = 'lot';
      else if (a.highBid > before.high || a.bidSequence > 0) sound = a.highestBidderId === me ? null : 'bid';
      else sound = null;
    }
    if (sound) play(sound);
    if (prefs.Haptics && Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {});
    AccessibilityInfo.announceForAccessibility?.(text);
  }, [event, room?.lobby.id, text, loaded, foreground, online, prefs.Haptics, phase, a, me, play]);

  const still = loaded && systemKnown ? systemReduce || prefs['Reduce motion'] : null;
  const value = useMemo(() => ({ prefs, loaded, toggle, play, still }), [prefs, loaded, toggle, play, still]);
  return <FeedbackContext.Provider value={value}>{children}</FeedbackContext.Provider>;
}

/** The Sound, Music, Haptics and Reduce motion switches. */
export function PreferenceToggles() {
  const { prefs, loaded, toggle } = useFeedback();
  return (
    <View style={s.row}>
      {(Object.keys(defaults) as Pref[]).map((k) => (
        <Button
          key={k}
          disabled={!loaded}
          label={k + (prefs[k] ? ' on' : ' off')}
          selected={prefs[k]}
          onPress={() => toggle(k)}
        />
      ))}
    </View>
  );
}
