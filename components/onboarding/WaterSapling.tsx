// "Not yet" still gives something back: three short words of dhikr, and the
// sapling is watered with each one. It never says this stands in for the prayer,
// and shows nothing growing that the garden itself won't have.

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { FONTS } from '../../theme/typography';
import { TASBIH_SEQUENCE } from '../../data/adhkar';
import { playSound } from '../../lib/sounds';
import type { PrayerName } from '../../lib/prayerCalc';
import { BARE_TREES, GardenPicture, SAPLING_PICTURE, TILE_RATIO, firstGround, gardenBox, treeBox } from './GardenPicture';
import { Button, Frame, TextButton, Title, useStill, type Area } from './ui';

const MEANING: Record<string, string> = {
  subhanallah: 'Glory be to Allah', alhamdulillah: 'All praise is for Allah', allahuakbar: 'Allah is the Greatest',
};
const SPARKLE = require('../../assets/Garden Assets/Effects/Dew_Sparkle.png');

// Square drops, like the rest of the art. [across, when it starts, size], on a 128 wide tile.
const DROPS: [number, number, number][] = [
  [-26, 0, 7], [14, 0.08, 6], [-6, 0.16, 8], [30, 0.2, 6], [-38, 0.28, 6], [4, 0.34, 7], [22, 0.42, 6],
];
const SPARKLES: [number, number][] = [[-34, 46], [30, 62], [2, 92]];

export function WaterSapling({ prayer, watered, onWatered, onContinue }: {
  prayer: PrayerName; watered: boolean; onWatered: () => void; onContinue: () => void;
}) {
  const still = useStill();
  const [said, setSaid] = useState(watered ? TASBIH_SEQUENCE.length : 0);
  const fall = useRef(new Animated.Value(0)).current;
  const wet = useRef(new Animated.Value(watered ? 1 : 0)).current;
  const word = TASBIH_SEQUENCE[Math.min(said, TASBIH_SEQUENCE.length - 1)];

  const say = () => {
    const last = said + 1 === TASBIH_SEQUENCE.length;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    playSound(last ? 'treeGrows' : 'bead');
    if (!still) {
      fall.setValue(0);
      Animated.timing(fall, { toValue: 1, duration: 950, easing: Easing.linear, useNativeDriver: true }).start();
    }
    setSaid(said + 1);
    if (last) {
      onWatered();
      Animated.timing(wet, { toValue: 1, duration: still ? 1 : 700, delay: still ? 0 : 500, useNativeDriver: true }).start();
    }
  };

  const garden = (area: Area) => {
    const { width, left, top } = gardenBox(area, {});
    const k = width / 5 / 128;
    const cx = width / 2, cy = (width * TILE_RATIO) / 2;
    const nudge = fall.interpolate({ inputRange: [0, 0.4, 0.55, 0.75, 1], outputRange: [1, 1, 0.95, 1.04, 1] });
    return (
      <View style={{ position: 'absolute', left, top }}>
        <GardenPicture width={width} ground={firstGround} trees={BARE_TREES} />
        <Animated.Image
          source={SAPLING_PICTURE.source} resizeMode="stretch"
          style={[{ position: 'absolute', transformOrigin: '50% 80%', transform: [{ scaleY: nudge }] }, treeBox(width, 5, 2, 2, SAPLING_PICTURE)]}
        />
        {DROPS.map(([x, t, z], i) => (
          <Animated.View
            key={i}
            style={{
              position: 'absolute', left: cx + x * k - (z * k) / 2, top: cy - 6 * k, width: Math.max(3, z * k), height: Math.max(4, z * k * 1.5),
              backgroundColor: i % 2 ? '#8fd0ff' : '#5fb2f2',
              opacity: fall.interpolate({ inputRange: [t, t + 0.04, t + 0.42, t + 0.46], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
              transform: [{ translateY: fall.interpolate({ inputRange: [t, t + 0.22, t + 0.44], outputRange: [-190 * k, -130 * k, 0], extrapolate: 'clamp' }) }],
            }}
          />
        ))}
        {SPARKLES.map(([x, y], i) => (
          <Animated.Image
            key={i} source={SPARKLE} resizeMode="contain"
            style={{ position: 'absolute', left: cx + x * k - 9 * k, top: cy - y * k - 9 * k, width: 18 * k, height: 18 * k, opacity: wet }}
          />
        ))}
      </View>
    );
  };

  const done = said >= TASBIH_SEQUENCE.length;
  return (
    <Frame
      fade={false} centered
      title={<Title key={done ? 'done' : 'start'} style={{ textAlign: 'center' }}>{done ? 'It has been watered.' : 'Begin with dhikr.'}</Title>}
      sub={done ? `When you have prayed ${prayer}, tap it in the app. That will be day 1.` : 'Say each one, and give your sapling a little water every time.'}
      garden={garden}
      footer={
        // One height throughout, so the garden stays where it is as the words change.
        <View style={{ minHeight: 226, justifyContent: 'flex-end' }}>
          {done ? <Button label="Continue" onPress={onContinue} /> : (
            <>
              <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${word.label}. ${MEANING[word.id]}. ${said + 1} of ${TASBIH_SEQUENCE.length}`} style={{ alignItems: 'center', marginBottom: 12 }}>
                <Text maxFontSizeMultiplier={1.15} accessibilityLanguage="ar" style={s.arabic}>{word.arabic}</Text>
                <Text maxFontSizeMultiplier={1.3} style={s.meaning}>{MEANING[word.id]}</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 9 }}>
                  {TASBIH_SEQUENCE.map((x, i) => <View key={x.id} style={[s.dot, i < said && { backgroundColor: '#8fd0ff' }, i === said && { borderColor: '#fff' }]} />)}
                </View>
              </View>
              <Button label={word.label} icon="water" onPress={say} />
              <TextButton label="Skip" onPress={onContinue} />
            </>
          )}
        </View>
      }
    />
  );
}

const shadow = { textShadowColor: 'rgba(10,20,50,0.65)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 10 };
const s = StyleSheet.create({
  arabic: { fontFamily: FONTS.arabic, fontSize: 33, lineHeight: 56, color: '#fff', writingDirection: 'rtl', textAlign: 'center', ...shadow },
  meaning: { fontSize: 16, lineHeight: 21, color: '#fff', textAlign: 'center', ...shadow },
  dot: { width: 10, height: 10, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.45)', backgroundColor: 'rgba(10,20,50,0.4)' },
});
