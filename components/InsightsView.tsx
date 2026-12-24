import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Polyline, Circle, Line } from 'react-native-svg';
import { FONTS } from '../theme/typography';
import { PrayerInsights, PRAYER_ORDER, computeYearOverview, PrayerHistory } from '../hooks/usePrayerInsights';
import { Card, CardHeading, themed, usePalette } from './pages/kit';

const PRAYER_ICONS: Record<string, ReturnType<typeof require>> = {
  Fajr: require('../assets/Garden Assets/Icons/Fajr.png'),
  Dhuhr: require('../assets/Garden Assets/Icons/Dhuhr.png'),
  Asr: require('../assets/Garden Assets/Icons/Asr.png'),
  Maghrib: require('../assets/Garden Assets/Icons/Maghrib.png'),
  Isha: require('../assets/Garden Assets/Icons/Isha.png'),
};
const MONTH_SHORT = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

/** How often each prayer was prayed, as five bars. */
export function PrayerBars({ rates }: { rates: Record<string, number> }) {
  const s = useStyles();
  return (
    <View>
      {PRAYER_ORDER.map((prayer) => {
        const share = Math.round((rates[prayer] || 0) * 100);
        return (
          <View key={prayer} style={s.barRow} accessible accessibilityLabel={`${prayer}, ${share}%`}>
            <Image source={PRAYER_ICONS[prayer]} style={s.barIcon} />
            <Text style={s.barName} numberOfLines={1} maxFontSizeMultiplier={1.2}>{prayer}</Text>
            <View style={s.track}><View style={[s.fill, { width: `${share}%` }]} /></View>
            <Text style={s.barShare} maxFontSizeMultiplier={1.2}>{share}%</Text>
          </View>
        );
      })}
    </View>
  );
}

interface InsightsViewProps {
  insights: PrayerInsights;
  prayerHistory: PrayerHistory;
  windowDays?: number;
  /** Sits at the top of the first card. */
  header?: React.ReactNode;
}

export const InsightsView = React.memo(function InsightsView({ insights, prayerHistory, windowDays = 30, header }: InsightsViewProps) {
  const s = useStyles();
  const p = usePalette();
  const { width } = useWindowDimensions();
  const year = new Date().getFullYear();
  const months = useMemo(() => computeYearOverview(prayerHistory, year), [prayerHistory, year]);

  const trend = insights.completionTrend.length ? insights.completionTrend : [0];
  // Room at the edges for the dots, which would otherwise be cut in half.
  const w = width - 72, h = 96, edge = 5;
  const dots = trend.map((v, i) => ({
    x: trend.length === 1 ? w / 2 : edge + (i / (trend.length - 1)) * (w - edge * 2),
    y: h - edge - v * (h - edge * 2),
  }));

  return (
    <>
      <Card>
        {header}
        <View style={s.three}>
          {([[insights.perfectDays, 'perfect days'], [insights.totalPrayers, 'prayers'], [insights.bestStreak, 'best streak']] as const).map(([n, label]) => (
            <View key={label} style={s.one}>
              <Text style={s.big}>{n}</Text>
              <Text style={s.small}>{label}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <CardHeading note={`last ${windowDays} days`}>Each prayer</CardHeading>
        <PrayerBars rates={insights.perPrayerRate} />
        <View style={s.pair}>
          {([['Strongest', insights.mostConsistent], ['Needs care', insights.leastConsistent]] as const).map(([label, prayer]) => (
            <View key={label} style={s.one}>
              <Text style={s.small}>{label}</Text>
              <Text style={s.pairName}>{prayer || 'Not yet'}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <CardHeading note={`last ${windowDays} days`}>Over time</CardHeading>
        <View style={{ paddingHorizontal: 4, marginTop: 8 }}>
          <Svg width={w} height={h}>
            <Line x1={0} y1={h - 1} x2={w} y2={h - 1} stroke={p.line} strokeWidth={1} />
            <Line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={p.line} strokeWidth={1} />
            <Polyline points={dots.map(d => `${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(' ')} fill="none" stroke={p.gold} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
            {dots.map((d, i) => <Circle key={i} cx={d.x} cy={d.y} r={4.5} fill={p.gold} />)}
          </Svg>
          <View style={s.axis}>
            <Text style={s.small}>Earlier</Text>
            <Text style={s.small}>Now</Text>
          </View>
        </View>
      </Card>

      <Card>
        <CardHeading note="by month">{String(year)}</CardHeading>
        <View style={s.year}>
          {months.map((v, i) => (
            <View key={i} style={s.monthColumn}>
              <View style={s.monthTrack}><View style={[s.monthFill, { height: `${Math.round(v * 100)}%` }]} /></View>
              <Text style={s.monthName} maxFontSizeMultiplier={1.15}>{MONTH_SHORT[i]}</Text>
            </View>
          ))}
        </View>
      </Card>
    </>
  );
});

const useStyles = themed((p) => StyleSheet.create({
  three: { flexDirection: 'row', marginTop: 16 },
  one: { flex: 1, alignItems: 'center' },
  big: { fontFamily: FONTS.display, fontSize: 26, lineHeight: 34, color: p.ink },
  small: { fontSize: 14, color: p.dim, textAlign: 'center' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, paddingHorizontal: 4 },
  barIcon: { width: 26, height: 26, borderRadius: 13 },
  barName: { width: 66, fontSize: 15, fontWeight: '600', color: p.ink },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: p.track, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: p.gold },
  barShare: { width: 44, textAlign: 'right', fontSize: 15, color: p.ink },
  pair: { flexDirection: 'row', marginTop: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: p.line },
  pairName: { fontFamily: FONTS.display, fontSize: 21, lineHeight: 28, color: p.ink, marginTop: 1 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  year: { flexDirection: 'row', marginTop: 12 },
  monthColumn: { flex: 1, alignItems: 'center' },
  monthTrack: { width: 12, height: 84, borderRadius: 6, backgroundColor: p.track, justifyContent: 'flex-end', overflow: 'hidden' },
  monthFill: { width: 12, borderRadius: 6, backgroundColor: p.gold },
  monthName: { fontSize: 13, color: p.dim, marginTop: 6 },
}));
