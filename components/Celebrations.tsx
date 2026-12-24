// ─── Celebration screens ───────────────────────────────────────────────────────
//
// Full-screen moments for the things worth marking: a streak milestone, a
// perfect day, the bonus going up, a tree flourishing, a streak freeze doing
// its job, the weekly recap and coming back after time away.
//
// Each animated screen runs off one clock (seconds since it opened) and every
// moving part is an interpolation of it, all on the native driver. Custom
// easing is sampled into the interpolation table rather than passed as a
// function, because a function cannot be sent to the native side.
//
// When and in what order these appear is decided in App.tsx with the helpers in
// lib/celebrations.ts. With Reduce Motion on, every screen opens at its end.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Image, Modal, ScrollView, StatusBar, StyleSheet, Text, View,
  useWindowDimensions, type ImageSourcePropType, type StyleProp, type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONTS } from '../theme/typography';
import { Tap } from './SettingsList';
import { playSound, stopSound, type SoundName } from '../lib/sounds';
import { BlockSides, blockDepth } from './GroundSides';
import { TREE_FEET, stageNames, standAt } from '../lib/treeFeet';
import {
  BONUS_TIERS, NIYYAH_DAYS, PRAYERS, STREAK_MILESTONES, formatMultiplier, freezeSavedLine, nextBonus,
  recapBestLine, recapTitle, type CelebrationKind, type DayMark, type WeekRecap,
} from '../lib/celebrations';

// ─── What each screen needs ──────────────────────────────────────────────────

export type Celebration =
  | { kind: 'streak'; prayer: string; days: number; coins: number }
  | { kind: 'perfectDay'; run: number; coins: number }
  | { kind: 'bonus'; days: number; multiplier: number }
  | { kind: 'flourished'; treeType: string; trees: number }
  | { kind: 'freezeSaved'; missed: string[]; wholeDays: number; freezesLeft: number; streaks: Record<string, number> }
  | { kind: 'weekRecap'; recap: WeekRecap; bestStreak: number; trees: number; niyyah?: { day: number; text: string; line: string | null } | null }
  | { kind: 'niyyah'; text: string; line: string | null; stage: number }
  | { kind: 'welcomeBack'; streaksKept: boolean; nextPrayer: string | null; nextTime: string | null };

// Every member carries a kind the queue understands.
type _Check = Celebration['kind'] extends CelebrationKind ? true : never;
const _check: _Check = true;
void _check;

// ─── Art ─────────────────────────────────────────────────────────────────────

const ICON = {
  fire: require('../assets/Garden Assets/Icons/Icon_Fire.png'),
  coin: require('../assets/Garden Assets/Icons/Icon_Coin.png'),
  bolt: require('../assets/Garden Assets/Icons/Icon_Lightning.png'),
  freeze: require('../assets/Garden Assets/Icons/Streak_Freeze.png'),
  seedling: require('../assets/Garden Assets/Icons/Icon_Seedling.png'),
  star: require('../assets/Garden Assets/Icons/Icon_Star.png'),
};
const PRAYER_ART: Record<string, ImageSourcePropType> = {
  Fajr: require('../assets/Garden Assets/Icons/Fajr.png'),
  Dhuhr: require('../assets/Garden Assets/Icons/Dhuhr.png'),
  Asr: require('../assets/Garden Assets/Icons/Asr.png'),
  Maghrib: require('../assets/Garden Assets/Icons/Maghrib.png'),
  Isha: require('../assets/Garden Assets/Icons/Isha.png'),
};
const TILE = require('../assets/Garden Assets/Ground Tiles/Tile_Recovered.png');
const DEAD_TILE = require('../assets/Garden Assets/Ground Tiles/Dead_Tile.png');
const GREEN_TILE = require('../assets/Garden Assets/Ground Tiles/Recovered_Tile.png');
const HALF_TILE = require('../assets/Garden Assets/Ground Tiles/Recovering_Tile.png');
// The same two skies as the garden behind, so a celebration feels like part of
// the user's day rather than a dark page dropped over it.
const DAY_SKY = require('../assets/Garden Assets/Icons/Daytime_Sky.jpg');
const NIGHT_SKY = require('../assets/Garden Assets/Icons/Starry_Night_Sky.jpg');

/** True while the sun is up where the user is; set by the host from the garden's own clock. */
const DayContext = React.createContext(false);
const useDay = () => React.useContext(DayContext);
// The tile picture is 1456 x 720; the middle of its grassy top face, as fractions.
const TILE_RATIO = 720 / 1456;
const TILE_FACE = { x: 0.4997, y: 0.493 };
/** How much of the picture's width the tile fills. */
const TILE_ACROSS = 609 / 728;

export const TREE_ART: Record<string, ImageSourcePropType[]> = {
  Basic: [
    require('../assets/Garden Assets/Tree Types/Basic Trees/Sapling_converted.png'),
    require('../assets/Garden Assets/Tree Types/Basic Trees/Growing_Tree_converted.png'),
    require('../assets/Garden Assets/Tree Types/Basic Trees/Grown_Tree_converted.png'),
    require('../assets/Garden Assets/Tree Types/Basic Trees/Flourishing_Tree_converted.png'),
  ],
  Palm: [
    require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Sapling.png'),
    require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Growing.png'),
    require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Grown.png'),
    require('../assets/Garden Assets/Tree Types/Palm Trees/Palm_Flourishing.png'),
  ],
  Willow: [
    require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Sapling.png'),
    require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Growing.png'),
    require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Grown.png'),
    require('../assets/Garden Assets/Tree Types/Willow Trees/Willow_Flourishing.png'),
  ],
  Oak: [
    require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Sapling.png'),
    require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Growing.png'),
    require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Grown.png'),
    require('../assets/Garden Assets/Tree Types/Oak Trees/Oak_Flourishing.png'),
  ],
  CherryBlossom: [
    require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Sapling.png'),
    require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Growing.png'),
    require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Grown.png'),
    require('../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Flourishing.png'),
  ],
  Maple: [
    require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Sapling.png'),
    require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Growing.png'),
    require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Grown.png'),
    require('../assets/Garden Assets/Tree Types/Maple Trees/Maple_Flourishing.png'),
  ],
  Golden: [
    require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Sapling.png'),
    require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Growing.png'),
    require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Grown.png'),
    require('../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Flourishing.png'),
  ],
  Cedar: [
    require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Sapling.png'),
    require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Growing.png'),
    require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Grown.png'),
    require('../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Flourished.png'),
  ],
};

const TREE_SHORT_NAME: Record<string, string> = {
  Basic: 'tree', Palm: 'palm', Willow: 'willow', Oak: 'oak', CherryBlossom: 'cherry blossom',
  Maple: 'maple', Golden: 'golden tree', Cedar: 'cedar',
};

// ─── Colours ─────────────────────────────────────────────────────────────────

const C = {
  navy: '#0f1526',
  card: '#182039',
  cardLine: '#27304c',
  text: '#f1ede6',
  title: '#fbf6ee',
  sub: '#aab2c4',
  muted: '#7a839a',
  gold: '#f3c471',
  peach: '#e8a87c',
  ember: '#ffb35c',
  green: '#34c37a',
  ice: '#8fd0ff',
  ink: '#14182a',
};

// ─── Timing helpers ──────────────────────────────────────────────────────────

const out3 = (k: number) => 1 - Math.pow(1 - k, 3);
const back = (s = 2.2) => (k: number) => (k >= 1 ? 1 : 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2));
const bump = (k: number) => Math.sin(Math.PI * k);

/** `from` to `to` between seconds a and b on the clock, shaped by `ease`. */
function curve(clock: Animated.Value, a: number, b: number, from: number, to: number, ease: (k: number) => number = out3) {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    inputRange.push(a + (b - a) * k);
    outputRange.push(from + (to - from) * ease(k));
  }
  return clock.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
}

/** Fades and lifts something into place at second t0. */
function rise(clock: Animated.Value, t0: number, d = 0.4, dy = 12) {
  return {
    opacity: curve(clock, t0, t0 + d, 0, 1),
    transform: [{ translateY: curve(clock, t0, t0 + d, dy, 0) }],
  };
}

export function useReduceMotion() {
  const [reduce, setReduce] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then(r => live && setReduce(r)).catch(() => live && setReduce(false));
    return () => { live = false; };
  }, []);
  return reduce;
}

/** Seconds since the screen opened, running to `total`. */
function useClock(total: number) {
  const clock = useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  useEffect(() => {
    if (reduce === null) return;
    if (reduce) { clock.setValue(total); return; }
    const anim = Animated.timing(clock, { toValue: total, duration: total * 1000, easing: Easing.linear, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [reduce]);
  return { clock, reduce };
}

/** 0 to 1 over and over, for things that keep moving once the screen settles. */
function useLoop(periodMs: number, reduce: boolean | null) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce !== false) return;
    const anim = Animated.loop(Animated.timing(v, { toValue: 1, duration: periodMs, easing: Easing.linear, useNativeDriver: true }));
    anim.start();
    return () => anim.stop();
  }, [reduce]);
  return v;
}

/** A number that counts up from `from` to `to`, starting at second t0. */
function useCount(from: number, to: number, t0: number, d: number, reduce: boolean | null) {
  const [n, setN] = useState(from);
  useEffect(() => {
    if (reduce === null) return;
    if (reduce) { setN(to); return; }
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      const began = Date.now();
      timer = setInterval(() => {
        const k = Math.min(1, (Date.now() - began) / (d * 1000));
        setN(from + (to - from) * out3(k));
        if (k >= 1 && timer) clearInterval(timer);
      }, 40);
    }, t0 * 1000);
    return () => { clearTimeout(start); if (timer) clearInterval(timer); };
  }, [reduce]);
  return n;
}

/** Runs `fn(i)` at each of the given seconds (all straight away with Reduce Motion). */
function useAt(times: number | number[], fn: (i: number) => void, reduce: boolean | null) {
  useEffect(() => {
    if (reduce === null) return;
    const list = Array.isArray(times) ? times : [times];
    const timers = list.map((t, i) => setTimeout(() => fn(i), reduce ? 0 : t * 1000));
    return () => timers.forEach(clearTimeout);
  }, [reduce]);
}

/** A light tap of the haptic engine, unless Reduce Motion is on. */
function tapAt(reduce: boolean | null, style: Haptics.ImpactFeedbackStyle) {
  if (!reduce) Haptics.impactAsync(style).catch(() => {});
}

/** Plays a screen's sound at second t0, and stops it if the screen is closed first. */
function useSound(name: SoundName, t0: number, reduce: boolean | null) {
  useEffect(() => {
    if (reduce === null) return;
    const cancel = playSound(name, reduce ? 0 : t0 * 1000);
    return () => { cancel(); stopSound(name); };
  }, [reduce]);
}

/** True from second t0, so a button cannot be tapped before it can be seen. */
function useReady(t0: number, reduce: boolean | null) {
  const [ready, setReady] = useState(false);
  useAt(t0, () => setReady(true), reduce);
  return ready;
}

// A fixed sequence of "random" numbers, so a screen looks the same every time.
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// ─── Shared pieces ───────────────────────────────────────────────────────────

function Backdrop({ glow, glowY = 0.3, clock }: { glow: string; glowY?: number; clock: Animated.Value }) {
  const { width, height } = useWindowDimensions();
  const day = useDay();
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity: curve(clock, 0, 0.35, 0, 1) }]} pointerEvents="none">
      <Image source={day ? DAY_SKY : NIGHT_SKY} style={{ position: 'absolute', left: 0, top: 0, width, height }} resizeMode="cover" />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          {/* By night the screen's own colour glows behind the moment; by day, soft sunlight. */}
          <RadialGradient id="g" cx="50%" cy={`${glowY * 100}%`} rx="80%" ry="45%" fx="50%" fy={`${glowY * 100}%`}>
            <Stop offset="0" stopColor={day ? '#fffaf0' : glow} stopOpacity={day ? 0.34 : 0.85} />
            <Stop offset="1" stopColor={day ? '#fffaf0' : glow} stopOpacity="0" />
          </RadialGradient>
          {/* As on the garden: a little shade under the clock, and behind the buttons. */}
          <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#0a1226" stopOpacity={day ? 0.5 : 0.3} />
            <Stop offset="0.2" stopColor="#0a1226" stopOpacity="0" />
            <Stop offset="0.72" stopColor="#0a1226" stopOpacity="0" />
            <Stop offset="1" stopColor="#0a1226" stopOpacity={day ? 0.32 : 0.25} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width={width} height={height} fill="url(#g)" />
        <Rect x="0" y="0" width={width} height={height} fill="url(#shade)" />
      </Svg>
    </Animated.View>
  );
}

/** A soft round glow behind the main picture. */
function Glow({ size, color, opacity }: { size: number; color: string; opacity: Animated.AnimatedInterpolation<number> | number }) {
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, opacity }}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity="0.55" />
            <Stop offset="1" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width={size} height={size} fill="url(#glow)" />
      </Svg>
    </Animated.View>
  );
}

/** Little lights that rise and fade: embers, fireflies, sparkles. */
function Motes({ n, spread, riseBy, color, size = 4, period = 2400, start, clock, reduce, seed = 3, y = 0 }: {
  y?: number; n: number; spread: number; riseBy: number; color: string; size?: number; period?: number;
  start: number; clock: Animated.Value; reduce: boolean | null; seed?: number;
}) {
  const loop = useLoop(period, reduce);
  const motes = useMemo(() => {
    const r = seeded(seed);
    return Array.from({ length: n }, () => ({ o: r(), x: (r() - 0.5) * spread, f: 0.6 + r() * 0.8, drift: (r() - 0.5) * 24 }));
  }, []);
  if (reduce) return null;
  const shown = curve(clock, start, start + 0.4, 0, 1);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: y, alignItems: 'center' }}>
      {motes.map((m, i) => {
        // This mote's own place in the loop: the shared 0..1 shifted by its offset.
        const o = m.o;
        const p = loop.interpolate({ inputRange: [0, 1 - o, Math.min(1, 1 - o + 0.0001), 1], outputRange: [o, 1, 0, o] });
        return (
          <Animated.View key={i} style={{
            position: 'absolute', width: size, height: size, borderRadius: size,
            backgroundColor: color, shadowColor: color, shadowOpacity: 1, shadowRadius: size * 1.5, shadowOffset: { width: 0, height: 0 },
            opacity: Animated.multiply(shown, p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] })),
            transform: [
              { translateX: Animated.add(new Animated.Value(m.x), p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, m.drift, 0] })) },
              { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -riseBy * m.f] }) },
            ],
          }} />
        );
      })}
    </View>
  );
}

/** A burst of glowing dots flying out from the middle at second t0. */
function Burst({ t0, clock, color = '#fff1c9', n = 14, reach = 150, flat = 0.65 }: {
  t0: number; clock: Animated.Value; color?: string; n?: number; reach?: number; flat?: number;
}) {
  const dots = useMemo(() => {
    const r = seeded(11);
    return Array.from({ length: n }, () => ({ a: r() * Math.PI * 2, d: reach * (0.55 + r() * 0.45), s: 5 + r() * 3 }));
  }, []);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
      {dots.map((d, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', width: d.s, height: d.s, borderRadius: d.s, backgroundColor: color,
          shadowColor: C.gold, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 0 },
          opacity: curve(clock, t0, t0 + 1.2, 0, 1, bump),
          transform: [
            { translateX: curve(clock, t0, t0 + 1.1, 0, Math.cos(d.a) * d.d) },
            { translateY: curve(clock, t0, t0 + 1.1, 0, Math.sin(d.a) * d.d * flat) },
          ],
        }} />
      ))}
    </View>
  );
}

function Button({ label, onPress, ready, style, textStyle, clock, t0 }: {
  label: string; onPress: () => void; ready: boolean; clock: Animated.Value; t0: number;
  style?: StyleProp<ViewStyle>; textStyle?: object;
}) {
  const s = useS();
  return (
    <Animated.View style={rise(clock, t0, 0.45, 20)} pointerEvents={ready ? 'auto' : 'none'}>
      <Tap accessibilityRole="button" onPress={onPress} style={[s.cta, style]} pressedStyle={{ opacity: 0.82, transform: [{ scale: 0.98 }] }}>
        <Text style={[s.ctaText, textStyle]}>{label}</Text>
      </Tap>
    </Animated.View>
  );
}

function CoinPill({ coins, t0, clock, reduce }: { coins: number; t0: number; clock: Animated.Value; reduce: boolean | null }) {
  const s = useS();
  const n = useCount(0, coins, t0 + 0.1, 0.6, reduce);
  return (
    <Animated.View style={[s.pill, { opacity: curve(clock, t0, t0 + 0.15, 0, 1), transform: [{ scale: curve(clock, t0, t0 + 0.5, 0.6, 1, back()) }] }]}>
      <Image source={ICON.coin} style={s.pillIcon} />
      <Text style={s.pillText}>+{Math.round(n)} coins</Text>
    </Animated.View>
  );
}

/** Screen layout: the moment in the middle, buttons at the bottom. */
function Layout({ children, buttons, scroll }: { children: React.ReactNode; buttons: React.ReactNode; scroll?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, paddingTop: insets.top + 12 }}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 8 }} showsVerticalScrollIndicator={false}>{children}</ScrollView>
      ) : (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'stretch' }}>{children}</View>
      )}
      <View style={{ paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 12) + 8, gap: 6 }}>{buttons}</View>
    </View>
  );
}

/** A tile of grass, with whatever stands on it placed at the middle of its top face. */
function TileStage({ width, children, height }: { width: number; height: number; children?: React.ReactNode }) {
  const tileH = width * TILE_RATIO;
  const faceY = height - tileH * (1 - TILE_FACE.y);
  return (
    <View style={{ width, height: height + width * blockDepth(3), alignSelf: 'center' }}>
      <View style={{ position: 'absolute', left: width * TILE_FACE.x, top: faceY }}><BlockSides width={width * TILE_ACROSS} split={3} /></View>
      <Image source={TILE} style={{ position: 'absolute', left: 0, top: height - tileH, width, height: tileH }} />
      <View style={{ position: 'absolute', left: width * TILE_FACE.x, top: faceY }}>{children}</View>
    </View>
  );
}

/** A picture placed with its foot at (0, 0): the point it stands on. */
function Planted({ source, tree, visibleHeight, style }: {
  source: ImageSourcePropType; tree: string; visibleHeight: number; style?: object;
}) {
  const [, bottom, , top] = TREE_FEET[tree];
  const h = visibleHeight / (bottom - top);
  const w = h * (848 / 1264);
  return (
    <Animated.Image
      source={source}
      style={[{ position: 'absolute', width: w, height: h, ...standAt(tree, w, h) } as object, style]}
    />
  );
}

// ─── 1. Streak milestone ─────────────────────────────────────────────────────

function StreakScreen({ c, onClose }: { c: Extract<Celebration, { kind: 'streak' }>; onClose: () => void }) {
  const s = useS();
  const { clock, reduce } = useClock(4);
  const { width } = useWindowDimensions();
  const ready = useReady(3.2, reduce);
  useSound('streak', 0.15, reduce);
  const reached = STREAK_MILESTONES.findIndex(m => m.days === c.days);
  const span = STREAK_MILESTONES[reached]?.span ?? '';
  useAt([1.45, 2.25], i => tapAt(reduce, i ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium), reduce);

  const trackW = width - 88 - 48;
  const nodeX = [0, trackW / 2, trackW];
  const fillTo = nodeX[Math.max(0, reached)] + (reached < 2 ? trackW * 0.04 : 0);
  const ROW = 112;
  return (
    <>
      <Backdrop clock={clock} glow="#3a2330" glowY={0.28} />
      <Layout buttons={<Button label="Keep going" onPress={onClose} ready={ready} clock={clock} t0={3.2} />}>
        <View style={{ height: 190, alignItems: 'center', justifyContent: 'center' }}>
          <Glow size={260} color="#ff8a3d" opacity={curve(clock, 0.2, 0.8, 0, 0.7)} />
          <Motes n={14} spread={70} riseBy={130} color="#ffb866" start={0.6} clock={clock} reduce={reduce} period={2200} y={70} />
          <Animated.Image source={ICON.fire} style={{
            width: 170, height: 170,
            opacity: curve(clock, 0.15, 0.25, 0, 1),
            transform: [{ scale: curve(clock, 0.15, 0.75, 0, 1, back()) }],
          }} />
        </View>
        <Animated.View style={{ height: ROW, overflow: 'hidden', opacity: curve(clock, 0.45, 0.75, 0, 1) }}>
          <Animated.View style={{ transform: [{ translateY: curve(clock, 1.0, 1.5, 0, -ROW, back(1.6)) }, { scale: curve(clock, 1.45, 1.9, 1, 1, k => 1 + 0.14 * bump(k)) }] }}>
            <Text style={[s.bigNumber, { color: C.ember, lineHeight: ROW, height: ROW }]}>{c.days - 1}</Text>
            <Text style={[s.bigNumber, { color: C.ember, lineHeight: ROW, height: ROW }]}>{c.days}</Text>
          </Animated.View>
        </Animated.View>
        <Animated.Text accessibilityRole="header" style={[s.title, rise(clock, 1.35)]}>day streak</Animated.Text>
        <Animated.Text style={[s.sub, { marginTop: 8 }, rise(clock, 1.5)]}>You've prayed {c.prayer} every day {span}.</Animated.Text>

        <Animated.View style={{ marginTop: 34, marginHorizontal: 44, height: 70, opacity: curve(clock, 1.75, 2.1, 0, 1) }}>
          <View style={[s.track, { left: 24, width: trackW }]} />
          <Animated.View style={[s.trackFill, { left: 24, width: fillTo, opacity: curve(clock, 2.25, 2.4, 0, 1) }]} />
          {STREAK_MILESTONES.map((m, i) => {
            const isNow = i === reached;
            const done = i < reached;
            return (
              <React.Fragment key={m.days}>
                <Animated.View style={[s.node, { left: 24 + nodeX[i] - 24 },
                  done && s.nodeDone,
                  isNow && { transform: [{ scale: curve(clock, 2.25, 2.7, 1, 1, k => 1 + 0.25 * bump(k)) }] }]}>
                  <Text style={[s.nodeText, done && { color: C.ember }]}>{m.days}</Text>
                  {isNow && (
                    <Animated.View style={[StyleSheet.absoluteFill, s.nodeNow, { opacity: curve(clock, 2.25, 2.3, 0, 1) }]}>
                      <Animated.Image source={ICON.fire} style={{ width: 34, height: 34, transform: [{ scale: curve(clock, 2.25, 2.7, 0, 1, back()) }] }} />
                    </Animated.View>
                  )}
                </Animated.View>
                <Text style={[s.nodeCap, { left: 24 + nodeX[i] - 40 }, isNow && { color: C.ember }]}>
                  {['A week', 'A month', '100 days'][i]}
                </Text>
              </React.Fragment>
            );
          })}
        </Animated.View>
        <View style={{ alignItems: 'center', marginTop: 22 }}>
          <CoinPill coins={c.coins} t0={2.6} clock={clock} reduce={reduce} />
        </View>
      </Layout>
    </>
  );
}

// ─── 2. Perfect day ──────────────────────────────────────────────────────────

function Rays({ size, opacity, spin }: { size: number; opacity: Animated.AnimatedInterpolation<number> | number; spin: Animated.Value }) {
  const h = size / 2;
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, opacity, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="ray" cx={h} cy={h} r={h} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#fff0c2" stopOpacity="0.75" />
            <Stop offset="1" stopColor="#f3c471" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        {Array.from({ length: 12 }, (_, i) => {
          const m = (i / 12) * Math.PI * 2, w = i % 2 ? 0.07 : 0.115;
          const at = (q: number) => `${h + Math.cos(q) * h} ${h + Math.sin(q) * h}`;
          return <Path key={i} d={`M${h} ${h}L${at(m - w)}L${at(m + w)}Z`} fill="url(#ray)" />;
        })}
      </Svg>
    </Animated.View>
  );
}

/** Square petals, like the pixels in the art, tumbling down once. */
function Petals({ t0, clock, reduce }: { t0: number; clock: Animated.Value; reduce: boolean | null }) {
  const { width, height } = useWindowDimensions();
  const list = useMemo(() => {
    const r = seeded(21);
    const colours = ['#f3c471', '#fff1c9', '#9fd27a', '#f6a9b8', '#e8a87c'];
    return Array.from({ length: 34 }, (_, i) => ({ x: r() * width, w: r() * 0.7, d: 1.7 + r() * 1.0, s: 6 + Math.round(r() * 3) * 2, sway: (r() - 0.5) * 90, turn: (r() - 0.5) * 540, c: colours[i % 5] }));
  }, []);
  if (reduce) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {list.map((p, i) => {
        const a = t0 + p.w, b = a + p.d;
        return <Animated.View key={i} style={{
          position: 'absolute', left: p.x, top: -20, width: p.s, height: p.s, backgroundColor: p.c, borderRadius: 1.5,
          opacity: clock.interpolate({ inputRange: [a, a + 0.1, b - 0.5, b], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
          transform: [
            { translateY: curve(clock, a, b, 0, height * 0.86, k => k) },
            { translateX: curve(clock, a, b, 0, p.sway, k => Math.sin(k * Math.PI * 1.5)) },
            { rotate: clock.interpolate({ inputRange: [a, b], outputRange: ['0deg', `${p.turn}deg`], extrapolate: 'clamp' }) },
          ],
        }} />;
      })}
    </View>
  );
}

function PerfectDayScreen({ c, onClose }: { c: Extract<Celebration, { kind: 'perfectDay' }>; onClose: () => void }) {
  const s = useS();
  const { clock, reduce } = useClock(7);
  const { width, height } = useWindowDimensions();
  // The same beats as the sound: five pops 0.48 s apart, then the party popper.
  const T0 = 0.45, GAP = 0.48, TB = T0 + 2.58;
  const T = PRAYERS.map((_, i) => T0 + GAP * i);
  const ready = useReady(TB + 1.5, reduce);
  useSound('fivePrayers', 0, reduce);
  useAt(T, i => tapAt(reduce, i < 3 ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium), reduce);
  useAt(TB, () => { if (!reduce) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); }, reduce);
  const ticked = useReady(TB + 1.15, reduce);
  const spin = useLoop(40000, reduce);

  const next = nextBonus(c.run);
  const before = nextBonus(c.run - 1);
  const target = next?.atDays ?? c.run;
  const cardW = width - 48 - 36;
  const fillFrom = Math.min(1, (c.run - 1) / target), fillTo = Math.min(1, c.run / target);
  const line = (n: typeof next, run: number) =>
    n ? <><Text style={{ color: C.gold, fontWeight: '600' }}>{n.daysNeeded} more</Text> and every prayer earns {formatMultiplier(n.multiplier)} XP</>
      : run >= 60 ? <>Every prayer earns the top bonus, {formatMultiplier(2)} XP</> : null;

  const small = height < 740;
  const stageH = small ? 170 : 252, tileW = Math.min(small ? 206 : 290, width * 0.75);
  const tall = small ? 0.6 : 0.95;
  // The first part plays in the middle of the screen, then lifts to make room for the victory.
  const lift = { transform: [{ translateY: curve(clock, TB - 0.12, TB + 0.38, small ? 70 : 120, 0) }] };
  const xs = [-140, -70, 0, 70, 140], ys = [30, 8, 0, 8, 30];
  const art = TREE_ART.Basic, names = stageNames('Basic');
  // The ground greens with Fajr and Dhuhr, then the tree grows with each prayer after.
  const grow = [T[1], T[2], T[3], TB];
  const heights = [66, 112, 152, 190].map(v => v * tall);
  const show = (a: number, b?: number) => b
    ? clock.interpolate({ inputRange: [a, a + 0.08, b, b + 0.1], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' })
    : curve(clock, a, a + 0.1, 0, 1, k => k);
  return (
    <>
      <Backdrop clock={clock} glow="#2f2c4a" glowY={0.36} />
      <Petals t0={TB + 0.05} clock={clock} reduce={reduce} />
      <Layout buttons={<Button label="Alhamdulillah" onPress={onClose} ready={ready} clock={clock} t0={TB + 1.5} />}>
        <Animated.View style={lift}>
        <View style={{ height: small ? 104 : 122, alignItems: 'center', zIndex: 2 }}>
          {PRAYERS.map((p, i) => {
            const lit = curve(clock, T[i], T[i] + 0.16, 0, 1);
            return (
              <View key={p} style={{ position: 'absolute', top: ys[i], transform: [{ translateX: xs[i] * Math.min(1, width / 393) }], alignItems: 'center' }}>
                <Animated.View style={{ opacity: curve(clock, 0.05 + i * 0.04, 0.35 + i * 0.04, 0, 1), transform: [{ translateY: curve(clock, T[i], T[i] + 0.4, 0, 0, k => -14 * bump(k)) }, { scale: curve(clock, T[i], T[i] + 0.4, 1, 1, k => 1 + 0.22 * bump(k)) }] }}>
                  <View style={s.prayerTile}>
                    <Image source={PRAYER_ART[p]} style={StyleSheet.absoluteFill} />
                    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#0b1020', opacity: Animated.subtract(0.62, Animated.multiply(lit, 0.62)) }]} />
                  </View>
                  <Animated.View style={[s.check, { opacity: show(T[i] + 0.04), transform: [{ scale: curve(clock, T[i] + 0.04, T[i] + 0.42, 0, 1, back()) }] }]}>
                    <Text style={s.checkMark}>✓</Text>
                  </Animated.View>
                </Animated.View>
                <Animated.Text style={[s.prayerName, { opacity: curve(clock, 0.05 + i * 0.04, 0.35 + i * 0.04, 0, 1) }]}>{p.toUpperCase()}</Animated.Text>
                {/* A light drops from each prayer to the ground */}
                <Animated.View style={{
                  position: 'absolute', top: 58, width: 10, height: 10, borderRadius: 5, backgroundColor: '#fff1c9',
                  shadowColor: C.gold, shadowOpacity: 1, shadowRadius: 10, shadowOffset: { width: 0, height: 0 },
                  opacity: clock.interpolate({ inputRange: [T[i], T[i] + 0.05, T[i] + 0.26, T[i] + 0.34], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
                  transform: [
                    { translateX: curve(clock, T[i], T[i] + 0.32, 0, -xs[i] * Math.min(1, width / 393), k => k * k) },
                    { translateY: curve(clock, T[i], T[i] + 0.32, 0, stageH - ys[i] - (small ? 14 : 20), k => k * k) },
                  ],
                }} />
              </View>
            );
          })}
        </View>
        <Animated.View style={{ alignItems: 'center', marginTop: small ? -12 : -4, opacity: curve(clock, 0.1, 0.45, 0, 1), transform: [{ scale: curve(clock, TB, TB + 0.6, 1, 1, k => 1 + 0.06 * bump(k)) }] }}>
          <View style={{ position: 'absolute', top: stageH * 0.46, alignItems: 'center', justifyContent: 'center' }}>
            <Rays size={small ? 380 : 560} spin={spin} opacity={curve(clock, TB, TB + 0.45, 0, 1)} />
            <Glow size={small ? 240 : 340} color={C.gold} opacity={curve(clock, TB - 0.1, TB + 0.3, 0, 0.9)} />
          </View>
          <View style={{ width: tileW, height: stageH }}>
            <View style={{ position: 'absolute', left: tileW / 2, top: stageH - tileW * TILE_RATIO / 2 }}>
              <BlockSides width={tileW} ground="dead" split={3} />
              <Animated.View style={{ opacity: show(T[1] + 0.26) }}><BlockSides width={tileW} split={3} /></Animated.View>
            </View>
            {[DEAD_TILE, HALF_TILE, GREEN_TILE].map((src, i) => (
              <Animated.Image key={i} source={src} style={{ position: 'absolute', left: 0, top: stageH - tileW * TILE_RATIO, width: tileW, height: tileW * TILE_RATIO, opacity: i ? show(T[i - 1] + 0.26) : 1 }} />
            ))}
            <View style={{ position: 'absolute', left: tileW / 2, top: stageH - tileW * TILE_RATIO / 2 }}>
              {[...T.map(t => t + 0.28), TB].map((t, i) => (
                <Animated.View key={`r${i}`} style={{
                  position: 'absolute', left: -90, top: -90, width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,236,170,0.6)',
                  opacity: curve(clock, t, t + 0.4, 0.9, 0, k => k), transform: [{ scaleY: 0.5 }, { scale: curve(clock, t, t + 0.4, 0.2, i === 5 ? 1.5 : 0.85, k => k) }],
                }} />
              ))}
              {art.map((src, i) => {
                const a = i < 3 ? grow[i] + 0.26 : TB;
                return <Planted key={i} source={src} tree={names[i]} visibleHeight={heights[i]} style={{
                  opacity: i < 3 ? show(a, i < 2 ? grow[i + 1] + 0.26 : TB) : show(a),
                  transform: [{ scale: curve(clock, a, a + (i === 3 ? 0.6 : 0.36), i ? 0.74 : 0.2, 1, back(i === 3 ? 3 : 2)) }],
                }} />;
              })}
            </View>
          </View>
          <View style={{ position: 'absolute', top: stageH * 0.45 }}><Burst t0={TB} clock={clock} n={22} reach={small ? 150 : 200} flat={0.85} /></View>
        </Animated.View>
        </Animated.View>
        <Animated.Text accessibilityRole="header" style={[s.title, { marginTop: small ? 24 : 38, fontSize: small ? 32 : 40, lineHeight: small ? 38 : 47, opacity: show(TB + 0.1), transform: [{ scale: curve(clock, TB + 0.1, TB + 0.6, 0.6, 1, back(2.4)) }] }]}>A perfect day</Animated.Text>
        <Animated.Text style={[s.sub, { marginTop: 4 }, rise(clock, TB + 0.4)]}>All five prayers, every one in its time.</Animated.Text>
        <Animated.View style={[s.card, { marginTop: small ? 10 : 20 }, rise(clock, TB + 0.6, 0.45, 18)]}>
          <View style={s.cardRow}>
            <Text style={s.cardLabel}>Perfect days in a row</Text>
            <Animated.Text style={[s.cardNumber, { transform: [{ scale: curve(clock, TB + 1.15, TB + 1.55, 1, 1, k => 1 + 0.3 * bump(k)) }] }]}>{ticked ? c.run : c.run - 1}</Animated.Text>
          </View>
          <View style={[s.bar, { width: cardW }]}>
            <Animated.View style={[s.barFill, { width: cardW, transform: [{ translateX: curve(clock, TB + 0.95, TB + 1.4, -(1 - fillFrom) * cardW, -(1 - fillTo) * cardW) }] }]} />
          </View>
          <Text style={s.cardSmall}>{ticked ? line(next, c.run) : line(before, c.run - 1)}</Text>
        </Animated.View>
        <View style={{ alignItems: 'center', marginTop: small ? 8 : 14, marginBottom: small ? 6 : 14 }}>
          <CoinPill coins={c.coins} t0={TB + 1.15} clock={clock} reduce={reduce} />
        </View>
      </Layout>
    </>
  );
}

// ─── 3. The bonus goes up ────────────────────────────────────────────────────

function BonusScreen({ c, onClose }: { c: Extract<Celebration, { kind: 'bonus' }>; onClose: () => void }) {
  const s = useS();
  const { clock, reduce } = useClock(3.6);
  const { width, height } = useWindowDimensions();
  const ready = useReady(2.8, reduce);
  useSound('bonus', 0.35, reduce);
  useAt(0.4, () => tapAt(reduce, Haptics.ImpactFeedbackStyle.Heavy), reduce);
  const tiers = [...BONUS_TIERS].filter(t => t.minDays > 0).reverse();
  const prev = [...BONUS_TIERS].find(t => t.minDays < c.days)?.multiplier ?? 1;
  const shown = useCount(prev, c.multiplier, 1.05, 0.7, reduce);
  const D = Math.hypot(width, height) * 2.2;
  const flooded = useReady(0.7, reduce);
  return (
    <>
      <StatusBar barStyle={flooded ? 'dark-content' : 'light-content'} animated />
      <Backdrop clock={clock} glow="#1d2848" glowY={0.3} />
      {/* The gold floods out from behind the bolt */}
      <Animated.View pointerEvents="none" style={{
        position: 'absolute', width: D, height: D, borderRadius: D / 2, left: width / 2 - D / 2, top: height * 0.32 - D / 2,
        backgroundColor: C.gold, transform: [{ scale: curve(clock, 0.35, 1.0, 0.001, 1) }],
      }} />
      <Animated.View pointerEvents="none" style={{
        position: 'absolute', width: D * 0.8, height: D * 0.8, borderRadius: D * 0.4, left: width / 2 - D * 0.4, top: height * 0.32 - D * 0.4,
        borderWidth: 26, borderColor: 'rgba(255,240,200,0.5)',
        opacity: curve(clock, 0.55, 1.4, 1, 0, k => k), transform: [{ scale: curve(clock, 0.55, 1.4, 0.001, 1) }],
      }} />
      <Motes n={14} spread={width * 0.8} riseBy={220} color="#fff6dc" start={1.0} clock={clock} reduce={reduce} period={2600} seed={5} y={height * 0.5} />
      <Layout buttons={<Button label="Continue" onPress={onClose} ready={ready} clock={clock} t0={2.8} style={{ backgroundColor: C.ink }} textStyle={{ color: C.gold }} />}>
        <View style={{ height: 180, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.Image source={ICON.bolt} style={{
            width: 150, height: 150,
            opacity: curve(clock, 0, 0.3, 0, 1),
            transform: [
              // Charges small, then slams in as the colour floods.
              { scale: clock.interpolate({ inputRange: [0, 0.3, 0.35, 0.45, 0.55, 0.62], outputRange: [0, 0.45, 2.1, 1.35, 1.08, 1], extrapolate: 'clamp' }) },
              { rotate: clock.interpolate({ inputRange: [0.62, 0.7, 0.78, 0.86, 0.95], outputRange: ['0deg', '6deg', '-4deg', '2deg', '0deg'], extrapolate: 'clamp' }) },
            ],
          }} />
        </View>
        <Animated.Text style={[s.bigNumber, NO_SHADE, { color: C.ink, fontSize: 92 }, {
          opacity: curve(clock, 0.85, 1.05, 0, 1),
          transform: [{ scale: curve(clock, 1.75, 2.1, 1, 1, k => 1 + 0.12 * bump(k)) }],
        }]}>{formatMultiplier(Math.round(shown * 100) / 100)}</Animated.Text>
        <Animated.Text accessibilityRole="header" style={[s.title, NO_SHADE, { color: C.ink }, rise(clock, 1.6)]}>Your bonus went up</Animated.Text>
        <Animated.Text style={[s.sub, NO_SHADE, { color: '#4a3a1e', marginTop: 8 }, rise(clock, 1.75)]}>
          {c.days} perfect days in a row, so every prayer now earns{' '}
          <Text style={{ color: C.ink, fontWeight: '700' }}>{formatMultiplier(c.multiplier)} XP</Text>.
        </Animated.Text>
        <Animated.View style={{ flexDirection: 'row', gap: 9, marginTop: 30, marginHorizontal: 22, opacity: curve(clock, 2.0, 2.3, 0, 1) }}>
          {tiers.map(t => {
            const isNow = t.minDays === c.days;
            const past = t.minDays < c.days;
            return (
              <Animated.View key={t.minDays} style={[s.tier, (isNow || past) && s.tierOn, past && { opacity: 0.55 },
                isNow && { transform: [{ scale: curve(clock, 2.45, 2.8, 1, 1, k => 1 + 0.18 * bump(k)) }] }]}>
                <Text style={[s.tierValue, (isNow || past) && { color: C.gold }]}>{formatMultiplier(t.multiplier)}</Text>
                <Text style={[s.tierDays, (isNow || past) && { color: C.gold }]}>{t.minDays} DAYS</Text>
              </Animated.View>
            );
          })}
        </Animated.View>
      </Layout>
    </>
  );
}

// ─── 4. A tree flourishes ────────────────────────────────────────────────────

function FlourishedScreen({ c, onClose }: { c: Extract<Celebration, { kind: 'flourished' }>; onClose: () => void }) {
  const s = useS();
  const { clock, reduce } = useClock(4.2);
  const { width } = useWindowDimensions();
  const T = [0.45, 1.15, 1.8, 2.45], TB = T[3];
  const ready = useReady(TB + 1.1, reduce);
  useSound('flourish', T[0], reduce);
  useAt(T, i => tapAt(reduce, i === 3 ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light), reduce);
  const art = TREE_ART[c.treeType] ?? TREE_ART.Basic;
  const names = stageNames(TREE_ART[c.treeType] ? c.treeType : 'Basic');
  const heights = [72, 128, 176, 196];
  const tileW = Math.min(333, width * 0.85);
  const name = TREE_SHORT_NAME[c.treeType] ?? 'tree';
  const steps = ['Sapling', 'Growing', 'Grown', 'Flourishing'];
  return (
    <>
      <Backdrop clock={clock} glow="#1f3a3a" glowY={0.34} />
      <Layout buttons={<Button label="See my garden" onPress={onClose} ready={ready} clock={clock} t0={TB + 1.1} />}>
        <View style={{ alignItems: 'center' }}>
          <View style={{ position: 'absolute', top: 0, alignItems: 'center', justifyContent: 'center', height: 250 }}>
            <Glow size={280} color="#9fd27a" opacity={curve(clock, TB, TB + 0.5, 0, 0.6)} />
          </View>
          <Animated.View style={{ opacity: curve(clock, 0.05, 0.4, 0, 1), transform: [{ translateY: curve(clock, 0.05, 0.45, 16, 0) }] }}>
            <TileStage width={tileW} height={300}>
              {/* A ring of light where the tree stands, each time it grows */}
              {T.map((t, i) => (
                <Animated.View key={`ring${i}`} style={{
                  position: 'absolute', left: -100, top: -20, width: 200, height: 40, borderRadius: 100,
                  backgroundColor: 'rgba(255,236,170,0.55)',
                  opacity: curve(clock, t, t + 0.5, 0.9, 0, k => k),
                  transform: [{ scale: curve(clock, t, t + 0.5, 0.4, 1.1, k => k) }],
                }} />
              ))}
              {art.map((src, i) => (
                <Planted key={i} source={src} tree={names[i]} visibleHeight={heights[i]} style={{
                  opacity: i < 3
                    ? clock.interpolate({ inputRange: [T[i], T[i] + 0.1, T[i + 1], T[i + 1] + 0.1], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' })
                    : curve(clock, T[i], T[i] + 0.1, 0, 1, k => k),
                  transform: [{ scale: curve(clock, T[i], T[i] + (i === 3 ? 0.6 : 0.45), i ? 0.78 : 0.2, 1, back(i === 3 ? 2.6 : 2)) }],
                }} />
              ))}
            </TileStage>
          </Animated.View>
          <View style={{ position: 'absolute', top: 140 }}>
            <Burst t0={TB + 0.05} clock={clock} reach={130} flat={0.8} />
          </View>
          <View style={{ position: 'absolute', top: 260, left: 0, right: 0 }}>
            <Motes n={10} spread={240} riseBy={120} color="#ffe38c" size={3} period={3200} start={TB + 0.2} clock={clock} reduce={reduce} seed={9} />
          </View>
        </View>
        <Animated.View style={{ flexDirection: 'row', marginTop: 18, marginHorizontal: 40, opacity: curve(clock, 0.3, 0.6, 0, 1) }}>
          {steps.map((label, i) => {
            const on = curve(clock, T[i], T[i] + 0.1, 0, 1, k => k);
            return (
              <View key={label} style={{ flex: 1, alignItems: 'center' }}>
                <View style={s.stepDot}>
                  <Animated.View style={[StyleSheet.absoluteFill, s.stepDotOn, { opacity: on }]} />
                </View>
                {/* The lit label fades in exactly over the dim one */}
                <View style={{ marginTop: 6, alignSelf: 'stretch' }}>
                  <Text style={s.stepLabel}>{label}</Text>
                  <Animated.Text style={[s.stepLabel, s.stepLabelOn, StyleSheet.absoluteFill, { opacity: on }]}>{label}</Animated.Text>
                </View>
              </View>
            );
          })}
        </Animated.View>
        <Animated.Text accessibilityRole="header" style={[s.title, { marginTop: 24 }, rise(clock, TB + 0.35)]}>Your {name} has flourished</Animated.Text>
        <Animated.Text style={[s.sub, { marginTop: 8 }, rise(clock, TB + 0.5)]}>It grew a little with every prayer you logged.</Animated.Text>
        {c.trees > 1 && (
          <Animated.View style={[s.chip, rise(clock, TB + 0.75)]}>
            <Image source={ICON.seedling} style={{ width: 20, height: 20 }} />
            <Text style={s.chipText}>{c.trees} trees in your garden</Text>
          </Animated.View>
        )}
      </Layout>
    </>
  );
}

// ─── 5. Streak saved ─────────────────────────────────────────────────────────

function FreezeSavedScreen({ c, onClose }: { c: Extract<Celebration, { kind: 'freezeSaved' }>; onClose: () => void }) {
  const s = useS();
  const { clock, reduce } = useClock(1.6);
  const ready = useReady(0.9, reduce);
  useSound('freeze', 0.1, reduce);
  const float = useLoop(4000, reduce);
  const icons = Math.min(5, c.freezesLeft + 1);
  return (
    <>
      <Backdrop clock={clock} glow="#1f3550" glowY={0.3} />
      <Layout buttons={<Button label="Thanks" onPress={onClose} ready={ready} clock={clock} t0={0.9} />}>
        <View style={{ height: 200, alignItems: 'center', justifyContent: 'center' }}>
          <Glow size={240} color={C.ice} opacity={0.55} />
          <Animated.Image source={ICON.freeze} style={{
            width: 190, height: 190,
            opacity: curve(clock, 0.1, 0.3, 0, 1),
            transform: [
              { scale: curve(clock, 0.1, 0.6, 0.6, 1, back()) },
              { translateY: float.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -5, 0] }) },
            ],
          }} />
        </View>
        <Animated.Text accessibilityRole="header" style={[s.title, { marginTop: 14 }, rise(clock, 0.35)]}>Your streaks are safe</Animated.Text>
        <Animated.Text style={[s.sub, { marginTop: 8 }, rise(clock, 0.45)]}>{freezeSavedLine(c.missed, c.wholeDays)}</Animated.Text>
        <Animated.View style={[{ flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: 30 }, rise(clock, 0.6)]}>
          {Array.from({ length: icons }, (_, i) => (
            <View key={i} style={[s.freezeBox, i === 0 && { opacity: 0.3 }]}>
              <Image source={ICON.freeze} style={{ width: 58, height: 58 }} />
            </View>
          ))}
        </Animated.View>
        <Animated.Text style={[s.caption, rise(clock, 0.65)]}>
          {c.freezesLeft === 0 ? 'That was your last freeze. There are more in the Shop.'
            : `${c.freezesLeft} ${c.freezesLeft === 1 ? 'freeze' : 'freezes'} left`}
        </Animated.Text>
        <Animated.View style={[{ flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 28, marginTop: 26 }, rise(clock, 0.75)]}>
          {PRAYERS.map(p => (
            <View key={p} style={{ alignItems: 'center' }}>
              <Text style={s.streakNumber}>{c.streaks[p] ?? 0}</Text>
              <Text style={s.streakLabel}>{p.toUpperCase()}</Text>
            </View>
          ))}
        </Animated.View>
      </Layout>
    </>
  );
}

// ─── 6. The weekly recap ─────────────────────────────────────────────────────

const MARK_STYLE: Record<DayMark, ViewStyle> = {
  prayed: { backgroundColor: C.gold },
  madeUp: { backgroundColor: C.peach, transform: [{ scale: 0.7 }] },
  freeze: { backgroundColor: C.ice },
  rest: { backgroundColor: '#8b93c9', height: 4, marginTop: 6, borderRadius: 2 },
  missed: { borderWidth: 2, borderColor: '#3a4462' },
  none: { backgroundColor: 'rgba(255,255,255,0.06)', transform: [{ scale: 0.5 }] },
};
const MARK_LABEL: Partial<Record<DayMark, string>> = { prayed: 'Prayed', madeUp: 'Made up', freeze: 'Freeze used', rest: 'Rest', missed: 'Missed' };
const LEGEND_COLOUR: Partial<Record<DayMark, string>> = { prayed: C.gold, madeUp: C.peach, freeze: C.ice, rest: '#8b93c9', missed: '#3a4462' };

const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function dayMonth(key: string) {
  const [, m, d] = key.split('-').map(Number);
  return { d, m: MONTH[m - 1] };
}
function weekRange(r: WeekRecap) {
  const a = dayMonth(r.startKey), b = dayMonth(r.endKey);
  return a.m === b.m ? `${a.d} TO ${b.d} ${b.m}` : `${a.d} ${a.m} TO ${b.d} ${b.m}`;
}

// Lazily required, as in VerseShareCard: an older build without these native
// modules must not crash, only go without sharing.
function shareTools() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const capture = require('react-native-view-shot').captureRef as (ref: unknown, opts: object) => Promise<string>;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Sharing = require('expo-sharing') as typeof import('expo-sharing');
    return { capture, Sharing };
  } catch {
    return null;
  }
}

function WeekRecapScreen({ c, onClose }: { c: Extract<Celebration, { kind: 'weekRecap' }>; onClose: () => void }) {
  const s = useS();
  const { clock, reduce } = useClock(1.8);
  const ready = useReady(1.0, reduce);
  useSound('week', 0.1, reduce);
  const shotRef = useRef<View>(null);
  const [sharing, setSharing] = useState(false);
  const day = useDay();
  const win = useWindowDimensions();
  // Where the picture sits on screen while it is being taken, so the sky inside it lines up.
  const [shotAt, setShotAt] = useState<{ x: number; y: number } | null>(null);
  const r = c.recap;
  const used = new Set<DayMark>();
  r.days.forEach(d => PRAYERS.forEach(p => used.add(d.marks[p])));
  const legend = (['prayed', 'madeUp', 'freeze', 'rest', 'missed'] as DayMark[]).filter(m => used.has(m));
  const best = recapBestLine(r);

  const share = async () => {
    const tools = shareTools();
    if (!tools || sharing) return;
    setSharing(true);
    try {
      if (!(await tools.Sharing.isAvailableAsync())) return;
      // Let the niyyah leave the page first, then see where the picture sits.
      await new Promise(res => setTimeout(res, 60));
      const at = await new Promise<{ x: number; y: number }>(res => {
        if (!shotRef.current) return res({ x: 0, y: 0 });
        shotRef.current.measureInWindow((x, y) => res({ x, y }));
      });
      setShotAt(at);
      await new Promise(res => setTimeout(res, 120));
      const uri = await tools.capture(shotRef, { format: 'png', quality: 1, result: 'tmpfile' });
      await tools.Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share my week', UTI: 'public.png' });
    } catch {
      // Sharing is a nicety: never interrupt with an error.
    } finally {
      setShotAt(null);
      setSharing(false);
    }
  };

  return (
    <>
      <Backdrop clock={clock} glow="#26294a" glowY={0.18} />
      <Layout scroll buttons={<>
        {!!shareTools() && (
          <Animated.View style={rise(clock, 1.0, 0.4, 10)} pointerEvents={ready ? 'auto' : 'none'}>
            <Tap accessibilityRole="button" onPress={share} style={s.secondary} pressedStyle={{ opacity: 0.6 }}>
              <Text style={s.secondaryText}>{sharing ? 'Getting it ready…' : 'Share my week'}</Text>
            </Tap>
          </Animated.View>
        )}
        <Button label="Keep growing" onPress={onClose} ready={ready} clock={clock} t0={1.0} />
      </>}>
        <View ref={shotRef} collapsable={false} style={{ paddingVertical: 10, overflow: 'hidden' }}>
          {shotAt && (
            <Image source={day ? DAY_SKY : NIGHT_SKY} resizeMode="cover"
              style={{ position: 'absolute', left: -shotAt.x, top: -shotAt.y, width: win.width, height: win.height }} />
          )}
          <Animated.Text style={[s.kicker, rise(clock, 0.1)]}>YOUR WEEK · {weekRange(r).toUpperCase()}</Animated.Text>
          <Animated.Text accessibilityRole="header" style={[s.title, { marginTop: 4 }, rise(clock, 0.15)]}>{recapTitle(r)}</Animated.Text>
          <Animated.View style={[{ alignItems: 'center', marginTop: 10 }, rise(clock, 0.25)]}>
            <Text style={s.recapNumber}>{r.prayed}<Text style={s.recapOf}> of {r.possible}</Text></Text>
            <Text style={s.recapLabel}>prayers prayed</Text>
          </Animated.View>
          {/* Gone while the picture to share is taken: an intention is between them and Allah. */}
          {!!c.niyyah && !sharing && (
            <Animated.View style={[s.card, { marginTop: 14, paddingVertical: 11, alignItems: 'center' }, rise(clock, 0.3, 0.4, 16)]}>
              <Text style={s.niyyahDay}>YOUR NIYYAH · DAY {c.niyyah.day} OF {NIYYAH_DAYS}</Text>
              <Text style={s.niyyahText}>{c.niyyah.text}</Text>
              {!!c.niyyah.line && <Text style={s.niyyahLine}>{c.niyyah.line}</Text>}
            </Animated.View>
          )}
          <Animated.View style={[s.card, { marginTop: c.niyyah && !sharing ? 10 : 18, paddingVertical: 12 }, rise(clock, 0.35, 0.4, 16)]}>
            <View style={s.gridRow}>
              <Text style={s.gridName} />
              {r.days.map((d, i) => <Text key={i} style={s.gridLetter}>{d.letter}</Text>)}
            </View>
            {PRAYERS.map(p => (
              <View key={p} style={s.gridRow}>
                <Text style={s.gridName}>{p}</Text>
                {r.days.map((d, i) => (
                  <View key={i} style={s.gridCell}>
                    <View style={[s.dot, MARK_STYLE[d.marks[p]]]} />
                  </View>
                ))}
              </View>
            ))}
            <View style={s.legend}>
              {legend.map(m => (
                <View key={m} style={s.legendItem}>
                  <View style={[s.legendDot, { backgroundColor: LEGEND_COLOUR[m] }]} />
                  <Text style={s.legendText}>{MARK_LABEL[m]}</Text>
                </View>
              ))}
            </View>
          </Animated.View>
          <Animated.View style={[{ flexDirection: 'row', gap: 10, marginHorizontal: 24, marginTop: 12 }, rise(clock, 0.45, 0.4, 16)]}>
            <Stat icon={ICON.star} value={r.perfectDays} label={r.perfectDays === 1 ? 'perfect day' : 'perfect days'} />
            <Stat icon={ICON.fire} value={c.bestStreak} label="best streak" />
            <Stat icon={ICON.seedling} value={c.trees} label={c.trees === 1 ? 'tree growing' : 'trees growing'} />
          </Animated.View>
          {!!best && r.best && (
            <Animated.View style={[s.best, rise(clock, 0.55, 0.4, 16)]}>
              <Image source={PRAYER_ART[r.best.prayer]} style={{ width: 28, height: 28, borderRadius: 8 }} />
              <Text style={s.bestText}>
                <Text style={{ color: C.peach, fontWeight: '600' }}>{best.split('. ')[0]}.</Text>{' '}{best.split('. ').slice(1).join('. ')}
              </Text>
            </Animated.View>
          )}
          <Text style={s.brand}>Grow Pray</Text>
        </View>
      </Layout>
    </>
  );
}

function Stat({ icon, value, label }: { icon: ImageSourcePropType; value: number; label: string }) {
  const s = useS();
  return (
    <View style={s.stat}>
      <Image source={icon} style={{ width: 26, height: 26, borderRadius: 6 }} />
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

// ─── Thirty days of a niyyah ─────────────────────────────────────────────────

function NiyyahScreen({ c, onClose, onRenew }: { c: Extract<Celebration, { kind: 'niyyah' }>; onClose: () => void; onRenew: () => void }) {
  const s = useS();
  const { clock, reduce } = useClock(3);
  const { width, height } = useWindowDimensions();
  const ready = useReady(1.7, reduce);
  useSound('flourish', 0.4, reduce);
  useAt(0.55, () => tapAt(reduce, Haptics.ImpactFeedbackStyle.Medium), reduce);
  const stage = Math.max(0, Math.min(3, c.stage));
  const short = height < 700;
  const stand = short ? 210 : 280;
  return (
    <>
      <Backdrop clock={clock} glow="#1f3a3a" glowY={0.32} />
      <Layout buttons={<>
        <Button label="Renew it for 30 more days" onPress={() => { onRenew(); onClose(); }} ready={ready} clock={clock} t0={1.7} />
        <Animated.View style={rise(clock, 1.8, 0.4, 10)} pointerEvents={ready ? 'auto' : 'none'}>
          <Tap accessibilityRole="button" onPress={onClose} style={s.secondary} pressedStyle={{ opacity: 0.6 }}>
            <Text style={s.secondaryText}>Not now</Text>
          </Tap>
        </Animated.View>
      </>}>
        <View style={{ alignItems: 'center' }}>
          <View style={{ position: 'absolute', top: 0, alignItems: 'center', justifyContent: 'center', height: stand - 40 }}>
            <Glow size={280} color="#9fd27a" opacity={curve(clock, 0.5, 1.1, 0, 0.6)} />
          </View>
          <Animated.View style={{ opacity: curve(clock, 0.05, 0.4, 0, 1) }}>
            <TileStage width={Math.min(short ? 250 : 320, width * 0.82)} height={stand}>
              <Planted source={TREE_ART.Basic[stage]} tree={stageNames('Basic')[stage]} visibleHeight={[72, 128, 170, 190][stage] * (short ? 0.76 : 1)} style={{
                opacity: curve(clock, 0.4, 0.5, 0, 1), transform: [{ scale: curve(clock, 0.4, 0.95, 0.5, 1, back()) }],
              }} />
            </TileStage>
          </Animated.View>
          <View style={{ position: 'absolute', top: stand - 50, left: 0, right: 0 }}>
            <Motes n={10} spread={240} riseBy={120} color="#ffe38c" size={3} period={3200} start={0.9} clock={clock} reduce={reduce} seed={9} />
          </View>
        </View>
        <Animated.Text style={[s.kicker, { marginTop: 16 }, rise(clock, 0.7)]}>YOUR NIYYAH</Animated.Text>
        <Animated.Text accessibilityRole="header" style={[s.title, { marginTop: 4 }, rise(clock, 0.8)]}>Thirty days, alhamdulillah</Animated.Text>
        <Animated.Text style={[s.sub, { marginTop: 10, fontSize: 17, lineHeight: 24 }, rise(clock, 0.95)]}>“{c.text}”</Animated.Text>
        {!!c.line && (
          <Animated.View style={[s.chip, { marginTop: 16, height: undefined, minHeight: 38, paddingLeft: 16, paddingRight: 16 }, rise(clock, 1.15)]}>
            <Text style={[s.chipText, { fontSize: 15 }]}>{c.line}</Text>
          </Animated.View>
        )}
        <Animated.Text style={[s.sub, { marginTop: 14 }, rise(clock, 1.3)]}>May Allah accept it from you.</Animated.Text>
      </Layout>
    </>
  );
}

// ─── 7. Welcome back ─────────────────────────────────────────────────────────

function WelcomeBackScreen({ c, onClose }: { c: Extract<Celebration, { kind: 'welcomeBack' }>; onClose: () => void }) {
  const s = useS();
  const { clock, reduce } = useClock(2);
  const { width } = useWindowDimensions();
  const ready = useReady(1.1, reduce);
  useSound('welcome', 0.2, reduce);
  const tileW = Math.min(260, width * 0.66);
  return (
    <>
      <Backdrop clock={clock} glow="#2b3348" glowY={0.34} />
      <Layout buttons={<Button label="Let's begin" onPress={onClose} ready={ready} clock={clock} t0={1.1} />}>
        <View style={{ alignItems: 'center' }}>
          <View style={{ position: 'absolute', top: 10, height: 200, justifyContent: 'center' }}>
            <Glow size={240} color="#f3d48a" opacity={curve(clock, 0.3, 1, 0, 0.45)} />
          </View>
          <Animated.View style={{ opacity: curve(clock, 0.1, 0.5, 0, 1), transform: [{ translateY: curve(clock, 0.1, 0.55, 14, 0) }] }}>
            <TileStage width={tileW} height={190}>
              {/* The seedling's own soil sits on the grass: the picture's soil base is 78% down. */}
              <Animated.Image source={ICON.seedling} style={{
                position: 'absolute', width: 80, height: 80, left: -40, top: -60, transformOrigin: '50% 78%',
                transform: [{ scale: curve(clock, 0.45, 0.95, 0, 1, back()) }],
              }} />
            </TileStage>
          </Animated.View>
          <View style={{ position: 'absolute', top: 150, left: 0, right: 0 }}>
            <Motes n={8} spread={200} riseBy={110} color="#ffe38c" size={3} period={3000} start={0.6} clock={clock} reduce={reduce} seed={4} />
          </View>
        </View>
        <Animated.Text accessibilityRole="header" style={[s.title, { marginTop: 22 }, rise(clock, 0.6)]}>Welcome back</Animated.Text>
        <Animated.Text style={[s.sub, { marginTop: 8 }, rise(clock, 0.7)]}>
          {c.streaksKept
            ? 'Your garden has missed you, and your streaks are still going.'
            : 'Your garden has missed you. A new streak starts with your next prayer.'}
        </Animated.Text>
        {!!c.nextPrayer && !!c.nextTime && (
          <Animated.View style={[s.nextCard, rise(clock, 0.85, 0.4, 14)]}>
            {!!PRAYER_ART[c.nextPrayer] && <Image source={PRAYER_ART[c.nextPrayer]} style={{ width: 46, height: 46, borderRadius: 12 }} />}
            <View style={{ flex: 1 }}>
              <Text style={s.nextTitle}>Next: {c.nextPrayer} at {c.nextTime}</Text>
              <Text style={s.nextSub}>{c.streaksKept ? 'Pray it to keep your streaks growing.' : 'Pray it and your new streak begins.'}</Text>
            </View>
          </Animated.View>
        )}
      </Layout>
    </>
  );
}

// ─── The host ────────────────────────────────────────────────────────────────

/**
 * Shows one celebration full screen. `id` changes for every new one, so each
 * screen starts its animation from the beginning.
 */
export function CelebrationHost({ item, id, onClose, onRenewNiyyah, isDay = false }: { item: Celebration | null; id: number; onClose: () => void; onRenewNiyyah: () => void; isDay?: boolean }) {
  const s = isDay ? STYLES.day : STYLES.night;
  const screen = (() => {
    if (!item) return null;
    switch (item.kind) {
      case 'streak': return <StreakScreen key={id} c={item} onClose={onClose} />;
      case 'perfectDay': return <PerfectDayScreen key={id} c={item} onClose={onClose} />;
      case 'bonus': return <BonusScreen key={id} c={item} onClose={onClose} />;
      case 'flourished': return <FlourishedScreen key={id} c={item} onClose={onClose} />;
      case 'freezeSaved': return <FreezeSavedScreen key={id} c={item} onClose={onClose} />;
      case 'weekRecap': return <WeekRecapScreen key={id} c={item} onClose={onClose} />;
      case 'niyyah': return <NiyyahScreen key={id} c={item} onClose={onClose} onRenew={onRenewNiyyah} />;
      case 'welcomeBack': return <WelcomeBackScreen key={id} c={item} onClose={onClose} />;
    }
  })();
  return (
    <Modal visible={!!item} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <DayContext.Provider value={isDay}>
        <View style={s.root} accessibilityViewIsModal>{screen}</View>
      </DayContext.Provider>
    </Modal>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

// Day text sits straight on a bright sky, so it is white with a soft shadow, and
// cards turn to dark glass, as on the garden screen. Night keeps the solid colours.
const SHADE = { textShadowColor: 'rgba(6,16,40,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8 };
const GLASS = { backgroundColor: 'rgba(12,20,44,0.6)', borderColor: 'rgba(255,255,255,0.16)' };
const NO_SHADE = { textShadowColor: 'transparent', textShadowRadius: 0 };

function makeStyles(day: boolean) {
  const sh = day ? SHADE : {};
  const glass = day ? GLASS : {};
  const onSky = (night: string, dayColour = 'rgba(255,255,255,0.92)') => (day ? { color: dayColour, ...SHADE } : { color: night });
  return StyleSheet.create({
  root: { flex: 1, backgroundColor: day ? '#5d9be6' : C.navy },
  title: { ...onSky(C.title, '#ffffff'), fontFamily: FONTS.display, fontSize: 30, lineHeight: 36, textAlign: 'center', letterSpacing: -0.3, marginHorizontal: 24 },
  sub: { ...onSky(C.sub, 'rgba(255,255,255,0.95)'), fontSize: 15, lineHeight: 21, textAlign: 'center', marginHorizontal: 32 },
  bigNumber: { ...sh, fontFamily: FONTS.display, fontSize: 104, textAlign: 'center', letterSpacing: -2 },
  cta: { height: 54, borderRadius: 27, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: C.ink, fontWeight: '600', fontSize: 17 },
  secondary: { height: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { ...onSky('#c9ced9', '#ffffff'), fontWeight: '600', fontSize: 16 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingLeft: 8, paddingRight: 16, borderRadius: 20,
    backgroundColor: 'rgba(243,196,113,0.12)', borderWidth: 1, borderColor: 'rgba(243,196,113,0.28)',
    ...(day ? { backgroundColor: 'rgba(12,20,44,0.55)', borderColor: 'rgba(243,196,113,0.5)' } : {}),
  },
  pillIcon: { width: 26, height: 26 },
  pillText: { color: C.gold, fontWeight: '600', fontSize: 16 },
  track: { position: 'absolute', top: 21, height: 6, borderRadius: 3, backgroundColor: day ? 'rgba(12,20,44,0.45)' : '#262f4a' },
  trackFill: { position: 'absolute', top: 21, height: 6, borderRadius: 3, backgroundColor: C.ember },
  node: {
    position: 'absolute', top: 0, width: 48, height: 48, borderRadius: 14, backgroundColor: '#1c2440',
    borderWidth: 2, borderColor: '#2e3858', alignItems: 'center', justifyContent: 'center',
  },
  nodeDone: { borderColor: C.ember, backgroundColor: '#3b2a2a' },
  nodeNow: { borderRadius: 12, backgroundColor: '#3b2a2a', borderWidth: 2, borderColor: '#ff8a3d', alignItems: 'center', justifyContent: 'center', margin: -2 },
  nodeText: { color: C.muted, fontWeight: '600', fontSize: 16 },
  nodeCap: { position: 'absolute', top: 56, width: 80, textAlign: 'center', fontSize: 12, ...onSky(C.muted) },
  prayerTile: { width: 62, height: 62, borderRadius: 17, overflow: 'hidden', backgroundColor: '#1c2440' },
  check: {
    position: 'absolute', right: -6, bottom: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: C.green,
    borderWidth: 2.5, borderColor: C.navy, alignItems: 'center', justifyContent: 'center',
  },
  checkMark: { color: '#fff', fontSize: 12, fontWeight: '800', marginTop: -1 },
  prayerName: { marginTop: 10, fontSize: 11, fontWeight: '700', letterSpacing: 0.4, ...onSky(C.text, '#ffffff') },
  card: { marginHorizontal: 24, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.cardLine, padding: 16, paddingHorizontal: 18, ...glass },
  cardRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  cardLabel: { color: C.text, fontWeight: '600', fontSize: 15 },
  cardNumber: { fontFamily: FONTS.display, fontSize: 34, lineHeight: 38, color: C.gold },
  bar: { marginTop: 12, height: 8, borderRadius: 4, backgroundColor: '#262f4a', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: C.gold },
  cardSmall: { marginTop: 9, fontSize: 13, color: '#98a1b5' },
  tier: { flex: 1, height: 62, borderRadius: 16, borderWidth: 2, borderColor: 'rgba(20,24,42,0.22)', alignItems: 'center', justifyContent: 'center' },
  tierOn: { backgroundColor: C.ink, borderColor: C.ink },
  tierValue: { fontFamily: FONTS.display, fontSize: 19, color: 'rgba(20,24,42,0.55)' },
  tierDays: { fontSize: 11, fontWeight: '700', marginTop: 2, color: 'rgba(20,24,42,0.55)' },
  stepDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: day ? 'rgba(12,20,44,0.4)' : '#2a3452', overflow: 'hidden' },
  stepDotOn: { backgroundColor: '#9fd27a' },
  stepLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.3, ...onSky('#59627b', 'rgba(255,255,255,0.6)'), textAlign: 'center' },
  stepLabelOn: { color: day ? '#f4ffe8' : '#cfe8b4' },
  chip: {
    flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 7, marginTop: 22, height: 34, paddingLeft: 8, paddingRight: 14,
    borderRadius: 17, backgroundColor: C.card, borderWidth: 1, borderColor: C.cardLine, ...glass,
  },
  chipText: { color: '#dfe3ec', fontSize: 14, fontWeight: '600' },
  freezeBox: { width: 58, height: 58, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  caption: { marginTop: 12, textAlign: 'center', fontSize: 13, ...onSky('#8ea0bd'), marginHorizontal: 24 },
  streakNumber: { ...sh, fontFamily: FONTS.display, fontSize: 21, color: C.ember },
  streakLabel: { fontSize: 11, fontWeight: '600', ...onSky(C.muted, 'rgba(255,255,255,0.85)'), letterSpacing: 0.3, marginTop: 2 },
  kicker: { textAlign: 'center', fontSize: 13, fontWeight: '700', letterSpacing: 1, ...onSky(C.peach, '#ffe7c4') },
  recapNumber: { ...sh, fontFamily: FONTS.display, fontSize: 62, lineHeight: 68, color: C.gold },
  recapOf: { fontFamily: FONTS.display, fontSize: 28, color: day ? 'rgba(255,255,255,0.92)' : C.sub },
  recapLabel: { fontSize: 16, ...onSky(C.sub), marginTop: 2 },
  gridRow: { flexDirection: 'row', alignItems: 'center', height: 28 },
  gridName: { width: 64, fontSize: 12, fontWeight: '600', color: '#98a1b5' },
  gridLetter: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', color: '#6c7590' },
  gridCell: { flex: 1, alignItems: 'center' },
  dot: { width: 16, height: 16, borderRadius: 8 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 12, marginTop: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  legendText: { fontSize: 11, color: C.muted },
  stat: { flex: 1, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.cardLine, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center', ...glass },
  statValue: { fontFamily: FONTS.display, fontSize: 20, color: C.text, marginTop: 4 },
  statLabel: { fontSize: 11, color: '#98a1b5', textAlign: 'center' },
  best: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 24, marginTop: 12, minHeight: 48, paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 14, backgroundColor: day ? 'rgba(12,20,44,0.55)' : 'rgba(232,168,124,0.12)',
  },
  bestText: { flex: 1, fontSize: 14, color: C.text, lineHeight: 19 },
  niyyahDay: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.8, color: C.peach },
  niyyahText: { fontFamily: FONTS.display, fontSize: 17, lineHeight: 22, color: C.text, textAlign: 'center', marginTop: 3 },
  niyyahLine: { fontSize: 14, lineHeight: 19, color: '#c3cad9', textAlign: 'center', marginTop: 3 },
  brand: { textAlign: 'center', marginTop: 12, fontFamily: FONTS.display, fontSize: 13, ...onSky('rgba(255,255,255,0.28)', 'rgba(255,255,255,0.75)') },
  nextCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 24, marginTop: 28, height: 70, paddingHorizontal: 14,
    borderRadius: 18, backgroundColor: C.card, borderWidth: 1, borderColor: C.cardLine, ...glass,
  },
  nextTitle: { color: C.text, fontWeight: '600', fontSize: 16 },
  nextSub: { color: '#98a1b5', fontSize: 13, marginTop: 2 },
  });
}
const STYLES = { night: makeStyles(false), day: makeStyles(true) };
const useS = () => (useDay() ? STYLES.day : STYLES.night);
