import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Button, fonts, styles as s, theme } from './table';
import { useFeedback } from './TableFeedback';

export type LandingPanel = '' | 'How to play' | 'Recent games' | 'Preferences';
const native = Platform.OS !== 'web';
const crowd = [
  { initial: 'A', fill: theme.accent, stick: 70, tilt: -8 },
  { initial: 'J', fill: theme.gold, stick: 96, tilt: 5 },
  { initial: 'S', fill: theme.mint, stick: 60, tilt: -4 },
  { initial: 'R', fill: theme.paper, stick: 110, tilt: 7 },
  { initial: 'M', fill: theme.accent, stick: 84, tilt: -6 },
  { initial: 'K', fill: theme.gold, stick: 66, tilt: 4 },
  { initial: 'L', fill: theme.mint, stick: 100, tilt: -7 },
  { initial: 'T', fill: theme.paper, stick: 76, tilt: 6 },
];
const loop = (value: Animated.Value, to: number, duration: number, delay = 0) =>
  Animated.sequence([
    Animated.delay(delay),
    Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: to, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
        Animated.timing(value, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      ]),
    ),
  ]);

/** Landing C · Swinging Sign: the sign drops in and sways above a bobbing crowd of bidder paddles. */
export function Landing({
  panel,
  setPanel,
  host,
  join,
  status,
  children,
}: {
  panel: LandingPanel;
  setPanel: (p: LandingPanel) => void;
  host: () => void;
  join: () => void;
  status: ReactNode;
  /** Panel content; stays mounted so preferences keep reporting, shown only while a panel is open. */
  children: ReactNode;
}) {
  const { height } = useWindowDimensions();
  // Decorative motion stops for system or player reduced motion; null until known, which keeps the sign hidden.
  const { still, play } = useFeedback();
  const compact = height < 700;
  const [floor, measureFloor] = useState(0);
  const reach = floor ? Math.min(2, Math.max(0.6, (floor - 90) / 110)) : compact ? 0.7 : 1;
  const drop = useRef(new Animated.Value(-420)).current;
  const dropped = useRef(false);
  const swing = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const bobs = useRef(crowd.map(() => new Animated.Value(0))).current;
  const floats = useRef(crowd.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    const values = [drop, swing, pulse, ...bobs, ...floats];
    if (still === null) return;
    if (still) {
      values.forEach((v) => v.stopAnimation());
      drop.setValue(0);
      swing.setValue(0);
      pulse.setValue(0);
      bobs.forEach((v) => v.setValue(0.5));
      floats.forEach((v) => v.setValue(0));
      return;
    }
    const all = Animated.parallel([
      Animated.sequence([
        dropped.current
          ? Animated.delay(0)
          : Animated.spring(drop, { toValue: 0, speed: 9, bounciness: 12, useNativeDriver: native }),
        loop(swing, 1, 1600),
      ]),
      loop(pulse, 1, 1200),
      ...bobs.map((v, i) => loop(v, 1, 800, i * 210)),
      ...floats.map((v, i) =>
        Animated.sequence([
          Animated.delay(i * 400),
          Animated.loop(
            Animated.sequence([
              Animated.delay(2200),
              Animated.timing(v, { toValue: 1, duration: 1000, easing: Easing.out(Easing.quad), useNativeDriver: native }),
              Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: native }),
            ]),
          ),
        ]),
      ),
    ]);
    if (!dropped.current) drop.setValue(-420);
    all.start();
    dropped.current = true;
    return () => {
      all.stop();
      values.forEach((v) => v.stopAnimation());
    };
  }, [still, drop, swing, pulse, bobs, floats]);

  const rotate = swing.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '2.5deg'] });
  const press = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] });
  const strings = compact ? 40 : 60;
  const links: LandingPanel[] = ['How to play', 'Recent games', 'Preferences'];
  return (
    <View style={{ flex: 1, minHeight: 0, paddingHorizontal: 18, paddingBottom: 10, gap: compact ? 8 : 12 }}>
      <View style={{ height: 8, marginHorizontal: -18, backgroundColor: theme.ink }} />

      <Animated.View style={{ alignSelf: 'center', opacity: still === null ? 0 : 1, transform: [{ translateY: drop }] }}>
        <Animated.View style={{ transformOrigin: 'top', transform: [{ rotate }], paddingTop: strings }}>
          <View
            aria-hidden
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={{ position: 'absolute', top: 0, left: 0, right: 0, height: strings }}
          >
            <View style={{ position: 'absolute', left: 56, bottom: 0, width: 3, height: strings + 6, backgroundColor: theme.ink, transform: [{ rotate: '-14deg' }], transformOrigin: 'bottom' }} />
            <View style={{ position: 'absolute', right: 56, bottom: 0, width: 3, height: strings + 6, backgroundColor: theme.ink, transform: [{ rotate: '14deg' }], transformOrigin: 'bottom' }} />
          </View>
          <View style={{ marginRight: 7, marginBottom: 7 }}>
            <View style={{ position: 'absolute', top: 7, left: 7, right: -7, bottom: -7, backgroundColor: theme.ink }} />
            <View
              style={{
                width: compact ? 270 : 300,
                paddingHorizontal: 18,
                paddingVertical: compact ? 14 : 22,
                backgroundColor: theme.accent,
                borderWidth: 3,
                borderColor: theme.ink,
                alignItems: 'center',
                gap: compact ? 4 : 8,
              }}
            >
              <Text style={[s.mono, { letterSpacing: 1.6 }]}>Now auctioning</Text>
              <Text
                accessibilityRole="header"
                style={{ color: theme.ink, fontFamily: fonts.display, fontStyle: 'italic', fontWeight: '700', fontSize: compact ? 36 : 44, textAlign: 'center' }}
              >
                Going Once!
              </Text>
              <Text style={{ color: theme.ink, fontSize: compact ? 14 : 15, fontWeight: '700', textAlign: 'center' }}>
                Bid with friends to build the best collection.
              </Text>
            </View>
          </View>
        </Animated.View>
      </Animated.View>

      <View style={{ flex: 1, minHeight: 0, marginHorizontal: -18 }}>
        <View style={panel ? { flex: 1, minHeight: 0, paddingHorizontal: 18, overflow: 'hidden' } : { display: 'none' }}>
          {children}
        </View>
        {!panel && (
          <View
            aria-hidden
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            onLayout={(e) => measureFloor(e.nativeEvent.layout.height)}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2, overflow: 'hidden' }}
          >
            {crowd.map((c, i) => (
              <View key={c.initial} style={{ alignItems: 'center', transform: [{ rotate: c.tilt + 'deg' }] }}>
                <Animated.Text
                  style={[
                    s.mono,
                    {
                      fontSize: 13,
                      fontWeight: '900',
                      opacity: floats[i]!.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 1, 0] }),
                      transform: [{ translateY: floats[i]!.interpolate({ inputRange: [0, 1], outputRange: [0, -50] }) }],
                    },
                  ]}
                >
                  +$1
                </Animated.Text>
                <Animated.View
                  style={{ alignItems: 'center', transform: [{ translateY: bobs[i]!.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }}
                >
                  <View
                    style={{
                      width: 42,
                      height: 38,
                      borderRadius: 21,
                      borderWidth: 2,
                      borderColor: theme.ink,
                      backgroundColor: c.fill,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ color: theme.ink, fontFamily: fonts.display, fontWeight: '900', fontSize: 17 }}>{c.initial}</Text>
                  </View>
                  <View style={{ width: 8, height: c.stick * reach, marginTop: -1, backgroundColor: theme.ink }} />
                </Animated.View>
              </View>
            ))}
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 22, backgroundColor: theme.ink }} />
          </View>
        )}
      </View>

      {status}
      <Animated.View style={{ transform: [{ scale: press }] }}>
        <Button selected label="Host a game" onPress={host} />
      </Animated.View>
      <Button label="Join with a code" onPress={join} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {links.map((label) => {
          const on = panel === label;
          return (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              onPress={() => {
                play('tap');
                setPanel(on ? '' : label);
              }}
              style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4, opacity: pressed ? 0.7 : 1 })}
            >
              <Text style={[s.mono, { textDecorationLine: 'underline' }, on && { backgroundColor: theme.ink, color: theme.paper }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
