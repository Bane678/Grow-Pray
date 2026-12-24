// The shared parts of the onboarding screens: colours, words on the sky,
// buttons, choices, and the frame each step sits in.

import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Image, ScrollView, StyleSheet, Text, View, useWindowDimensions,
  type LayoutRectangle, type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONTS } from '../../theme/typography';
import { Tap } from '../SettingsList';

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export const O = {
  gold: '#f3c471',
  ink: '#14182a',
  navy: '#0f1526',
  peach: '#f0b48a',
  cream: '#f6f3ec',
  soft: '#cdd3e0',
  error: '#ffc9bd',
};

/** Is the sky behind these screens a daytime one? */
export const SkyContext = React.createContext(true);
/** null until the phone has answered. */
export const MotionContext = React.createContext<boolean | null>(null);
export const useStill = () => React.useContext(MotionContext) !== false;

/** Dark glass, a shade lighter at night so it still stands out from the sky. */
export function useGlass(): ViewStyle {
  return React.useContext(SkyContext)
    ? { backgroundColor: 'rgba(16,27,56,0.85)' }
    : { backgroundColor: 'rgba(43,58,112,0.92)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' };
}

// ─── The sky ─────────────────────────────────────────────────────────────────

const DAY_SKY = require('../../assets/Garden Assets/Icons/Daytime_Sky.jpg');
const NIGHT_SKY = require('../../assets/Garden Assets/Icons/Starry_Night_Sky.jpg');

// Where the moon's middle is in the night picture, as parts of its width and height.
const MOON = { x: 0.76, y: 0.196 };
const NIGHT_SKY_SHAPE = 1320 / 2868;

/** The same sky as the garden's, day or night, shaded where the words go. */
export function Sky({ isDay, moon, lowMoon, children }: {
  isDay: boolean;
  /**
   * For steps with a heading: 'clear' hangs the moon just under the longest
   * heading, 'away' shows sky without it so it never sits behind a card.
   */
  moon?: 'clear' | 'away';
  /** Hangs the moon as low on a short phone as on a tall one, clear of centred words. */
  lowMoon?: boolean;
  children: React.ReactNode;
}) {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const night = useRef(new Animated.Value(isDay ? 0 : 1)).current;
  useEffect(() => {
    Animated.timing(night, { toValue: isDay ? 0 : 1, duration: 1200, useNativeDriver: true }).start();
  }, [isDay]);
  // Drawn larger at night so the moon hangs between the words and the garden.
  const z = 1.46;
  const nightHeight = lowMoon ? Math.max(height, width * 2.16) : height;
  let sky = { left: width * 0.524 * (1 - z), width: width * z, height: nightHeight * z };
  if (moon) {
    // The top bar, then the longest heading there is, then room for the moon.
    const under = insets.top + 62 + 118 * Math.min(Math.max(fontScale, 1), 1.3) + 38;
    const tall = Math.max(under / MOON.y, height * z, (width * z) / NIGHT_SKY_SHAPE);
    const wide = tall * NIGHT_SKY_SHAPE;
    sky = { left: width * 0.839 - wide * MOON.x, width: wide, height: tall };
  }
  // A fade, because a moon that moved would cross the heading on its way.
  const away = useRef(new Animated.Value(moon === 'away' ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(away, { toValue: moon === 'away' ? 1 : 0, duration: 450, useNativeDriver: true }).start();
  }, [moon]);
  return (
    <View style={{ flex: 1, backgroundColor: O.navy, overflow: 'hidden' }}>
      <Image source={DAY_SKY} style={{ position: 'absolute', left: 0, top: 0, width, height }} resizeMode="cover" />
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(15,27,60,0.85)', 'rgba(15,27,60,0.62)', 'rgba(15,27,60,0)']}
        locations={[0, 0.55, 1]}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, height: height * 0.505 }}
      />
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(15,27,60,0)', 'rgba(15,27,60,0.36)']}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: height * 0.3 }}
      />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: night }]}>
        <Image source={NIGHT_SKY} style={{ position: 'absolute', top: 0, ...sky }} resizeMode="cover" />
        {!!moon && (
          <Animated.Image
            source={NIGHT_SKY}
            style={{ position: 'absolute', top: -(sky.height * MOON.y + 60), ...sky, opacity: away }}
            resizeMode="cover"
          />
        )}
      </Animated.View>
      <SkyContext.Provider value={isDay}>{children}</SkyContext.Provider>
    </View>
  );
}

// ─── Words ───────────────────────────────────────────────────────────────────

/** A step's heading. VoiceOver starts here each time the step changes. */
export function Title({ children, style, oneLine }: { children: React.ReactNode; style?: StyleProp<TextStyle>; oneLine?: boolean }) {
  const ref = useRef<Text>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      try { if (ref.current) AccessibilityInfo.sendAccessibilityEvent(ref.current as any, 'focus'); } catch { /* not vital */ }
    }, 350);
    return () => clearTimeout(t);
  }, []);
  return <Text ref={ref} accessibilityRole="header" maxFontSizeMultiplier={1.25} numberOfLines={oneLine ? 1 : undefined} adjustsFontSizeToFit={oneLine} style={[s.title, style]}>{children}</Text>;
}

export function Sub({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text maxFontSizeMultiplier={1.4} style={[s.sub, style]}>{children}</Text>;
}

/** Small print under a button, on the sky. */
export function Note({ children }: { children: React.ReactNode }) {
  return <Text maxFontSizeMultiplier={1.4} style={s.note}>{children}</Text>;
}

// ─── Things to tap ───────────────────────────────────────────────────────────

export function Button({ label, icon, quiet, onPress, busy, disabled, children }: {
  label: string; icon?: IconName;
  /** Dark glass instead of gold, for the other way on. */
  quiet?: boolean;
  onPress: () => void; busy?: boolean; disabled?: boolean; children?: React.ReactNode;
}) {
  const glass = useGlass();
  const ink = quiet ? '#fff' : O.ink;
  return (
    <Tap
      onPress={onPress} disabled={disabled || busy}
      accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      style={[s.button, quiet ? glass : { backgroundColor: O.gold }, disabled && { opacity: 0.5 }]}
      pressedStyle={{ opacity: 0.82, transform: [{ scale: 0.985 }] }}
    >
      {children ?? (
        <>
          {icon && <MaterialCommunityIcons name={icon} size={22} color={ink} />}
          <Text maxFontSizeMultiplier={1.25} style={[s.buttonText, { color: ink }]}>{label}</Text>
        </>
      )}
    </Tap>
  );
}

export function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} accessibilityRole="button" style={s.textButton} pressedStyle={{ opacity: 0.6 }}>
      <Text maxFontSizeMultiplier={1.3} style={s.textButtonText}>{label}</Text>
    </Tap>
  );
}

export function Option({ icon, label, detail, selected, multi, onPress, style }: {
  icon?: IconName; label: string;
  /** Shown once chosen: what the app will do about it. */
  detail?: string;
  selected: boolean; multi?: boolean; onPress: () => void; style?: StyleProp<ViewStyle>;
}) {
  const glass = useGlass();
  return (
    <Tap
      onPress={onPress}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={multi ? { checked: selected } : { selected, checked: selected }}
      accessibilityLabel={selected && detail ? `${label}. ${detail}` : label}
      style={[s.option, selected ? s.optionOn : glass, style]}
      pressedStyle={{ opacity: 0.8 }}
    >
      {icon && <MaterialCommunityIcons name={icon} size={22} color={selected ? O.ink : O.peach} />}
      <View style={{ flex: 1 }}>
        <Text maxFontSizeMultiplier={1.35} style={[s.optionText, selected && { color: O.ink }]}>{label}</Text>
        {selected && !!detail && <Text maxFontSizeMultiplier={1.35} style={s.optionDetail}>{detail}</Text>}
      </View>
      {selected && <MaterialCommunityIcons name="check" size={22} color={O.ink} />}
    </Tap>
  );
}

// ─── The frame ───────────────────────────────────────────────────────────────

export type Area = Pick<LayoutRectangle, 'y' | 'height'> & { width: number };

/**
 * One step. From the top: heading, open ground where the garden shows, the
 * step's own content, then the buttons, which never scroll away.
 *
 * The garden is drawn behind everything, so it can be larger than its ground.
 */
export function Frame({ title, sub, centered, garden, above, ground, groundMin = 110, children, footer, fade = true }: {
  title?: React.ReactNode; sub?: React.ReactNode; centered?: boolean;
  garden?: (area: Area) => React.ReactNode;
  /** Content that comes before the open ground. */
  above?: React.ReactNode;
  /** Something to touch on the open ground. */
  ground?: React.ReactNode;
  groundMin?: number;
  children?: React.ReactNode; footer?: React.ReactNode; fade?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const still = useStill();
  const [area, setArea] = useState<Area | null>(null);
  const enter = useRef(new Animated.Value(fade && !still ? 0 : 1)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);
  // On a short phone, a shade over the cut edge says there is more to scroll to.
  const scroll = useRef({ seen: 0, content: 0, y: 0 });
  const [more, setMore] = useState(false);
  const measure = (next: Partial<typeof scroll.current>) => {
    const m = Object.assign(scroll.current, next);
    setMore(m.seen > 0 && m.content - m.seen - m.y > 16);
  };
  const lift = enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });
  return (
    <View style={{ flex: 1 }}>
      {garden && area && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: enter }]}>
          {garden(area)}
        </Animated.View>
      )}
      <Animated.View style={{ flex: 1, opacity: enter, transform: [{ translateY: lift }] }}>
        <View style={{ flex: 1 }}>
        <ScrollView
          style={{ flex: 1 }}
          onLayout={(e) => measure({ seen: e.nativeEvent.layout.height })}
          onContentSizeChange={(_, content) => measure({ content })}
          onScroll={(e) => measure({ y: e.nativeEvent.contentOffset.y })}
          scrollEventThrottle={32}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: footer ? 14 : Math.max(insets.bottom, 16) + 4 }}
          alwaysBounceVertical={false}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {(title || sub) && (
            <View style={[s.head, centered && { alignItems: 'center' }]}>
              {typeof title === 'string' ? <Title style={centered && s.mid}>{title}</Title> : title}
              {typeof sub === 'string' ? <Sub style={centered && s.mid}>{sub}</Sub> : sub}
            </View>
          )}
          {above}
          {garden && (
            <View
              style={{ flex: 1, minHeight: groundMin }}
              onLayout={(e) => {
                const { y, height } = e.nativeEvent.layout;
                setArea((a) => (a && Math.abs(a.y - y) < 1 && Math.abs(a.height - height) < 1 && a.width === width ? a : { y, height, width }));
              }}
            >
              {ground}
            </View>
          )}
          {children}
        </ScrollView>
        {more && footer && (
          <LinearGradient pointerEvents="none" colors={['rgba(15,27,60,0)', 'rgba(15,27,60,0.6)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 44 }} />
        )}
        </View>
        {footer && <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>{footer}</View>}
      </Animated.View>
    </View>
  );
}

const shadow: TextStyle = { textShadowColor: 'rgba(10,20,50,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8 };
const s = StyleSheet.create({
  title: { fontFamily: FONTS.display, fontSize: 32, lineHeight: 38, letterSpacing: -0.2, color: '#fff', ...shadow },
  sub: { fontSize: 17, lineHeight: 24, marginTop: 8, color: 'rgba(255,255,255,0.95)', ...shadow },
  mid: { textAlign: 'center' },
  note: { fontSize: 15, lineHeight: 20, marginTop: 12, textAlign: 'center', color: '#fff', ...shadow },
  head: { paddingHorizontal: 22, paddingTop: 10 },
  footer: { paddingHorizontal: 22, paddingTop: 10, gap: 10 },
  button: {
    minHeight: 56, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9,
  },
  buttonText: { fontSize: 18, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  textButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  textButtonText: { color: '#fff', fontSize: 16.5, fontWeight: '600', ...shadow },
  option: {
    minHeight: 54, borderRadius: 17, paddingHorizontal: 16, paddingVertical: 10,
    flexDirection: 'row', alignItems: 'center', gap: 13, borderWidth: 1, borderColor: 'transparent',
  },
  optionOn: { backgroundColor: O.gold, borderColor: O.gold },
  optionText: { color: '#fff', fontSize: 16.5, lineHeight: 22, fontWeight: '600' },
  optionDetail: { color: O.ink, fontSize: 14.5, lineHeight: 19, marginTop: 1 },
});
