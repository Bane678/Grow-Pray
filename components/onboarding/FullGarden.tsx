// Shown once, when someone's garden has filled all the ground a free garden
// has: their own garden from further back, with the next ring of ground marked
// out around it. After this there is only the quiet button at the garden's edge.

import React, { useMemo } from 'react';
import { Modal, View } from 'react-native';
import { TREE_ART, useReduceMotion } from '../Celebrations';
import { stageNames } from '../../lib/treeFeet';
import { GardenOn, type PlantedPicture } from './GardenPicture';
import { Button, Frame, MotionContext, O, Sky, TextButton } from './ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

/** Width of each growth stage against the tile. */
const STAGE_SIZE = [1.1, 1.15, 1.3, 1.5];

export interface GrownTree { row: number; col: number; type: string; stage: number }

export function FullGarden({ visible, isDay, size, trees, onMoreRoom, onKeep }: {
  visible: boolean; isDay: boolean;
  /** Tiles along one side of their garden. */
  size: number;
  /** Where their trees stand, counted from the garden's own corner. */
  trees: GrownTree[];
  onMoreRoom: () => void; onKeep: () => void;
}) {
  return (
    <Modal visible={visible} animationType="fade" presentationStyle="fullScreen" onRequestClose={onKeep}>
      {visible && <Screen {...{ isDay, size, trees, onMoreRoom, onKeep }} />}
    </Modal>
  );
}

/** A dashed gold line round the whole of the ground, new ring and all. */
const outline = (w: number, h: number) => (
  <Svg width={w + 12} height={h + 12} style={{ position: 'absolute', left: -6, top: -6 }}>
    <Path
      d={`M${w / 2 + 6} 4L${w + 9} ${h / 2 + 6}L${w / 2 + 6} ${h + 8}L3 ${h / 2 + 6}Z`}
      fill="none" stroke={O.gold} strokeWidth={2.5} strokeDasharray="7 6"
    />
  </Svg>
);

function Screen({ isDay, size, trees, onMoreRoom, onKeep }: Omit<React.ComponentProps<typeof FullGarden>, 'visible'>) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  // One ring of bare earth beyond the edge: the room there would be.
  const pictures = useMemo(() => {
    const out: Record<string, PlantedPicture> = {};
    for (const t of trees) {
      const kind = TREE_ART[t.type] ? t.type : 'Basic';
      const stage = TREE_ART[kind][t.stage] ? t.stage : 0;
      out[`${t.row + 1},${t.col + 1}`] = { source: TREE_ART[kind][stage], size: STAGE_SIZE[stage], tree: stageNames(kind)[stage] };
    }
    return out;
  }, [trees]);
  const theirs = (r: number, c: number) => r > 0 && c > 0 && r <= size && c <= size;
  return (
    <MotionContext.Provider value={reduce}>
      <Sky isDay={isDay} lowMoon>
        <View style={{ height: insets.top + 24 }} />
        <Frame
          centered title={'Alhamdulillah,\nyou’ve come so far'} sub="There’s more to grow, in sha Allah."
          garden={(area) => (
            <GardenOn
              area={area} most={0.95} headroom={0.16} size={size + 2} scatter={false} trees={pictures}
              ground={(r, c) => (theirs(r, c) ? 'recovered' : 'dead')} onGround={outline}
            />
          )}
          footer={
            <>
              <Button label="Keep growing with Premium" onPress={onMoreRoom} />
              <TextButton label="Not now" onPress={onKeep} />
            </>
          }
        />
      </Sky>
    </MotionContext.Provider>
  );
}
