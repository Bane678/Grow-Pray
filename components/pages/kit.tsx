// The shared look of every page except the garden, Settings and Premium: cream
// cards under the daytime sky, navy cards under the night one.

import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { FONTS } from '../../theme/typography';
import { Tap } from '../SettingsList';
import { BlockSides, blockDepth } from '../GroundSides';
import { TREE_FEET, stageNames, standAt } from '../../lib/treeFeet';

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const DAY = {
  isDay: true,
  card: '#fdf8ec',
  /** A shade off the card, for things that sit inside it. */
  well: '#f0e7d3',
  raised: '#ffffff',
  ink: '#1c2338',
  dim: '#5a6076',
  line: '#e6dcc6',
  track: '#e8dfcb',
  gold: '#e9b04e',
  accent: '#a8602f',
  heart: '#b8403f',
  good: '#3f7a35',
  error: '#a23a2c',
  quiet: '#6b7086',
  /** Round the bar of tabs. */
  edge: '#e2d6bb',
};
export type Palette = typeof DAY;
const NIGHT: Palette = {
  isDay: false,
  card: '#151d37',
  well: '#0d1429',
  raised: '#313c61',
  ink: '#fbf6ee',
  dim: '#b3bbcd',
  line: '#28324f',
  track: '#2f3a5c',
  gold: '#f3c471',
  accent: '#f0b48a',
  heart: '#f28b85',
  good: '#8fce7f',
  error: '#ffb4a4',
  quiet: '#98a1b8',
  edge: '#33406a',
};
/** Words on gold, and the purse. Gold is gold by day and by night. */
export const ON_GOLD = '#14182a';
const ON_SKY = '#fffaf2';

const PaletteContext = React.createContext<Palette>(NIGHT);
export const usePalette = () => React.useContext(PaletteContext);
export function DayNight({ isDay, children }: { isDay: boolean; children: React.ReactNode }) {
  return <PaletteContext.Provider value={isDay ? DAY : NIGHT}>{children}</PaletteContext.Provider>;
}

/** One stylesheet for the day and one for the night, each made once. */
export function themed<T>(make: (p: Palette) => T): () => T {
  const day = make(DAY);
  const night = make(NIGHT);
  return () => (usePalette().isDay ? day : night);
}

/** The bar of tabs, without the space below it for the home indicator. */
export const TAB_BAR_HEIGHT = 80;
/** Room to leave at the end of a page, whose last half bar is hidden behind the tabs. */
export const PAGE_END = TAB_BAR_HEIGHT / 2 + 6;

const COIN = require('../../assets/Garden Assets/Icons/Icon_Coin.png');
export function Coin({ size = 21 }: { size?: number }) {
  return <Image source={COIN} style={{ width: size, height: size }} resizeMode="contain" />;
}

export function PageTitle({ children, coins }: { children: string; coins?: number }) {
  return (
    <View style={k.top}>
      <Text style={k.title} accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.25}>{children}</Text>
      {coins !== undefined && (
        <View style={k.purse} accessible accessibilityLabel={`${coins} coins`}>
          <Coin />
          <Text style={k.purseText} maxFontSizeMultiplier={1.25}>{coins.toLocaleString()}</Text>
        </View>
      )}
    </View>
  );
}

/** The top of a page that opens over the tabs: a way back, its name, its tools. */
export function PageBar({ title, onBack, backLabel, children }: {
  title: string; onBack: () => void; backLabel: string; children?: React.ReactNode;
}) {
  return (
    <View style={k.bar}>
      <SkyButton icon="chevron-left" size={30} label={backLabel} onPress={onBack} />
      <Text style={k.barTitle} accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.25}>{title}</Text>
      {children}
    </View>
  );
}

export function SkyButton({ icon, label, onPress, size = 24, disabled, selected }: {
  icon: IconName; label: string; onPress: () => void; size?: number; disabled?: boolean; selected?: boolean;
}) {
  return (
    <TouchableOpacity
      // On touch down: a list that is still gliding holds back a normal tap until it stops.
      onPressIn={onPress}
      disabled={disabled}
      activeOpacity={0.6}
      style={[k.skyButton, disabled && { opacity: 0.35 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      onAccessibilityTap={onPress}
    >
      <MaterialCommunityIcons name={icon} size={size} color={ON_SKY} />
    </TouchableOpacity>
  );
}

export function Card({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const p = usePalette();
  return <View style={[k.card, { backgroundColor: p.card }, style]}>{children}</View>;
}

export function CardHeading({ children, note }: { children: string; note?: string }) {
  const p = usePalette();
  return (
    <View style={k.heading}>
      <Text style={[k.headingText, { color: p.ink }]} accessibilityRole="header">{children}</Text>
      {!!note && <Text style={[k.note, { color: p.dim }]}>{note}</Text>}
    </View>
  );
}

export function Segments<K extends string>({ items, value, onChange, style }: {
  items: readonly { key: K; label: string; locked?: boolean }[];
  value: K;
  onChange: (key: K) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const p = usePalette();
  return (
    <View style={[k.segments, { backgroundColor: p.well }, style]}>
      {items.map(({ key, label, locked }) => {
        const on = key === value;
        return (
          <TouchableOpacity
            key={key}
            onPress={() => { if (!on || locked) { Haptics.selectionAsync(); onChange(key); } }}
            activeOpacity={0.7}
            style={[k.segment, on && { backgroundColor: p.raised }]}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={locked ? `${label}, Premium` : label}
          >
            <Text style={[k.segmentText, { color: on ? p.ink : p.dim }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>{label}</Text>
            {locked && <MaterialCommunityIcons name="lock" size={12} color={p.dim} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function Ring({ size, stroke, progress, children }: { size: number; stroke: number; progress: number; children?: React.ReactNode }) {
  const p = usePalette();
  const r = (size - stroke) / 2;
  const around = 2 * Math.PI * r;
  const done = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={p.track} strokeWidth={stroke} fill="none" />
        {done > 0 && (
          <Circle
            cx={size / 2} cy={size / 2} r={r} stroke={p.gold} strokeWidth={stroke} fill="none"
            strokeLinecap="round"
            strokeDasharray={`${around} ${around}`}
            strokeDashoffset={around * (1 - done)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

/** `small` is the pill beside a row; otherwise it fills the card. */
export function GoldButton({ onPress, disabled, small, label, children }: {
  onPress?: () => void; disabled?: boolean; small?: boolean; label?: string; children: React.ReactNode;
}) {
  const p = usePalette();
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      hitSlop={small ? 6 : 0}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[k.button, small && k.buttonSmall, { backgroundColor: disabled ? p.track : p.gold }]}
      pressedStyle={{ opacity: 0.75 }}
    >
      {React.Children.map(children, (child) =>
        typeof child === 'string'
          ? <Text style={[k.buttonText, small && { fontSize: 15 }, { color: disabled ? p.dim : ON_GOLD }]} numberOfLines={1} maxFontSizeMultiplier={1.25}>{child}</Text>
          : child)}
    </Tap>
  );
}

// ─── A full-grown tree on a tile of grass ────────────────────────────────────

const GRASS = require('../../assets/Garden Assets/Ground Tiles/Recovered_Tile.png');
const TILE_RATIO = 720 / 1456;
const TREE_RATIO = 1264 / 848;

// `tall` is the drawing's height against the width of the tile.
const FULL_GROWN: Record<string, { source: ImageSourcePropType; tall: number }> = {
  Basic: { source: require('../../assets/Garden Assets/Tree Types/Basic Trees/Flourishing_Tree_converted.png'), tall: 0.92 },
  Palm: { source: require('../../assets/Garden Assets/Tree Types/Palm Trees/Palm_Flourishing.png'), tall: 1 },
  Willow: { source: require('../../assets/Garden Assets/Tree Types/Willow Trees/Willow_Flourishing.png'), tall: 1 },
  Oak: { source: require('../../assets/Garden Assets/Tree Types/Oak Trees/Oak_Flourishing.png'), tall: 0.98 },
  CherryBlossom: { source: require('../../assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Flourishing.png'), tall: 0.98 },
  Maple: { source: require('../../assets/Garden Assets/Tree Types/Maple Trees/Maple_Flourishing.png'), tall: 0.98 },
  Golden: { source: require('../../assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Flourishing.png'), tall: 0.98 },
  Cedar: { source: require('../../assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Flourished.png'), tall: 1.06 },
};
const TALLEST = 1.06;
/** How far the roots come forward of the tile's middle, as a share of the tree. */
const ROOTS = 0.035;

/** The picture's height for a tile this wide. The tile stays put whichever tree is on it. */
export const treeOnTileHeight = (width: number) => width * (TALLEST * (1 - ROOTS) + TILE_RATIO / 2 + blockDepth(2));

export const TreeOnTile = React.memo(function TreeOnTile({ tree, width }: { tree: string; width: number }) {
  const kind = FULL_GROWN[tree] ? tree : 'Basic';
  const t = FULL_GROWN[kind];
  const name = stageNames(kind)[3];
  const [, bottom, , top] = TREE_FEET[name];
  const height = treeOnTileHeight(width);
  const tile = width * TILE_RATIO;
  const deep = width * blockDepth(2);
  const drawn = t.tall * width;
  const picture = drawn / (bottom - top);
  const at = standAt(name, picture / TREE_RATIO, picture);
  return (
    <View style={{ width, height }}>
      <View style={{ position: 'absolute', left: width / 2, bottom: deep + tile / 2, width: 0, height: 0 }}>
        <BlockSides width={width} />
      </View>
      <Image source={GRASS} style={{ position: 'absolute', left: 0, bottom: deep, width, height: tile }} resizeMode="stretch" />
      <Image
        source={t.source}
        style={{
          position: 'absolute',
          width: picture / TREE_RATIO,
          height: picture,
          left: width / 2 + at.left,
          top: height - deep - tile / 2 + at.top,
        }}
        resizeMode="stretch"
      />
    </View>
  );
});

const k = StyleSheet.create({
  top: { minHeight: 52, marginTop: 6, marginBottom: 8, paddingLeft: 20, paddingRight: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: {
    flexShrink: 1, fontFamily: FONTS.display, fontSize: 33, lineHeight: 42, letterSpacing: -0.4, color: ON_SKY,
    textShadowColor: 'rgba(13,29,69,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 10,
  },
  purse: { height: 34, borderRadius: 17, paddingLeft: 10, paddingRight: 13, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(15,21,38,0.9)' },
  purseText: { fontSize: 16, fontWeight: '700', color: '#f3c471' },

  bar: { minHeight: 52, marginBottom: 6, paddingLeft: 6, paddingRight: 10, flexDirection: 'row', alignItems: 'center' },
  barTitle: {
    flex: 1, marginLeft: 2, fontFamily: FONTS.display, fontSize: 25, lineHeight: 34, color: ON_SKY,
    textShadowColor: 'rgba(13,29,69,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 10,
  },
  skyButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

  card: { borderRadius: 22, padding: 16, marginHorizontal: 16, marginBottom: 12 },
  heading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, paddingHorizontal: 4, marginBottom: 4 },
  headingText: { flexShrink: 1, fontFamily: FONTS.display, fontSize: 21, lineHeight: 28 },
  note: { fontSize: 15 },

  segments: { flexDirection: 'row', borderRadius: 15, padding: 4 },
  segment: { flex: 1, minHeight: 38, borderRadius: 12, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  segmentText: { fontSize: 15, fontWeight: '600' },

  button: { minHeight: 52, borderRadius: 26, paddingHorizontal: 18, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center' },
  buttonSmall: { minHeight: 38, borderRadius: 19, paddingHorizontal: 14, gap: 6 },
  buttonText: { fontSize: 17, fontWeight: '700' },
});
