import { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import type { Catalog } from '@going-once/shared';
import { Button, styles as s, theme } from './table';
import { useFeedback } from './TableFeedback';
import { nativeDriver } from './motion';

const LINE = 20;
const WINDOW = 3;

/** A slow vertical carousel of category names. Holds still for reduced motion or short lists. */
function CategoryCarousel({ names, still }: { names: string[]; still: boolean | null }) {
  const offset = useRef(new Animated.Value(0)).current;
  const moving = still === false && names.length > WINDOW;
  useEffect(() => {
    offset.setValue(0);
    if (!moving) return;
    const loop = Animated.loop(
      Animated.timing(offset, {
        toValue: -names.length * LINE,
        duration: names.length * 1600,
        easing: Easing.linear,
        useNativeDriver: nativeDriver,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [moving, names.length, offset]);
  const shown = moving ? [...names, ...names] : names.slice(0, WINDOW);
  return (
    <View
      accessible
      accessibilityLabel={'Categories: ' + names.join(', ')}
      style={{ height: LINE * WINDOW, overflow: 'hidden' }}
    >
      <Animated.View style={{ transform: [{ translateY: offset }] }}>
        {shown.map((name, i) => (
          <Text key={name + i} numberOfLines={1} style={[s.mono, { height: LINE, lineHeight: LINE, fontSize: 10 }]}>
            · {name}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

/** Pop-up of theme cards. The host toggles packs in or out; at least one stays selected. */
export function ThemePicker({
  open,
  close,
  catalog,
  failed,
  selected,
  editable,
  toggle,
}: {
  open: boolean;
  close: () => void;
  catalog: Catalog | null;
  failed: boolean;
  selected: string[];
  editable: boolean;
  toggle: (slug: string) => void;
}) {
  const { still, play } = useFeedback();
  const packs = catalog?.packs ?? [];
  const categories = packs.filter((p) => selected.includes(p.slug)).reduce((n, p) => n + p.categories.length, 0);
  return (
    <Modal visible={open} transparent animationType={still === false ? 'fade' : 'none'} onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(33,21,44,0.55)', justifyContent: 'center', padding: 16 }}>
        <View
          style={{
            maxHeight: '92%',
            backgroundColor: theme.paper,
            borderWidth: 2,
            borderColor: theme.ink,
            borderRadius: 12,
            padding: 14,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text accessibilityRole="header" style={[s.title, { fontSize: 26 }]}>
              Themes
            </Text>
            <Text style={s.mono}>{editable ? 'Tap to mix' : 'Host picks'}</Text>
          </View>
          {!catalog && (
            <Text style={s.muted}>{failed ? 'Could not load the theme list. Check your connection.' : 'Loading themes…'}</Text>
          )}
          <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingBottom: 6 }}>
            {packs.map((p) => {
              const on = selected.includes(p.slug);
              const last = on && selected.length === 1;
              return (
                <Pressable
                  key={p.slug}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on, disabled: !editable || last }}
                  accessibilityLabel={p.name + (p.paid ? ', paid pack' : '') + (last ? ', at least one theme is required' : '')}
                  disabled={!editable || last}
                  onPress={() => {
                    play('tap');
                    toggle(p.slug);
                  }}
                  style={({ pressed }) => ({ width: '47.5%', opacity: pressed ? 0.8 : 1 })}
                >
                  <View style={{ marginRight: 5, marginBottom: 5 }}>
                    <View
                      style={{ position: 'absolute', top: 5, left: 5, right: -5, bottom: -5, backgroundColor: theme.ink }}
                    />
                    <View
                      style={{
                        borderWidth: 2,
                        borderColor: theme.ink,
                        backgroundColor: on ? theme.accent : theme.paper,
                        padding: 10,
                        gap: 6,
                      }}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={[s.mono, { fontSize: 9 }]}>{on ? '✓ In play' : 'Off'}</Text>
                        {p.paid && <Text style={[s.mono, { fontSize: 9 }]}>Paid</Text>}
                      </View>
                      <Text numberOfLines={2} style={{ color: theme.ink, fontSize: 17, fontWeight: '900', letterSpacing: -0.4 }}>
                        {p.name}
                      </Text>
                      <CategoryCarousel names={p.categories} still={still} />
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
          <Text style={s.mono}>
            {selected.length} {selected.length === 1 ? 'theme' : 'themes'} · {categories}{' '}
            {categories === 1 ? 'category' : 'categories'}
          </Text>
          <Button selected label="Done" onPress={close} />
        </View>
      </View>
    </Modal>
  );
}
