import { useState } from 'react';
import { Text, View } from 'react-native';
import { rules, type Command, type PublicSnapshot } from '@going-once/shared';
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
  const [detail, inspect] = useState<string | null>(null);
  const eligible = room.players.filter((p) => p.status !== 'departed');
  const vote = room.voting;
  const results = room.revealedResults;
  const name = (id: string) => room.players.find((p) => p.id === id)?.name;
  if (results) {
    const final = room.phase === 'GAME_RESULTS';
    const rows = [...results.players].sort((a, b) =>
      final ? (a.overallRank ?? 99) - (b.overallRank ?? 99) : (a.rank ?? 99) - (b.rank ?? 99),
    );
    const selected = rows.find((p) => p.playerId === detail);
    return (
      <Card>
        <Text style={s.money}>{final ? 'Final standings' : 'Round results'}</Text>
        {rows.map((p) => (
          <Text
            key={p.playerId}
            onPress={() => inspect(detail === p.playerId ? null : p.playerId)}
            style={s.text}
          >
            #{(final ? p.overallRank : p.rank) ?? '?'} {name(p.playerId)} · {p.score} round · {p.total} total
          </Text>
        ))}
        {selected && (
          <Text style={s.muted}>
            {selected.base} item points + {selected.bonus} for {selected.votes}{' '}
            {selected.votes === 1 ? 'vote' : 'votes'} + {selected.money} leftover dollars ·{' '}
            {selected.items.map((i) => i.name + ' ' + i.rating).join(', ')}
          </Text>
        )}
        {host && (
          <Button
            label={final ? 'Return to lobby' : 'Start next round'}
            disabled={locked}
            onPress={() => send(final ? 'game:rematch' : 'round:start', {})}
          />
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
        <View style={s.row}>
          {!vote.mySubmitted &&
            vote.requiredCount > 0 &&
            eligible
              .filter((p) => p.id !== me)
              .map((p) => (
                <Button key={p.id} label={p.name} selected={choice === p.id} onPress={() => choose(p.id)} />
              ))}
        </View>
        {target && <Text style={s.muted}>{target.collection.map((x) => x.itemName).join(', ')}</Text>}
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
        {room.players.map((p) => (
          <Button key={p.id} label={p.name} selected={detail === p.id} onPress={() => inspect(p.id)} />
        ))}
      </View>
      <Text style={s.muted}>
        {room.players
          .find((p) => p.id === (detail ?? me))
          ?.collection.map((x) => x.itemName + ' $' + x.price)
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
