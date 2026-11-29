import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ReactNode } from 'react';

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#10131D' },
  page: { padding: 20, gap: 16, width: '100%', maxWidth: 600, alignSelf: 'center' },
  title: { color: '#FAF8FF', fontSize: 36, fontWeight: '900', letterSpacing: -1 },
  text: { color: '#F5F2FF', fontSize: 17 },
  muted: { color: '#BABBCD', fontSize: 15 },
  money: { color: '#B6F36E', fontWeight: '800', fontSize: 26, fontVariant: ['tabular-nums'] },
  card: { backgroundColor: '#202436', borderRadius: 16, padding: 16, gap: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  input: {
    backgroundColor: '#171A29',
    borderColor: '#797998',
    borderWidth: 1,
    borderRadius: 10,
    color: 'white',
    padding: 12,
    fontSize: 18,
    minHeight: 48,
  },
  button: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 15,
    justifyContent: 'center',
    backgroundColor: '#34394F',
  },
  selected: { backgroundColor: '#A78BFA' },
  label: { color: 'white', fontWeight: '700', fontSize: 16 },
  dark: { color: '#151321' },
  dock: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#202436', gap: 5 },
  error: { color: '#FFBCAC', fontSize: 16 },
});
export function Button({
  label,
  onPress,
  disabled = false,
  selected = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        selected && styles.selected,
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
        style={styles.input}
      />
    </>
  );
}
