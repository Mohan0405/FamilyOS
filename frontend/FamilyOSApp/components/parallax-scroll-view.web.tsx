/**
 * Web stub — parallax animation requires react-native-reanimated which
 * has no web support in v4.x. Use a plain ScrollView on web.
 */
import type { PropsWithChildren, ReactElement } from 'react';
import { ScrollView, View, StyleSheet } from 'react-native';

type Props = PropsWithChildren<{
  headerImage:            ReactElement;
  headerBackgroundColor:  { dark: string; light: string };
}>;

export default function ParallaxScrollView({ children, headerImage, headerBackgroundColor }: Props) {
  return (
    <ScrollView style={{ flex: 1 }}>
      <View style={[styles.header, { backgroundColor: headerBackgroundColor.light }]}>
        {headerImage}
      </View>
      <View style={styles.content}>{children}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header:  { height: 250, overflow: 'hidden' },
  content: { flex: 1, padding: 32, gap: 16 },
});
