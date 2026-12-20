import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { useTabVisible } from './TabVisibility';
import {
  BOX_HEIGHT,
  BOX_WIDTH,
  GROUND,
  KEYFRAMES,
  LEAVES,
  LOOP_SECONDS,
  TREES,
  leafTracks,
  swayTrack,
  type LeafArt,
  type TreeArt,
} from '../lib/settingsTrees';

// Small copies cut from the garden's own tree art. The originals are 1024px
// square and stay with the garden.
const TREE_ART: Record<TreeArt, ImageSourcePropType> = {
  Tree_Maple: require('../assets/Garden Assets/Settings/Tree_Maple.png'),
  Tree_Cherry: require('../assets/Garden Assets/Settings/Tree_Cherry.png'),
  Tree_Golden: require('../assets/Garden Assets/Settings/Tree_Golden.png'),
};

const LEAF_ART: Record<LeafArt, ImageSourcePropType> = {
  Leaf_Maple_A1: require('../assets/Garden Assets/Settings/Leaf_Maple_A1.png'),
  Leaf_Maple_A2: require('../assets/Garden Assets/Settings/Leaf_Maple_A2.png'),
  Leaf_Maple_B1: require('../assets/Garden Assets/Settings/Leaf_Maple_B1.png'),
  Leaf_Maple_B2: require('../assets/Garden Assets/Settings/Leaf_Maple_B2.png'),
  Leaf_Cherry_A1: require('../assets/Garden Assets/Settings/Leaf_Cherry_A1.png'),
  Leaf_Cherry_A2: require('../assets/Garden Assets/Settings/Leaf_Cherry_A2.png'),
  Leaf_Cherry_B1: require('../assets/Garden Assets/Settings/Leaf_Cherry_B1.png'),
  Leaf_Cherry_B2: require('../assets/Garden Assets/Settings/Leaf_Cherry_B2.png'),
  Leaf_Golden_A1: require('../assets/Garden Assets/Settings/Leaf_Golden_A1.png'),
  Leaf_Golden_B1: require('../assets/Garden Assets/Settings/Leaf_Golden_B1.png'),
  Leaf_Golden_B2: require('../assets/Garden Assets/Settings/Leaf_Golden_B2.png'),
};

const deg = (values: number[]) => values.map((v) => `${v.toFixed(3)}deg`);

/** null until the phone has answered, so leaves never flash up and vanish. */
function useReduceMotion(): boolean | null {
  const [reduce, setReduce] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => { if (alive) setReduce(on); })
      .catch(() => { if (alive) setReduce(false); });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduce;
}

/**
 * Three trees from the shop, swaying, each dropping its own leaves.
 *
 * Runs on one native loop, and only while Settings is on screen. With Reduce
 * Motion on, the trees stand still and no leaves fall.
 */
export const SettingsTrees = memo(function SettingsTrees({ scale = 1 }: { scale?: number }) {
  const visible = useTabVisible();
  const reduceMotion = useReduceMotion();
  const moving = visible && reduceMotion === false;
  const clock = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!moving) return;
    clock.setValue(0);
    const loop = Animated.loop(
      Animated.timing(clock, {
        toValue: 1,
        duration: LOOP_SECONDS * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [moving, clock]);

  const trees = useMemo(
    () => TREES.map((tree) => ({
      tree,
      rotate: clock.interpolate({ inputRange: KEYFRAMES, outputRange: deg(swayTrack(tree)) }),
    })),
    [clock],
  );

  const leaves = useMemo(
    () => LEAVES.map((leaf) => {
      const t = leafTracks(leaf);
      const track = (outputRange: number[]) => clock.interpolate({ inputRange: KEYFRAMES, outputRange });
      return {
        leaf,
        style: {
          opacity: track(t.opacity),
          transform: [
            { translateX: track(t.x) },
            { translateY: track(t.y) },
            { rotate: clock.interpolate({ inputRange: KEYFRAMES, outputRange: deg(t.rotate) }) },
            { scaleX: track(t.scaleX) },
          ],
        },
      };
    }),
    [clock],
  );

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[s.box, { transform: [{ scale }] }]}
    >
      {trees.map(({ tree, rotate }) => (
        <Animated.View
          key={tree.art}
          style={{
            position: 'absolute',
            left: tree.x - tree.width / 2,
            bottom: BOX_HEIGHT - GROUND,
            width: tree.width,
            height: tree.height,
            transformOrigin: 'center bottom',
            transform: [{ rotate: reduceMotion ? '0deg' : rotate }],
          }}
        >
          <Image source={TREE_ART[tree.art]} style={{ width: tree.width, height: tree.height }} resizeMode="contain" fadeDuration={0} />
        </Animated.View>
      ))}
      {reduceMotion === false && leaves.map(({ leaf, style }, i) => (
        <Animated.View
          key={i}
          style={[{ position: 'absolute', left: -leaf.size / 2, top: -leaf.size / 2, width: leaf.size, height: leaf.size }, style]}
        >
          <Image source={LEAF_ART[leaf.art]} style={{ width: leaf.size, height: leaf.size }} fadeDuration={0} />
        </Animated.View>
      ))}
    </View>
  );
});

const s = StyleSheet.create({
  box: {
    position: 'absolute',
    right: 0,
    // Roots overlap the Premium row slightly, so the trees stand on it.
    bottom: -6,
    width: BOX_WIDTH,
    height: BOX_HEIGHT,
    transformOrigin: 'right bottom',
  },
});
