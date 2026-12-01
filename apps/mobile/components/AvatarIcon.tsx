import { Animated, Image } from 'react-native';
import type { AvatarOption } from './avatars';
import { useFeedback } from './feedback';
import { useOscillator } from './motion';

/** A tiny, reduced-motion-aware costume gesture for an avatar displayed inside a clipped circle. */
export function AvatarIcon({ avatar, size, animate = true }: { avatar: AvatarOption; size: number; animate?: boolean }) {
  const { still } = useFeedback();
  const phase = useOscillator(animate ? still : true, avatar.period, avatar.delay);
  const image = <Image accessible={false} source={avatar.source} style={{ width: size, height: size }} />;

  if (avatar.motion === 'peek') {
    return (
      <Animated.View
        style={{
          transform: [
            { translateX: phase.interpolate({ inputRange: [0, 1], outputRange: [-size * 0.045, size * 0.045] }) },
            { rotate: phase.interpolate({ inputRange: [0, 1], outputRange: ['-2deg', '2deg'] }) },
          ],
        }}
      >
        {image}
      </Animated.View>
    );
  }
  if (avatar.motion === 'bow') {
    return (
      <Animated.View
        style={{
          transformOrigin: 'bottom',
          transform: [
            { translateY: phase.interpolate({ inputRange: [0, 1], outputRange: [0, size * 0.035] }) },
            { rotate: phase.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] }) },
          ],
        }}
      >
        {image}
      </Animated.View>
    );
  }
  if (avatar.motion === 'wiggle') {
    return (
      <Animated.View
        style={{
          transform: [{ rotate: phase.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '4deg'] }) }],
        }}
      >
        {image}
      </Animated.View>
    );
  }
  if (avatar.motion === 'float') {
    return (
      <Animated.View
        style={{
          transform: [{ translateY: phase.interpolate({ inputRange: [0, 1], outputRange: [size * 0.025, -size * 0.04] }) }],
        }}
      >
        {image}
      </Animated.View>
    );
  }
  return (
    <Animated.View
      style={{
        transform: [
          { translateY: phase.interpolate({ inputRange: [0, 1], outputRange: [size * 0.02, -size * 0.045] }) },
          { scale: phase.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1.025] }) },
        ],
      }}
    >
      {image}
    </Animated.View>
  );
}
