// Planting the intention. Holding the earth draws gold round the tile's edge
// while the seed sinks into its mound; let go early and it rises again. Then the
// sapling comes up, the ground around it recovers, and only then is there a
// button. The other button plants it for anyone who can't hold.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { playSound, stopSound } from '../../lib/sounds';
import { FONTS } from '../../theme/typography';
import { BARE_TREES, GardenPicture, HEAP_MIDDLE, depthOf, SAPLING_PICTURE, TILE_RATIO, bareGround, firstGround, treeBox } from './GardenPicture';
import { Button, Frame, Sub, Title, useStill, type Area } from './ui';

const SEED = require('../../assets/Garden Assets/Effects/Seed.png');
const MOUND = require('../../assets/Garden Assets/Effects/Mound.png');
const MOUND_PICTURE = { source: MOUND, size: 1.4, middle: HEAP_MIDDLE };
const EdgePath = Animated.createAnimatedComponent(Path);

const HOLD_MS = 1400;
/** From the seed going under to the sapling standing. */
const RISE_MS = 1100;

// Square sparks, like the rest of the art. [across, up, size], on a 128 wide tile.
const SPARKS: [number, number, number][] = [
  [-56, 32, 5], [48, 42, 6], [26, 70, 4], [-37, 64, 5], [56, 10, 4], [-68, 6, 4], [8, 88, 4], [-20, 94, 5],
];

export function PlantNiyyah({ niyyah, planted, onPlanted, onContinue }: {
  niyyah: string; planted: boolean; onPlanted: () => void; onContinue: () => void;
}) {
  const still = useStill();
  const { height } = useWindowDimensions();
  const [holding, setHolding] = useState(false);
  const [grown, setGrown] = useState(planted);
  // One hold, kept on two values: the edge is drawn by JS, the seed moves natively.
  const edge = useRef(new Animated.Value(planted ? 1 : 0)).current;
  const sink = useRef(new Animated.Value(planted ? 1 : 0)).current;
  const bury = useRef(new Animated.Value(planted ? 1 : 0)).current;
  const rise = useRef(new Animated.Value(planted ? 1 : 0)).current;
  const burst = useRef(new Animated.Value(planted ? 1 : 0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const hold = useRef<Animated.CompositeAnimation | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const done = useRef(planted);

  useEffect(() => () => { hold.current?.stop(); timers.current.forEach(clearTimeout); }, []);
  useEffect(() => {
    if (still || planted) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [still, planted]);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    setHolding(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    stopSound('hold');
    playSound('planted');
    onPlanted();
    if (still) {
      [edge, sink, bury, rise, burst].forEach((v) => v.setValue(1));
      setGrown(true);
      return;
    }
    Animated.sequence([
      Animated.timing(bury, { toValue: 1, duration: 170, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.parallel([
        Animated.timing(burst, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.spring(rise, { toValue: 1, friction: 6.5, tension: 48, useNativeDriver: true }),
      ]),
    ]).start();
    timers.current.push(setTimeout(() => setGrown(true), RISE_MS));
  };

  const start = (ms: number) => {
    if (done.current || holding) return;
    setHolding(true);
    playSound('hold');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    timers.current.push(setTimeout(() => {
      if (hold.current) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }, ms * 0.55));
    const linear = { toValue: 1, duration: ms, easing: Easing.linear };
    const run = Animated.parallel([
      Animated.timing(edge, { ...linear, useNativeDriver: false }),
      Animated.timing(sink, { ...linear, useNativeDriver: true }),
    ]);
    hold.current = run;
    run.start(({ finished }) => { if (finished) finish(); });
  };
  const byButton = useRef(false);
  const release = () => {
    if (done.current || byButton.current || !hold.current) return;
    hold.current.stop();
    hold.current = null;
    stopSound('hold');
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setHolding(false);
    const back = { toValue: 0, duration: 320, easing: Easing.out(Easing.quad) };
    Animated.timing(edge, { ...back, useNativeDriver: false }).start();
    Animated.timing(sink, { ...back, useNativeDriver: true }).start();
  };

  const garden = (area: Area) => {
    const width = Math.max(area.width * 1.1, Math.min(area.width * 1.63, area.height * 1.62));
    return <Scene {...{ area, width, planted, edge, sink, bury, rise, burst, bob }} />;
  };

  return (
    <Frame
      centered
      title={planted
        ? <Title key="rooted" style={{ textAlign: 'center' }}>It has taken root.</Title>
        : <Title key="hadith" style={{ textAlign: 'center' }}>“Actions are but by intentions.”</Title>}
      sub={planted
        ? <Sub style={{ textAlign: 'center' }}>{niyyah}{'\n'}Your prayers are what will grow it.</Sub>
        : <Sub style={{ textAlign: 'center', fontSize: 15, lineHeight: 21 }}>Prophet Muhammad ﷺ, Bukhari 1 & Muslim 1907</Sub>}
      garden={garden}
      groundMin={height < 700 ? 190 : 260}
      ground={
        <Pressable
          style={{ flex: 1 }} disabled={planted}
          // The button below says and does the same thing for VoiceOver.
          accessible={false}
          onPressIn={() => start(HOLD_MS)} onPressOut={release}
          pressRetentionOffset={60}
        />
      }
      footer={
        // One height throughout, so the garden stays where it is as the words change.
        <View style={{ minHeight: height < 700 ? 156 : 176, justifyContent: 'flex-end' }}>
          {planted ? (grown && <Appear still={still}><Button label="Continue" onPress={onContinue} /></Appear>) : (
            <>
              <Text maxFontSizeMultiplier={1.25} style={s.niyyah}>{niyyah}</Text>
              <Sub style={{ textAlign: 'center', marginTop: 6, marginBottom: 14 }}>
                {holding ? 'Keep holding.' : 'Press and hold the earth to plant it.'}
              </Sub>
              <View style={{ minHeight: 56, opacity: holding ? 0 : 1 }}>
                <Button quiet label="Or tap here to plant it" disabled={holding} onPress={() => { byButton.current = true; start(900); }} />
              </View>
            </>
          )}
        </View>
      }
    />
  );
}

function Appear({ still, children }: { still: boolean; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, []);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>{children}</Animated.View>;
}

function Scene({ area, width, planted, edge, sink, bury, rise, burst, bob }: {
  area: Area; width: number; planted: boolean;
  edge: Animated.Value; sink: Animated.Value; bury: Animated.Value; rise: Animated.Value; burst: Animated.Value; bob: Animated.Value;
}) {
  const t = width / 5;
  const h = t * TILE_RATIO;
  const k = t / 128; // everything was drawn for a 128 wide tile
  const tall = width * TILE_RATIO;
  const cx = area.width / 2;
  const cy = area.y + area.height * 0.56 - (width * depthOf(5)) / 2;
  const around = 2 * Math.hypot(t, h); // the tile's four edges
  const seedW = 48 * k;
  const seedH = seedW * 1.2;
  const mound = treeBox(width, 5, 2, 2, MOUND_PICTURE);
  const sapling = treeBox(width, 5, 2, 2, SAPLING_PICTURE);

  const onGround = useMemo(() => {
    const d = `M${t / 2} 0L${t} ${h / 2}L${t / 2} ${h}L0 ${h / 2}Z`;
    return (
      <Animated.View style={{ position: 'absolute', left: width / 2 - t / 2 - 4, top: tall / 2 - h / 2 - 4, opacity: burst.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
        <Svg width={t + 8} height={h + 8} viewBox={`-4 -4 ${t + 8} ${h + 8}`}>
          <Path d={d} fill="#f3c471" fillOpacity={0.1} stroke="#f3c471" strokeOpacity={0.45} strokeWidth={4 * k} strokeLinejoin="round" />
          <EdgePath
            d={d} fill="none" stroke="#ffd98a" strokeWidth={5 * k} strokeLinejoin="round" strokeLinecap="round"
            strokeDasharray={[around, around]}
            strokeDashoffset={edge.interpolate({ inputRange: [0, 1], outputRange: [around, 0] }) as any}
          />
        </Svg>
      </Animated.View>
    );
  }, [width]);

  return (
    <>
      <View style={{ position: 'absolute', left: cx - width / 2, top: cy - tall / 2 }}>
        <GardenPicture width={width} ground={planted ? firstGround : bareGround} trees={BARE_TREES} onGround={onGround} />
        <Animated.Image source={MOUND} resizeMode="stretch" style={[{ position: 'absolute', opacity: rise.interpolate({ inputRange: [0, 0.25], outputRange: [1, 0], extrapolate: 'clamp' }) }, mound]} />
        <Animated.Image
          source={SAPLING_PICTURE.source} resizeMode="stretch"
          style={[{
            position: 'absolute', transformOrigin: '50% 80%',
            opacity: rise.interpolate({ inputRange: [0, 0.2], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [{ scale: rise.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) }],
          }, sapling]}
        />
      </View>
      {/* The seed is cut off at the hollow's edge, so it goes into the earth and not over it. */}
      <View style={{ position: 'absolute', left: cx - seedW / 2, top: cy - 177 * k, width: seedW, height: 170 * k, overflow: 'hidden' }}>
        <Animated.Image
          source={SEED} resizeMode="stretch"
          style={{
            position: 'absolute', top: 79 * k, width: seedW, height: seedH,
            transform: [
              { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -6 * k] }) },
              { translateY: sink.interpolate({ inputRange: [0, 1], outputRange: [0, 66 * k] }) },
              { translateY: bury.interpolate({ inputRange: [0, 1], outputRange: [0, 40 * k] }) },
            ],
          }}
        />
      </View>
      {SPARKS.map(([x, y, z], i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute', left: cx + x * k, top: cy - y * k, width: z, height: z, backgroundColor: '#ffd98a',
            opacity: Animated.multiply(
              sink.interpolate({ inputRange: [0, 0.15 + i * 0.09, 1], outputRange: [i < 4 ? 0.55 : 0, i < 4 ? 0.7 : 0.4, 0.95] }),
              burst.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 1, 0] }),
            ),
            transform: [
              { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, x * 0.7 * k] }) },
              { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, -(18 + y * 0.35) * k] }) },
            ],
          }}
        />
      ))}
    </>
  );
}

const s = StyleSheet.create({
  niyyah: {
    fontFamily: FONTS.display, fontSize: 22, lineHeight: 29, color: '#fff', textAlign: 'center',
    textShadowColor: 'rgba(10,20,50,0.65)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 10,
  },
});
