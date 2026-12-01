import { Animated, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import type { ReactNode } from 'react';
import { useFeedback, type Sound } from './feedback';

/** Marquee theme tokens (owner-selected 2026-11-29). */
export const theme = {
  ink: '#21152C',
  paper: '#FFECC9',
  accent: '#FE704E',
  gold: '#FFC943',
  mint: '#7FC8A9',
  stripe: '#FFE2A5',
  zebra: '#FFDF9E',
  error: '#9B1C1C',
};
export const fonts = {
  display: Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' }),
  mono: Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    default: 'ui-monospace, Consolas, monospace',
  }),
};

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.paper },
  page: { padding: 20, gap: 16, width: '100%', maxWidth: 600, alignSelf: 'center' },
  title: { color: theme.ink, fontSize: 32, fontWeight: '900', letterSpacing: -1 },
  text: { color: theme.ink, fontSize: 17 },
  muted: { color: theme.ink, fontSize: 15, opacity: 0.8 },
  mono: {
    color: theme.ink,
    fontFamily: fonts.mono,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  money: { color: theme.ink, fontWeight: '900', fontSize: 24, fontVariant: ['tabular-nums'] },
  card: { borderColor: theme.ink, borderWidth: 1.5, borderRadius: 8, padding: 10, gap: 5 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  input: {
    backgroundColor: theme.paper,
    borderColor: theme.ink,
    borderWidth: 1.5,
    borderRadius: 8,
    color: theme.ink,
    padding: 12,
    fontSize: 18,
    minHeight: 48,
  },
  button: {
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: theme.ink,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  selected: { backgroundColor: theme.ink },
  label: { color: theme.ink, fontWeight: '700', fontSize: 16, textAlign: 'center' },
  dark: { color: theme.paper },
  dock: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 10, backgroundColor: theme.paper, gap: 10 },
  error: { color: theme.error, fontSize: 15, fontWeight: '700' },
});
export function Button({
  label,
  onPress,
  disabled = false,
  selected = false,
  flex,
  accessibilityLabel,
  sound = 'tap',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
  flex?: number;
  accessibilityLabel?: string;
  /** Defaults to a playful click. Use false when the action already plays a more specific cue. */
  sound?: Sound | false;
}) {
  const { play } = useFeedback();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={() => {
        if (sound) play(sound);
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        selected && styles.selected,
        flex !== undefined && { flex },
        { opacity: disabled ? 0.45 : pressed ? 0.78 : 1 },
      ]}
    >
      <Text style={[styles.label, selected && styles.dark]}>{label}</Text>
    </Pressable>
  );
}
export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}
/** "Going Once!" header rule with a right-hand label and an optional Leave button. */
export function Masthead({ label, leave, locked }: { label: string; leave?: () => void; locked?: boolean }) {
  const narrow = useWindowDimensions().width < 360;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        borderBottomWidth: 2,
        borderColor: theme.ink,
        paddingBottom: 6,
      }}
    >
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={{ flexShrink: 0, color: theme.ink, fontFamily: fonts.display, fontStyle: 'italic', fontWeight: '700', fontSize: narrow ? 19 : 23 }}
      >
        Going Once!
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: narrow ? 2 : 10, flexShrink: 1 }}>
        <Text numberOfLines={1} style={[styles.mono, { flexShrink: 1 }, narrow && { fontSize: 10, letterSpacing: 0.3 }]}>
          {label}
        </Text>
        {leave && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Leave table"
            disabled={locked}
            onPress={leave}
            style={({ pressed }) => ({
              minHeight: 44,
              minWidth: 44,
              paddingHorizontal: narrow ? 4 : 10,
              justifyContent: 'center',
              opacity: locked ? 0.45 : pressed ? 0.7 : 1,
            })}
          >
            <Text style={[styles.mono, { textDecorationLine: 'underline' }]}>Leave</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
/** Tilted accent card with a hard offset shadow drawn as a view, so it renders the same on every platform. */
export function BlockCard({
  children,
  color = theme.accent,
  tilt = -1.2,
  grow = false,
  rotate,
  shift,
  turn,
  back,
  backColor = theme.gold,
  flipped = false,
  padded = true,
}: {
  children: ReactNode;
  color?: string;
  tilt?: number;
  grow?: boolean;
  /** Animated rotation (replaces the fixed tilt), e.g. a gentle sway. */
  rotate?: Animated.AnimatedInterpolation<string>;
  /** Animated horizontal offset, e.g. a lot sliding onto the block. */
  shift?: Animated.AnimatedInterpolation<number>;
  /** Animated progress from the front (0) to the back (1). Both faces stay mounted for a smooth flip. */
  turn?: Animated.Value;
  back?: ReactNode;
  backColor?: string;
  flipped?: boolean;
  /** False lets children reach the card edges, e.g. a full-width banner. */
  padded?: boolean;
}) {
  return (
    <Animated.View
      style={[
        {
          marginTop: 2,
          marginLeft: 2,
          marginRight: 8,
          marginBottom: 8,
          transform: [
            { perspective: 900 },
            { translateX: shift ?? 0 },
            { rotate: rotate ?? tilt + 'deg' },
          ],
        },
        grow && { flex: 1, minHeight: 0 },
      ]}
    >
      <View style={{ position: 'absolute', top: 6, left: 6, right: -6, bottom: -6, backgroundColor: theme.ink }} />
      {back && turn ? (
        <View style={grow ? { flex: 1, minHeight: 0 } : undefined}>
          {([
            { content: children, faceColor: color, rotation: ['0deg', '180deg'], opacity: [1, 0] },
            { content: back, faceColor: backColor, rotation: ['180deg', '360deg'], opacity: [0, 1] },
          ] as const).map((face, index) => (
            <Animated.View
              key={index}
              accessibilityElementsHidden={index === 0 ? flipped : !flipped}
              importantForAccessibility={(index === 0 ? flipped : !flipped) ? 'no-hide-descendants' : 'auto'}
              style={[
                {
                  position: 'absolute',
                  inset: 0,
                  backgroundColor: face.faceColor,
                  borderWidth: 2,
                  borderColor: theme.ink,
                  padding: padded ? 14 : 0,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  backfaceVisibility: 'hidden',
                  opacity: turn.interpolate({ inputRange: [0, 0.499, 0.501, 1], outputRange: face.opacity }),
                  transform: [
                    { perspective: 900 },
                    { rotateY: turn.interpolate({ inputRange: [0, 1], outputRange: face.rotation }) },
                  ],
                },
              ]}
            >
              {face.content}
            </Animated.View>
          ))}
        </View>
      ) : (
        <View
          style={[
            {
              backgroundColor: color,
              borderWidth: 2,
              borderColor: theme.ink,
              padding: padded ? 14 : 0,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            },
            grow && { flex: 1 },
          ]}
        >
          {children}
        </View>
      )}
    </Animated.View>
  );
}
export function Field({
  label,
  value,
  change,
  numeric = false,
  max,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  numeric?: boolean;
  max?: number;
}) {
  return (
    <>
      <Text style={styles.muted}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={change}
        maxLength={max}
        autoCorrect={false}
        keyboardType={numeric ? 'number-pad' : 'default'}
        placeholderTextColor="#6B5A6E"
        style={styles.input}
      />
    </>
  );
}
