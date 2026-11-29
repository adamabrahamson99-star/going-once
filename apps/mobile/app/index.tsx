import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Image,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Share,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LiveTable } from '../components/LiveTable';

import Constants from 'expo-constants';
import * as Clipboard from 'expo-clipboard';
import * as SecureStore from 'expo-secure-store';
import { avatarIds, type Command, type PublicSnapshot } from '@going-once/shared';
import { connectGuest } from '../services/multiplayer';
import { TableFeedback } from '../components/TableFeedback';
import { GameExtras } from '../components/GameExtras';
import { avatars } from '../components/avatars';
import { RoundEnd } from '../components/RoundEnd';
import { AuctionDock } from '../components/AuctionDock';
import { LobbyEditor } from '../components/LobbySettings';
import { Button, Card, Field, styles as s } from '../components/table';

type Connection = Awaited<ReturnType<typeof connectGuest>>;
const avatarFor = (id: string) => avatars[avatarIds.indexOf(id)] ?? avatars[0]!;
const errors: Record<string, string> = {
  INELIGIBLE_CONTENT:
    'The selected packs need more eligible categories or items. Choose other settings or import a catalog.',
  ALREADY_VOTED: 'Your vote is already locked.',
  INVALID_TARGET: 'Choose another eligible player.',
  VOTING_INCOMPLETE: 'Waiting for all required votes.',
  INVALID_CODE: 'Check the four-character lobby code.',
  LOBBY_FULL: 'All eight seats are taken.',
  INVALID_PHASE: 'This action is unavailable in the current phase.',
  STALE_ACTION: 'The table changed. Check the latest state and try again.',
  NOT_TURN: 'It is another player’s turn.',
  UNAUTHORIZED: 'Your seat is unavailable.',
  NOT_HOST: 'Only the host can do that.',
};
const profileKey = 'going-once.profile';
const api =
  process.env.EXPO_PUBLIC_API_URL ??
  (__DEV__ ? 'http://' + (Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost') + ':3000' : '');
export default function Home() {
  const [mode, setMode] = useState<'home' | 'host' | 'join'>('home'),
    [name, setName] = useState(''),
    [avatar, setAvatar] = useState(avatarIds[0]!);
  const [code, setCode] = useState(''),
    [online, setOnline] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [attempt, retry] = useState(0);
  const [room, setRoom] = useState<PublicSnapshot | null>(null),
    [me, setMe] = useState(''),
    [avatarOpen, pickAvatar] = useState(false),
    [editing, edit] = useState(false);
  const [time, setTime] = useState(Date.now()),
    offset = useRef(0),
    active = useRef(''),
    snapshots = useRef(new Map<string, PublicSnapshot>()),
    conn = useRef<Connection | null>(null),
    pending = useRef(false);
  function choose(id: string, player: string) {
    active.current = id;
    setMe(player);
    setRoom(snapshots.current.get(id) ?? null);
    edit(false);
    pickAvatar(false);
    setMode('home');
  }
  useEffect(() => {
    let live = true;
    let suspended = false;
    let client: Connection | undefined;
    if (Platform.OS !== 'web')
      void SecureStore.getItemAsync(profileKey)
        .then((raw) => {
          if (live && raw) {
            const p = JSON.parse(raw);
            setName(p.name);
            setAvatar(p.avatar);
          }
        })
        .catch(() => {});
    const start = () => {
      if (!api) {
        setError('Set EXPO_PUBLIC_API_URL to the game server.');
        return;
      }
      void connectGuest(api, {
        snapshot: (snap) => {
          if (!live) return;
          snapshots.current.set(snap.lobby.id, snap);
          offset.current = snap.serverTime - Date.now();
          setTime(snap.serverTime);
          if (active.current === snap.lobby.id) setRoom(snap);
        },
        ready: (members, forfeited) => {
          if (!live || suspended) return;
          setOnline(true);
          setError('');
          const seat = members.find((m) => m.lobbyId === active.current) ?? members[0];
          if (seat) choose(seat.lobbyId, seat.playerId);
          else if (active.current) choose('', '');
          if (forfeited.length) setError('Your previous seat was forfeited.');
        },
        removed: (id) => {
          snapshots.current.delete(id);
          if (live && id === active.current) {
            choose('', '');
            setError('You have left the lobby.');
          }
        },
        offline: () => {
          if (live) setOnline(false);
        },
        error: (msg) => {
          if (live) setError(msg);
        },
      })
        .then((c) => {
          client = c;
          if (live && !suspended) conn.current = c;
          else c.close();
        })
        .catch(() => {
          if (live) setError('Could not reach the game server. Check your connection and retry.');
        });
    };
    start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        suspended = true;
        conn.current = null;
        client?.close();
        setOnline(false);
        return;
      }
      if (live) {
        setOnline(false);
        retry((v) => v + 1);
      }
    });
    return () => {
      live = false;
      subscription.remove();
      client?.close();
      conn.current = null;
    };
  }, [attempt]);
  useEffect(() => {
    if (!room?.auction?.deadline) return;
    const id = setInterval(() => setTime(Date.now() + offset.current), 250);
    return () => clearInterval(id);
  }, [room?.auction?.deadline]);
  async function command(event: Command, payload: unknown, extra: Record<string, string> = {}) {
    if (!conn.current || !online || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const ack = await conn.current.send(event, {
        actionId: conn.current.newActionId(),
        ...(active.current ? { lobbyId: active.current } : {}),
        ...extra,
        payload,
      });
      if (!ack.ok) throw Error(errors[ack.errorCode ?? ''] ?? ack.errorCode ?? 'Action failed');
      if ((event === 'lobby:create' || event === 'lobby:join') && ack.lobbyId && ack.playerId) {
        choose(ack.lobbyId, ack.playerId);
        if (Platform.OS !== 'web')
          await SecureStore.setItemAsync(profileKey, JSON.stringify({ name, avatar }));
      }
      if (event === 'lobby:updateSettings') edit(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Connection interrupted.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const locked = !online || busy,
    host = !!room && room.lobby.hostId === me,
    a = room?.auction;
  const player = (id: string | null) => room?.players.find((p) => p.id === id);
  const mine = player(me),
    lobby = room?.phase === 'LOBBY';
  const deadline = a?.deadline ?? null,
    expired = deadline !== null && time >= deadline;
  function play(amount?: number) {
    if (a && room?.gameId && room.roundId)
      void command(
        amount === undefined ? 'auction:pass' : 'auction:bid',
        amount === undefined ? {} : { amount },
        { gameId: room.gameId, roundId: room.roundId, auctionId: a.id, turnId: a.turnId },
      );
  }
  function leave() {
    if (!room) return;
    if (lobby || room.phase === 'GAME_RESULTS') void command('lobby:leave', {});
    else if (Platform.OS === 'web') {
      if (window.confirm('Leave this game and forfeit your place?')) void command('lobby:leave', {});
    } else
      Alert.alert('Leave this game?', 'Leaving forfeits your place in the standings.', [
        { text: 'Stay' },
        { text: 'Leave', onPress: () => void command('lobby:leave', {}) },
      ]);
  }
  const bidding = room && ['CATEGORY_REVEAL', 'AUCTION_ACTIVE', 'AUCTION_RESOLVED'].includes(room.phase);
  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {room && !lobby && !bidding && (
          <View style={{ paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#202436' }}>
            <Text accessibilityRole="header" style={s.text}>
              Category · {room.categoryName}
            </Text>
            {a && <Text style={s.money}>On the block · {a.itemName}</Text>}
          </View>
        )}
        {bidding && room ? (
          <>
            <TableFeedback room={room} online={online} compact />
            <LiveTable
              room={room}
              me={me}
              time={time}
              leave={leave}
              locked={locked}
              message={!online ? 'Reconnecting?' : error}
            />
          </>
        ) : (
          <View style={{ flex: 1, padding: 10, gap: 5, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
            <Text accessibilityRole="header" style={s.title}>
              {room
                ? lobby
                  ? 'Your lobby'
                  : room.phase === 'SHOWCASE'
                    ? 'Collection showcase'
                    : 'Your table'
                : 'Going Once'}
            </Text>
            <TableFeedback room={room} online={online} compact={!!room || mode !== 'home'} />

            {!online && (
              <Card>
                <Text style={s.text}>Connecting to the game server…</Text>
                <Button label="Reconnect" onPress={() => retry((v) => v + 1)} />
              </Card>
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={s.error}>
                {error}
              </Text>
            )}
            {!room && mode === 'home' && (
              <Card>
                <Text style={s.text}>Bid with friends to build the best collection.</Text>
                <Button selected label="Host a game" onPress={() => setMode('host')} />
                <Button label="Join a game" onPress={() => setMode('join')} />
              </Card>
            )}
            {!room && mode !== 'home' && (
              <Card>
                <Field label="Guest name" value={name} change={setName} max={20} />
                <Button
                  label={avatarFor(avatar).name + ' · Change avatar'}
                  onPress={() => pickAvatar(!avatarOpen)}
                />
                <View style={s.row}>
                  {avatarOpen &&
                    avatarIds.map((id) => (
                      <Pressable
                        key={id}
                        accessibilityRole="button"
                        accessibilityLabel={avatarFor(id).name}
                        accessibilityState={{ selected: avatar === id }}
                        onPress={() => {
                          setAvatar(id);
                          pickAvatar(false);
                        }}
                        style={{
                          padding: 4,
                          borderWidth: 2,
                          borderRadius: 8,
                          borderColor: avatar === id ? '#A78BFA' : 'transparent',
                        }}
                      >
                        <Image source={avatarFor(id).source} style={{ width: 44, height: 44 }} />
                      </Pressable>
                    ))}
                </View>
                {mode === 'join' && (
                  <Field label="Lobby code" value={code} change={(v) => setCode(v.toUpperCase())} max={4} />
                )}
                <Button
                  label={mode === 'host' ? 'Create lobby' : 'Join lobby'}
                  selected
                  disabled={locked || !name.trim() || (mode === 'join' && !/^[A-Z0-9]{4}$/.test(code))}
                  onPress={() =>
                    void command(mode === 'host' ? 'lobby:create' : 'lobby:join', {
                      name: name.trim(),
                      avatarId: avatar,
                      ...(mode === 'join' ? { code } : {}),
                    })
                  }
                />
                <Button label="Back" onPress={() => setMode('home')} />
              </Card>
            )}
            {room && lobby && !editing && (
              <>
                <Card>
                  <View style={s.row}>
                    <Text selectable style={s.title}>
                      {room.lobby.code}
                    </Text>
                    <Button
                      label="Copy code"
                      onPress={() =>
                        void Clipboard.setStringAsync(room.lobby.code).catch(() =>
                          setError('Could not copy the code.'),
                        )
                      }
                    />
                    <Button
                      label="Share code"
                      onPress={() =>
                        void Share.share({ message: 'Join Going Once with code ' + room.lobby.code }).catch(
                          () => setError('Could not share the code.'),
                        )
                      }
                    />
                  </View>
                </Card>
                <Card>
                  <Text style={s.text}>Players · {room.players.length}/8</Text>
                  <View style={s.row}>
                    {room.players.map((p) => (
                      <View key={p.id} style={{ width: '47%' }}>
                        <Text numberOfLines={1} style={s.text}>
                          <Image source={avatarFor(p.avatarId).source} style={{ width: 28, height: 28 }} />{' '}
                          {p.name}
                          {p.id === me ? ' (you)' : ''}
                          {p.id === room.lobby.hostId ? ' · Host' : ''} · {p.status}
                        </Text>
                      </View>
                    ))}
                  </View>
                  {room.players.length < 8 && (
                    <Text style={s.muted}>{8 - room.players.length} open seats</Text>
                  )}
                </Card>
                <Card>
                  <Text style={s.text}>
                    ${room.settings.budget} each · {room.settings.slots} slots · {room.settings.rounds}{' '}
                    round(s)
                  </Text>
                  <Text style={s.muted}>
                    Timer {room.settings.turnSeconds === null ? 'off' : room.settings.turnSeconds + 's'} ·
                    Voting {room.settings.votingEnabled ? 'on' : 'off'} ·{' '}
                    {room.settings.enabledPackSlugs.join(', ')}
                  </Text>
                  {host && <Button label="Edit settings" onPress={() => edit(true)} />}
                </Card>
                {host ? (
                  <Button
                    selected
                    label="Start game"
                    disabled={
                      locked || editing || room.players.filter((p) => p.status === 'connected').length < 2
                    }
                    onPress={() => void command('game:start', {})}
                  />
                ) : (
                  <Text style={s.muted}>Waiting for the host to start.</Text>
                )}
              </>
            )}
            {room && editing && lobby && (
              <ScrollView keyboardShouldPersistTaps="handled">
                <LobbyEditor
                  initial={room.settings}
                  busy={locked}
                  save={(v) => void command('lobby:updateSettings', v)}
                />
                <Button label="Cancel" onPress={() => edit(false)} />
                {room.players
                  .filter((p) => p.id !== me)
                  .map((p) => (
                    <Button
                      key={p.id}
                      label={'Remove ' + p.name}
                      onPress={() => void command('lobby:kick', { targetPlayerId: p.id })}
                    />
                  ))}
              </ScrollView>
            )}
            {room && !lobby && room.phase !== 'ABANDONED' && (
              <RoundEnd
                room={room}
                key={room.roundId}
                me={me}
                host={host}
                locked={locked}
                send={(event, payload) =>
                  void command(event, payload, { gameId: room.gameId!, roundId: room.roundId! })
                }
              />
            )}
            {room?.phase === 'ABANDONED' && <Text style={s.text}>Game abandoned</Text>}
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }}>
              <GameExtras room={room} home={!room && mode === 'home'} />
            </ScrollView>
            {room && <Button label="Leave table" disabled={locked} onPress={leave} />}
          </View>
        )}
        {a && a.activePlayerId === me && mine && (
          <AuctionDock
            key={a.turnId}
            high={a.highBid}
            balance={mine.balance ?? 0}
            locked={locked || expired}
            play={play}
          />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
