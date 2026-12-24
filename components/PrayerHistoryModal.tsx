import React, { useState, useMemo, memo, useCallback } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { FONTS } from '../theme/typography';
import { dayNumberFromDate, isDayExcused, type RestSpan } from '../lib/prayerRecord';
import { InsightsView, PrayerBars } from './InsightsView';
import { usePrayerInsights, PrayerInsights } from '../hooks/usePrayerInsights';
import { Card, CardHeading, GoldButton, ON_GOLD, PageTitle, Segments, themed, PAGE_END, usePalette } from './pages/kit';

const PRAYER_ORDER = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;

// Daily log entry: which prayers were completed that day
export type DailyPrayerLog = {
  [date: string]: string[]; // e.g. { "2026-02-17": ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"] }
};

interface HistoryPageProps {
  streaks: Record<string, number>;
  prayerHistory: DailyPrayerLog;
  completedToday: Set<string>;
  /** The day `completedToday` describes ('YYYY-MM-DD'). Defaults to today. */
  completedDay?: string | null;
  /** Period Mode, past and present. Those days are left blank, never shown as missed. */
  restSpans: readonly RestSpan[];
  isPremium?: boolean;
  onOpenPaywall?: (reason: 'insights') => void;
}

// Sample numbers shown (heavily blurred) to non-premium users so real values
// never leak through the locked preview.
const SAMPLE_INSIGHTS: PrayerInsights = {
  perPrayerRate: { Fajr: 0.62, Dhuhr: 0.88, Asr: 0.74, Maghrib: 0.93, Isha: 0.7 },
  mostConsistent: 'Maghrib',
  leastConsistent: 'Fajr',
  completionTrend: [0.5, 0.6, 0.55, 0.72, 0.8, 0.85],
  perfectDays: 12,
  totalPrayers: 118,
  bestStreak: 9,
  hasData: true,
};

// ─── Helpers ───────────────────────────────────────────────────────────────────

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function getDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** The month as weeks of seven, with nothing in the days either side of it. */
function getWeeks(year: number, month: number): (Date | null)[][] {
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array(new Date(year, month, 1).getDay()).fill(null);
  for (let d = 1; d <= days; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

const PRAYER_ICONS: Record<string, ReturnType<typeof require>> = {
  Fajr: require('../assets/Garden Assets/Icons/Fajr.png'),
  Dhuhr: require('../assets/Garden Assets/Icons/Dhuhr.png'),
  Asr: require('../assets/Garden Assets/Icons/Asr.png'),
  Maghrib: require('../assets/Garden Assets/Icons/Maghrib.png'),
  Isha: require('../assets/Garden Assets/Icons/Isha.png'),
};

// The ground for a day: bare earth, then a fifth more grass for each prayer.
const GROUND = [
  require('../assets/Garden Assets/Ground Tiles/Calendar/Day_0.png'),
  require('../assets/Garden Assets/Ground Tiles/Calendar/Day_1.png'),
  require('../assets/Garden Assets/Ground Tiles/Calendar/Day_2.png'),
  require('../assets/Garden Assets/Ground Tiles/Calendar/Day_3.png'),
  require('../assets/Garden Assets/Ground Tiles/Calendar/Day_4.png'),
  require('../assets/Garden Assets/Ground Tiles/Calendar/Day_5.png'),
];

const VIEWS = [{ key: 'calendar', label: 'Calendar' }, { key: 'insights', label: 'Insights' }] as const;

export const PrayerHistoryModal = memo(function PrayerHistoryModal({
  streaks,
  prayerHistory,
  completedToday,
  completedDay = null,
  restSpans,
  isPremium = false,
  onOpenPaywall,
}: HistoryPageProps) {
  const s = useStyles();
  const p = usePalette();
  const { width } = useWindowDimensions();
  const today = new Date();
  const todayKey = getDateKey(today);
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState<Date | null>(null);
  const [view, setView] = useState<'calendar' | 'insights'>('calendar');

  const insights = usePrayerInsights(prayerHistory, streaks, 30, 6);

  const year = month.getFullYear();
  const isThisMonth = year === today.getFullYear() && month.getMonth() === today.getMonth();
  const turn = (by: number) => {
    Haptics.selectionAsync();
    setSelected(null);
    setMonth(new Date(year, month.getMonth() + by, 1));
  };
  const weeks = useMemo(() => getWeeks(month.getFullYear(), month.getMonth()), [month]);

  // Nothing was missed before the first prayer was marked here.
  const firstKey = useMemo(() => {
    const marked = Object.keys(prayerHistory).filter(key => prayerHistory[key]?.length).sort();
    return marked[0] ?? todayKey;
  }, [prayerHistory, todayKey]);

  const isFirstMonth = firstKey >= getDateKey(month);

  /** What a day shows: how much was prayed, or a reason to leave it blank. */
  const look = useCallback((date: Date): { prayed: string[]; blank: 'future' | 'before' | 'rest' | null } => {
    const key = getDateKey(date);
    if (key > todayKey) return { prayed: [], blank: 'future' };
    // Between midnight and Fajr the live set is still yesterday's.
    const prayed = key === (completedDay ?? todayKey) ? Array.from(completedToday) : prayerHistory[key] || [];
    if (prayed.length) return { prayed, blank: null };
    if (isDayExcused(dayNumberFromDate(date), restSpans)) return { prayed, blank: 'rest' };
    return { prayed, blank: key < firstKey ? 'before' : null };
  }, [prayerHistory, completedToday, completedDay, todayKey, firstKey, restSpans]);

  const totals = useMemo(() => {
    let perfect = 0, prayers = 0, days = 0;
    for (const date of weeks.flat()) {
      if (!date) continue;
      const { prayed, blank } = look(date);
      if (blank) continue;
      days++;
      prayers += prayed.length;
      if (prayed.length === 5) perfect++;
    }
    return { perfect, prayers, rate: days ? Math.round((prayers / (days * 5)) * 100) : 0 };
  }, [weeks, look]);

  // Whole points, so no seam of the card shows between two tiles.
  const cell = Math.floor((width - 64) / 7);
  const views = VIEWS.map(v => ({ ...v, locked: v.key === 'insights' && !isPremium }));
  const segments = <Segments items={views} value={view} onChange={setView} />;
  const monthName = MONTH_NAMES[month.getMonth()];

  return (
    <View style={{ flex: 1 }}>
      <PageTitle>History</PageTitle>
      <ScrollView key={view} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: PAGE_END }}>
        {view === 'calendar' ? (
          <>
            <Card>
              {segments}
              <View style={s.monthRow}>
                <TouchableOpacity
                  onPress={() => turn(-1)}
                  disabled={isFirstMonth}
                  style={s.arrow}
                  accessibilityRole="button"
                  accessibilityLabel="Previous month"
                  accessibilityState={{ disabled: isFirstMonth }}
                >
                  <MaterialCommunityIcons name="chevron-left" size={28} color={isFirstMonth ? p.track : p.dim} />
                </TouchableOpacity>
                <Text style={s.month} accessibilityRole="header">{year === today.getFullYear() ? monthName : `${monthName} ${year}`}</Text>
                <TouchableOpacity
                  onPress={() => turn(1)}
                  disabled={isThisMonth}
                  style={s.arrow}
                  accessibilityRole="button"
                  accessibilityLabel="Next month"
                  accessibilityState={{ disabled: isThisMonth }}
                >
                  <MaterialCommunityIcons name="chevron-right" size={28} color={isThisMonth ? p.track : p.dim} />
                </TouchableOpacity>
              </View>

              <View style={{ width: cell * 7, alignSelf: 'center' }}>
                <View style={s.week}>
                  {DAYS_OF_WEEK.map(d => <Text key={d} style={[s.weekday, { width: cell }]} maxFontSizeMultiplier={1.15}>{d}</Text>)}
                </View>
                {weeks.map((week, w) => (
                  <View key={w} style={s.week}>
                    {week.map((date, i) => {
                      if (!date) return <View key={i} style={{ width: cell, height: cell }} />;
                      const { prayed, blank } = look(date);
                      const key = getDateKey(date);
                      const isSelected = !!selected && getDateKey(selected) === key;
                      const closed = blank === 'future' || blank === 'before';
                      return (
                        <TouchableOpacity
                          key={i}
                          onPress={() => { Haptics.selectionAsync(); setSelected(isSelected ? null : date); }}
                          disabled={closed}
                          activeOpacity={0.7}
                          style={[s.day, { width: cell, height: cell }]}
                          accessibilityRole="button"
                          accessibilityState={{ selected: isSelected, disabled: closed }}
                          accessibilityLabel={`${date.getDate()} ${monthName}${blank === 'rest' ? ', rest day' : closed ? '' : `, ${prayed.length} of 5 prayed`}`}
                        >
                          {!blank && <Image source={GROUND[Math.min(5, prayed.length)]} style={{ position: 'absolute', width: cell, height: cell }} />}
                          {(key === todayKey || isSelected) && (
                            <View style={[s.outline, { borderColor: isSelected ? p.ink : p.gold }]} />
                          )}
                          <Text style={blank ? s.plainNumber : s.number} maxFontSizeMultiplier={1.15}>{date.getDate()}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </View>

              <View style={s.key} accessible accessibilityLabel="Each prayer you mark grows more grass on that day. All five turn it green.">
                <Text style={s.keyText}>0</Text>
                <View style={{ flexDirection: 'row' }}>
                  {GROUND.map((source, i) => <Image key={i} source={source} style={{ width: 20, height: 20 }} />)}
                </View>
                <Text style={s.keyText}>5 prayers in a day</Text>
              </View>
            </Card>

            {selected && (() => {
              const { prayed, blank } = look(selected);
              return (
                <Card>
                  <CardHeading note={blank === 'rest' ? 'Rest day' : `${prayed.length} of 5`}>
                    {selected.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
                  </CardHeading>
                  <View style={s.five}>
                    {PRAYER_ORDER.map(prayer => {
                      const done = prayed.includes(prayer);
                      return (
                        <View key={prayer} style={s.one} accessible accessibilityLabel={`${prayer}, ${done ? 'prayed' : 'not marked'}`}>
                          <Image source={PRAYER_ICONS[prayer]} style={[s.picture, !done && { opacity: 0.35 }]} />
                          <MaterialCommunityIcons name={done ? 'check' : 'minus'} size={20} color={done ? p.good : p.dim} style={{ marginTop: 6 }} />
                          <Text style={s.small} numberOfLines={1} maxFontSizeMultiplier={1.15}>{prayer}</Text>
                        </View>
                      );
                    })}
                  </View>
                </Card>
              );
            })()}

            <Card>
              <CardHeading note="in days">Streaks</CardHeading>
              <View style={s.five}>
                {PRAYER_ORDER.map(prayer => (
                  <View key={prayer} style={s.one} accessible accessibilityLabel={`${prayer}, ${streaks[prayer] || 0} days`}>
                    <Image source={PRAYER_ICONS[prayer]} style={s.picture} />
                    <Text style={s.big}>{streaks[prayer] || 0}</Text>
                    <Text style={s.small} numberOfLines={1} maxFontSizeMultiplier={1.15}>{prayer}</Text>
                  </View>
                ))}
              </View>
            </Card>

            <Card>
              <CardHeading note={`${totals.rate}% prayed`}>{isThisMonth ? 'This month' : monthName}</CardHeading>
              <View style={s.bar}><View style={[s.barFill, { width: `${totals.rate}%` }]} /></View>
              <View style={s.five}>
                {([
                  [totals.prayers, totals.prayers === 1 ? 'prayer' : 'prayers'],
                  [totals.perfect, totals.perfect === 1 ? 'perfect day' : 'perfect days'],
                  [Math.max(0, ...Object.values(streaks)), 'best streak'],
                ] as const).map(([n, label]) => (
                  <View key={label} style={s.one}>
                    <Text style={s.big}>{n}</Text>
                    <Text style={s.small}>{label}</Text>
                  </View>
                ))}
              </View>
            </Card>
          </>
        ) : isPremium ? (
          <InsightsView insights={insights} prayerHistory={prayerHistory} windowDays={30} header={segments} />
        ) : (
          <Card>
            {segments}
            <View style={s.locked}>
              {/* Made-up numbers under the blur: the real ones are never drawn. */}
              <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
                <PrayerBars rates={SAMPLE_INSIGHTS.perPrayerRate} />
                <PrayerBars rates={SAMPLE_INSIGHTS.perPrayerRate} />
              </View>
              <BlurView intensity={24} tint={p.isDay ? 'light' : 'dark'} style={StyleSheet.absoluteFill} />
              <View style={[StyleSheet.absoluteFill, { backgroundColor: p.card, opacity: 0.8 }]} />
              <Text style={s.lockTitle} accessibilityRole="header">See your patterns</Text>
              <Text style={s.lockText}>Which prayers you keep best, which need care, and how you are doing over the year.</Text>
              <GoldButton onPress={() => { Haptics.selectionAsync(); onOpenPaywall?.('insights'); }}>
                <MaterialCommunityIcons name="lock-open-variant-outline" size={18} color={ON_GOLD} />Unlock with Premium
              </GoldButton>
            </View>
          </Card>
        )}
      </ScrollView>
    </View>
  );
});

const useStyles = themed((p) => StyleSheet.create({
  monthRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, marginBottom: 2 },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  month: { flex: 1, textAlign: 'center', fontFamily: FONTS.display, fontSize: 21, lineHeight: 28, color: p.ink },
  week: { flexDirection: 'row' },
  weekday: { textAlign: 'center', fontSize: 13, fontWeight: '600', color: p.dim, marginBottom: 6 },
  day: { alignItems: 'center', justifyContent: 'center' },
  outline: { ...StyleSheet.absoluteFillObject, borderWidth: 2.5 },
  number: {
    fontSize: 17, fontWeight: '700', color: '#ffffff',
    textShadowColor: 'rgba(0,0,0,0.85)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3,
  },
  plainNumber: { fontSize: 16, color: p.dim },
  key: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14 },
  keyText: { fontSize: 14, color: p.dim },

  five: { flexDirection: 'row', marginTop: 8 },
  one: { flex: 1, alignItems: 'center' },
  picture: { width: 38, height: 38, borderRadius: 19 },
  big: { fontFamily: FONTS.display, fontSize: 21, lineHeight: 28, color: p.ink, marginTop: 4 },
  small: { fontSize: 13.5, color: p.dim, textAlign: 'center' },
  bar: { height: 10, borderRadius: 5, marginTop: 8, marginHorizontal: 4, marginBottom: 6, backgroundColor: p.track, overflow: 'hidden' },
  barFill: { height: 10, borderRadius: 5, backgroundColor: p.gold },

  locked: { marginTop: 14, minHeight: 330, borderRadius: 16, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 24 },
  lockTitle: { fontFamily: FONTS.display, fontSize: 24, lineHeight: 32, color: p.ink, textAlign: 'center' },
  lockText: { fontSize: 16, lineHeight: 23, color: p.ink, textAlign: 'center', marginTop: 8, marginBottom: 20 },
}));
