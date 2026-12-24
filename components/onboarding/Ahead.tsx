// Their garden thirty days on. The dates come from the garden's own rules
// (lib/celebrations), and it says plainly what they depend on. It never mentions how
// big a garden can be, and shows nothing a free garden can't have.

import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AHEAD_TREES, dayName, daysAhead, plantedDay } from '../../lib/celebrations';
import { GardenOn, type PlantedPicture } from './GardenPicture';
import { fullGrown } from './Offers';
import { Button, Frame, O, useGlass, type IconName } from './ui';

const TREES: Record<string, PlantedPicture> = {
  ...Object.fromEntries(Object.entries(AHEAD_TREES).map(([at, type]) => [at, fullGrown(type)])),
  '3,3': fullGrown('Basic'), '3,4': fullGrown('Basic'),
};
const green = () => 'recovered' as const;

export function Ahead({ onContinue }: { onContinue: () => void }) {
  const glass = useGlass();
  const [on] = useState(() => daysAhead(plantedDay({ plantedAt: Date.now() })));
  const rows: [IconName, number, string][] = [
    ['grass', on.green, 'All the ground is green again'],
    ['tree', on.grown, 'Your sapling is fully grown'],
    ['calendar-check', on.last, 'Day 30, with trees you picked yourself'],
  ];
  return (
    <Frame
      centered // The date stays in one piece when the heading wraps.
      title={`Your garden by ${dayName(on.last).replace(' ', '\u00a0')}.`}
      sub="If you pray all five each day. Miss some, and it just takes a little longer."
      garden={(area) => <GardenOn area={area} size={7} most={1.02} headroom={0.24} ground={green} trees={TREES} scatter={false} />}
      groundMin={176}
      footer={<Button label="Continue" onPress={onContinue} />}
    >
      <View style={[s.card, glass]}>
        {rows.map(([icon, day, text]) => (
          <View key={text} accessible accessibilityLabel={`${dayName(day)}. ${text}`} style={s.row}>
            <MaterialCommunityIcons name={icon} size={22} color={O.gold} />
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={1.35} style={s.day}>{dayName(day)}</Text>
              <Text maxFontSizeMultiplier={1.35} style={s.text}>{text}</Text>
            </View>
          </View>
        ))}
      </View>
    </Frame>
  );
}

const s = StyleSheet.create({
  card: { marginHorizontal: 22, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 6 },
  day: { color: '#fff', fontSize: 16, lineHeight: 21, fontWeight: '700' },
  text: { color: O.soft, fontSize: 15, lineHeight: 20 },
});
