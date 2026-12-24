// A drawn garden for the full-screen moments: the same tiles, spacing and trees
// as the real one (GardenScene), without its gestures, sounds and weather.

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, View, type ImageSourcePropType } from 'react-native';
import { useStill } from './ui';
import { GroundTile, type Ground } from '../GroundTile';
import { standAt } from '../../lib/treeFeet';
import { GroundSides, SIDE_HEIGHT } from '../GroundSides';

export type { Ground };
export interface PlantedPicture {
  source: ImageSourcePropType;
  /** Width against the tile's, before the art's own margins. */
  size: number;
  /** Its name in lib/treeFeet, which knows where its trunk is. */
  tree?: string;
  /** For anything else: the point in the picture, across and down, that sits on the middle of the tile. */
  middle?: [number, number];
}

const PEBBLES = require('../../assets/Garden Assets/Ground Tiles/Pebbles.png');
const TUFT = require('../../assets/Garden Assets/Ground Tiles/Dead_Grass_Tuft.png');
const DEAD_TREE = require('../../assets/Garden Assets/Tree Types/Basic Trees/Dead_Tree.png');
const SAPLING = require('../../assets/Garden Assets/Tree Types/Basic Trees/Sapling_converted.png');

export const TILE_RATIO = 720 / 1456;
/** How far the cut earth hangs below the ground, against its width. */
export const depthOf = (size: number) => SIDE_HEIGHT / Math.SQRT2 / size;
// The two sides that face us. A drawn garden never turns.
const FRONT = [0, 1];
const TREE_RATIO = 1264 / 848;
const DEAD_RATIO = 1472 / 720;
/** The middle of the heap of earth, which is drawn a little left and low in its picture. */
export const HEAP_MIDDLE: [number, number] = [0.488, 0.775];
// A hair of overlap, so no seam opens between tiles when they are scaled.
const LAP = 1.004;

export const SAPLING_PICTURE: PlantedPicture = { source: SAPLING, size: 1.25, tree: 'sapling' };
const DEAD: PlantedPicture = { source: DEAD_TREE, size: 0.456, tree: 'deadTree' };

/** The ground everyone starts with: three dead trees and nothing growing. */
export const BARE_TREES: Record<string, PlantedPicture> = { '1,0': DEAD, '0,4': DEAD, '4,2': DEAD };
const SCATTER: [number, number, ImageSourcePropType, number, number][] = [
  [0, 2, PEBBLES, 0.1, -0.05], [1, 3, TUFT, -0.1, 0.05], [2, 0, PEBBLES, 0.12, 0.08], [3, 4, TUFT, 0.1, 0.02],
  [4, 0, PEBBLES, -0.1, 0], [3, 1, TUFT, -0.12, 0.06], [4, 4, PEBBLES, 0.08, -0.06],
];

export const bareGround = (): Ground => 'dead';
/** The middle tile and its four neighbours, as every new garden begins. */
export const firstGround = (r: number, c: number): Ground => (Math.abs(r - 2) + Math.abs(c - 2) <= 1 ? 'recovered' : 'dead');
/** The same after one prayer: the next ring starts to come back. */
export const secondGround = (r: number, c: number): Ground => {
  const away = Math.abs(r - 2) + Math.abs(c - 2);
  return away <= 1 ? 'recovered' : away === 2 ? 'recovering' : 'dead';
};

function Tile({ ground, row, col, w, h, delay }: { ground: Ground; row: number; col: number; w: number; h: number; delay: number }) {
  const still = useStill();
  const [under, setUnder] = useState(ground);
  const show = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (under === ground) return;
    if (still) { setUnder(ground); return; }
    show.setValue(0);
    const anim = Animated.timing(show, { toValue: 1, duration: 620, delay, easing: Easing.out(Easing.quad), useNativeDriver: true });
    anim.start(({ finished }) => { if (finished) setUnder(ground); });
    return () => anim.stop();
  }, [ground]);
  return (
    <>
      <GroundTile ground={under} row={row} col={col} width={w} height={h} />
      {under !== ground && (
        <Animated.View style={{ position: 'absolute', width: w, height: h, opacity: show }}>
          <GroundTile ground={ground} row={row} col={col} width={w} height={h} />
        </Animated.View>
      )}
    </>
  );
}

/** Solid earth under the tiles. Their corners don't quite meet, and sky would show through. */
export function Underlay({ width, size }: { width: number; size: number }) {
  const across = width * (size - 0.06) / size;
  const side = across / Math.SQRT2;
  const height = width * TILE_RATIO;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute', left: (width - side) / 2, top: (height - side) / 2, width: side, height: side,
        backgroundColor: '#2b1e15', transform: [{ scaleY: TILE_RATIO }, { rotate: '45deg' }],
      }}
    />
  );
}

export function treeBox(width: number, size: number, row: number, col: number, picture: PlantedPicture) {
  const t = width / size;
  const h = t * TILE_RATIO;
  const w = t * picture.size;
  const tall = w * (picture.tree === 'deadTree' ? DEAD_RATIO : TREE_RATIO);
  const [across, down] = picture.middle ?? [0.5, 0.5];
  const at = picture.tree ? standAt(picture.tree, w, tall) : { left: -w * across, top: -tall * down };
  return {
    left: width / 2 + (col - row) * t / 2 + at.left,
    top: (row + col) * h / 2 + h / 2 + at.top,
    width: w,
    height: tall,
  };
}

export const GardenPicture = React.memo(function GardenPicture({
  size = 5, width, ground, trees = BARE_TREES, scatter = true, onGround,
}: {
  size?: number; width: number;
  ground: (row: number, col: number) => Ground;
  /** "row,col" to what stands there. */
  trees?: Record<string, PlantedPicture>;
  scatter?: boolean;
  /** Drawn on the tiles but behind the trees. A function is given the ground's width and height. */
  onGround?: React.ReactNode | ((width: number, height: number) => React.ReactNode);
}) {
  const t = width / size;
  const h = t * TILE_RATIO;
  const mid = (size - 1) / 2;
  const cells: [number, number][] = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) cells.push([r, c]);
  // Back to front, so nearer trees stand before farther ones.
  cells.sort((a, b) => a[0] + a[1] - b[0] - b[1] || a[1] - b[1]);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width, height: size * h }}>
      <View style={{ position: 'absolute', left: width / 2, top: (size * h) / 2, width: 0, height: 0 }}>
        <GroundSides size={size} side={t / Math.SQRT2} angle={0} ground={ground} faces={FRONT} />
      </View>
      <Underlay width={width} size={size} />
      {cells.map(([r, c]) => (
        <View
          key={`${r},${c}`}
          style={{
            position: 'absolute', width: t * LAP, height: h * LAP,
            left: width / 2 + (c - r) * t / 2 - t * LAP / 2, top: (r + c) * h / 2 - h * (LAP - 1) / 2,
          }}
        >
          <Tile ground={ground(r, c)} row={r} col={c} w={t * LAP} h={h * LAP} delay={(Math.abs(r - mid) + Math.abs(c - mid)) * 110} />
        </View>
      ))}
      {typeof onGround === 'function' ? onGround(width, size * h) : onGround}
      {scatter && SCATTER.map(([r, c, source, dx, dy]) => (
        <Image
          key={`s${r},${c}`} source={source} resizeMode="contain" fadeDuration={0}
          style={{
            position: 'absolute', width: t * 0.13, height: t * 0.13,
            left: width / 2 + (c - r) * t / 2 + dx * t - t * 0.065, top: (r + c) * h / 2 + h / 2 + dy * t - t * 0.065,
          }}
        />
      ))}
      {cells.map(([r, c]) => {
        const tree = trees[`${r},${c}`];
        return tree ? (
          <Image key={`t${r},${c}`} source={tree.source} style={[{ position: 'absolute' }, treeBox(width, size, r, c, tree)]} resizeMode="stretch" fadeDuration={0} />
        ) : null;
      })}
    </View>
  );
});

type Fit = { size?: number; most?: number; headroom?: number };
/** Where a garden goes on a step's open ground, and how wide it is. */
export function gardenBox(area: { y: number; height: number; width: number }, { size = 5, most = 0.93, headroom = 0.12 }: Fit) {
  const deep = depthOf(size);
  const width = Math.min(area.width * most, Math.max(150, area.height / (TILE_RATIO + headroom + deep)));
  const tall = width * TILE_RATIO;
  return { width, left: (area.width - width) / 2, top: area.y + (area.height - tall - width * deep + width * headroom * 0.5) / 2 };
}

/** A garden centred on a step's open ground, as large as it fits. */
export function GardenOn({ area, most, headroom, ...garden }: {
  area: { y: number; height: number; width: number }; most?: number;
  /** How far the trees at the back rise above the ground, against its width. */
  headroom?: number;
} & Omit<React.ComponentProps<typeof GardenPicture>, 'width'>) {
  const { width, left, top } = gardenBox(area, { size: garden.size, most, headroom });
  return (
    <View style={{ position: 'absolute', left, top }}>
      <GardenPicture {...garden} width={width} />
    </View>
  );
}
