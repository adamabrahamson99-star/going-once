import { useState } from 'react';
import { Text, View } from 'react-native';
import { lobbySettingsSchema, type LobbySettings } from '@going-once/shared';
import { Button, Card, Field, styles as s } from './table';
export function LobbyEditor({
  initial,
  save,
  busy,
}: {
  initial: LobbySettings;
  save: (v: LobbySettings) => void;
  busy: boolean;
}) {
  const [draft, set] = useState(initial),
    [budget, setBudget] = useState(String(initial.budget));
  const result = lobbySettingsSchema.safeParse({
    ...draft,
    budget: /^\d+$/.test(budget) ? Number(budget) : 0,
  });
  function choices<T extends string | number | null>(
    title: string,
    options: readonly T[],
    value: T,
    select: (v: T) => void,
  ) {
    const next = options[(options.indexOf(value) + 1) % options.length]!;
    return <Button label={title + ' \u00b7 ' + (value ?? 'No Timer')} onPress={() => select(next)} />;
  }
  return (
    <Card>
      <Text style={s.text}>Table settings</Text>

      <Field numeric label="Budget per player ($1–1000)" value={budget} change={setBudget} />
      <View style={s.row}>
        {choices('Slots', [3, 4, 5, 6, 7, 8, 9, 10], draft.slots, (v) => set({ ...draft, slots: v }))}
        {choices('Timer (sec)', [null, 30, 60] as const, draft.turnSeconds, (v) =>
          set({ ...draft, turnSeconds: v }),
        )}
        {choices('Rounds', [1, 2, 3] as const, draft.rounds, (v) => set({ ...draft, rounds: v }))}
        <Button
          label={draft.votingEnabled ? 'Voting on' : 'Voting off'}
          selected={draft.votingEnabled}
          onPress={() => set({ ...draft, votingEnabled: !draft.votingEnabled })}
        />
      </View>
      <Text style={s.muted}>Free theme packs</Text>
      <View style={s.row}>
        {['sports', 'entertainment', 'food-drink'].map((slug, i) => {
          const enabled = draft.enabledPackSlugs.includes(slug);
          return (
            <Button
              key={slug}
              label={['Sports', 'Entertainment', 'Food & Drink'][i]!}
              selected={enabled}
              onPress={() =>
                set({
                  ...draft,
                  enabledPackSlugs: enabled
                    ? draft.enabledPackSlugs.filter((x) => x !== slug)
                    : [...draft.enabledPackSlugs, slug],
                })
              }
            />
          );
        })}
      </View>
      <Button
        label="Save settings"
        selected
        disabled={busy || !result.success || !draft.enabledPackSlugs.length}
        onPress={() => {
          if (result.success) save(result.data);
        }}
      />
    </Card>
  );
}
