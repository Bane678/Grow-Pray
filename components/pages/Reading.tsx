// What the Qur'an, hadith and Saved pages share: the sky behind them, the paper
// they are printed on, and the size of the words.

import React, { useCallback, useEffect, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { themed, usePalette, type IconName } from './kit';

const DAY_SKY = require('../../assets/Garden Assets/Icons/Daytime_Sky.jpg');
const NIGHT_SKY = require('../../assets/Garden Assets/Icons/Starry_Night_Sky.jpg');

/** Shade at the top of a page, so its name and the clock stay readable on a pale sky. */
export function SkyShade() {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={['rgba(13,29,69,0.5)', 'rgba(13,29,69,0.32)', 'rgba(13,29,69,0)']}
      locations={[0, 0.55, 1]}
      style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 210 }}
    />
  );
}

/** A page that covers the whole screen, on the same sky as the garden. */
export function SkyPage({ children }: { children: React.ReactNode }) {
  const { isDay } = usePalette();
  const { top } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  return (
    <View style={{ flex: 1, backgroundColor: '#0f1526' }}>
      {/* Cut to a tall phone's shape even on a short one, which keeps the moon off the buttons. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
        <Image source={isDay ? DAY_SKY : NIGHT_SKY} style={{ width, height: Math.max(height, width * 2.16) }} resizeMode="cover" />
      </View>
      <SkyShade />
      <View style={{ flex: 1, paddingTop: top }}>{children}</View>
    </View>
  );
}

/** One sheet that runs off the bottom of the screen, with its words scrolling inside. */
export function Paper({ children }: { children: React.ReactNode }) {
  const p = usePalette();
  return <View style={{ flex: 1, marginHorizontal: 12, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden', backgroundColor: p.card }}>{children}</View>;
}

// ─── The size of the words ───────────────────────────────────────────────────

const SIZE_KEY = '@GrowPray:reading:textSize';
const SIZES = [
  { scale: 0.88, name: 'Small' },
  { scale: 1, name: 'Standard' },
  { scale: 1.2, name: 'Large' },
  { scale: 1.45, name: 'Largest' },
];
export interface ReadingSize { scale: number; name: string; bigger?: () => void; smaller?: () => void }

export function useReadingSize(): ReadingSize {
  const [at, setAt] = useState(1);
  useEffect(() => {
    AsyncStorage.getItem(SIZE_KEY).then((raw) => {
      const n = Number(raw);
      if (raw !== null && SIZES[n]) setAt(n);
    }).catch(() => {});
  }, []);
  const change = useCallback((to: number) => {
    Haptics.selectionAsync();
    setAt(to);
    AsyncStorage.setItem(SIZE_KEY, String(to)).catch(() => {});
  }, []);
  return {
    ...SIZES[at],
    smaller: at > 0 ? () => change(at - 1) : undefined,
    bigger: at < SIZES.length - 1 ? () => change(at + 1) : undefined,
  };
}

export function SizeControls({ size }: { size: ReadingSize }) {
  const s = useStyles();
  const p = usePalette();
  return (
    <View style={s.sizes}>
      {([['format-font-size-decrease', 'Smaller words', size.smaller], ['format-font-size-increase', 'Bigger words', size.bigger]] as const).map(([icon, label, act], i) => (
        <React.Fragment key={label}>
          {i === 1 && <Text style={s.sizeName} accessibilityLiveRegion="polite">{size.name}</Text>}
          <TouchableOpacity onPress={act} disabled={!act} style={s.sizeButton} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !act }}>
            <MaterialCommunityIcons name={icon} size={26} color={act ? p.ink : p.track} />
          </TouchableOpacity>
        </React.Fragment>
      ))}
    </View>
  );
}

// ─── Small parts ─────────────────────────────────────────────────────────────

/** A quiet button under a verse. */
export function VerseButton({ icon, label, on, colour, onPress }: { icon: IconName; label: string; on?: boolean; colour?: string; onPress: () => void }) {
  const p = usePalette();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.6}
      style={{ width: 44, height: 40, alignItems: 'center', justifyContent: 'center' }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on }}
    >
      <MaterialCommunityIcons name={icon} size={21} color={on ? colour ?? p.accent : p.quiet} />
    </TouchableOpacity>
  );
}

/** Back to where they stopped, or on to the next one. */
export function GoOn({ label, where, icon, onPress }: { label: string; where: string; icon: IconName; onPress: () => void }) {
  const s = useStyles();
  const p = usePalette();
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.75} style={s.goOn} accessibilityRole="button">
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.goOnLabel}>{label}</Text>
        <Text style={s.goOnWhere} numberOfLines={2}>{where}</Text>
      </View>
      <MaterialCommunityIcons name={icon} size={24} color={p.accent} />
    </TouchableOpacity>
  );
}

/** Places kept with a bookmark, folded away until they are wanted. */
export function Bookmarks({ items, onOpen, onRemove }: {
  items: { id: string; place: string; name: string }[]; onOpen: (id: string) => void; onRemove: (id: string) => void;
}) {
  const s = useStyles();
  const p = usePalette();
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <View style={s.bookmarks}>
      <TouchableOpacity
        onPress={() => { Haptics.selectionAsync(); setOpen(v => !v); }}
        activeOpacity={0.7}
        style={s.bookmarksTop}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <MaterialCommunityIcons name="bookmark" size={20} color={p.accent} />
        <Text style={s.bookmarksName}>Bookmarks</Text>
        <Text style={s.bookmarksCount}>{items.length}</Text>
        <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={24} color={p.dim} />
      </TouchableOpacity>
      {open && items.map((b) => (
        <View key={b.id} style={s.bookmark}>
          <TouchableOpacity onPress={() => onOpen(b.id)} activeOpacity={0.7} style={s.bookmarkMain} accessibilityRole="button">
            <Text style={s.bookmarkPlace}>{b.place}</Text>
            <Text style={s.bookmarkName} numberOfLines={1}>{b.name}</Text>
          </TouchableOpacity>
          <VerseButton icon="close" label={`Remove the bookmark at ${b.place}`} onPress={() => onRemove(b.id)} />
        </View>
      ))}
    </View>
  );
}

const useStyles = themed((p) => StyleSheet.create({
  sizes: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: p.line },
  sizeButton: { width: 56, height: 52, alignItems: 'center', justifyContent: 'center' },
  sizeName: { fontSize: 15.5, fontWeight: '600', color: p.ink },

  goOn: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 15, backgroundColor: p.well },
  goOnLabel: { fontSize: 14, color: p.dim },
  goOnWhere: { fontSize: 16.5, lineHeight: 22, fontWeight: '600', color: p.ink, marginTop: 1 },

  bookmarks: { marginTop: 10, borderRadius: 16, backgroundColor: p.well, overflow: 'hidden' },
  bookmarksTop: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 50, paddingHorizontal: 14 },
  bookmarksName: { flex: 1, fontSize: 16, fontWeight: '600', color: p.ink },
  bookmarksCount: { fontSize: 15, color: p.dim },
  bookmark: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: p.line, paddingRight: 4 },
  bookmarkMain: { flex: 1, minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14 },
  bookmarkPlace: { minWidth: 48, fontSize: 15, fontWeight: '700', color: p.accent },
  bookmarkName: { flex: 1, fontSize: 15.5, color: p.ink },
}));
