import React, { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabVisibilityContext } from './TabVisibility';
import { TAB_BAR_HEIGHT } from './pages/kit';
import { SkyShade } from './pages/Reading';

// Freezes children when hidden - prevents re-renders of invisible tab pages
// so the JS thread stays responsive on the active tab.  Images inside the
// frozen tree remain mounted (bitmaps stay decoded), but React skips the
// entire subtree reconciliation when visible === false.
function FreezeWhenHidden({ visible, children }: { visible: boolean; children: React.ReactNode }) {
  const ref = useRef<React.ReactNode>(children);
  if (visible) ref.current = children;
  return <TabVisibilityContext.Provider value={visible}>{ref.current}</TabVisibilityContext.Provider>;
}

/**
 * One full-screen tab page. It stays mounted when hidden, so switching to it is
 * a single opacity change that lands in the same frame as the garden's hide.
 *
 * collapsable={false}: React Native otherwise drops the wrapper the moment its
 * opacity is 1 and re-attaches the whole page to its parent on every visit,
 * which can show whatever is behind for a frame.
 *
 * The notch is cleared with padding rather than a SafeAreaView, which only
 * learns its inset after it is on screen and shifts the page down a frame late.
 *
 * Without a colour of its own the page sits straight on the sky, and runs on
 * halfway behind the tabs, so its cards slide under them and stop out of sight.
 */
export function TabPage({ visible, backgroundColor, children }: {
  visible: boolean;
  backgroundColor?: string;
  children: React.ReactNode;
}) {
  const { top } = useSafeAreaInsets();
  return (
    <View
      collapsable={false}
      pointerEvents={visible ? 'auto' : 'none'}
      style={[StyleSheet.absoluteFill, { opacity: visible ? 1 : 0, paddingTop: top }, backgroundColor ? { backgroundColor } : { bottom: -TAB_BAR_HEIGHT / 2 }]}
    >
      {!backgroundColor && <SkyShade />}
      <FreezeWhenHidden visible={visible}>{children}</FreezeWhenHidden>
    </View>
  );
}

/** Clears the notch, for overlays that would otherwise use a SafeAreaView. */
export function TopInset({ children }: { children: React.ReactNode }) {
  const { top } = useSafeAreaInsets();
  return <View pointerEvents="box-none" style={{ paddingTop: top }}>{children}</View>;
}
