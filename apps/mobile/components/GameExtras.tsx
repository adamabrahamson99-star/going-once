import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import type { PublicSnapshot } from '@going-once/shared';
import { Button, Card, styles as s } from './table';

type Summary = { id: string; date: string; standings: string[] };
const key = 'going-once.final-games.v1';
export function GameExtras({
  room,
  home,
  panel: controlled,
}: {
  room: PublicSnapshot | null;
  home: boolean;
  /** When set, the parent picks the open panel and the panel buttons are hidden. */
  panel?: string;
}) {
  const [games, save] = useState<Summary[]>([]),
    [ready, setReady] = useState(false),
    [error, fail] = useState('');
  const [panel, open] = useState(''),
    [selected, select] = useState('');
  const card = useRef<React.ComponentRef<typeof View>>(null),
    writes = useRef(Promise.resolve());
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(key)
      .then((raw) => {
        const data: unknown = JSON.parse(raw ?? '[]');
        if (live && Array.isArray(data))
          save(
            data
              .filter(
                (g) =>
                  g &&
                  typeof g.id === 'string' &&
                  typeof g.date === 'string' &&
                  Array.isArray(g.standings) &&
                  g.standings.every((x: unknown) => typeof x === 'string'),
              )
              .slice(0, 20),
          );
      })
      .catch(() => fail('Could not read recent games.'))
      .finally(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
    };
  }, []);
  function persist(next: Summary[]) {
    save(next);
    writes.current = writes.current
      .then(() => AsyncStorage.setItem(key, JSON.stringify(next)))
      .catch(() => fail('Could not save recent games.'));
  }
  useEffect(() => {
    if (
      !ready ||
      room?.phase !== 'GAME_RESULTS' ||
      !room.revealedResults ||
      !room.gameId ||
      games.some((g) => g.id === room.gameId)
    )
      return;
    const standings = [...room.revealedResults.players]
      .sort((a, b) => (a.overallRank ?? 99) - (b.overallRank ?? 99))
      .map(
        (p) =>
          (p.overallRank ? '#' + p.overallRank : 'Forfeited') +
          '  ' +
          (room.players.find((m) => m.id === p.playerId)?.name ?? 'Guest') +
          '  ·  ' +
          p.total +
          ' points',
      );
    persist(
      [{ id: room.gameId, date: new Date(room.serverTime).toISOString(), standings }, ...games].slice(0, 20),
    );
  }, [room, ready, games]);
  const final = room?.phase === 'GAME_RESULTS';
  const game = games.find((g) => g.id === (final ? room?.gameId : selected));
  async function share() {
    if (!game) return;
    try {
      if (Platform.OS === 'web') {
        const canvas = document.createElement('canvas');
        canvas.width = 760;
        canvas.height = 130 + 58 * game.standings.length;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw Error();
        ctx.fillStyle = '#202436';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 40px sans-serif';
        ctx.fillText('Going Once · Final standings', 32, 65);
        ctx.font = '28px sans-serif';
        game.standings.forEach((line, i) => ctx.fillText(line, 32, 130 + i * 58, 690));
        const link = document.createElement('a');
        link.download = 'going-once-results.png';
        link.href = canvas.toDataURL();
        link.click();
      } else {
        if (!(await Sharing.isAvailableAsync())) throw Error();
        const uri = await captureRef(card, { format: 'png', result: 'tmpfile' });
        try {
          await Sharing.shareAsync(uri, { mimeType: 'image/png' });
        } finally {
          releaseCapture(uri);
        }
      }
    } catch {
      fail('Could not share this result image.');
    }
  }
  const current = controlled ?? panel;
  if (!home && !final) return null;
  return (
    <View style={{ gap: 8 }}>
      {home && controlled === undefined && (
        <View style={s.row}>
          {['How to play', 'Recent games'].map((label) => (
            <Button
              key={label}
              label={label}
              onPress={() => {
                open(panel === label ? '' : label);
                select('');
              }}
            />
          ))}
        </View>
      )}
      {home && current === 'How to play' && (
        <Card>
          <Text style={s.text}>
            Each lot opens with a 3-second countdown, then everyone may bid at once. The first bid starts
            the lobby timer, and every accepted higher bid resets it. Drop Out removes you from that lot
            permanently. If everyone drops out before any bid, the item is tossed and the lobby spends one
            of its 3 shared passes for the round. Only the highest bidder pays when the timer expires.
          </Text>
          <Text style={s.text}>
            Each item has a hidden rating. Your score is your items’ ratings, plus 25 points for every vote
            your collection gets, plus  = 1 point for money you didn’t spend. Voting happens with 3 or more
            players. The highest combined score wins.
          </Text>
        </Card>
      )}
      {home && current === 'Recent games' && (
        <Card>
          {games.length === 0 ? (
            <Text style={s.text}>No completed games on this device yet.</Text>
          ) : (
            games.map((g) => (
              <Button
                key={g.id}
                label={new Date(g.date).toLocaleString() + ' · ' + g.standings[0]}
                onPress={() => select(g.id)}
              />
            ))
          )}
          {games.length > 0 && (
            <Button
              label="Clear local history"
              onPress={() => {
                persist([]);
                select('');
              }}
            />
          )}
        </Card>
      )}
      {game && final && <Button label="View share card" onPress={() => select(game.id)} />}
      {game && ((final && selected === game.id) || (!final && current === 'Recent games')) && (
        <>
          <View ref={card} collapsable={false} style={s.card}>
            <Text style={s.title}>Going Once</Text>
            <Text style={s.muted}>Final standings</Text>
            {game.standings.map((line, i) => (
              <Text key={i} style={s.text}>
                {line}
              </Text>
            ))}
          </View>
          <Button label="Share result image" onPress={() => void share()} />
        </>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
    </View>
  );
}
