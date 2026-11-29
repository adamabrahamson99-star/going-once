import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, styles as s } from './table';

// Retain form state between pages. Overlap the page edges so a control
// crossing a boundary can still be seen and tapped in full.
export function PageFrame({ children, screen }: { children: ReactNode; screen: string }) {
  const view = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [height, measure] = useState(0),
    [content, size] = useState(0),
    [index, turn] = useState(0);
  const [bar, measureBar] = useState(52);
  const paging = height > 0 && content > height + 1;
  const windowHeight = Math.max(1, height - (paging ? bar : 0));
  const step = Math.max(1, windowHeight - Math.min(72, Math.floor(windowHeight / 3)));
  const last = paging ? Math.ceil(Math.max(0, content - windowHeight) / step) : 0;
  const page = Math.min(index, last);
  const offset = Math.min(page * step, Math.max(0, content - windowHeight));
  useEffect(() => turn(0), [screen]);
  useEffect(() => {
    view.current?.scrollTo({ y: offset, animated: false });
  }, [offset, screen]);
  return (
    <View style={{ flex: 1, minHeight: 0 }} onLayout={(e) => measure(e.nativeEvent.layout.height)}>
      <ScrollView
        ref={view}
        style={{ flex: 1 }}
        scrollEnabled={false}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.page}
        onContentSizeChange={(_, h) => size(h)}
      >
        {children}
      </ScrollView>
      {paging && (
        <View
          onLayout={(e) => measureBar(e.nativeEvent.layout.height)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-evenly',
            paddingVertical: 2,
          }}
        >
          <Button label="Previous" disabled={page === 0} onPress={() => turn(page - 1)} />
          <Text style={s.muted}>
            {page + 1} / {last + 1}
          </Text>
          <Button label="Next" disabled={page === last} onPress={() => turn(page + 1)} />
        </View>
      )}
    </View>
  );
}
