import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform } from 'react-native';

export const nativeDriver = Platform.OS !== 'web';

/**
 * A value that eases back and forth between 0 and 1 forever, for gentle sways and bobs.
 * It rests at 0.5 when motion is stopped (`still` true or not yet known).
 */
export function useOscillator(still: boolean | null, halfPeriod: number, delay = 0) {
  const value = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (still !== false) {
      value.stopAnimation();
      value.setValue(0.5);
      return;
    }
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.sequence([
      Animated.delay(delay),
      Animated.loop(
        Animated.sequence([
          Animated.timing(value, { toValue: 1, duration: halfPeriod / 2, easing: ease, useNativeDriver: nativeDriver }),
          Animated.timing(value, { toValue: 0, duration: halfPeriod, easing: ease, useNativeDriver: nativeDriver }),
          Animated.timing(value, { toValue: 0.5, duration: halfPeriod / 2, easing: ease, useNativeDriver: nativeDriver }),
        ]),
      ),
    ]);
    loop.start();
    return () => loop.stop();
  }, [still, halfPeriod, delay, value]);
  return value;
}

/** Maps an oscillator to a rotation around a resting tilt, e.g. sway(osc, -1.2, 1.5). */
export const sway = (value: Animated.Value, rest: number, swing: number) =>
  value.interpolate({ inputRange: [0, 1], outputRange: [rest - swing + 'deg', rest + swing + 'deg'] });
