import { Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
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
    <View
      style={{
        flex: 1,
        minHeight: 0,
        overflow: 'hidden',
        paddingHorizontal: compact ? 12 : 18,
        paddingBottom: compact ? 4 : 10,
      }}
    >
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{ height: compact ? 6 : 10, marginHorizontal: compact ? -12 : -18, flexDirection: 'row' }}
      >
        {Array.from({ length: 12 }, (_, index) => (
          <View key={index} style={{ flex: 1, backgroundColor: stripeColors[index % stripeColors.length] }} />
        ))}
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingVertical: compact ? 2 : 8,
        }}
      >
        <Text
          accessibilityRole="header"
          style={{
            color: theme.ink,
            fontFamily: fonts.display,
            fontStyle: 'italic',
            fontWeight: '700',
            fontSize: compact ? 20 : 23,
          }}
        >
          Going Once!
        </Text>
        <Button label="Back" onPress={back} />
      </View>

      <View
        style={{
          flex: 1,
          minHeight: 0,
          gap: compact ? 4 : 14,
          width: '100%',
          maxWidth: 520,
          alignSelf: 'center',
        }}
      >
        <View style={{ alignItems: 'center', gap: compact ? 0 : 3 }}>
          <Text style={[s.mono, { letterSpacing: compact ? 1.2 : 1.8, fontSize: compact ? 9 : 11 }]}>
            {mode === 'host' ? 'Raise the first paddle' : 'Your seat is waiting'}
          </Text>
          <Text style={[s.title, { textAlign: 'center', fontSize: compact ? 25 : 34, lineHeight: compact ? 28 : undefined }]}>
            {mode === 'host' ? 'Host the auction' : 'Join the table'}
          </Text>
          <Text style={[s.muted, { textAlign: 'center', maxWidth: 360, fontSize: compact ? 12 : 15, lineHeight: compact ? 14 : undefined }]}>
            {mode === 'host'
              ? compact
                ? 'Pick a look and open the doors.'
                : 'Pick your look, open the doors, and invite the room.'
              : compact
                ? 'Name, code, costume. Take your seat.'
                : 'Bring your best poker face and the four-character lobby code.'}
          </Text>
        </View>

        {status}

        <View style={{ marginRight: compact ? 4 : 7, marginBottom: compact ? 4 : 7 }}>
          <View
            style={{
              position: 'absolute',
              top: compact ? 4 : 7,
              left: compact ? 4 : 7,
              right: compact ? -4 : -7,
              bottom: compact ? -4 : -7,
              backgroundColor: theme.ink,
            }}
          />
          <View
            style={{
              backgroundColor: mode === 'host' ? theme.accent : theme.gold,
              borderWidth: 2,
              borderColor: theme.ink,
              borderStyle: 'dashed',
              padding: compact ? 7 : 16,
              gap: compact ? 5 : 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 8 : 14 }}>
              <View
                style={{
                  width: compact ? 44 : 92,
                  height: compact ? 44 : 92,
                  borderRadius: 50,
                  borderWidth: 3,
                  borderColor: theme.ink,
                  backgroundColor: theme.paper,
                  overflow: 'hidden',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AvatarIcon avatar={selected} size={compact ? 40 : 88} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.mono}>{mode === 'host' ? 'Auctioneer badge' : 'Bidder badge'}</Text>
                <Text numberOfLines={1} style={{ color: theme.ink, fontSize: compact ? 17 : 24, fontWeight: '900', letterSpacing: -0.5 }}>
                  {selected.name}
                </Text>
                {!compact && <Text style={[s.muted, { fontSize: 13 }]}>This little costume comes to life at the table.</Text>}
              </View>
            </View>

            <View style={{ gap: compact ? 2 : 4 }}>
              <Text style={[s.mono, compact && { fontSize: 9 }]}>Guest name</Text>
              <TextInput
                accessibilityLabel="Guest name"
                value={name}
                onChangeText={setName}
                maxLength={20}
                autoCorrect={false}
                placeholder="What should we call you?"
                placeholderTextColor="#6B5A6E"
                style={[
                  s.input,
                  {
                    backgroundColor: theme.paper,
                    ...(compact && { minHeight: 40, paddingHorizontal: 10, paddingVertical: 5, fontSize: 16 }),
                  },
                ]}
              />
            </View>

            {mode === 'join' && (
              <View style={{ gap: compact ? 2 : 4 }}>
                <Text style={[s.mono, compact && { fontSize: 9 }]}>Four-character lobby code</Text>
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
                      minHeight: compact ? 40 : 48,
                      paddingVertical: compact ? 4 : 12,
                      fontSize: compact ? 22 : 28,
                      fontWeight: '900',
                      letterSpacing: compact ? 8 : 10,
                    },
                  ]}
                />
              </View>
            )}
          </View>
        </View>

        <Text style={[s.mono, { textAlign: 'center', letterSpacing: compact ? 1 : 1.5, fontSize: compact ? 9 : 11 }]}>Pick your costumed critter</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: compact ? 3 : 4 }}>
          {avatarIds.map((id, index) => {
            const choice = avatar(id);
            const on = id === avatarId;
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityLabel={choice.name}
                accessibilityState={{ selected: on }}
                hitSlop={compact ? 5 : 0}
                onPress={() => {
                  play('tap');
                  setAvatar(id);
                }}
                style={({ pressed }) => ({
                  width: compact ? 34 : 49,
                  height: compact ? 34 : 49,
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
                <AvatarIcon avatar={choice} size={compact ? 31 : 45} animate={on} />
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
      </View>
    </View>
  );
}
