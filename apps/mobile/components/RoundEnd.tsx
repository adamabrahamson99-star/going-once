import { useState } from 'react';
import { Text, View } from 'react-native';
import type { Command, PublicSnapshot } from '@going-once/shared';
import { Button, Card, styles as s } from './table';

type Props = {
  room: PublicSnapshot;
  me: string;
  host: boolean;
  locked: boolean;
  send: (event: Command, payload: Record<string, string>) => void;
};

export function RoundEnd({ room, me, host, locked, send }: Props) {
  const [choice, choose] = useState<string | null>(null);
  const [visible, setVisible] = useState(1);
  const eligible = room.players.filter((p) => p.status !== 'departed');
  const vote = room.voting;
  const results = room.revealedResults;
  const name = (id: string) => room.players.find((p) => p.id === id)?.name;
  if (results) {
    const final = room.phase === 'GAME_RESULTS';
    const ranks = [...new Set(results.players.map((p) => (final ? p.overallRank : p.rank)))].sort(
      (a, b) => (b ?? Infinity) - (a ?? Infinity),
    );
    return (
      <Card>
        <Text style={s.title}>{final ? 'Final standings' : 'Round results'}</Text>
        {ranks.slice(0, visible).map((rank) => (
          <View key={rank ?? 'out'}>
            <Text style={s.money}>
              {rank === null ? 'Forfeited' : rank === 1 ? 'First place' : 'Place ' + rank}
            </Text>
            {results.players
              .filter((p) => (final ? p.overallRank : p.rank) === rank)
              .map((p) => (
                <View key={p.playerId}>
                  <Text style={s.text}>
                    {name(p.playerId)} ? {p.total} overall points
                  </Text>
                  <Text style={s.muted}>
                    Round {p.rank === null ? 'unranked' : '#' + p.rank} ? {p.base} base + {p.bonus} bonus (
                    {p.votes} votes) = {p.score}
                  </Text>
                  <Text style={s.muted}>
                    Overall {p.overallRank === null ? 'unranked' : '#' + p.overallRank}
                  </Text>
                  {p.items.map((item) => (
                    <Text key={item.name} style={s.text}>
                      {item.name} ? {item.rating}
                    </Text>
                  ))}
                </View>
              ))}
          </View>
        ))}
        {visible < ranks.length ? (
          <Button label="Reveal next place" onPress={() => setVisible(visible + 1)} />
        ) : (
          host && (
            <Button
              label={final ? 'Return to lobby' : 'Start next round'}
              disabled={locked}
              onPress={() => send(final ? 'game:rematch' : 'round:start', {})}
            />
          )
        )}
      </Card>
    );
  }
  if (vote) {
    const target = eligible.find((p) => p.id === choice && p.id !== me);
    return (
      <Card>
        <Text style={s.title}>Vote for a collection</Text>
        <Text style={s.muted}>
          {vote.submittedCount} of {vote.requiredCount} votes submitted
        </Text>
        {vote.mySubmitted && <Text style={s.text}>Your vote is locked.</Text>}
        {!vote.mySubmitted &&
          vote.requiredCount > 0 &&
          eligible
            .filter((p) => p.id !== me)
            .map((p) => (
              <Button key={p.id} label={p.name} selected={choice === p.id} onPress={() => choose(p.id)} />
            ))}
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
  const open = room.settings.votingEnabled && eligible.length >= 2;
  return (
    <Card>
      <Text style={s.text}>Compare the completed collections.</Text>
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
