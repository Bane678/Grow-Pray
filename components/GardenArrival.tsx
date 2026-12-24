// The garden getting bigger. Blocks of earth heave up round the edge one after
// another, the whole garden drops into place with a thump, and everything
// growing in it springs up. Drawn over the real garden, which takes over the new
// ground once it has settled.
//
// It all runs off one clock, so it costs one animation however big the garden is.

import React, { useMemo } from 'react';
import { Animated, Image, View, type ImageSourcePropType } from 'react-native';
import { turnPoint } from '../lib/gardenTurn';
import { GroundSides, SIDE_HEIGHT, SLANT } from './GroundSides';
import { GroundTile, type Ground } from './GroundTile';

/** The rumble ends and the celebration begins. Timed to the two sounds. */
export const THUMP_MS = 1450;
/** The new ground is still, and the real garden can take over. */
export const SETTLED_MS = 2050;
export const ARRIVAL_MS = 4000;

const RISE_MS = 460;
const FIRST_MS = 60;
const LAST_MS = 880;
const DEEP = 190;

const DUST: ImageSourcePropType[] = [
  require('../assets/Garden Assets/Effects/Dust_1.png'), require('../assets/Garden Assets/Effects/Dust_2.png'),
  require('../assets/Garden Assets/Effects/Dust_3.png'), require('../assets/Garden Assets/Effects/Dust_4.png'),
];
const CLODS: ImageSourcePropType[] = [
  require('../assets/Garden Assets/Effects/Clod_1.png'), require('../assets/Garden Assets/Effects/Clod_2.png'),
  require('../assets/Garden Assets/Effects/Clod_3.png'), require('../assets/Garden Assets/Effects/Clod_4.png'),
];
const LEAF = require('../assets/Garden Assets/Effects/Falling_Leaf.png');
const LEAF_COLOURS = ['#8fc04c', '#f2a9bd', '#f0b64a', '#b7d968', '#fff1dc'];
export const ARRIVAL_PICTURES = [...DUST, ...CLODS];

/** A made-up but steady number from 0 to 1, so nothing jumps on a redraw. */
const steady = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/** Points in milliseconds, for a clock that runs from 0 to 1. */
const at = (clock: Animated.Value, points: [number, number][]) => clock.interpolate({
  inputRange: points.map(([ms]) => ms / ARRIVAL_MS), outputRange: points.map(([, v]) => v), extrapolate: 'clamp',
});
const atAngle = (clock: Animated.Value, points: [number, number][]) => clock.interpolate({
  inputRange: points.map(([ms]) => ms / ARRIVAL_MS), outputRange: points.map(([, v]) => `${v}deg`), extrapolate: 'clamp',
});

/**
 * The whole garden shudders harder and harder, heaves up, drops and settles.
 * `k` is how far out the view is, so a big garden moves as much on screen as a small one.
 */
export function arrivalShake(clock: Animated.Value, k: number) {
  const across: [number, number][] = [[0, 0]];
  const down: [number, number][] = [[0, 0]];
  for (let ms = 60, i = 0; ms < THUMP_MS - 40; ms += 42, i++) {
    const hard = k * (0.8 + 2.6 * (ms / THUMP_MS) ** 1.6);
    // Drawn up slowly at the end, like a breath before the drop.
    const heave = -26 * k * Math.max(0, (ms - 940) / (THUMP_MS - 980)) ** 1.7;
    across.push([ms, (i % 2 ? 1 : -1) * hard * (0.6 + 0.4 * steady(i))]);
    down.push([ms, heave + (i % 3 ? 0.5 : -0.8) * hard * steady(i + 50)]);
  }
  across.push([THUMP_MS, 0]);
  down.push([THUMP_MS - 40, -26 * k], [THUMP_MS + 35, 20 * k], [THUMP_MS + 95, 13 * k], [THUMP_MS + 200, -7 * k], [THUMP_MS + 320, 4 * k], [THUMP_MS + 430, 0]);
  return [
    { translateX: at(clock, across) }, { translateY: at(clock, down) },
    { scale: at(clock, [[0, 1], [THUMP_MS - 40, 1.02], [THUMP_MS + 35, 0.985], [THUMP_MS + 200, 1.012], [THUMP_MS + 430, 1]]) },
  ];
}

/** How something growing in the garden springs up after the thump. `away` is in tiles from the middle. */
export function springUp(clock: Animated.Value, away: number, small: boolean, k: number) {
  const up = Math.sqrt(k);
  const t = THUMP_MS + 20 + away * 62;
  return {
    lift: at(clock, [[t, 0], [t + 70, 1.5], [t + 210, (small ? -9 : -17) * up], [t + 380, 0], [t + 470, small ? -2 : -4], [t + 560, 0]]),
    tall: at(clock, [[t, 1], [t + 70, small ? 0.5 : 0.8], [t + 210, small ? 1.6 : 1.16], [t + 380, small ? 0.82 : 0.9], [t + 480, small ? 1.1 : 1.02], [t + 580, 1]]),
  };
}

/** Dead trees and stones on the new ground, once it has landed. */
export function growIn(clock: Animated.Value, away: number) {
  const t = SETTLED_MS + 40 + (away % 3) * 70;
  return at(clock, [[t, 0], [t + 220, 1.12], [t + 330, 0.96], [t + 420, 1]]);
}

interface Block { row: number; col: number; x: number; y: number; start: number; front: boolean; sides: number[]; outX: number; outY: number }

/** The new tiles round the edge, back to front, and when each one comes up. */
function ringOf(size: number, middle: number, angle: number, stepX: number, stepY: number): Block[] {
  const half = (size - 1) / 2;
  const blocks: Block[] = [];
  // The four ways out, in the order GroundSides numbers its sides.
  const ways: [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const facing = [-Math.PI / 4, Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4];
  const toFront = (f: number) => Math.cos(angle + facing[f]) > 0.02;
  for (let r = -half; r <= half; r++) {
    for (let c = -half; c <= half; c++) {
      if (Math.max(Math.abs(r), Math.abs(c)) !== half) continue;
      const p = turnPoint({ x: (c - r) * stepX, y: (c + r) * stepY }, angle, SLANT);
      const out = ways.filter(([dr, dc]) => (dr && r === dr * half) || (dc && c === dc * half));
      const outer = ways.map((w, f) => (out.includes(w) ? f : -1)).filter((f) => f >= 0);
      const [dr, dc] = out.reduce<[number, number]>(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
      const o = turnPoint({ x: (dc - dr) * stepX, y: (dc + dr) * stepY }, angle, SLANT);
      const far = Math.hypot(o.x, o.y) || 1;
      blocks.push({
        row: r + middle, col: c + middle, x: p.x, y: p.y, start: 0,
        front: outer.some(toFront), sides: [0, 1, 2, 3].filter(toFront), outX: o.x / far, outY: o.y / far,
      });
    }
  }
  blocks.sort((a, b) => a.y - b.y || a.x - b.x);
  const top = blocks[0].y;
  const span = blocks[blocks.length - 1].y - top || 1;
  // Two waves run round from the back and meet at the front.
  blocks.forEach((b, i) => { b.start = FIRST_MS + ((b.y - top) / span) * (LAST_MS - FIRST_MS) + steady(i) * 60; });
  return blocks;
}

function Rising({ block, clock, angle, width, height, ground }: {
  block: Block; clock: Animated.Value; angle: number; width: number; height: number; ground: (row: number, col: number) => Ground;
}) {
  const s = block.start;
  const e = s + RISE_MS;
  const y = at(clock, [[s, DEEP], [s + RISE_MS * 0.35, DEEP * 0.42], [s + RISE_MS * 0.68, -13], [s + RISE_MS * 0.86, 5], [e, 0]]);
  const lean = atAngle(clock, [[s, steady(block.row * 9 + block.col) * 10 - 5], [s + RISE_MS * 0.7, 0]]);
  return (
    <View collapsable={false} style={{ position: 'absolute', left: block.x, top: block.y, width: 0, height: 0 }}>
      <Animated.View style={{ width: 0, height: 0, opacity: at(clock, [[s, 0], [s + 70, 1]]), transform: [{ translateY: y }, { rotate: lean }] }}>
        <GroundSides size={1} side={width / Math.SQRT2} angle={angle} ground={ground} origin={[block.row, block.col]} faces={block.sides} />
        <View style={{ position: 'absolute', left: -width / 2, top: -height / 2, width, height }}>
          <GroundTile ground={ground(block.row, block.col)} row={block.row} col={block.col} width={width} height={height} angle={angle} />
        </View>
      </Animated.View>
    </View>
  );
}

function Dust({ x, y, dx, dy, start, size, clock, long = 620 }: {
  x: number; y: number; dx: number; dy: number; start: number; size: number; clock: Animated.Value; long?: number;
}) {
  const cuts = [0, 0.16, 0.44, 0.74, 1].map((c) => start + c * long);
  return (
    <Animated.View
      style={{
        position: 'absolute', left: x - size / 2, top: y - size * 0.62, width: size, height: size,
        transform: [
          { translateX: at(clock, [[start, 0], [start + long, dx]]) },
          { translateY: at(clock, [[start, 0], [start + long, dy]]) },
          { scale: at(clock, [[start, 0.55], [start + long * 0.45, 1.05], [start + long, 1.25]]) },
        ],
      }}
    >
      {DUST.map((source, i) => (
        <Animated.Image
          key={i} source={source} fadeDuration={0} resizeMode="contain"
          style={{
            position: 'absolute', width: size, height: size,
            opacity: at(clock, [[cuts[i] - 1, 0], [cuts[i], 1], [cuts[i + 1] - (i === 3 ? 90 : 0), 1], [cuts[i + 1] + 1, 0]]),
          }}
        />
      ))}
    </Animated.View>
  );
}

/** Thrown up and out, then falling away. */
function Thrown({ source, x, y, vx, vy, start, long, size, spin, clock, tint, drift = 900 }: {
  source: ImageSourcePropType; x: number; y: number; vx: number; vy: number; start: number; long: number; size: number; spin: number;
  clock: Animated.Value; tint?: string; drift?: number;
}) {
  const points = Array.from({ length: 9 }, (_, i) => (i / 8) * long);
  return (
    <Animated.Image
      source={source} fadeDuration={0} resizeMode="contain"
      style={[{
        position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size,
        opacity: at(clock, [[start - 1, 0], [start, 1], [start + long * 0.72, 1], [start + long, 0]]),
        transform: [
          { translateX: at(clock, points.map((ms) => [start + ms, (vx * ms) / 1000])) },
          { translateY: at(clock, points.map((ms) => [start + ms, (vy * ms) / 1000 + 0.5 * drift * (ms / 1000) ** 2])) },
          { rotate: atAngle(clock, [[start, 0], [start + long, spin]]) },
        ],
      }, tint ? { tintColor: tint } : null]}
    />
  );
}

export interface ArrivalProps {
  clock: Animated.Value;
  /** The garden's new size, in tiles along a side. */
  size: number;
  /** The row and column in the middle. */
  middle: number;
  angle: number;
  width: number;
  height: number;
  ground: (row: number, col: number) => Ground;
  /** Trees, from the middle of the garden, for their leaves to fly from. */
  trees: { x: number; y: number }[];
  /** How far out the view is. See arrivalShake. */
  k: number;
  /** `behind` is drawn before the garden, `before` over it. */
  layer: 'behind' | 'before';
  /** Only until the real garden takes over the new ground. */
  blocks: boolean;
}

export const GardenArrival = React.memo(function GardenArrival({ clock, size, middle, angle, width, height, ground, trees, k, layer, blocks }: ArrivalProps) {
  const ring = useMemo(() => ringOf(size, middle, angle, width / 2, height / 2), [size, middle, angle, width, height]);
  const mine = ring.filter((b) => b.front === (layer === 'before'));
  // Taken from left to right, so dust is spread evenly along both front sides.
  const across = (blocksIn: Block[], most: number) => {
    const row = [...blocksIn].sort((a, b) => a.x - b.x);
    return row.filter((_, i) => i % Math.ceil(row.length / most) === 0);
  };
  const edge = ring.filter((b) => b.front);
  const big = Math.sqrt(k);
  const wide = width * 0.86 * big;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: '50%', width: 0, height: 0 }}>
      {blocks && mine.map((b) => (
        <Rising key={`${b.row},${b.col}`} block={b} clock={clock} angle={angle} width={width} height={height} ground={ground} />
      ))}
      {/* A puff as each block comes home. */}
      {across(mine, 10).map((b) => (
        <Dust
          key={`d${b.row},${b.col}`} clock={clock} start={b.start + RISE_MS * 0.6} size={width * 0.6 * big}
          x={b.x + b.outX * width * 0.34} y={b.y + b.outY * height * 0.4} dx={b.outX * 26} dy={b.outY * 12 - 6}
        />
      ))}
      {layer === 'before' && (
        <>
          {/* The thump: dust rolls out from under the front edges and soil flies. */}
          {across(edge, 13).map((b, i) => (
            <Dust
              key={`t${b.row},${b.col}`} clock={clock} start={THUMP_MS + 15 + steady(i) * 70} long={880} size={wide}
              x={b.x + b.outX * width * 0.4} y={b.y + b.outY * height * 0.45 + width * SIDE_HEIGHT * 0.4}
              dx={b.outX * 60 * k} dy={b.outY * 26 * k + 6}
            />
          ))}
          {Array.from({ length: 22 }, (_, i) => {
            const b = edge[Math.floor(steady(i + 3) * edge.length)];
            return (
              <Thrown
                key={`c${i}`} clock={clock} source={CLODS[i % 4]} start={THUMP_MS + steady(i + 9) * 60} long={820 + steady(i) * 260}
                x={b.x + b.outX * width * 0.35} y={b.y + b.outY * height * 0.35} size={width * big * (0.13 + steady(i + 20) * 0.15)} drift={900 * k}
                vx={(b.outX * 90 + (steady(i + 30) - 0.5) * 130) * k} vy={(-230 - steady(i + 40) * 200) * k} spin={(steady(i + 50) - 0.5) * 620}
              />
            );
          })}
          {/* Leaves and petals shaken loose, drifting down. */}
          {trees.length > 0 && Array.from({ length: 26 }, (_, i) => {
            const t = trees[i % trees.length];
            const far = Math.hypot(t.x, t.y / SLANT) / width;
            return (
              <Thrown
                key={`l${i}`} clock={clock} source={LEAF} tint={LEAF_COLOURS[i % LEAF_COLOURS.length]}
                start={THUMP_MS + 130 + far * 62 + steady(i) * 90} long={1500 + steady(i + 5) * 500} size={width * big * (0.11 + steady(i + 6) * 0.05)}
                x={t.x + (steady(i + 7) - 0.5) * width * 0.5} y={t.y - width * (0.5 + steady(i + 8) * 0.3)}
                vx={(steady(i + 11) - 0.5) * 120} vy={-85 - steady(i + 12) * 70} drift={125} spin={(steady(i + 13) - 0.5) * 900}
              />
            );
          })}
        </>
      )}
    </View>
  );
});
