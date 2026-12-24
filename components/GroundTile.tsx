// One square of ground, drawn from straight above and laid down flat. Because it
// is a true square, it stays crisp whichever way the garden is turned.

import React from 'react';
import { Image, View, type ImageSourcePropType } from 'react-native';

export type Ground = 'dead' | 'recovering' | 'recovered';

const PICTURES: Record<Ground, ImageSourcePropType[]> = {
  dead: [
    require('../assets/Garden Assets/Ground Tiles/Earth_1.png'), require('../assets/Garden Assets/Ground Tiles/Earth_2.png'),
    require('../assets/Garden Assets/Ground Tiles/Earth_3.png'), require('../assets/Garden Assets/Ground Tiles/Earth_4.png'),
    require('../assets/Garden Assets/Ground Tiles/Earth_5.png'), require('../assets/Garden Assets/Ground Tiles/Earth_6.png'),
    require('../assets/Garden Assets/Ground Tiles/Earth_7.png'), require('../assets/Garden Assets/Ground Tiles/Earth_8.png'),
  ],
  recovering: [
    require('../assets/Garden Assets/Ground Tiles/Sprouting_1.png'), require('../assets/Garden Assets/Ground Tiles/Sprouting_2.png'),
    require('../assets/Garden Assets/Ground Tiles/Sprouting_3.png'), require('../assets/Garden Assets/Ground Tiles/Sprouting_4.png'),
  ],
  recovered: [
    require('../assets/Garden Assets/Ground Tiles/Grass_1.png'), require('../assets/Garden Assets/Ground Tiles/Grass_2.png'),
    require('../assets/Garden Assets/Ground Tiles/Grass_3.png'), require('../assets/Garden Assets/Ground Tiles/Grass_4.png'),
  ],
};
export const groundPictures = Object.values(PICTURES).flat();

/**
 * Which picture. 1 and 2 are lighter, 3 and 4 darker, so the squares alternate like
 * a chessboard and each one is easy to pick out. They all lie the same way round,
 * because the light in them comes from the same side as it does on the trees.
 */
export function groundLook(row: number, col: number): number {
  return ((row + col) % 2) * 2 + ((row * 7 + col * 3 + (row >> 1)) % 2);
}

export function GroundTile({ ground, row, col, width, height, angle = 0, tint }: {
  ground: Ground; row: number; col: number;
  /** The tile's box on screen when square-on, from corner to corner. */
  width: number; height: number;
  /** Only for ground that is not already inside something turned. */
  angle?: number;
  tint?: string;
}) {
  // A hair over, so no gap opens between tiles.
  const side = width / Math.SQRT2 + 0.5;
  // Bare soil has twice as many pictures, so no two squares side by side look copied.
  const picture = groundLook(row, col) + (ground === 'dead' && (row * 5 + col * 11 + (col >> 1)) % 4 < 2 ? 4 : 0);
  const place = {
    position: 'absolute' as const, left: (width - side) / 2, top: (height - side) / 2, width: side, height: side,
    transform: [{ scaleY: height / width }, { rotate: `${angle + Math.PI / 4}rad` }],
  };
  if (tint) return <View style={[place, { backgroundColor: tint }]} />;
  return <Image source={PICTURES[ground][picture]} style={place} resizeMode="stretch" fadeDuration={0} />;
}
