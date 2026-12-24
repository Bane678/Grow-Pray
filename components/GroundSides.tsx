// The cut earth round the edge of the garden, so the ground has real depth.
//
// Each side is a flat picture stood on end and turned in 3D with the garden, so
// it is right at every angle and costs nothing to redraw. A side facing away is
// never drawn, which leaves the two (or one) nearest the front.

import React, { useMemo } from 'react';
import { Animated, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import type { Ground } from './GroundTile';
import { groundPictures } from './GroundTile';

/** The ground is squashed to this much of its true depth. See lib/gardenTurn. */
export const SLANT = 720 / 1456;
const TILT = `${Math.acos(SLANT)}rad`;
const UPRIGHT = Math.sqrt(1 - SLANT * SLANT);
/** How tall the sides look, against the side of one tile. */
export const SIDE_HEIGHT = 0.62;

const GRASS_SIDES = [
  require('../assets/Garden Assets/Ground Tiles/Side_Grass_1.png'),
  require('../assets/Garden Assets/Ground Tiles/Side_Grass_2.png'),
  require('../assets/Garden Assets/Ground Tiles/Side_Grass_3.png'),
];
const EARTH_SIDES = [
  require('../assets/Garden Assets/Ground Tiles/Side_Earth_1.png'),
  require('../assets/Garden Assets/Ground Tiles/Side_Earth_2.png'),
  require('../assets/Garden Assets/Ground Tiles/Side_Earth_3.png'),
];
export const SIDE_PICTURES: ImageSourcePropType[] = [...GRASS_SIDES, ...EARTH_SIDES, ...groundPictures];

// The four sides, by the way they face when the garden is square-on. `tile` is
// the tile above the nth picture along, counting from the left as you look at it.
const FACES = [
  { facing: -Math.PI / 4, tile: (n: number, last: number): [number, number] => [last - n, last] },
  { facing: Math.PI / 4, tile: (n: number, last: number): [number, number] => [last, n] },
  { facing: (3 * Math.PI) / 4, tile: (n: number): [number, number] => [n, 0] },
  { facing: (-3 * Math.PI) / 4, tile: (n: number, last: number): [number, number] => [0, last - n] },
];

// The light comes from the left, so a side facing right is in shade.
const SHADE = 0.42;
const shadeAt = (facing: number) => (SHADE * (1 - Math.sin(facing - 0.35))) / 2;

type Angle = number | Animated.AnimatedInterpolation<number> | Animated.Value;
// Far past anything two fingers can do.
const FAR = 20;
const STEPS = Array.from({ length: 161 }, (_, i) => -FAR + (i * FAR) / 80);

export const GroundSides = React.memo(function GroundSides({ size, side, angle, ground, origin = [0, 0], faces = FACES.map((_, i) => i), split = 1 }: {
  /** Tiles along each side. */
  size: number;
  /** The true width of one tile, before the slant. */
  side: number;
  angle: Angle;
  /** What the tile at this row and column looks like, so the edge matches it. */
  ground: (row: number, col: number) => Ground;
  /** The row and column of the first tile. */
  origin?: [number, number];
  faces?: number[];
  /** Pictures along each tile. More makes the sides shallower, for a tile drawn large. */
  split?: number;
}) {
  const long = size * side;
  const wide = side / split;
  const tall = (wide * SIDE_HEIGHT) / UPRIGHT;
  const turns = useMemo(() => FACES.map(({ facing }) => {
    if (typeof angle === 'number') return { rotateZ: `${angle + facing}rad` as any, shade: shadeAt(angle + facing) as any };
    return {
      rotateZ: angle.interpolate({ inputRange: [-FAR, FAR], outputRange: [`${facing - FAR}rad`, `${facing + FAR}rad`] }) as any,
      shade: angle.interpolate({ inputRange: STEPS, outputRange: STEPS.map((a) => shadeAt(a + facing)) }) as any,
    };
  }), [angle]);
  return (
    <>
      {faces.map((f) => {
        const pictures = Array.from({ length: size * split }, (_, i) => {
          const [row, col] = FACES[f].tile(Math.floor(i / split), size - 1);
          const [r, c] = [row + origin[0], col + origin[1]];
          const set = ground(r, c) === 'recovered' ? GRASS_SIDES : EARTH_SIDES;
          // One long drawing cut in three, so it has to run in order from left to right.
          const along = [-r, c, r, -c][f] * split + (i % split);
          return set[((along % 3) + 3) % 3];
        });
        const strip = (style?: object) => pictures.map((source, n) => (
          // A hair wider than its share, so no gap opens between neighbours.
          <Image key={n} source={source} fadeDuration={0} resizeMode="stretch" style={[{ position: 'absolute', left: n * wide - 0.6, top: 0, width: wide + 1.2, height: tall }, style]} />
        ));
        return (
          // Its own flat layer each: iOS would otherwise let the sides cut through what is beside them.
          <View key={f} collapsable={false} pointerEvents="none" style={styles.spot}>
            <Animated.View
              style={{
                position: 'absolute', left: -long / 2, top: 0, width: long, height: tall,
                // Raised a hair, so it tucks under the ground and no sky shows between.
                transformOrigin: '50% 0%', backfaceVisibility: 'hidden',
                transform: [{ rotateX: TILT }, { rotateZ: turns[f].rotateZ }, { translateY: long / 2 }, { rotateX: '-90deg' }, { translateY: -1.6 }],
              }}
            >
              {strip()}
              <Animated.View style={[StyleSheet.absoluteFill, { opacity: turns[f].shade }]}>{strip({ tintColor: '#140d1c' })}</Animated.View>
            </Animated.View>
          </View>
        );
      })}
    </>
  );
});

/** How far the sides of one tile hang below it, against its width. */
export const blockDepth = (split: number) => SIDE_HEIGHT / Math.SQRT2 / split;

/** The two sides that show on a single tile seen square-on. Placed from the tile's middle. */
export function BlockSides({ width, ground = 'recovered', split = 2 }: { width: number; ground?: Ground; split?: number }) {
  return <GroundSides size={1} side={width / Math.SQRT2} angle={0} ground={() => ground} faces={[0, 1]} split={split} />;
}

const styles = StyleSheet.create({ spot: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 } });
