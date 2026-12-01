import { Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { AvatarIcon } from './AvatarIcon';
import type { AvatarOption } from './avatars';
import { useFeedback } from './feedback';
import { Button, fonts, styles as s, theme } from './table';
import type { ReactNode } from 'react';

const stripeColors = [theme.accent, theme.gold, theme.mint, theme.paper];

/** A playful, marquee-themed guest gate shared by hosting and joining. */
export function GuestSetup({
  mode,
  name,
  setName,
  code,
  setCode,
  avatarId,
  setAvatar,
  avatarIds,
  avatar,
  locked,
  status,
  submit,
  back,
}: {
  mode: 'host' | 'join';
  name: string;
  setName: (value: string) => void;
  code: string;
  setCode: (value: string) => void;
  avatarId: string;
  setAvatar: (value: string) => void;
  avatarIds: readonly string[];
  avatar: (id: string) => AvatarOption;
  locked: boolean;
  status: ReactNode;
  submit: () => void;
  back: () => void;
}) {
  const { play } = useFeedback();
  const { height } = useWindowDimensions();
  const compact = height < 700;
  const selected = avatar(avatarId);
  const valid = !!name.trim() && (mode === 'host' || /^[A-Z0-9]{4}$/.test(code));

  return (
    <View style={{ flex: 1, minHeight: 0, paddingHorizontal: 18, paddingBottom: 10 }}>
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{ height: 10, marginHorizontal: -18, flexDirection: 'row' }}
      >
        {Array.from({ length: 12 }, (_, index) => (
          <View key={index} style={{ flex: 1, backgroundColor: stripeColors[index % stripeColors.length] }} />
        ))}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 }}>
        <Text
          accessibilityRole="header"
          style={{ color: theme.ink, fontFamily: fonts.display, fontStyle: 'italic', fontWeight: '700', fontSize: 23 }}
        >
          Going Once!
        </Text>
        <Button label="Back" onPress={back} />
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 14, gap: compact ? 10 : 14, width: '100%', maxWidth: 520, alignSelf: 'center' }}
      >
        <View style={{ alignItems: 'center', gap: 3 }}>
          <Text style={[s.mono, { letterSpacing: 1.8 }]}>{mode === 'host' ? 'Raise the first paddle' : 'Your seat is waiting'}</Text>
          <Text style={[s.title, { textAlign: 'center', fontSize: compact ? 29 : 34 }]}>
            {mode === 'host' ? 'Host the auction' : 'Join the table'}
          </Text>
          <Text style={[s.muted, { textAlign: 'center', maxWidth: 360 }]}>
            {mode === 'host'
              ? 'Pick your look, open the doors, and invite the room.'
              : 'Bring your best poker face and the four-character lobby code.'}
          </Text>
        </View>

        {status}

        <View style={{ marginRight: 7, marginBottom: 7 }}>
          <View style={{ position: 'absolute', top: 7, left: 7, right: -7, bottom: -7, backgroundColor: theme.ink }} />
          <View
            style={{
              backgroundColor: mode === 'host' ? theme.accent : theme.gold,
              borderWidth: 2,
              borderColor: theme.ink,
              borderStyle: 'dashed',
              padding: compact ? 12 : 16,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View
                style={{
                  width: compact ? 76 : 92,
                  height: compact ? 76 : 92,
                  borderRadius: 50,
                  borderWidth: 3,
                  borderColor: theme.ink,
                  backgroundColor: theme.paper,
                  overflow: 'hidden',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AvatarIcon avatar={selected} size={compact ? 72 : 88} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.mono}>{mode === 'host' ? 'Auctioneer badge' : 'Bidder badge'}</Text>
                <Text numberOfLines={2} style={{ color: theme.ink, fontSize: compact ? 20 : 24, fontWeight: '900', letterSpacing: -0.5 }}>
                  {selected.name}
                </Text>
                <Text style={[s.muted, { fontSize: 13 }]}>This little costume comes to life at the table.</Text>
              </View>
            </View>

            <View style={{ gap: 4 }}>
              <Text style={s.mono}>Guest name</Text>
              <TextInput
                accessibilityLabel="Guest name"
                value={name}
                onChangeText={setName}
                maxLength={20}
                autoCorrect={false}
                placeholder="What should we call you?"
                placeholderTextColor="#6B5A6E"
                style={[s.input, { backgroundColor: theme.paper }]}
              />
            </View>

            {mode === 'join' && (
              <View style={{ gap: 4 }}>
                <Text style={s.mono}>Four-character lobby code</Text>
                <TextInput
                  accessibilityLabel="Lobby code"
                  value={code}
                  onChangeText={(value) => setCode(value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  maxLength={4}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  placeholder="AB12"
                  placeholderTextColor="#6B5A6E"
                  style={[
                    s.input,
                    {
                      backgroundColor: theme.paper,
                      textAlign: 'center',
                      fontFamily: fonts.mono,
                      fontSize: 28,
                      fontWeight: '900',
                      letterSpacing: 10,
                    },
                  ]}
                />
              </View>
            )}
          </View>
        </View>

        <Text style={[s.mono, { textAlign: 'center', letterSpacing: 1.5 }]}>Pick your costumed critter</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4 }}>
          {avatarIds.map((id, index) => {
            const choice = avatar(id);
            const on = id === avatarId;
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityLabel={choice.name}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  play('tap');
                  setAvatar(id);
                }}
                style={({ pressed }) => ({
                  width: compact ? 43 : 49,
                  height: compact ? 43 : 49,
                  borderRadius: 25,
                  borderWidth: on ? 3 : 1.5,
                  borderColor: theme.ink,
                  backgroundColor: stripeColors[index % stripeColors.length],
                  overflow: 'hidden',
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: pressed ? 0.72 : 1,
                  transform: [{ rotate: (index % 2 ? 1.5 : -1.5) + 'deg' }],
                })}
              >
                <AvatarIcon avatar={choice} size={compact ? 39 : 45} animate={on} />
              </Pressable>
            );
          })}
        </View>

        <Button
          selected
          disabled={locked || !valid}
          label={mode === 'host' ? 'Open the auction' : 'Take your seat'}
          onPress={submit}
        />
      </ScrollView>
    </View>
  );
}
