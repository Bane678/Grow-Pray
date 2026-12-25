import "./global.css";
import { StatusBar } from 'expo-status-bar';
import { Text, View, ActivityIndicator, TouchableOpacity, Image, ImageBackground, Animated, Modal, ScrollView, TouchableWithoutFeedback, Pressable, Easing, StyleSheet, Dimensions, Platform, AppState, Alert, type ImageSourcePropType } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { GardenScene, TUFT_PICTURES } from './components/GardenScene';
import { SIDE_PICTURES } from './components/GroundSides';
import { ARRIVAL_PICTURES } from './components/GardenArrival';
import { useGardenState, TileState, MAX_GRID_SIZE, GardenSizePreset, GardenDensityPreset } from './hooks/useGardenState';
import { FADED_TREES } from './components/fadedTrees';
import { ONBOARDING_PROGRESS_KEY, OnboardingFlow } from './components/onboarding/OnboardingFlow';
import { FullGarden, type GrownTree } from './components/onboarding/FullGarden';
import { ShopModal, TREE_CATALOG } from './components/ShopModal';
import { PaywallModal } from './components/PaywallModal';
import { CelebrationHost, type Celebration } from './components/Celebrations';
import { bonusReached, enqueue, freezeCoverage, mergeFreezeLog, newlyFlourished, recapDue, treeStageIndex, welcomeBackDue, NIYYAH_DAYS, NIYYAH_DONE_KEY, NIYYAH_KEY, gardenLine, keptBetween, keptLine, niyyahDue, plantedDay, readNiyyah, recapNiyyah, type Niyyah } from './lib/celebrations';
import { usePremium } from './hooks/usePremium';
import { useConsistencyMultiplier } from './hooks/useConsistencyMultiplier';
import { useChallenges, ChallengeId } from './hooks/useChallenges';
import { ChallengesModal } from './components/ChallengesModal';

import { SettingsModal } from './components/SettingsModal';
import { TabPage, TopInset } from './components/TabPage';
import { DayNight, TAB_BAR_HEIGHT, usePalette } from './components/pages/kit';
import { PeriodModeSheet, PeriodModeBanner } from './components/PeriodMode';
import { PrayerHistoryModal } from './components/PrayerHistoryModal';
import { DhikrScreen } from './components/DhikrScreen';
import { QiblaScreen } from './components/QiblaScreen';
import { TutorialOverlay, Rect as TutorialRect } from './components/TutorialOverlay';
import { useTutorial } from './hooks/useTutorial';
import { useBoosts, BOOST_CATALOG } from './hooks/useBoosts';
import { useReviewPrompt } from './hooks/useReviewPrompt';

import { Asset } from 'expo-asset';
import { useFonts, Fraunces_400Regular, Fraunces_500Medium, Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Amiri_400Regular } from '@expo-google-fonts/amiri';
import { FONTS } from './theme/typography';
import * as SplashScreen from 'expo-splash-screen';
import * as Location from 'expo-location';
import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { usePrayerTimes, nextPrayerFrom, type PrayerTimesConfig, type Madhab, type PrayerMethodKey, PRAYER_METHODS } from './hooks/usePrayerTimes';
import { cityClockGap, cityClockMessage, nextPrayerInstant, prayerDayAt } from './lib/prayerCalc';
import {
  detectMissedPrayers,
  restSpansFromStorage,
  appendRestToHistory,
  restOverlapMs,
  REST_PERIOD_STORAGE_KEY,
  REST_HISTORY_STORAGE_KEY,
  dateFromDayNumber,
  dayKeyFromDateString,
  dayNumberFromDateString,
  daysSinceRecord,
  isDayExcused,
  readRecord,
  rollRecord,
  type DayRecord,
  type RestSpan,
} from './lib/prayerRecord';
import { monthKey, monthlyFreezesDue } from './lib/premiumFreezes';
import { useNotifications } from './hooks/useNotifications';
import { useIsDay } from './hooks/useIsDay';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { playSound, startGardenSounds, useSoundSettings } from './lib/sounds';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, RadialGradient, Stop, Path, Rect, ClipPath, G } from 'react-native-svg';

const SINGLE_FREEZE_ICON = require('./assets/Garden Assets/Icons/Streak_Freeze.png');

// ─── Day / Night Sky ──────────────────────────────────────────────────────────
// Two stacked, pre-bundled sky images. The night layer crossfades over the day
// layer based on the user's real sunrise/sunset. On first mount the opacity is
// SNAPPED to the correct value (no fade), so reopening the app instantly shows
// the right sky with no wait or flash. A 1-min timer + AppState foreground check
// keep it accurate; both images are local requires so there is nothing to load.
const DAY_SKY = require('./assets/Garden Assets/Icons/Daytime_Sky.jpg');
const NIGHT_SKY = require('./assets/Garden Assets/Icons/Starry_Night_Sky.jpg');

function SkyBackground({
  isDay,
  children,
}: {
  isDay: boolean;
  children?: React.ReactNode;
}) {
  // night layer: 1 = night visible, 0 = day visible
  const nightOpacity = useRef(new Animated.Value(isDay ? 0 : 1)).current;
  const hasMounted = useRef(false);

  // Drive the crossfade. First run snaps instantly (no animation) for a seamless open.
  useEffect(() => {
    if (!hasMounted.current) {
      nightOpacity.setValue(isDay ? 0 : 1);
      hasMounted.current = true;
      return;
    }
    Animated.timing(nightOpacity, {
      toValue: isDay ? 0 : 1,
      duration: 1500,
      useNativeDriver: true,
    }).start();
  }, [isDay, nightOpacity]);

  return (
    <View style={{ flex: 1, backgroundColor: THEME.bg }}>
      <Image source={DAY_SKY} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <Animated.Image
        source={NIGHT_SKY}
        style={[StyleSheet.absoluteFill, { opacity: nightOpacity }]}
        resizeMode="cover"
      />
      {children}
    </View>
  );
}


// Custom pixel-art icons
const ICON_COIN = require('./assets/Garden Assets/Icons/Icon_Coin.png');
const ICON_FIRE = require('./assets/Garden Assets/Icons/Icon_Fire.png');
const ICON_XP = require('./assets/Garden Assets/Icons/Icon_XP.png');
const ICON_LIGHTNING = require('./assets/Garden Assets/Icons/Icon_Lightning.png');
const ICON_SEEDLING = require('./assets/Garden Assets/Icons/Icon_Seedling.png');
const ICON_MOON = require('./assets/Garden Assets/Icons/Icon_Moon.png');
const ICON_SPARKLE = require('./assets/Garden Assets/Icons/Icon_Sparkle.png');
const ICON_BELL = require('./assets/Garden Assets/Icons/Icon_Bell.png');
const ICON_LOCATION = require('./assets/Garden Assets/Icons/Icon_Location.png');
const ICON_TREE = require('./assets/Garden Assets/Icons/Icon_Tree.png');
const ICON_WARNING = require('./assets/Garden Assets/Icons/Icon_Warning.png');
const ICON_HANDS = require('./assets/Garden Assets/Icons/Icon_Hands.png');
const ICON_GEAR = require('./assets/Garden Assets/Icons/Icon_Gear.png');
const ICON_SCROLL = require('./assets/Garden Assets/Icons/Icon_Scroll.png');

// ─── Error Boundary ──────────────────────────────────────────────────────────
// Catches any unhandled JS error so the app shows a recovery UI
// instead of a blank white screen or OS crash dialog.
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        <View style={{ flex: 1, backgroundColor: '#0f1526', justifyContent: 'center', alignItems: 'center', padding: 32 }}>
          <Text style={{ fontSize: 48, marginBottom: 16 }}>😔</Text>
          <Text style={{ color: '#ffffff', fontSize: 20, fontWeight: '700', textAlign: 'center', marginBottom: 12 }}>
            Something went wrong
          </Text>
          <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 14, textAlign: 'center', lineHeight: 20 }}>
            Please close and reopen the app.
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

// Keep the native splash visible until our custom loading screen image is ready
SplashScreen.preventAutoHideAsync().catch(() => {});

// ─── Design Tokens ────────────────────────────────────────────────────────────
const THEME = {
  bg: '#0f1526',               // Deep navy - unified across all screens
  bgCard: 'rgba(255,255,255,0.04)',  // Subtle card fill (no borders)
  bgOverlay: 'rgba(0,0,0,0.7)',      // Modal overlay
  accent: '#e8a87c',           // Warm peach - active states, highlights
  accentMuted: 'rgba(232,168,124,0.15)', // Soft accent bg
  // Cool moonlight - the prayer the countdown is pointing at. Deliberately a
  // different hue from `accent` rather than a dimmer version of it, so "coming
  // up" never competes with "you can log this now".
  // The prayer the countdown is counting down to. ONE token deliberately: the
  // countdown ring and that prayer's chip must be the same colour, or there is
  // nothing tying the timer to the prayer it refers to - which was the whole
  // reason for a separate colour in the first place.
  //
  // Periwinkle survives both places it has to live. On the prayer bar's dark
  // glass it is a real hue, where a near-white would have differed from the
  // idle chips only in opacity. Over the sky it would have been far too dim by
  // day (1.9:1) on its own, so the ring carries its own radial scrim (CD_SCRIM)
  // which lifts it to ~4.9:1 - better than a near-white managed unaided.
  // Cool, so it recedes behind the warm peach ACTIVE chip, which is the one
  // that can actually be tapped and must stay dominant.
  upNext: '#a5b4fc',
  upNextText: '#dde2ff',       // The same periwinkle for small words in the prayer bar, light enough for the daytime sky
  upNextMuted: 'rgba(165,180,252,0.12)',
  // Active but running out. Sits between accent and danger: hotter than peach,
  // but not the flat red reserved for a prayer that was actually missed.
  urgent: '#ff7043',
  urgentMuted: 'rgba(255,112,67,0.12)',
  text: '#e8e0d6',             // Primary text (warm off-white)
  textSecondary: '#6b7280',    // Muted gray
  textMuted: 'rgba(255,255,255,0.35)', // Very subtle labels
  countdownNote: 'rgba(232,224,214,0.85)', // "until Asr" inside the countdown ring
  success: '#4ade80',          // Prayer completed, garden healthy
  successText: '#c9f7d8',      // The same green for small words, light enough for the daytime sky
  successMuted: 'rgba(74,222,128,0.15)',
  warning: '#fb923c',          // Streaks, fire
  coin: '#fbbf24',             // Coin-related
  coinMuted: 'rgba(251,191,36,0.12)',
  danger: '#ef4444',           // Missed prayers, destructive
  dangerMuted: 'rgba(239,68,68,0.12)',
  purple: '#a78bfa',           // Generic purple accent
  purpleMuted: 'rgba(167,139,250,0.12)',
  // Rest period - moonlight blue. Deliberately the same hue as the Rest Period
  // row's icon in Settings, so starting a rest from there lands somewhere that
  // looks related. Cooler and quieter than the peach accent, which reads as
  // "act now" - the opposite of what a rest period is for.
  rest: '#93a5dc',
  restMuted: 'rgba(147,165,220,0.14)',
  divider: 'rgba(255,255,255,0.06)', // Barely visible separators
  tabInactive: 'rgba(156,163,175,0.5)',
};

const COMPLETED_PRAYERS_KEY = '@GrowPray:completedPrayers';
const STREAKS_KEY = '@GrowPray:streaks'; // Per-prayer streaks
const XP_KEY = '@GrowPray:xp';
const COINS_KEY = '@GrowPray:coins';

const REST_PERIOD_KEY = REST_PERIOD_STORAGE_KEY;
const REST_HISTORY_KEY = REST_HISTORY_STORAGE_KEY;
// 'YYYY-MM' of the last month Premium's free streak freezes were granted.
const PREMIUM_FREEZE_GRANT_KEY = '@GrowPray:premiumFreezeGrantMonth';
// 'female' | 'male'. Written by onboarding and by Settings.
const GENDER_KEY = '@GrowPray:gender';
const PRAYER_HISTORY_KEY = '@GrowPray:prayerHistory';
const PRAYER_TIMING_LOG_KEY = '@GrowPray:prayerTimingLog';
// Prayers a streak freeze covered, by day: shown as covered in the weekly recap.
const FREEZE_LOG_KEY = '@GrowPray:freezeLog';
// The last day logged before an absence that "welcome back" was shown for.
const WELCOMED_FOR_KEY = '@GrowPray:welcomedBackFor';
// The last day of the most recent week whose recap was shown.
const RECAP_SHOWN_KEY = '@GrowPray:recapShownFor';

// Per-prayer streak type
type PrayerStreaks = Record<string, number>;
const DEFAULT_STREAKS: PrayerStreaks = { Fajr: 0, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 0 };

// XP rewards
// Minutes left in a prayer's window before the bar switches to its urgent state.
// Matches DEADLINE_WARNING_MINUTES in hooks/useNotifications.ts, so the "10 min
// left" notification and the on-screen warning appear together rather than
// contradicting each other.
const URGENT_WINDOW_MINUTES = 10;

// Diameter of the dark pool behind the countdown ring. Comfortably wider than
// the 96pt ring so the gradient has room to fall off to nothing.
const CD_SCRIM = 190;

// ─── Dhikr nudge pacing ──────────────────────────────────────────────────────
// The nudge used to fire after every single prayer completion - five times a
// day, every day - which turns a gentle suggestion into nagging and trains
// people to dismiss it without reading. Three gates now apply: never if they
// have already done dhikr today, never within DHIKR_NUDGE_MIN_HOURS of the last
// one, and then only on a chance roll so it never becomes a predictable part of
// the routine. Works out to roughly twice a week.
// How long an onboarding "yes, I prayed it" answer is honoured without
// re-checking that the prayer's window is still open. See the hand-off effect.
const FIRST_PRAYER_TRUST_MS = 2 * 60 * 60 * 1000;

const DHIKR_NUDGE_KEY = '@GrowPray:dhikrNudgeLast';
const DHIKR_STREAK_KEY_READONLY = '@GrowPray:dhikrStreak'; // owned by useDhikr
const DHIKR_NUDGE_MIN_HOURS = 48;
const DHIKR_NUDGE_CHANCE = 0.4;

/** Same day format useDhikr writes into its streak record. */
function dhikrDayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const XP_ON_TIME = 5;      // XP for completing during active window
// XP for a prayer made up after its window closed. Flat: no Jumu'ah bonus, no
// consistency multiplier, no boost, no coins, no streak, no challenge progress.
//
// Why 2. It has to be worth recording, yet never a substitute for praying on
// time. Modelled against the real recovery schedule:
//   - all five on time:        25 XP/day, free garden full on day 5
//   - three on time, two left: 15 XP/day, day 7
//   - all five made up at 2:   10 XP/day, day 11  (at 3 it was day 7 - level
//     with someone who prayed three on time, which is too generous; at 1 it
//     was day 21, where making up five prayers is worth one prayed on time)
// So a made-up prayer is 40% of an on-time one before bonuses, and under 20%
// for someone on a long run, whose on-time prayers are multiplied up to 2x.
const XP_MADE_UP = 2;
const JUMMAH_XP_BONUS = 3; // Extra XP per prayer on Fridays (Jummah blessing)

// Coin rewards
const COINS_PER_PRAYER = 2;          // Base coins per prayer
const COINS_ALL_FIVE_BONUS = 10;     // Bonus for completing all 5 in a day
const COINS_7DAY_MILESTONE = 50;     // Bonus at 7-day streak
const COINS_30DAY_MILESTONE = 200;   // Bonus at 30-day streak
const COINS_100DAY_MILESTONE = 500;  // Bonus at 100-day streak

// Prayer icons - pixel art assets
const PRAYER_ICONS = {
  Fajr: require('./assets/Garden Assets/Icons/Fajr.png'),
  Dhuhr: require('./assets/Garden Assets/Icons/Dhuhr.png'),
  Asr: require('./assets/Garden Assets/Icons/Asr.png'),
  Maghrib: require('./assets/Garden Assets/Icons/Maghrib.png'),
  Isha: require('./assets/Garden Assets/Icons/Isha.png'),
};

// XP Badge pixel art
const XP_BADGE = require('./assets/Garden Assets/Effects/xp_badge.png');

// Axe icon
const AXE_ICON = require('./assets/Garden Assets/Icons/Axe.png');

// Prayer order for calculating windows
const PRAYER_ORDER = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;

// Rest Period types
type RestPeriodData = {
  startDate: string;  // ISO date string
  endDate: string;    // ISO date string
  frozenStreak: number;
} | null;

// Rest Period Hook
//
// A rest must keep its promise after it is over, too. The first launch after a
// rest ends sees a prayer record from before it began; without a record of the
// rest itself that looks like a week of missed prayers. So a finished rest is
// archived to REST_HISTORY_KEY rather than simply deleted, and everything that
// measures "how long since" (streaks, the consistency multiplier, garden decay)
// reads `restSpans` and leaves that time out.
function useRestPeriod() {
  const [restPeriod, setRestPeriod] = useState<RestPeriodData>(null);
  const [restHistory, setRestHistory] = useState<RestSpan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const restRef = useRef<RestPeriodData>(null);
  restRef.current = restPeriod;
  const historyRef = useRef<RestSpan[]>([]);
  historyRef.current = restHistory;

  // Load rest period on mount
  useEffect(() => {
    loadRestPeriod();
  }, []);

  // Move a rest into history. History is written BEFORE the active record is
  // removed: if the app dies in between, the rest is recorded twice (harmless)
  // rather than not at all (a week of streaks lost on the next launch).
  const archiveRest = async (data: NonNullable<RestPeriodData>, endedAt: number, history: RestSpan[]) => {
    const start = Date.parse(data.startDate);
    const plannedEnd = Date.parse(data.endDate);
    const end = Math.min(endedAt, plannedEnd);
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
      const next = appendRestToHistory(history, { start, end });
      historyRef.current = next;
      setRestHistory(next);
      await AsyncStorage.setItem(REST_HISTORY_KEY, JSON.stringify(next));
    }
    await AsyncStorage.removeItem(REST_PERIOD_KEY);
  };

  // End the rest the moment it expires - not only on the next cold start. The
  // app is usually suspended rather than killed, so without the foreground
  // check a rest that ran out overnight stayed on screen until a force-quit.
  useEffect(() => {
    if (!restPeriod) return;
    const check = () => {
      if (Date.now() >= Date.parse(restPeriod.endDate)) endRestPeriod();
    };
    check();
    const interval = setInterval(check, 30 * 1000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [restPeriod]);

  const loadRestPeriod = async () => {
    try {
      const [stored, storedHistory] = await Promise.all([
        AsyncStorage.getItem(REST_PERIOD_KEY),
        AsyncStorage.getItem(REST_HISTORY_KEY),
      ]);
      const history = restSpansFromStorage(null, storedHistory);
      historyRef.current = history;
      setRestHistory(history);
      if (stored) {
        const data = JSON.parse(stored);
        const endDate = new Date(data.endDate);
        const now = new Date();
        
        if (now < endDate) {
          // Rest period is still active
          setRestPeriod(data);
        } else {
          // Rest period expired while the app was closed - archive it
          await archiveRest(data, endDate.getTime(), history);
          setRestPeriod(null);
        }
      }
    } catch (error) {
      console.error('Error loading rest period:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const startRestPeriod = async (days: number, currentStreaks: PrayerStreaks) => {
    try {
      const startDate = new Date();
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + days);
      
      const data: RestPeriodData = {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        frozenStreak: Math.max(...Object.values(currentStreaks)),
      };
      
      await AsyncStorage.setItem(REST_PERIOD_KEY, JSON.stringify(data));
      setRestPeriod(data);
      
      // Trigger haptic feedback
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      console.error('Error starting rest period:', error);
    }
  };

  const endRestPeriod = async () => {
    const current = restRef.current;
    if (!current) return;
    restRef.current = null; // the expiry timer and "End Early" can both land here
    try {
      await archiveRest(current, Date.now(), historyRef.current);
      setRestPeriod(null);
    } catch (error) {
      console.error('Error ending rest period:', error);
    }
  };

  const getDaysRemaining = (): number => {
    if (!restPeriod) return 0;
    const endDate = new Date(restPeriod.endDate);
    const now = new Date();
    const diff = endDate.getTime() - now.getTime();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  };

  const isResting = restPeriod !== null;

  // Every rest, finished or running, as time spans.
  const restSpans = useMemo<RestSpan[]>(() => {
    if (!restPeriod) return restHistory;
    const start = Date.parse(restPeriod.startDate);
    const end = Date.parse(restPeriod.endDate);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return restHistory;
    return [...restHistory, { start, end }];
  }, [restPeriod, restHistory]);

  return {
    isResting,
    restPeriod,
    restSpans,
    isLoading,
    startRestPeriod,
    endRestPeriod,
    getDaysRemaining,
  };
}

// Top Info Bar - clean minimal: stats row + next prayer line
// SVG-based countdown ring - reliable strokeDashoffset approach
function PremiumCountdownRing({ progress, size, strokeWidth, isComplete }: {
  progress: number;
  size: number;
  strokeWidth: number;
  isComplete: boolean;
}) {
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;

  // Smoothly animate progress
  const animProgress = useRef(new Animated.Value(0)).current;
  const prevProgressRef = useRef(0);

  // Completion pulse
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const pulseOpacity = useRef(new Animated.Value(0)).current;
  const wasComplete = useRef(false);

  useEffect(() => {
    const prev = prevProgressRef.current;
    prevProgressRef.current = progress;

    if (prev > 0.9 && progress < 0.1) {
      Animated.parallel([
        Animated.timing(pulseAnim, { toValue: 1.15, duration: 300, useNativeDriver: true }),
        Animated.timing(pulseOpacity, { toValue: 0.6, duration: 300, useNativeDriver: true }),
      ]).start(() => {
        Animated.parallel([
          Animated.timing(pulseAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
          Animated.timing(pulseOpacity, { toValue: 0, duration: 400, useNativeDriver: true }),
        ]).start();
        animProgress.setValue(0);
        Animated.timing(animProgress, {
          toValue: progress,
          duration: 600,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }).start();
      });
    } else {
      Animated.timing(animProgress, {
        toValue: progress,
        duration: 800,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    }
  }, [progress]);

  useEffect(() => {
    if (isComplete && !wasComplete.current) {
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.12, duration: 350, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 400, useNativeDriver: true }),
      ]).start();
      Animated.sequence([
        Animated.timing(pulseOpacity, { toValue: 0.5, duration: 350, useNativeDriver: true }),
        Animated.timing(pulseOpacity, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]).start();
    }
    wasComplete.current = isComplete;
  }, [isComplete]);

  const [displayProgress, setDisplayProgress] = useState(progress);
  useEffect(() => {
    const id = animProgress.addListener(({ value }) => setDisplayProgress(value));
    return () => animProgress.removeListener(id);
  }, []);

  const p = Math.min(Math.max(displayProgress, 0), 1);
  const offset = circumference * (1 - p);

  // The ring counts down to the NEXT prayer, so it carries the same ivory as
  // that prayer's chip in the bar below - previously it was accent peach, the
  // colour of the prayer that is currently ACTIVE, so the strongest colour link
  // on screen pointed at the wrong prayer. Green still wins when the day is
  // complete, since that reads as a state rather than a target.
  // Same token as the upcoming prayer's chip below, so the countdown and the
  // prayer it is counting down to are visibly the same thing. Green still wins
  // when the day is complete - that reads as a state, not a target.
  const activeColor = isComplete ? '#4ade80' : THEME.upNext;
  const brightColor = isComplete ? '#86efac' : '#dbe2ff';

  return (
    <View style={{ width: size + 16, height: size + 16, alignItems: 'center', justifyContent: 'center' }}>
      {/* Outer glow layers */}
      <Animated.View style={{
        position: 'absolute',
        width: size + 12,
        height: size + 12,
        borderRadius: (size + 12) / 2,
        backgroundColor: activeColor,
        opacity: Animated.add(pulseOpacity, p > 0.01 ? 0.06 : 0),
        transform: [{ scale: pulseAnim }],
      }} />
      <Animated.View style={{
        position: 'absolute',
        width: size + 6,
        height: size + 6,
        borderRadius: (size + 6) / 2,
        backgroundColor: activeColor,
        opacity: p > 0.01 ? 0.08 : 0,
        transform: [{ scale: pulseAnim }],
      }} />

      {/* SVG ring */}
      <Svg width={size} height={size}>
        <Defs>
          <SvgGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={brightColor} />
            <Stop offset="1" stopColor={activeColor} />
          </SvgGradient>
        </Defs>
        {/* Track */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={strokeWidth}
          fill="none"
        />
        {/* Progress arc */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="url(#ringGrad)"
          strokeWidth={strokeWidth}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference}`}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
    </View>
  );
}


// Subtle ambient floating particles for the sky area
const PARTICLE_COUNT = 14;
const PARTICLE_SEED = Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
  x: ((i * 47 + 13) % 97) / 100,
  y: ((i * 31 + 7) % 85) / 100,
  size: 1.2 + (i % 4) * 0.4,
  dur: 8000 + (i * 1337) % 6000,
  delay: (i * 571) % 3000,
  drift: 10 + (i % 3) * 8,
  opacity: 0.06 + (i % 5) * 0.025,
}));

const AmbientParticle = React.memo(function AmbientParticle({ p, screenW, screenH }: {
  p: typeof PARTICLE_SEED[0]; screenW: number; screenH: number;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: p.dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true, delay: p.delay }),
      Animated.timing(anim, { toValue: 0, duration: p.dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <Animated.View pointerEvents="none" style={{
      position: 'absolute',
      left: p.x * screenW,
      top: p.y * screenH * 0.5,
      width: p.size,
      height: p.size,
      borderRadius: p.size / 2,
      backgroundColor: '#c4d4f0',
      opacity: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [p.opacity * 0.3, p.opacity, p.opacity * 0.3] }),
      transform: [
        { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, -p.drift] }) },
        { translateX: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, p.drift * 0.3, 0] }) },
      ],
    }} />
  );
});

const AmbientParticles = React.memo(function AmbientParticles() {
  const { width: sw, height: sh } = Dimensions.get('window');
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {PARTICLE_SEED.map((p, i) => (
        <AmbientParticle key={i} p={p} screenW={sw} screenH={sh} />
      ))}
    </View>
  );
});

function TopInfoBar({ 
  streaks, 
  coins,
  xp, 
  nextPrayer, 
  nextPrayerTime,
  timeUntilNext,
  ringProgress,
  freezeCount,
  consistencyMultiplier,
  onMultiplierPress,
  activeBoostIcon,
  activeBoostName,
  activeBoostColor,
  boostTimeRemaining,
  onOpenSettings,
  onOpenQibla,
  userName,
  niyyahLine,
}: {
  streaks: PrayerStreaks;
  coins: number;
  xp: number;
  nextPrayer: string | null;
  nextPrayerTime: string | null;
  timeUntilNext: string;
  ringProgress: number;
  freezeCount: number;
  consistencyMultiplier: number;
  onMultiplierPress: () => void;
  activeBoostIcon?: string;
  activeBoostName?: string;
  activeBoostColor?: string;
  boostTimeRemaining?: string;
  onOpenSettings: () => void;
  onOpenQibla: () => void;
  userName?: string | null;
  niyyahLine?: string | null;
}) {
  const bestStreak = Math.max(...Object.values(streaks));
  const combinedMultiplier = consistencyMultiplier;

  return (
    <View style={{ paddingTop: 6 }}>

      {/* Settings gear - top-right corner overlay */}
      <TouchableOpacity
        onPress={onOpenSettings}
        activeOpacity={0.7}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        style={{
          position: 'absolute',
          top: 6,
          right: 16,
          zIndex: 10,
          alignItems: 'center',
        }}
      >
        <View style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(255,255,255,0.06)',
        }}>
          <MaterialCommunityIcons name="cog" size={18} color="rgba(232,224,214,0.55)" />
        </View>
        <Text style={{ fontSize: 8, fontWeight: '500', color: 'rgba(232,224,214,0.35)', letterSpacing: 0.5, marginTop: 2 }}>SETTINGS</Text>
      </TouchableOpacity>

      {/* Qibla compass - top-left corner overlay */}
      <TouchableOpacity
        onPress={onOpenQibla}
        activeOpacity={0.7}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        style={{
          position: 'absolute',
          top: 6,
          left: 16,
          zIndex: 10,
          alignItems: 'center',
        }}
      >
        <View style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'rgba(255,255,255,0.06)',
        }}>
          <MaterialCommunityIcons name="compass-outline" size={18} color="rgba(232,224,214,0.55)" />
        </View>
        <Text style={{ fontSize: 8, fontWeight: '500', color: 'rgba(232,224,214,0.35)', letterSpacing: 0.5, marginTop: 2 }}>QIBLA</Text>
      </TouchableOpacity>

      {/* ── Top-edge stats row ── */}
      <View style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        paddingHorizontal: 20,
        paddingVertical: 6,
      }}>
        {/* Streak */}
        <View style={{ alignItems: 'center', gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Image source={ICON_FIRE} style={{ width: 13, height: 13 }} resizeMode="contain" />
            <Text style={{ fontSize: 13, fontWeight: '800', color: bestStreak > 0 ? THEME.warning : THEME.textSecondary }}>
              {bestStreak}
            </Text>
          </View>
          <Text style={{ fontSize: 8, fontWeight: '500', color: 'rgba(232,224,214,0.35)', letterSpacing: 0.5, textAlign: 'center', width: '100%' }}>STREAK</Text>
        </View>

        {/* Coins */}
        <View style={{ alignItems: 'center', gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Image source={ICON_COIN} style={{ width: 13, height: 13 }} resizeMode="contain" />
            <Text style={{ fontSize: 13, fontWeight: '800', color: THEME.coin }}>
              {coins}
            </Text>
          </View>
          <Text style={{ fontSize: 8, fontWeight: '500', color: 'rgba(232,224,214,0.35)', letterSpacing: 0.5, textAlign: 'center', width: '100%' }}>COINS</Text>
        </View>

        {/* XP */}
        <View style={{ alignItems: 'center', gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Image source={ICON_XP} style={{ width: 13, height: 13 }} resizeMode="contain" />
            <Text style={{ fontSize: 13, fontWeight: '800', color: THEME.success }}>
              {xp}
            </Text>
          </View>
          <Text style={{ fontSize: 8, fontWeight: '500', color: 'rgba(232,224,214,0.35)', letterSpacing: 0.5, textAlign: 'center', width: '100%' }}>XP</Text>
        </View>

        {/* Multiplier */}
        <TouchableOpacity onPress={onMultiplierPress} activeOpacity={0.7} style={{ alignItems: 'center', gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Image source={ICON_LIGHTNING} style={{ width: 13, height: 13 }} resizeMode="contain" />
            <Text style={{ fontSize: 13, fontWeight: '800', color: combinedMultiplier > 1 ? THEME.coin : THEME.textSecondary }}>
              {combinedMultiplier}×
            </Text>
          </View>
          <Text style={{ fontSize: 8, fontWeight: '500', color: 'rgba(232,224,214,0.35)', letterSpacing: 0.5, textAlign: 'center', width: '100%' }}>BONUS</Text>
        </TouchableOpacity>

        {/* Freeze (only if > 0) */}
        {freezeCount > 0 && (
          <View style={{ alignItems: 'center', gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Image source={SINGLE_FREEZE_ICON} style={{ width: 13, height: 13 }} resizeMode="contain" />
              <Text style={{ fontSize: 13, fontWeight: '800', color: THEME.purple }}>
                {freezeCount}
              </Text>
            </View>
            <Text style={{ fontSize: 8, fontWeight: '500', color: 'rgba(232,224,214,0.35)', letterSpacing: 0.5, textAlign: 'center', width: '100%' }}>FREEZE</Text>
          </View>
        )}
      </View>

      {/* Banners */}
      <View style={{ alignItems: 'center' }}>
        {/* Active Boost banner - tinted/bordered/glowing in the boost's rarity colour */}
        {activeBoostName && boostTimeRemaining && (() => {
          const bc = activeBoostColor || '#a855f7';
          return (
          <View style={{
            backgroundColor: bc + '26',
            borderColor: bc + '66',
            borderWidth: 1,
            borderRadius: 10,
            paddingVertical: 5,
            paddingHorizontal: 11,
            marginBottom: 6,
            marginTop: 4,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            shadowColor: bc,
            shadowOpacity: 0.35,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 1 },
            elevation: 3,
          }}>
            <Text style={{ fontSize: 11 }}>{activeBoostIcon}</Text>
            <Text style={{ fontSize: 11, fontWeight: '700', color: bc }}>
              {activeBoostName}
            </Text>
            <Text style={{ fontSize: 10, fontWeight: '600', color: 'rgba(232,224,214,0.7)' }}>
              · {boostTimeRemaining}
            </Text>
          </View>
          );
        })()}
      </View>

      {/* ── Greeting ──
          Onboarding asks for a name; before this it was stored and never shown
          again, which reads as collecting it for its own sake. Kept deliberately
          quiet (low opacity, small) so the countdown below stays the focal
          element, and omitted entirely when no name was given. */}
      {userName ? (
        <View style={{ alignItems: 'center', marginTop: 2 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 13,
              fontWeight: '500',
              color: 'rgba(232,224,214,0.62)',
              fontFamily: FONTS.display,
              maxWidth: '80%',
            }}
          >
            Assalamu alaikum, {userName}
          </Text>
        </View>
      ) : null}
      {/* Their niyyah, kept in sight for its thirty days. */}
      {niyyahLine ? (
        <View style={{ alignItems: 'center', marginTop: 3 }}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: 13, fontWeight: '600', color: '#f3d9a4', maxWidth: '88%' }}>
            {niyyahLine}
          </Text>
        </View>
      ) : null}

      {/* ── Context label - subtle next prayer indicator with time ── */}
      <View style={{ alignItems: 'center' }}>
        {/* Spacing note: the ring's outer glow is `size + 12` and pulses with a
            scale transform, so it breathes past its own container. The gap
            below has to clear that pulse, not just the stroke, or the glow
            grazes this label at the top of each cycle. */}
        {nextPrayer ? (
          <View style={{ alignItems: 'center', marginBottom: 18, marginTop: 10 }}>
            <Text style={{
              fontSize: 11,
              fontWeight: '500',
              color: 'rgba(232,224,214,0.5)',
              letterSpacing: 1,
              textTransform: 'uppercase',
            }}>
              {/* The prayer name carries the same colour as its chip in the bar
                  below, so it's obvious which one the countdown belongs to. */}
              Next: <Text style={{ color: THEME.upNext, fontWeight: '700' }}>{nextPrayer}</Text>
              {nextPrayerTime ? ` · ${formatTime12h(nextPrayerTime)}` : ''}
            </Text>
          </View>
        ) : (
          // Mirrors the label's margins so the ring doesn't jump when the
          // countdown has no target (rest mode).
          <View style={{ height: 10, marginBottom: 18, marginTop: 10 }} />
        )}

        {/* ── Backdrop behind timer ── */}
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          {/* Soft dark pool. The sky behind this crossfades to a bright blue
              daytime image, which left the ring at ~1.9:1 and forced it to a
              near-white that could not also work as the upcoming-prayer colour
              down in the bar. Giving the ring its own dark backdrop - the same
              trick the prayer bar's glass already uses - fixes legibility at
              the source and lets one saturated colour serve both. Radial so it
              falls off to nothing; a flat disc would show a hard edge. */}
          <Svg width={CD_SCRIM} height={CD_SCRIM} pointerEvents="none" style={{ position: 'absolute' }}>
            <Defs>
              <RadialGradient id="cdScrim" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor="#0a0e1c" stopOpacity={0.62} />
                <Stop offset="55%" stopColor="#0a0e1c" stopOpacity={0.42} />
                <Stop offset="100%" stopColor="#0a0e1c" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={CD_SCRIM / 2} cy={CD_SCRIM / 2} r={CD_SCRIM / 2} fill="url(#cdScrim)" />
          </Svg>
          {/* Faint moonlight lift, kept so the ring still reads as lit rather
              than sitting in a hole. */}
          <View pointerEvents="none" style={{
            position: 'absolute',
            width: 120,
            height: 120,
            borderRadius: 60,
            backgroundColor: 'rgba(255,255,255,0.05)',
          }} />

          {/* ── Countdown Circle - sole focal element ── */}
          <View style={{ width: 96, height: 96, alignItems: 'center', justifyContent: 'center' }}>
            <PremiumCountdownRing
              progress={ringProgress}
              size={80}
              strokeWidth={3.5}
              isComplete={!nextPrayer}
            />
            {/* Center text */}
            <View style={{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{
                fontSize: 18,
                fontWeight: '800',
                color: THEME.text,
                letterSpacing: -0.5,
                fontFamily: FONTS.display,
              }}>
                {nextPrayer ? timeUntilNext : ''}
              </Text>
              {!nextPrayer ? (
                <View style={{ alignItems: 'center', justifyContent: 'center', marginBottom: 28 }}>
                  <Image source={ICON_MOON} style={{ width: 22, height: 22 }} resizeMode="contain" />
                  <Text style={{ fontSize: 8, fontWeight: '600', color: THEME.countdownNote, marginTop: 2, letterSpacing: 0.5 }}>Resting</Text>
                </View>
              ) : (
                <Text style={{
                  fontSize: 9,
                  fontWeight: '600',
                  color: THEME.countdownNote,
                  marginTop: 1,
                }}>
                  {`until ${nextPrayer}`}
                </Text>
              )}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

// Gentle breathing glow for the active (next) prayer button
const BreathingGlow = React.memo(function BreathingGlow({ color, size, periodMs = 2000 }: {
  color: string;
  size: number;
  /** Half-cycle duration. Shorter reads as more urgent. */
  periodMs?: number;
}) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: periodMs, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: periodMs, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [periodMs]);
  return (
    <Animated.View pointerEvents="none" style={{
      position: 'absolute',
      width: size,
      height: size,
      borderRadius: size / 2,
      borderWidth: 2,
      borderColor: color,
      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.55] }),
      transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) }],
    }} />
  );
});

// Floating Prayer Bar - Bottom overlay with prayer icons
// Format 24h "HH:MM" to compact 12h string like "5:30am"
function formatTime12h(time24: string): string {
  if (!time24) return '';
  const [h, m] = time24.split(':').map(Number);
  const period = h >= 12 ? 'pm' : 'am';
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${String(m).padStart(2, '0')}${period}`;
}

function FloatingPrayerBar({
  timings,
  nextPrayer,
  completedPrayers,
  madeUpPrayers,
  onTogglePrayer,
  getPrayerWindowStatus,
  getMinutesLeftInWindow,
  debugPrayersUnlocked = false,
}: {
  timings: Record<string, string> | null;
  nextPrayer: string | null;
  completedPrayers: Set<string>;
  /** Logged after the window closed. Shown in amber, apart from on-time green. */
  madeUpPrayers: Set<string>;
  onTogglePrayer: (prayer: string) => void;
  getPrayerWindowStatus: (prayer: string) => 'active' | 'missed' | 'upcoming';
  getMinutesLeftInWindow?: (prayer: string) => number | null;
  debugPrayersUnlocked?: boolean;
}) {
  const prayers = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

  const getPrayerStatus = (prayer: string): 'completed' | 'active' | 'missed' | 'upcoming' => {
    if (completedPrayers.has(prayer)) return 'completed';
    return getPrayerWindowStatus(prayer);
  };

  return (
    <View style={{ paddingHorizontal: 12, paddingBottom: 4, paddingTop: 6 }}>
      {/* Liquid glass container */}
      <BlurView intensity={40} tint="dark" style={{
        borderRadius: 22,
        overflow: 'hidden',
      }}>
        <LinearGradient
          colors={['rgba(255,255,255,0.08)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0.06)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 22,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.10)',
          }}
        >
          <View style={{
            paddingTop: 12,
            paddingBottom: 10,
            paddingHorizontal: 8,
            flexDirection: 'row',
            justifyContent: 'space-around',
            alignItems: 'flex-start',
          }}>
            {prayers.map((prayer) => {
              const status = getPrayerStatus(prayer);
              const isCompleted = status === 'completed';
              const isActive = status === 'active';
              const isMadeUp = !isCompleted && madeUpPrayers.has(prayer);
              // Missed and not yet made up. Still tappable: that is how a
              // prayer is logged as made up.
              const isMissed = status === 'missed' && !isMadeUp;
              const canTap = debugPrayersUnlocked || isActive || isCompleted || isMissed;

              // The prayer the countdown above is actually counting down to.
              // Without this it looked identical to every other future prayer,
              // so the countdown had nothing on screen to point at while the
              // *previous* prayer sat glowing in accent.
              const isNext = !isCompleted && !isActive && prayer === nextPrayer;

              // Active, unlogged, and the window is about to shut. Escalates the
              // existing active state rather than introducing a separate one.
              const minutesLeft = isActive && !isCompleted && getMinutesLeftInWindow
                ? getMinutesLeftInWindow(prayer)
                : null;
              const isUrgent = minutesLeft !== null && minutesLeft <= URGENT_WINDOW_MINUTES;

              const activeColor = isUrgent ? THEME.urgent : THEME.accent;

              let ringColor = 'rgba(255,255,255,0.08)';
              if (isCompleted) ringColor = THEME.success;
              else if (isMadeUp) ringColor = 'rgba(251,191,36,0.60)';
              else if (isActive) ringColor = activeColor;
              else if (isMissed) ringColor = 'rgba(239, 68, 68, 0.5)';
              else if (isNext) ringColor = 'rgba(165,180,252,0.60)';

              let textColor = 'rgba(255,255,255,0.72)';
              if (isCompleted) textColor = THEME.successText;
              else if (isMadeUp) textColor = THEME.coin;
              else if (isActive) textColor = '#fff';
              else if (isMissed) textColor = THEME.danger;
              else if (isNext) textColor = THEME.upNextText;

              return (
                <View key={prayer} style={{ alignItems: 'center', flex: 1 }}>
                  <TouchableOpacity
                    onPress={() => onTogglePrayer(prayer)}
                    disabled={!canTap}
                    activeOpacity={canTap ? 0.7 : 1}
                    style={{
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 50,
                      height: 50,
                      borderRadius: 25,
                      borderWidth: 2,
                      borderColor: ringColor,
                      backgroundColor: isActive
                        ? (isUrgent ? THEME.urgentMuted : 'rgba(232,168,124,0.08)')
                        : isNext ? THEME.upNextMuted : 'transparent',
                    }}
                  >
                    {/* Urgency reads through a faster pulse as well as colour,
                        so it still lands for colour-blind users. */}
                    {isActive && (
                      <BreathingGlow
                        color={activeColor}
                        size={50}
                        periodMs={isUrgent ? 900 : 2000}
                      />
                    )}
                    <Image
                      source={PRAYER_ICONS[prayer as keyof typeof PRAYER_ICONS]}
                      style={{ width: 46, height: 46, borderRadius: 23 }}
                      resizeMode="cover"
                    />
                    {isCompleted && (
                      <View style={{
                        position: 'absolute',
                        bottom: -2,
                        right: -2,
                        backgroundColor: THEME.success,
                        borderRadius: 8,
                        width: 16,
                        height: 16,
                        justifyContent: 'center',
                        alignItems: 'center',
                        borderWidth: 1.5,
                        borderColor: 'rgba(15,21,38,0.8)',
                      }}>
                        <MaterialCommunityIcons name="check" size={10} color="#fff" />
                      </View>
                    )}
                    {/* Made up after its time: amber, with a "caught up" mark
                        rather than the on-time tick. */}
                    {isMadeUp && (
                      <View style={{
                        position: 'absolute',
                        bottom: -2,
                        right: -2,
                        backgroundColor: THEME.coin,
                        borderRadius: 8,
                        width: 16,
                        height: 16,
                        justifyContent: 'center',
                        alignItems: 'center',
                        borderWidth: 1.5,
                        borderColor: 'rgba(15,21,38,0.8)',
                      }}>
                        <MaterialCommunityIcons name="restore" size={11} color="#0f1526" />
                      </View>
                    )}
                  </TouchableOpacity>

                  <Text style={{
                    marginTop: 5,
                    fontSize: 9,
                    fontWeight: isActive || isNext ? '800' : '600',
                    color: textColor,
                    textTransform: 'uppercase',
                    letterSpacing: 0.5,
                  }}>
                    {prayer}
                  </Text>

                  {timings && timings[prayer] && (
                    <Text style={{
                      fontSize: 10,
                      fontWeight: '700',
                      color: isCompleted ? THEME.successText
                        : isMadeUp ? 'rgba(251,191,36,0.75)'
                        : isUrgent ? THEME.urgent
                        : isActive ? 'rgba(232,168,124,0.9)'
                        : isNext ? THEME.upNextText
                        : 'rgba(255,255,255,0.72)',
                      marginTop: 2,
                    }}>
                      {/* In the closing minutes the start time is the least
                          useful thing on screen - how long is left is what the
                          user actually needs. */}
                      {isMadeUp ? 'made up' : isUrgent ? `${Math.max(1, minutesLeft as number)}m left` : formatTime12h(timings[prayer])}
                    </Text>
                  )}

                </View>
              );
            })}
          </View>
        </LinearGradient>
      </BlurView>
    </View>
  );
}

// Bottom Tab Bar - Liquid glass navigation
function BottomTabBar({
  activeTab,
  onTabChange,
  challengeClaimable,
}: {
  activeTab: string;
  onTabChange: (tab: string) => void;
  challengeClaimable: number;
}) {
  const tabs = [
    { key: 'garden', icon: require('./assets/Garden Assets/Icons/Tab_Garden.png'), label: 'Garden', badge: 0 },
    { key: 'challenges', icon: require('./assets/Garden Assets/Icons/Tab_Challenges.png'), label: 'Challenges', badge: challengeClaimable },
    { key: 'shop', icon: require('./assets/Garden Assets/Icons/Tab_Shop.png'), label: 'Shop', badge: 0 },
    { key: 'history', icon: require('./assets/Garden Assets/Icons/Tab_History.png'), label: 'History', badge: 0 },
    { key: 'dhikr', icon: require('./assets/Garden Assets/Icons/Tab_Read.png'), label: 'Read', badge: 0 },
  ];

  // Glass over the garden and Settings; the same card as the page everywhere else.
  const p = usePalette();
  const onPage = activeTab !== 'garden' && activeTab !== 'settings';
  const active = onPage ? p.accent : THEME.accent;

  return (
    <View style={{ paddingHorizontal: 12, paddingBottom: 4, paddingTop: 2, height: TAB_BAR_HEIGHT }}>
      {/* A shadow over the page, so the bar stands apart from the cards sliding under it. */}
      <View style={[{ flex: 1, borderRadius: 20 }, onPage && {
        backgroundColor: p.card,
        shadowColor: '#0b1230', shadowOpacity: p.isDay ? 0.34 : 0.75, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, elevation: 12,
      }]}>
      <BlurView intensity={35} tint="dark" style={{
        flex: 1,
        borderRadius: 20,
        overflow: 'hidden',
      }}>
        {/* Always there and only shown or hidden, so the glass is not redrawn. */}
        <View
          collapsable={false}
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: p.card, opacity: onPage ? 1 : 0 }]}
        />
        <LinearGradient
          colors={onPage ? ['transparent', 'transparent'] : ['rgba(255,255,255,0.07)', 'rgba(255,255,255,0.02)', 'rgba(255,255,255,0.05)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 4,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: onPage ? p.edge : 'rgba(255,255,255,0.08)',
          }}
        >
          {tabs.map((tab) => {
            const isActive = tab.key === activeTab;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => onTabChange(tab.key)}
                activeOpacity={isActive ? 1 : 0.7}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={tab.badge > 0 ? `${tab.label}, ${tab.badge} to collect` : tab.label}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  
                }}
              >
                <View style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  justifyContent: 'center',
                  alignItems: 'center',
                  backgroundColor: isActive && !onPage ? 'rgba(232,168,124,0.15)' : 'transparent',
                }}>
                  {/* 26 blocks drawn 26 points wide, so every block stays square and sharp. */}
                  <Image source={tab.icon} style={{ width: 26, height: 26 }} accessible={false} />
                  {!!(tab.badge > 0) && (
                    <View style={{
                      position: 'absolute',
                      top: 2,
                      right: 0,
                      backgroundColor: THEME.danger,
                      borderRadius: 6,
                      minWidth: 12,
                      height: 12,
                      justifyContent: 'center',
                      alignItems: 'center',
                      paddingHorizontal: 2,
                    }}>
                      <Text style={{ color: '#fff', fontSize: 8, fontWeight: '700' }}>
                        {tab.badge}
                      </Text>
                    </View>
                  )}
                </View>
                <Text maxFontSizeMultiplier={1.15} style={{
                  fontSize: 11,
                  fontWeight: '600',
                  color: isActive ? active : onPage ? p.quiet : 'rgba(255,255,255,0.35)',
                  marginTop: 1,
                }}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </LinearGradient>
      </BlurView>
      </View>
    </View>
  );
}

// ─── Unified Reward Toast ──────────────────────────────────────────────────────
// Single notification combining XP + coins with clear visual hierarchy.
// One sound, one haptic, one animation - no sensory overload.
function RewardToast({ xp, baseXp, multiplier, coins, visible, onComplete }: {
  xp: number;
  baseXp: number;
  multiplier: number;
  coins: number;
  visible: boolean;
  onComplete: () => void;
}) {
  const fadeAnim = useState(new Animated.Value(0))[0];
  const translateY = useState(new Animated.Value(20))[0];
  const scaleAnim = useState(new Animated.Value(0.8))[0];

  useEffect(() => {
    if (visible) {
      // Single haptic + sound for the whole reward
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      playSound('prayer');

      fadeAnim.setValue(0);
      translateY.setValue(20);
      scaleAnim.setValue(0.8);

      Animated.parallel([
        // Fade in
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        // Slide up into place
        Animated.spring(translateY, {
          toValue: 0,
          tension: 200,
          friction: 18,
          useNativeDriver: true,
        }),
        // Gentle scale
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 200,
          friction: 18,
          useNativeDriver: true,
        }),
      ]).start(() => {
        // Hold, then fade out
        setTimeout(() => {
          Animated.parallel([
            Animated.timing(fadeAnim, {
              toValue: 0,
              duration: 400,
              easing: Easing.out(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(translateY, {
              toValue: -12,
              duration: 400,
              useNativeDriver: true,
            }),
          ]).start(onComplete);
        }, 1200);
      });
    }
  }, [visible]);

  if (!visible) return null;

  const hasMultiplier = multiplier > 1;

  return (
    <View style={{
      position: 'absolute',
      top: '36%',
      left: 0,
      right: 0,
      alignItems: 'center',
      zIndex: 1000,
      pointerEvents: 'none',
    }}>
      <Animated.View style={{
        opacity: fadeAnim,
        transform: [{ translateY }, { scale: scaleAnim }],
        backgroundColor: 'rgba(15, 20, 35, 0.85)',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.25)',
        paddingVertical: 12,
        paddingHorizontal: 20,
        alignItems: 'center',
        minWidth: 120,
      }}>
        {/* XP - hero element */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Image
            source={XP_BADGE}
            style={{ width: 20, height: 20 }}
            resizeMode="contain"
          />
          <Text style={{
            fontSize: 20,
            fontWeight: '800',
            color: '#10b981',
            letterSpacing: 0.3,
          }}>
            +{xp} XP
          </Text>
        </View>

        {/* Multiplier breakdown - secondary, only if active */}
        {hasMultiplier && (
          <Text style={{
            fontSize: 10,
            fontWeight: '600',
            color: '#fbbf24',
            marginTop: 2,
            opacity: 0.9,
          }}>
            {baseXp} × {Number(multiplier.toFixed(2))}
          </Text>
        )}

        {coins > 0 && (
          <>
          {/* Thin divider */}
          <View style={{
            width: 40,
            height: 1,
            backgroundColor: 'rgba(232, 224, 214, 0.1)',
            marginVertical: 6,
          }} />

          {/* Coins - compact secondary line */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text style={{
              fontSize: 13,
              fontWeight: '700',
              color: '#fbbf24',
            }}>
              +{coins}
            </Text>
            <Image source={ICON_COIN} style={{ width: 13, height: 13 }} resizeMode="contain" />
          </View>
          </>
        )}
      </Animated.View>
    </View>
  );
}

// Main Prayer State Management Hook
function usePrayerState(coinMultiplier: number = 1, xpMultiplier: number = 1, boostXpMultiplier: number = 1, boostCoinBonus: number = 0, prayerConfig?: PrayerTimesConfig) {
  const { timings, deadlines, nextPrayer, loading, detectedMethodKey, upcoming, locationError } = usePrayerTimes(prayerConfig);
  const [completedPrayers, setCompletedPrayers] = useState<Set<string>>(new Set());
  // Prayers logged today AFTER their window closed. Kept apart from
  // completedPrayers on purpose: everything that rewards praying on time
  // (streaks, the perfect-day multiplier, challenges, the all-five bonus) reads
  // completedPrayers, so a made-up prayer can never count towards any of them.
  const [madeUpPrayers, setMadeUpPrayers] = useState<Set<string>>(new Set());
  const [streaks, setStreaks] = useState<PrayerStreaks>({ ...DEFAULT_STREAKS });
  const [xp, setXp] = useState(0);
  const [coins, setCoins] = useState(0);
  // Prayer history log: { "2026-02-17": ["Fajr", "Dhuhr", ...], ... }
  const [prayerHistory, setPrayerHistory] = useState<Record<string, string[]>>({});

  const [timeUntilNext, setTimeUntilNext] = useState('--:--');
  const [ringProgress, setRingProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [rewardPopup, setRewardPopup] = useState<{ visible: boolean; xp: number; baseXp: number; multiplier: number; coins: number }>({ visible: false, xp: 0, baseXp: 0, multiplier: 1, coins: 0 });
  const [milestonePopup, setMilestonePopup] = useState<{ visible: boolean; prayer: string; streak: number; bonus: number }>({ visible: false, prayer: '', streak: 0, bonus: 0 });
  // Missed prayers pending freeze resolution (deferred streak reset)
  const [missedPrayers, setMissedPrayers] = useState<string[]>([]);
  // The day those prayers belong to and today, as day numbers: tells the
  // streak-saved screen whether whole days went by, and the recap which days
  // a freeze covered.
  const [missedSpan, setMissedSpan] = useState<{ from: number; to: number } | null>(null);
  const [stateLoaded, setStateLoaded] = useState(false);

  // The prayer day (Fajr to Fajr) that completedPrayers describes. Null until
  // the first prayer times arrive, because Fajr is needed to know which day it is.
  const [recordDay, setRecordDay] = useState<string | null>(null);
  // The same record, readable straight away by anything that writes to it.
  const recordRef = useRef<DayRecord | null>(null);
  // True when the stored record had to be re-dated (see readRecord).
  const recordShiftedRef = useRef(false);
  // Which place the prayer times are for, and whether it has just changed.
  const placeKeyRef = useRef<string | null>(null);
  const placeChangedRef = useRef(false);

  // Update current time every minute for prayer window calculations
  useEffect(() => {
    loadState(); // Load saved state on mount
    const interval = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000); // Update every minute
    // Coming back after a night in the background must turn the day over now,
    // not up to a minute later with yesterday's prayers still showing.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setCurrentTime(new Date());
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, []);

  // Calculate time until next prayer + ring progress (updates every second)
  useEffect(() => {
    if (!timings || !nextPrayer) {
      setTimeUntilNext('--:--');
      setRingProgress(0);
      return;
    }

    const PRAYER_ORDER = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
    const prayerTimezone = prayerConfig?.manualCoords?.timezone;

    // Parse "HH:MM" → Date object for today (or adjusted day)
    const parseTime = (timeStr: string, refDate: Date): Date => {
      const [h, m] = timeStr.split(':').map(Number);
      const d = new Date(refDate);
      d.setHours(h, m, 0, 0);
      return d;
    };

    const updateCountdown = () => {
      const now = new Date();

      // Re-derive which prayer is next on every tick rather than trusting the
      // `nextPrayer` state, which only refreshes on the hook's 30s watcher.
      // Using the state meant that the instant a prayer's time arrived the
      // countdown was still targeting the prayer that had just started: it had
      // already passed, so the branch below pushed it to tomorrow and the display
      // flashed "23h 59m" until the state caught up seconds later.
      const activeNext = nextPrayerFrom(timings, now, prayerTimezone) || nextPrayer;

      // ── Next prayer time ──
      const nextTimeStr = timings[activeNext];
      if (!nextTimeStr) return;
      let nextTime = parseTime(nextTimeStr, now);
      // If the next prayer's time reads earlier than now it belongs to tomorrow
      // (Fajr after Isha). With activeNext derived above this is now only ever
      // true for a genuine wrap past midnight, not for a stale target.
      if (nextTime <= now) {
        nextTime.setDate(nextTime.getDate() + 1);
      }

      // ── Previous prayer time ──
      const nextIdx = PRAYER_ORDER.indexOf(activeNext);
      const prevIdx = nextIdx > 0 ? nextIdx - 1 : PRAYER_ORDER.length - 1;
      const prevPrayer = PRAYER_ORDER[prevIdx];
      const prevTimeStr = timings[prevPrayer];
      let prevTime = prevTimeStr ? parseTime(prevTimeStr, now) : new Date(now);
      // Previous prayer should be before now
      if (prevTime > now) {
        prevTime.setDate(prevTime.getDate() - 1);
      }

      // The strings above are wall-clock at the PRAYER LOCATION, but parseTime
      // reads them on the DEVICE's clock. With a manually chosen city in another
      // timezone that put the countdown out by the whole offset between the two
      // (20h 54m shown for a prayer 1h 54m away). The absolute instants have no
      // such ambiguity, so they win whenever the rolling window is available;
      // the string maths above remains only as the fallback.
      const exact = nextPrayerInstant(upcoming, now);
      if (exact) {
        nextTime = exact.at;
        if (exact.previousAt) prevTime = exact.previousAt;
      }

      // ── Ring progress: (now - prev) / (next - prev) ──
      const totalSpan = nextTime.getTime() - prevTime.getTime();
      const elapsed = now.getTime() - prevTime.getTime();
      const progress = totalSpan > 0 ? Math.min(Math.max(elapsed / totalSpan, 0), 1) : 0;
      setRingProgress(progress);

      // ── Countdown text ──
      const diff = nextTime.getTime() - now.getTime();
      const diffHours = Math.floor(diff / (1000 * 60 * 60));
      const diffMinutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const diffSeconds = Math.floor((diff % (1000 * 60)) / 1000);

      if (diffHours > 0) {
        setTimeUntilNext(`${diffHours}h ${diffMinutes}m`);
      } else if (diffMinutes > 0) {
        setTimeUntilNext(`${diffMinutes}m ${diffSeconds}s`);
      } else {
        setTimeUntilNext(`${diffSeconds}s`);
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000); // Update every second
    return () => clearInterval(interval);
  }, [timings, nextPrayer, upcoming, prayerConfig?.manualCoords?.timezone]);

  // ── Turning the day over ──────────────────────────────────────────────────────
  //
  // The one place a day's prayers are cleared and the day that ended is judged.
  // It happens at Fajr, whether the app is opened after it or is already running.
  // Opening between midnight and Fajr changes nothing: last night's Isha is still
  // open, so yesterday is not over and cannot have been missed yet.
  //
  // Choosing another city never clears what was logged. If that city's clock is
  // on a later day, today's record is put aside and comes back if the user does;
  // and a day that only ended because of the move is not held against anyone.
  useEffect(() => {
    if (!stateLoaded || !prayerConfig?.locationReady) return;
    const key = prayerConfig.manualCoords
      ? `${prayerConfig.manualCoords.lat.toFixed(3)},${prayerConfig.manualCoords.lng.toFixed(3)}`
      : 'gps';
    if (placeKeyRef.current !== key) {
      placeChangedRef.current = placeKeyRef.current !== null;
      placeKeyRef.current = key;
      // The times still on hand are the old place's. New ones are on their way
      // and run this effect again.
      if (placeChangedRef.current) return;
    }
    if (loading || !timings?.Fajr) return;

    const today = prayerDayAt(new Date(), timings.Fajr, prayerConfig.manualCoords?.timezone);
    const { record, closed } = rollRecord(recordRef.current, today);
    const forgiven = placeChangedRef.current || recordShiftedRef.current;
    placeChangedRef.current = false;
    recordShiftedRef.current = false;

    if (record !== recordRef.current) {
      saveRecord(record);
      setCompletedPrayers(new Set(record.prayers));
      setMadeUpPrayers(new Set(record.madeUp));
    }
    setRecordDay(record.date);
    if (closed && !forgiven) checkForMissed(closed, today);
  }, [timings, loading, currentTime, stateLoaded, prayerConfig?.manualCoords, prayerConfig?.locationReady]);

  const saveRecord = (record: DayRecord) => {
    recordRef.current = record;
    return AsyncStorage.setItem(COMPLETED_PRAYERS_KEY, JSON.stringify(record)).catch((error) => {
      console.error('Error saving completed prayers:', error);
    });
  };

  // Update the record for the day being logged.
  const updateRecord = (changes: { prayers?: string[]; madeUp?: string[] }) => {
    const base = recordRef.current ?? rollRecord(null, recordDayNow()).record;
    return saveRecord({ ...base, ...changes });
  };

  // The prayer day a log made right now belongs to.
  const recordDayNow = (): string =>
    recordRef.current?.date
    ?? (timings?.Fajr
      ? prayerDayAt(new Date(), timings.Fajr, prayerConfig?.manualCoords?.timezone)
      : new Date().toDateString());

  // Work out which of a finished day's prayers were missed, and hand them to the
  // streak-freeze step. Streaks stay as they are until that has run.
  const checkForMissed = async (closed: DayRecord, today: string) => {
    try {
      // Days inside a rest period are excused. Read straight from storage: this
      // can run before the rest hook has loaded, and it has to cover a rest that
      // has already ended as well as one still running.
      const [restRaw, restHistoryRaw, resolvedOn] = await Promise.all([
        AsyncStorage.getItem(REST_PERIOD_KEY),
        AsyncStorage.getItem(REST_HISTORY_KEY),
        AsyncStorage.getItem('@GrowPray:freezeResolvedDate'),
      ]);
      // One freeze, or one broken streak, a day at most.
      if (resolvedOn === new Date().toDateString()) return;
      const todayNumber = dayNumberFromDateString(today);
      if (todayNumber === null) return;
      const missed = detectMissedPrayers(
        closed,
        dateFromDayNumber(todayNumber),
        restSpansFromStorage(restRaw, restHistoryRaw),
      );
      if (missed.length > 0) {
        const from = dayNumberFromDateString(closed.date);
        setMissedSpan(from === null ? null : { from, to: todayNumber });
        setMissedPrayers(missed);
      }
    } catch (error) {
      // Storage trouble must never cost anyone a streak.
      console.error('Error checking for missed prayers:', error);
    }
  };

  const loadState = async () => {
    try {
      // The last day's prayers. Shown at once if they are from today or
      // yesterday, so a logged prayer does not blink off while the times load.
      // Whether that day is over is decided in "Turning the day over" above,
      // once Fajr is known.
      const [storedPrayers, lastFajrReset] = await Promise.all([
        AsyncStorage.getItem(COMPLETED_PRAYERS_KEY),
        AsyncStorage.getItem('@GrowPray:fajrResetDate'),
      ]);
      const stored = readRecord(storedPrayers, lastFajrReset);
      if (stored) {
        recordRef.current = stored.record;
        recordShiftedRef.current = stored.shifted;
        if ((daysSinceRecord(stored.record, new Date()) ?? 2) <= 1) {
          setCompletedPrayers(new Set(stored.record.prayers));
          setMadeUpPrayers(new Set(stored.record.madeUp));
        }
      }

      // Load per-prayer streaks
      const storedStreaks = await AsyncStorage.getItem(STREAKS_KEY);
      if (storedStreaks) {
        const parsed = JSON.parse(storedStreaks);
        setStreaks({ ...DEFAULT_STREAKS, ...parsed.counts });
      }

      // Load XP
      const storedXp = await AsyncStorage.getItem(XP_KEY);
      if (storedXp) {
        setXp(JSON.parse(storedXp));
      }

      // Load coins
      const storedCoins = await AsyncStorage.getItem(COINS_KEY);
      if (storedCoins) {
        setCoins(JSON.parse(storedCoins));
      }

      // Load prayer history
      const storedHistory = await AsyncStorage.getItem(PRAYER_HISTORY_KEY);
      if (storedHistory) {
        setPrayerHistory(JSON.parse(storedHistory));
      }

      setStateLoaded(true);
    } catch (error) {
      console.error('Error loading state:', error);
      setStateLoaded(true);
    }
  };

  // Resolve streak freeze: protectedPrayers keep their streaks, others reset to 0
  const resolveStreakFreeze = async (protectedPrayers: string[]) => {
    try {
      const today = new Date().toDateString();
      const protectedSet = new Set(protectedPrayers);
      const updatedStreaks = { ...streaks };

      missedPrayers.forEach(prayer => {
        if (!protectedSet.has(prayer)) {
          updatedStreaks[prayer] = 0;
        }
      });

      setStreaks(updatedStreaks);
      setMissedPrayers([]);

      // Save updated streaks
      await AsyncStorage.setItem(STREAKS_KEY, JSON.stringify({
        counts: updatedStreaks,
        lastDate: today,
      }));

      // Mark freeze as resolved for today so it doesn't re-prompt
      await AsyncStorage.setItem('@GrowPray:freezeResolvedDate', today);
    } catch (error) {
      console.error('Error resolving streak freeze:', error);
    }
  };

  // Helper: Convert time string (HH:MM) to minutes since midnight
  const timeToMinutes = (timeStr: string): number => {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  };

  // Helper: current minutes since midnight expressed in the prayer location's timezone.
  // For GPS mode (no stored timezone) this falls back to the device's local clock,
  // which is correct because the device IS at the prayer location.
  // For a manually-selected city this reads the clock in that city so comparisons
  // against prayer times (which are also formatted in that city's timezone) are valid.
  const getPrayerTzMinutes = (date: Date, timezone?: string): number => {
    if (timezone) {
      try {
        const parts = new Intl.DateTimeFormat('en-US', {
          hour: '2-digit', minute: '2-digit', hour12: false, timeZone: timezone,
        }).formatToParts(date);
        const h = parseInt(parts.find(p => p.type === 'hour')?.value ?? '0');
        const m = parseInt(parts.find(p => p.type === 'minute')?.value ?? '0');
        return (h === 24 ? 0 : h) * 60 + m;
      } catch { /* fall through */ }
    }
    return date.getHours() * 60 + date.getMinutes();
  };

  // Get the Islamic deadline for a prayer using explicit Muwaqqit-derived deadlines
  // Fajr → Sunrise, Dhuhr → Asr (Mithl al-Awwal), Asr → Sunset, Maghrib → Isha (red twilight), Isha → next Fajr
  const getPrayerEndTime = (prayer: string): number => {
    if (!timings) return 0;
    
    // Use explicit deadlines from Muwaqqit if available
    if (deadlines && deadlines[prayer as keyof typeof deadlines]) {
      const deadlineStr = deadlines[prayer as keyof typeof deadlines];
      const deadlineMinutes = timeToMinutes(deadlineStr);
      
      // Isha crosses midnight - deadline (next Fajr) is on the next day
      if (prayer === 'Isha') {
        return 24 * 60 + deadlineMinutes;
      }
      
      return deadlineMinutes;
    }
    
    // Fallback: derive from timings if deadlines unavailable
    if (prayer === 'Fajr') {
      const sunrise = timings['Sunrise'];
      return sunrise ? timeToMinutes(sunrise) : timeToMinutes(timings.Dhuhr);
    }
    if (prayer === 'Isha') {
      return 24 * 60 + timeToMinutes(timings.Fajr);
    }
    const prayerIndex = PRAYER_ORDER.indexOf(prayer as typeof PRAYER_ORDER[number]);
    const nextPrayerName = PRAYER_ORDER[prayerIndex + 1];
    if (nextPrayerName && timings[nextPrayerName]) {
      return timeToMinutes(timings[nextPrayerName]);
    }
    return 24 * 60;
  };

  // Determine the status of a prayer's time window
  // Uses actual Islamic deadlines: Fajr→Sunrise, Dhuhr→Asr, Asr→Maghrib, Maghrib→Isha, Isha→Fajr
  const getPrayerWindowStatus = (prayer: string): 'active' | 'missed' | 'upcoming' => {
    if (!timings) return 'upcoming';

    // Get "current minutes since midnight" in the same timezone as the displayed
    // prayer times.  This prevents the device clock (UK) from being compared
    // against prayer times formatted in a different city's timezone (e.g. New York).
    const currentMinutes = getPrayerTzMinutes(currentTime, prayerConfig?.manualCoords?.timezone);

    const prayerStartMinutes = timeToMinutes(timings[prayer]);
    const prayerEndMinutes = getPrayerEndTime(prayer);
    
    // Handle Isha special case (crosses midnight)
    if (prayer === 'Isha') {
      const isAfterIsha = currentMinutes >= prayerStartMinutes;
      const isBeforeFajr = currentMinutes < timeToMinutes(timings.Fajr);
      
      if (isAfterIsha || isBeforeFajr) {
        return 'active'; // Isha is active from Isha start until next Fajr
      }
    }
    
    // Prayer hasn't started yet
    if (currentMinutes < prayerStartMinutes) {
      return 'upcoming';
    }
    
    // Prayer is currently active (within its Islamic deadline)
    if (currentMinutes >= prayerStartMinutes && currentMinutes < prayerEndMinutes) {
      return 'active';
    }
    
    // Prayer deadline has passed
    return 'missed';
  };

  // Check if user can complete a prayer (must be within active window)
  const canCompletePrayer = (prayer: string): boolean => {
    return getPrayerWindowStatus(prayer) === 'active';
  };

  /**
   * Minutes left before this prayer's window closes, or null if its window
   * isn't currently open.
   *
   * Drives the "running out" state on the prayer bar. Recomputed off
   * `currentTime`, which ticks every minute - enough resolution for a warning
   * measured in minutes.
   */
  const getMinutesLeftInWindow = (prayer: string): number | null => {
    if (!timings || !timings[prayer]) return null;
    if (getPrayerWindowStatus(prayer) !== 'active') return null;
    try {
      const start = timeToMinutes(timings[prayer]);
      const end = getPrayerEndTime(prayer);
      let now = getPrayerTzMinutes(currentTime, prayerConfig?.manualCoords?.timezone);
      // Isha crosses midnight: normalise onto the same continuous scale
      // getPrayerEndTime already uses (it returns 24*60 + Fajr for Isha).
      if (prayer === 'Isha' && now < start) now += 24 * 60;
      return Math.max(0, end - now);
    } catch {
      return null;
    }
  };

  // Classify a completion as 'onTime' or 'grace' based on how far into the prayer's
  // window we are (grace = final quarter). Forward-looking data only; no UI yet.
  const getPrayerTimingLabel = (prayer: string): 'onTime' | 'grace' => {
    if (!timings) return 'onTime';
    try {
      const currentMinutes = getPrayerTzMinutes(currentTime, prayerConfig?.manualCoords?.timezone);
      let start = timeToMinutes(timings[prayer]);
      let end = getPrayerEndTime(prayer);
      let now = currentMinutes;
      // Isha crosses midnight: normalise to a continuous scale.
      if (prayer === 'Isha') {
        if (now < start) now += 24 * 60; // after midnight, before Fajr
      }
      const span = end - start;
      if (span <= 0) return 'onTime';
      const elapsed = (now - start) / span;
      return elapsed >= 0.75 ? 'grace' : 'onTime';
    } catch {
      return 'onTime';
    }
  };

  // Resolves to what actually happened, so callers (challenge progress, the
  // dhikr nudge) act only on a real change: 'completed', 'uncompleted', or null
  // when the tap was refused and nothing was recorded.
  //
  // `trusted` skips the open-window check. It exists for one caller: the
  // onboarding hand-off, where the user answered "yes, I prayed it" while the
  // window WAS open and it may have closed by the time the garden loads.
  const togglePrayerCompleted = async (
    prayer: string,
    opts?: { trusted?: boolean },
  ): Promise<'completed' | 'uncompleted' | null> => {
    if (!opts?.trusted && !canCompletePrayer(prayer)) return null;

    const newCompleted = new Set(completedPrayers);
    const wasCompleted = newCompleted.has(prayer);

    if (wasCompleted) {
      // Logging a prayer is one-way for the day in any shipped build.
      // Un-completing refunds nothing - not the XP, not the coins, not the
      // streak increment - so tapping a prayer off and on again re-awarded all
      // three, without limit. A few seconds of tapping could buy a garden that
      // is meant to take months, and inflate a streak the user never prayed.
      //
      // Beyond the exploit, an undo does not belong in the user's hands: the
      // app's whole value is an honest record of what was actually prayed, and
      // a tap that can be taken back invites treating the log as provisional.
      //
      // Kept in dev builds only, where toggling a prayer off and back on is the
      // fastest way to exercise streaks, decay and the reward flow by hand.
      if (!__DEV__) return null;
      newCompleted.delete(prayer);
    } else {
      // Completing a prayer
      newCompleted.add(prayer);
      
      // Award XP (flat rate - prayer is within its Islamic deadline)
      // Friday (Jummah) bonus: getDay() === 5 is Friday
      const isFriday = new Date().getDay() === 5;
      const baseXp = XP_ON_TIME + (isFriday ? JUMMAH_XP_BONUS : 0);
      const totalXpMultiplier = xpMultiplier * boostXpMultiplier;
      const xpEarned = Math.round(baseXp * totalXpMultiplier);
      const newXp = xp + xpEarned;
      setXp(newXp);
      
      // Persist XP
      await AsyncStorage.setItem(XP_KEY, JSON.stringify(newXp));
      
      // Increment this prayer's streak
      const newStreaks = { ...streaks, [prayer]: (streaks[prayer] || 0) + 1 };
      setStreaks(newStreaks);
      await AsyncStorage.setItem(STREAKS_KEY, JSON.stringify({ 
        counts: newStreaks, 
        lastDate: new Date().toDateString() 
      }));

      // --- Coin earning (premium multiplier + boost bonus applied) ---
      let coinsEarned = COINS_PER_PRAYER * coinMultiplier + boostCoinBonus;

      // Check for all-5-prayers bonus
      if (newCompleted.size === 5) {
        coinsEarned += COINS_ALL_FIVE_BONUS;
      }

      // Check for streak milestones on this prayer
      const newPrayerStreak = newStreaks[prayer];
      if (newPrayerStreak === 7) coinsEarned += COINS_7DAY_MILESTONE;
      if (newPrayerStreak === 30) coinsEarned += COINS_30DAY_MILESTONE;
      if (newPrayerStreak === 100) coinsEarned += COINS_100DAY_MILESTONE;

      const newCoins = coins + coinsEarned;
      setCoins(newCoins);
      await AsyncStorage.setItem(COINS_KEY, JSON.stringify(newCoins));

      // Show unified reward toast (XP + coins together)
      setRewardPopup({ visible: true, xp: xpEarned, baseXp, multiplier: totalXpMultiplier, coins: coinsEarned });

      // Show streak milestone celebration for 7/30/100 day streaks
      if (newPrayerStreak === 7 || newPrayerStreak === 30 || newPrayerStreak === 100) {
        const milestoneBonus = newPrayerStreak === 7 ? COINS_7DAY_MILESTONE
          : newPrayerStreak === 30 ? COINS_30DAY_MILESTONE : COINS_100DAY_MILESTONE;
        setTimeout(() => {
          setMilestonePopup({ visible: true, prayer, streak: newPrayerStreak, bonus: milestoneBonus });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }, 1800);
      }
    }
    setCompletedPrayers(newCompleted);

    // Persist completed prayers
    try {
      await updateRecord({ prayers: Array.from(newCompleted) });

      // Also persist to prayer history log (keyed by YYYY-MM-DD, the prayer day:
      // an Isha logged after midnight goes with the day it belongs to)
      const dateKey = dayKeyFromDateString(recordDayNow()) as string;
      const updatedHistory = { ...prayerHistory, [dateKey]: Array.from(newCompleted) };
      setPrayerHistory(updatedHistory);
      await AsyncStorage.setItem(PRAYER_HISTORY_KEY, JSON.stringify(updatedHistory));

      // Forward-only on-time/grace log (separate key; never mutates prayerHistory).
      // Only record when newly completing this prayer.
      if (!wasCompleted) {
        try {
          const raw = await AsyncStorage.getItem(PRAYER_TIMING_LOG_KEY);
          const log: Record<string, Record<string, 'onTime' | 'grace'>> = raw ? JSON.parse(raw) : {};
          const day = log[dateKey] || {};
          day[prayer] = getPrayerTimingLabel(prayer);
          log[dateKey] = day;
          await AsyncStorage.setItem(PRAYER_TIMING_LOG_KEY, JSON.stringify(log));
        } catch {
          // Non-critical; ignore timing-log failures.
        }
      }
    } catch (error) {
      console.error('Error saving completed prayers:', error);
    }
    return wasCompleted ? 'uncompleted' : 'completed';
  };

  // Log a prayer that was made up after its window closed.
  //
  // It is written to its own list, never to completedPrayers, so tomorrow's
  // missed-prayer check still sees the on-time prayer as missed and the streak
  // is handled exactly as if nothing had been logged. What it does earn is a
  // small flat XP, which also resets the garden's decay clock: making a prayer
  // up keeps the garden alive, it just doesn't grow it much.
  const logMadeUpPrayer = async (prayer: string): Promise<boolean> => {
    if (completedPrayers.has(prayer) || madeUpPrayers.has(prayer)) return false;
    if (getPrayerWindowStatus(prayer) !== 'missed') return false;

    const nextMadeUp = new Set(madeUpPrayers);
    nextMadeUp.add(prayer);
    setMadeUpPrayers(nextMadeUp);

    const newXp = xp + XP_MADE_UP;
    setXp(newXp);
    setRewardPopup({ visible: true, xp: XP_MADE_UP, baseXp: XP_MADE_UP, multiplier: 1, coins: 0 });

    try {
      await AsyncStorage.setItem(XP_KEY, JSON.stringify(newXp));
      await updateRecord({ madeUp: Array.from(nextMadeUp) });
      // Same forward-only log the on-time path writes to, so history can tell
      // the two apart later.
      const dateKey = dayKeyFromDateString(recordDayNow()) as string;
      const rawLog = await AsyncStorage.getItem(PRAYER_TIMING_LOG_KEY);
      const log: Record<string, Record<string, string>> = rawLog ? JSON.parse(rawLog) : {};
      log[dateKey] = { ...(log[dateKey] || {}), [prayer]: 'madeUp' };
      await AsyncStorage.setItem(PRAYER_TIMING_LOG_KEY, JSON.stringify(log));
    } catch (error) {
      console.error('Error saving made-up prayer:', error);
    }
    return true;
  };

  // Hide reward popup
  const hideRewardPopup = () => {
    setRewardPopup({ visible: false, xp: 0, baseXp: 0, multiplier: 1, coins: 0 });
  };

  // Debug: same as togglePrayerCompleted but bypasses the active-window check.
  // Only reachable from the Developer Tools modal, which is itself behind
  // __DEV__ - but the function body still ships as dead code, so it refuses to
  // run in a release build rather than relying on that alone.
  const debugTogglePrayer = async (prayer: string) => {
    if (!__DEV__) return;
    const newCompleted = new Set(completedPrayers);
    const wasCompleted = newCompleted.has(prayer);
    if (wasCompleted) {
      newCompleted.delete(prayer);
    } else {
      newCompleted.add(prayer);
      const isFridayDebug = new Date().getDay() === 5;
      const baseXp = XP_ON_TIME + (isFridayDebug ? JUMMAH_XP_BONUS : 0);
      const totalXpMultiplier = xpMultiplier * boostXpMultiplier;
      const xpEarned = Math.round(baseXp * totalXpMultiplier);
      const newXp = xp + xpEarned;
      setXp(newXp);
      await AsyncStorage.setItem(XP_KEY, JSON.stringify(newXp));
      const newStreaks = { ...streaks, [prayer]: (streaks[prayer] || 0) + 1 };
      setStreaks(newStreaks);
      await AsyncStorage.setItem(STREAKS_KEY, JSON.stringify({ counts: newStreaks, lastDate: new Date().toDateString() }));
      let coinsEarned = COINS_PER_PRAYER * coinMultiplier + boostCoinBonus;
      if (newCompleted.size === 5) coinsEarned += COINS_ALL_FIVE_BONUS;
      const newCoins = coins + coinsEarned;
      setCoins(newCoins);
      await AsyncStorage.setItem(COINS_KEY, JSON.stringify(newCoins));
      setRewardPopup({ visible: true, xp: xpEarned, baseXp, multiplier: totalXpMultiplier, coins: coinsEarned });
    }
    setCompletedPrayers(newCompleted);
    await updateRecord({ prayers: Array.from(newCompleted) });
  };

  const hideMilestonePopup = () => {
    setMilestonePopup({ visible: false, prayer: '', streak: 0, bonus: 0 });
  };

  // Spend coins (deduct from balance)
  const spendCoins = async (amount: number) => {
    const newCoins = Math.max(0, coins - amount);
    setCoins(newCoins);
    await AsyncStorage.setItem(COINS_KEY, JSON.stringify(newCoins));
  };

  // Earn coins (add to balance)
  const earnCoins = async (amount: number, _reason?: string) => {
    const newCoins = coins + amount;
    setCoins(newCoins);
    await AsyncStorage.setItem(COINS_KEY, JSON.stringify(newCoins));
  };

  return {
    timings,
    deadlines,
    nextPrayer,
    loading,
    completedPrayers,
    madeUpPrayers,
    recordDay,
    logMadeUpPrayer,
    streaks,
    xp,
    coins,
    rewardPopup,
    hideRewardPopup,
    milestonePopup,
    hideMilestonePopup,
    timeUntilNext,
    ringProgress,
    canCompletePrayer,
    togglePrayerCompleted,
    debugTogglePrayer,
    getPrayerWindowStatus,
    getMinutesLeftInWindow,
    spendCoins,
    earnCoins,
    missedPrayers,
    missedSpan,
    stateLoaded,
    locationError,
    resolveStreakFreeze,
    prayerHistory,
    detectedMethodKey,
    upcoming,
    // Same reasoning as debugTogglePrayer: unreachable in a release build, but
    // guarded rather than trusted to stay that way.
    debugSimulateMissed: async (prayers: string[]) => {
      if (!__DEV__) return;
      // Clear the freeze-resolved guard so the prompt can fire again
      await AsyncStorage.removeItem('@GrowPray:freezeResolvedDate');
      setMissedPrayers(prayers);
    },
    debugSetXP: async (value: number) => {
      if (!__DEV__) return;
      setXp(value);
      await AsyncStorage.setItem(XP_KEY, JSON.stringify(value));
    },
  };
}

const ONBOARDING_KEY = '@GrowPray:onboardingComplete';
const FULL_GARDEN_SEEN_KEY = '@GrowPray:fullGardenSeen';
// '1' when onboarding has promised a first streak freeze that hasn't been added yet.
const STARTER_FREEZE_PENDING_KEY = '@GrowPray:starterFreezePending';
const STARTER_FREEZE_GIVEN_KEY = '@GrowPray:starterFreezeGiven';
const TOOLTIP_KEY = '@GrowPray:tooltipShown'; // kept for AsyncStorage migration cleanup
const MADHAB_KEY = '@GrowPray:madhab';
const CALC_METHOD_KEY = '@GrowPray:calcMethod';
const MANUAL_CITY_KEY = '@GrowPray:manualCity';
const MANUAL_COORDS_KEY = '@GrowPray:manualCoords';
const PRAYER_OFFSETS_KEY = '@GrowPray:prayerOffsets'; // kept for migration only - no longer written

// ─── Preparing Screen ────────────────────────────────────────────────────────────
// Shows after onboarding while the garden renders in the background.
// Each step is tied to a REAL loading/rendering flag AND advances sequentially
// with a minimum visible time so the user can see each step complete.
// Does NOT dismiss until the garden is fully rendered on screen.
type LoadingProgress = {
  prayerData: boolean;     // AsyncStorage prayer state loaded
  gardenData: boolean;     // AsyncStorage garden state loaded
  gardenRendered: boolean; // GardenScene has laid out and painted
};

const PREPARING_STEPS: { label: string; key: keyof LoadingProgress }[] = [
  { label: 'Setting up your prayer times', key: 'prayerData' },
  { label: 'Restoring your garden', key: 'gardenData' },
  { label: 'Rendering your garden', key: 'gardenRendered' },
];

const MIN_STEP_MS = 600; // Minimum visible time per step so user can see progress

const PREPARING_ICON = require('./assets/Garden Assets/Icons/Icon_Seedling.png');

function PreparingScreen({ progress, onDone }: { progress: LoadingProgress; onDone: () => void }) {
  // How many steps have been visually checked off (advances sequentially)
  const [visibleChecked, setVisibleChecked] = useState(0);
  const checkAnims = useRef(PREPARING_STEPS.map(() => new Animated.Value(0))).current;
  const barWidth = useRef(new Animated.Value(0)).current;
  const fadeOut = useRef(new Animated.Value(1)).current;
  const finished = useRef(false);
  const stepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sequential step advancement: advance to the next step only when
  // (a) the previous step animation has had its minimum display time AND
  // (b) the current step's real loading flag is true.
  useEffect(() => {
    if (visibleChecked >= PREPARING_STEPS.length) return;
    const currentStep = PREPARING_STEPS[visibleChecked];
    if (!progress[currentStep.key]) return; // wait for real flag

    // Real flag is ready - wait minimum display time then check off
    stepTimerRef.current = setTimeout(() => {
      Animated.spring(checkAnims[visibleChecked], {
        toValue: 1,
        friction: 6,
        tension: 120,
        useNativeDriver: true,
      }).start();
      setVisibleChecked(prev => prev + 1);
    }, MIN_STEP_MS);

    return () => {
      if (stepTimerRef.current) clearTimeout(stepTimerRef.current);
    };
  }, [visibleChecked, progress]);

  // Update progress bar as steps are visually checked off
  useEffect(() => {
    Animated.timing(barWidth, {
      toValue: visibleChecked / PREPARING_STEPS.length,
      duration: 400,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [visibleChecked]);

  // Dismiss only when ALL steps are visually checked AND all real flags are true
  useEffect(() => {
    const allStepsShown = visibleChecked >= PREPARING_STEPS.length;
    const allFlagsReady = PREPARING_STEPS.every(s => progress[s.key]);
    if (allStepsShown && allFlagsReady && !finished.current) {
      finished.current = true;
      setTimeout(() => {
        Animated.timing(fadeOut, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }).start(() => onDone());
      }, 500);
    }
  }, [visibleChecked, progress]);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 10002, opacity: fadeOut }]}>
      <LinearGradient colors={['#08111c', '#0d1b2d', '#132437']} style={StyleSheet.absoluteFillObject} />
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 32 }}>
        <Image source={PREPARING_ICON} style={{ width: 48, height: 48, marginBottom: 24 }} resizeMode="contain" />
        <Text style={{ color: '#ffffff', fontSize: 24, fontWeight: '800', marginBottom: 8, textAlign: 'center' }}>
          Preparing your garden
        </Text>
        <Text style={{ color: 'rgba(247,241,232,0.6)', fontSize: 15, marginBottom: 32, textAlign: 'center' }}>
          Tailoring everything to your preferences…
        </Text>
        <View style={{ width: '100%', height: 6, backgroundColor: 'rgba(255,255,255,0.10)', borderRadius: 999, marginBottom: 32, overflow: 'hidden' }}>
          <Animated.View style={{
            height: '100%',
            borderRadius: 999,
            backgroundColor: '#d9a75f',
            width: barWidth.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          }} />
        </View>
        <View style={{ width: '100%', gap: 18 }}>
          {PREPARING_STEPS.map((step, i) => {
            const scale = checkAnims[i].interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });
            const checked = i < visibleChecked;
            return (
              <View key={step.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <Animated.View style={{
                  width: 28, height: 28, borderRadius: 14,
                  backgroundColor: checked ? 'rgba(217,167,95,0.22)' : 'rgba(255,255,255,0.06)',
                  borderWidth: 1.5,
                  borderColor: checked ? '#d9a75f' : 'rgba(255,255,255,0.12)',
                  alignItems: 'center', justifyContent: 'center',
                  transform: [{ scale }],
                  opacity: checkAnims[i],
                }}>
                  {checked && <MaterialCommunityIcons name="check" size={16} color="#d9a75f" />}
                </Animated.View>
                <Text style={{
                  color: checked ? '#f4efe6' : 'rgba(247,241,232,0.4)',
                  fontSize: 16, fontWeight: '600', flex: 1,
                }}>
                  {step.label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </Animated.View>
  );
}

// ─── Loading Overlay ─────────────────────────────────────────────────────────────
// ─── Loading Overlay ─────────────────────────────────────────────────────────────
// Sits on top of the entire app tree at zIndex 9999. Stays fully visible while
// assets, garden state, and prayer state are loading behind it. Once `ready`
// is true, fades out and unmounts so gestures are no longer blocked.
const LOADING_SCREEN_IMAGE = require('./assets/Garden Assets/Icons/Loading_Screen.png');

const MIN_SPLASH_MS = 2000; // Show loading screen for at least 2 seconds

function LoadingOverlay({ ready, onImageLoaded }: { ready: boolean; onImageLoaded: () => void }) {
  const opacity = useRef(new Animated.Value(1)).current;
  const [visible, setVisible] = useState(true);
  const mountTime = useRef(Date.now()).current;

  useEffect(() => {
    if (!ready) return;
    // Ensure the loading screen is visible for at least MIN_SPLASH_MS
    const elapsed = Date.now() - mountTime;
    const remaining = Math.max(0, MIN_SPLASH_MS - elapsed);
    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 400,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start(() => setVisible(false));
    }, remaining);
    return () => clearTimeout(timer);
  }, [ready]);

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents={ready ? 'none' : 'box-none'}
      style={[
        StyleSheet.absoluteFill,
        {
          zIndex: 9999,
          opacity,
          backgroundColor: THEME.bg,
        },
      ]}
    >
      <Image
        source={LOADING_SCREEN_IMAGE}
        style={{ width: '100%', height: '100%' }}
        resizeMode="cover"
        onLoad={onImageLoaded}
      />
    </Animated.View>
  );
}

// ─── Plant Tree Modal (isolated to prevent parent re-renders from blocking scroll) ─
const PlantTreeModal = React.memo(function PlantTreeModal({
  plantTarget,
  onClose,
  onOpenShop,
  onPlant,
  treeInventory,
  getOwnedTreeTypes,
  plantModalScale,
  plantModalOpacity,
}: {
  plantTarget: { row: number; col: number } | null;
  onClose: () => void;
  onOpenShop: () => void;
  onPlant: (treeType: string) => void;
  treeInventory: Record<string, number>;
  getOwnedTreeTypes: () => string[];
  plantModalScale: Animated.Value;
  plantModalOpacity: Animated.Value;
}) {
  const [selectedTreeType, setSelectedTreeType] = useState<string>('Basic');

  // Keep latest refs so we read fresh data on open without re-rendering during scroll
  const inventoryRef = useRef(treeInventory);
  inventoryRef.current = treeInventory;
  const getOwnedRef = useRef(getOwnedTreeTypes);
  getOwnedRef.current = getOwnedTreeTypes;

  // Snapshot owned types when modal opens (not on every parent render)
  const [ownedTypes, setOwnedTypes] = useState<string[]>([]);
  const [snapshotInventory, setSnapshotInventory] = useState<Record<string, number>>({});

  useEffect(() => {
    if (plantTarget !== null) {
      setSelectedTreeType('Basic');
      setOwnedTypes(getOwnedRef.current());
      setSnapshotInventory(inventoryRef.current);
    }
  }, [plantTarget]);

  return (
    <Modal
      visible={plantTarget !== null}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={{ flex: 1 }}>
        {/* Backdrop - sibling, not parent, so it can't steal ScrollView gestures */}
        <Pressable onPress={onClose} style={StyleSheet.absoluteFill}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }} />
        </Pressable>

        {/* Content float - pointerEvents="box-none" lets taps outside pass to backdrop */}
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }} pointerEvents="box-none">
          <Animated.View style={{
            backgroundColor: THEME.bg,
            borderRadius: 20,
            padding: 24,
            alignItems: 'center',
            width: '100%',
            maxWidth: 340,
            transform: [{ scale: plantModalScale }],
            opacity: plantModalOpacity,
          }}>
            <Image source={ICON_SEEDLING} style={{ width: 36, height: 36, marginBottom: 8 }} resizeMode="contain" />
            <Text style={{ fontSize: 18, fontWeight: '700', color: THEME.accent, marginBottom: 8 }}>
              Plant a Tree
            </Text>
            <Text style={{ fontSize: 14, color: THEME.text, textAlign: 'center', marginBottom: 16, lineHeight: 20 }}>
              Choose a tree type and watch it grow as you pray.
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              scrollEventThrottle={16}
              removeClippedSubviews
              contentContainerStyle={{ gap: 8, paddingHorizontal: 4, marginBottom: 16 }}
            >
              {ownedTypes.map((typeId) => {
                const catalogItem = TREE_CATALOG.find(t => t.id === typeId);
                if (!catalogItem) return null;
                const isSelected = selectedTreeType === typeId;
                const count = typeId === 'Basic' ? Infinity : (snapshotInventory[typeId] || 0);
                return (
                  <TouchableOpacity
                    key={typeId}
                    onPress={() => setSelectedTreeType(typeId)}
                    style={{
                      alignItems: 'center',
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 12,
                      borderWidth: isSelected ? 2 : 0,
                      borderColor: isSelected ? THEME.accent : 'transparent',
                      backgroundColor: isSelected ? 'rgba(232, 168, 124, 0.15)' : 'rgba(255,255,255,0.04)',
                      minWidth: 72,
                    }}
                  >
                    <Text style={{ fontSize: 11, color: THEME.text, fontWeight: '600' }}>{catalogItem.name.replace(' Tree', '')}</Text>
                    {count !== Infinity && (
                      <Text style={{ fontSize: 10, color: THEME.textSecondary, marginTop: 2 }}>x{count}</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {ownedTypes.length <= 1 && (
              <TouchableOpacity onPress={onOpenShop} style={{ marginBottom: 12 }}>
                <Text style={{ fontSize: 12, color: '#fbbf24', fontWeight: '600' }}>
                  Visit Shop for more tree types
                </Text>
              </TouchableOpacity>
            )}

            <View style={{ flexDirection: 'row', gap: 12, width: '100%' }}>
              <TouchableOpacity
                onPress={onClose}
                style={{ flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center' }}
              >
                <Text style={{ color: THEME.textSecondary, fontSize: 14, fontWeight: '600' }}>Not Now</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onPlant(selectedTreeType)}
                style={{
                  flex: 1,
                  backgroundColor: '#22c55e',
                  paddingVertical: 12,
                  borderRadius: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>Plant!</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}, (prev, next) => {
  // Only re-render when visibility changes (plantTarget null↔non-null)
  return (prev.plantTarget === null) === (next.plantTarget === null)
    && prev.plantTarget?.row === next.plantTarget?.row
    && prev.plantTarget?.col === next.plantTarget?.col;
});

// Render icons off-screen at their exact display sizes so iOS decodes bitmaps
// before the components that use them first appear.
const PRAYER_PRERENDER_SOURCES = [
  require('./assets/Garden Assets/Icons/Fajr.png'),
  require('./assets/Garden Assets/Icons/Dhuhr.png'),
  require('./assets/Garden Assets/Icons/Asr.png'),
  require('./assets/Garden Assets/Icons/Maghrib.png'),
  require('./assets/Garden Assets/Icons/Isha.png'),
];
function PrayerIconsPrerender() {
  return (
    <View style={{ position: 'absolute', top: -9999, left: 0 }} pointerEvents="none">
      {/* Prayer icons at exact FloatingPrayerBar size */}
      {PRAYER_PRERENDER_SOURCES.map((src, i) => (
        <Image key={i} source={src} style={{ width: 46, height: 46 }} resizeMode="cover" />
      ))}
      {/* Sparkle at both sizes used by PaywallModal (header: 40x40, welcome: 60x60) */}
      <Image source={require('./assets/Garden Assets/Icons/Icon_Sparkle.png')} style={{ width: 40, height: 40 }} resizeMode="contain" />
      <Image source={require('./assets/Garden Assets/Icons/Icon_Sparkle.png')} style={{ width: 60, height: 60 }} resizeMode="contain" />
      {/* RewardToast images - XP badge and coin icon at their exact display sizes */}
      <Image source={XP_BADGE} style={{ width: 20, height: 20 }} resizeMode="contain" />
      <Image source={ICON_COIN} style={{ width: 13, height: 13 }} resizeMode="contain" />
    </View>
  );
}

// Every page but the garden, in the order they are built ahead of time.
const PREBUILT_TABS = ['settings', 'shop', 'dhikr', 'history', 'challenges'];

function AppInner() {
  // Load the Fraunces display font used for headings across the app.
  // Fonts load at runtime; we fold readiness into the existing startup gate
  // so headings never flash in the system font before swapping.
  const [fontsLoaded] = useFonts({
    Fraunces_400Regular,
    Fraunces_500Medium,
    Fraunces_600SemiBold,
    Amiri_400Regular,
  });

  const [assetsProgress, setAssetsProgress] = useState({
    groundTiles: false,
    trees: false,
    uiAssets: false,
  });
  const isReady = fontsLoaded && assetsProgress.groundTiles && assetsProgress.trees && assetsProgress.uiAssets;
  // Tracks when the loading overlay has fully faded out - gates auto-showing prompts
  const [appFullyReady, setAppFullyReady] = useState(false);

  const appMountTime = useRef(Date.now());
  const [showOnboarding, setShowOnboarding] = useState<boolean | null>(null); // null = loading
  // Asked once in onboarding, changeable in Settings. It decides one thing:
  // whether Hayd Days is offered. Stored on the phone only - it is never
  // passed to analytics. null = not answered (anyone who installed before the
  // question existed).
  const [gender, setGender] = useState<'female' | 'male' | null>(null);
  useEffect(() => {
    if (showOnboarding !== false) return;
    AsyncStorage.getItem(GENDER_KEY)
      .then((v) => setGender(v === 'female' || v === 'male' ? v : null))
      .catch(() => {});
  }, [showOnboarding]);
  const handleSetGender = useCallback(async (value: 'female' | 'male') => {
    setGender(value);
    await AsyncStorage.setItem(GENDER_KEY, value).catch(() => {});
  }, []);
  const [showPreparing, setShowPreparing] = useState(false);
  const [gardenRendered, setGardenRendered] = useState(false);
  // Garden starts invisible when coming from onboarding; fades in after PreparingScreen
  const gardenRevealAnim = useRef(new Animated.Value(1)).current;
  const cameFromOnboarding = useRef(false);
  const [showRestModal, setShowRestModal] = useState(false);
  // showSettingsModal removed - Settings is now a full tab page
  const [showExpansionModal, setShowExpansionModal] = useState(false);
  const [expansionDismissed, setExpansionDismissed] = useState(false);
  const [showDebugModal, setShowDebugModal] = useState(false);
  const [debugPrayersUnlocked, setDebugPrayersUnlocked] = useState(false);
  // Screenshot Mode chrome-hide. The bottom tab bar is the one thing that
  // must NEVER be unmounted while this is on - it's the only way back to
  // Settings/Developer Tools. It goes invisible (opacity 0, still tappable)
  // instead, same as the eye icon itself: nothing visible in the shot, but
  // tapping either one's normal position still works blind. An earlier
  // version unmounted the tab bar and, separately, the eye icon, which
  // could combine into a real trap with no way back short of force-quitting.
  const [screenshotChromeHidden, setScreenshotChromeHidden] = useState(false);
  // null = follow the real clock/sunrise-sunset (normal behaviour).
  const [debugDayOverride, setDebugDayOverride] = useState<boolean | null>(null);
  // Hides the iOS status bar. Separate from the chrome toggle on purpose: a
  // feature screenshot keeps the prayer bar but still shouldn't show a device
  // clock that contradicts the forced day/night prayer highlights.
  const [debugStatusBarHidden, setDebugStatusBarHidden] = useState(false);
  const [lastGeneratedGarden, setLastGeneratedGarden] = useState<{ gridSize: number; treeCount: number } | null>(null);
  // Garden generator presets (Developer Tools). Defaults match what the
  // generator used to roll on its own, so tapping straight through is unchanged.
  const [genSize, setGenSize] = useState<GardenSizePreset>('medium');
  const [genDensity, setGenDensity] = useState<GardenDensityPreset>('partial');
  const [showMultiplierModal, setShowMultiplierModal] = useState(false);

  // showMoreMenu removed - replaced by dedicated Settings tab
  const [activeTab, setActiveTab] = useState<'garden' | 'shop' | 'challenges' | 'history' | 'settings' | 'dhikr'>('garden');
  // Track which tabs have been opened at least once - mount lazily, keep alive after
  const visitedTabs = useRef<Set<string>>(new Set()).current;
  if (activeTab !== 'garden') visitedTabs.add(activeTab);
  // The pages are built quietly once the garden has settled, one at a time so
  // none of them holds the app up. A first visit then only has to reveal the
  // page. Built on the tap, it arrived late and in visible stages.
  const [pagesBuilt, setPagesBuilt] = useState(0);
  useEffect(() => {
    if (!appFullyReady || showOnboarding !== false || pagesBuilt >= PREBUILT_TABS.length) return;
    const t = setTimeout(() => {
      visitedTabs.add(PREBUILT_TABS[pagesBuilt]);
      setPagesBuilt(pagesBuilt + 1);
    }, pagesBuilt === 0 ? 1200 : 350);
    return () => clearTimeout(t);
  }, [appFullyReady, showOnboarding, pagesBuilt, visitedTabs]);

  // Name captured during onboarding, shown as the garden greeting.
  // Re-read when onboarding finishes so it appears without an app restart.
  const [userName, setUserName] = useState<string | null>(null);
  useEffect(() => {
    if (showOnboarding !== false) return;
    AsyncStorage.getItem('@JannahGarden:userName')
      .then((v) => setUserName(v && v.trim() ? v.trim() : null))
      .catch(() => {});
  }, [showOnboarding]);

  // ── Prayer calculation settings ──────────────────────────────────────────
  const [madhab, setMadhab] = useState<Madhab>('standard');
  const [calcMethodKey, setCalcMethodKey] = useState<PrayerMethodKey | null>(null);
  const [manualCity, setManualCity] = useState('');
  const [manualCoords, setManualCoords] = useState<{ lat: number; lng: number; countryCode?: string; timezone?: string } | undefined>(undefined);
  // A chosen city on a different clock to the phone is set aside: prayers
  // would unlock by that city's clock, not the one where the person is.
  // Checked again on every return, as the phone's clock changes after a flight.
  const [clockCheck, setClockCheck] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setClockCheck((n) => n + 1); });
    return () => sub.remove();
  }, []);
  const cityOffClock = useMemo(
    () => !!manualCoords && cityClockGap(manualCoords, new Date()) !== 0,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [manualCoords, clockCheck],
  );
  const usableCoords = cityOffClock ? undefined : manualCoords;
  // Nothing may ask where the user is until a saved city has had its chance:
  // starting on GPS and switching a moment later looked like a change of city
  // on every launch.
  const [prayerSettingsLoaded, setPrayerSettingsLoaded] = useState(false);

  // Load prayer settings from AsyncStorage
  useEffect(() => {
    (async () => {
      const [savedMadhab, savedMethod, savedCity, savedCoords] = await Promise.all([
        AsyncStorage.getItem(MADHAB_KEY),
        AsyncStorage.getItem(CALC_METHOD_KEY),
        AsyncStorage.getItem(MANUAL_CITY_KEY),
        AsyncStorage.getItem(MANUAL_COORDS_KEY),
      ]);
      if (savedMadhab === 'hanafi' || savedMadhab === 'standard') setMadhab(savedMadhab);
      if (savedMethod && savedMethod in PRAYER_METHODS) setCalcMethodKey(savedMethod as PrayerMethodKey);
      if (savedCity) setManualCity(savedCity);
      if (savedCoords) { try { setManualCoords(JSON.parse(savedCoords)); } catch {} }
    })().catch(() => {}).finally(() => setPrayerSettingsLoaded(true));
  }, []);

  const handleManualCitySearch = useCallback(async (city: string): Promise<{ lat: number; lng: number; countryCode?: string; displayName: string }[]> => {
    try {
      const query = encodeURIComponent(city.trim());
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${query}&format=jsonv2&limit=8&addressdetails=1&dedupe=1`,
        { headers: { 'User-Agent': 'GrowPray/1.0 (com.antigravity.growpray)', 'Accept-Language': 'en' } }
      );
      if (!response.ok) return [];
      const data = await response.json();
      if (!Array.isArray(data) || data.length === 0) return [];

      // Prefer city/town/village results over administrative boundaries
      const SETTLEMENT_TYPES = new Set(['city', 'town', 'village', 'suburb', 'municipality', 'borough', 'hamlet']);
      const sorted = [...data].sort((a: any, b: any) =>
        (SETTLEMENT_TYPES.has(a.type) ? 0 : 1) - (SETTLEMENT_TYPES.has(b.type) ? 0 : 1)
      );

      // Deduplicate: drop results within ~11km of an already-seen result
      const seenCoords = new Set<string>();
      return sorted
        .map((item: any) => ({
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          countryCode: item.address?.country_code?.toUpperCase() ?? undefined,
          displayName: item.display_name as string,
        }))
        .filter((item) => {
          const key = `${Math.round(item.lat * 10)}:${Math.round(item.lng * 10)}`;
          if (seenCoords.has(key)) return false;
          seenCoords.add(key);
          return true;
        })
        .slice(0, 5);
    } catch {
      return [];
    }
  }, []);

  /** Saves the city, or returns why it can't be used. */
  const handleManualCitySelect = useCallback(async (result: { lat: number; lng: number; countryCode?: string; displayName: string }): Promise<string | null> => {
    // Fetch the IANA timezone for the selected coordinates so prayer times
    // are displayed in the city's local time, not the device's timezone.
    let timezone: string | undefined;
    try {
      const tzResp = await fetch(
        `https://timeapi.io/api/TimeZone/coordinate?latitude=${result.lat}&longitude=${result.lng}`,
        { headers: { 'Accept': 'application/json' } }
      );
      if (tzResp.ok) {
        const tzData = await tzResp.json();
        timezone = typeof tzData.timeZone === 'string' ? tzData.timeZone : undefined;
      }
    } catch { /* ignore - falls back to device timezone */ }

    const gap = cityClockGap({ lng: result.lng, timezone }, new Date());
    if (gap !== 0) return cityClockMessage(result.displayName.split(',')[0].trim(), gap);

    const coords = { lat: result.lat, lng: result.lng, countryCode: result.countryCode, timezone };
    setManualCoords(coords);
    setManualCity(result.displayName);
    await Promise.all([
      AsyncStorage.setItem(MANUAL_CITY_KEY, result.displayName),
      AsyncStorage.setItem(MANUAL_COORDS_KEY, JSON.stringify(coords)),
    ]);
    return null;
  }, []);

  const handleClearManualCity = useCallback(async () => {
    setManualCity('');
    setManualCoords(undefined);
    await Promise.all([
      AsyncStorage.removeItem(MANUAL_CITY_KEY),
      AsyncStorage.removeItem(MANUAL_COORDS_KEY),
    ]);
  }, []);

  const prayerConfig = useMemo<PrayerTimesConfig>(() => ({
    madhab,
    methodKey: calcMethodKey,
    manualCoords: usableCoords,
    locationReady: showOnboarding === false && prayerSettingsLoaded,
  }), [madhab, calcMethodKey, usableCoords, showOnboarding, prayerSettingsLoaded]);

  const handleSetMadhab = useCallback(async (m: Madhab) => {
    setMadhab(m);
    await AsyncStorage.setItem(MADHAB_KEY, m);
  }, []);

  const handleSetCalcMethod = useCallback(async (key: PrayerMethodKey | null) => {
    setCalcMethodKey(key);
    if (key) {
      await AsyncStorage.setItem(CALC_METHOD_KEY, key);
    } else {
      await AsyncStorage.removeItem(CALC_METHOD_KEY);
    }
  }, []);

  // Streak freeze inventory
  const [freezeCount, setFreezeCount] = useState(0);
  const freezeCountRef = useRef(0);
  freezeCountRef.current = freezeCount;
  const [freezeInventoryLoaded, setFreezeInventoryLoaded] = useState(false);
  // Which Premium state the monthly freeze grant was last checked against.
  // null = not checked yet this session. See the grant effect further down.
  const [monthlyFreezesCheckedFor, setMonthlyFreezesCheckedFor] = useState<boolean | null>(null);
  // Tile interaction modals
  const [skipTileTarget, setSkipTileTarget] = useState<{ row: number; col: number } | null>(null);
  const [plantTarget, setPlantTarget] = useState<{ row: number; col: number } | null>(null);
  const [choppingTrees, setChoppingTrees] = useState<Set<string>>(new Set());
  // Brief "one at a time" notice when a second dead tree is tapped mid-chop.
  const [chopBusyNotice, setChopBusyNotice] = useState(false);
  const chopNoticeAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!chopBusyNotice) return;
    chopNoticeAnim.setValue(0);
    const anim = Animated.sequence([
      Animated.timing(chopNoticeAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.delay(1500),
      Animated.timing(chopNoticeAnim, { toValue: 0, duration: 350, useNativeDriver: true }),
    ]);
    anim.start(({ finished }) => { if (finished) setChopBusyNotice(false); });
    return () => anim.stop();
  }, [chopBusyNotice]);
  const [removeTreeTarget, setRemoveTreeTarget] = useState<{ row: number; col: number } | null>(null);
  // Garden "edit mode" - entered from a tree's Move action. All planted trees
  // jiggle and can be dragged immediately (no long-press), iOS home-screen style.
  const [editMode, setEditMode] = useState(false);
  // Trees highlighted for removal while editing, as "row,col".
  const [selectedTrees, setSelectedTrees] = useState<Set<string>>(new Set());
  const [confirmBulkRemove, setConfirmBulkRemove] = useState(false);

  const toggleTreeSelection = useCallback((row: number, col: number) => {
    const key = `${row},${col}`;
    setSelectedTrees(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
    Haptics.selectionAsync().catch(() => {});
  }, []);

  // Leaving edit mode always drops the highlights - a pending set of trees
  // marked for deletion must never outlive the mode that displays it.
  const exitEditMode = useCallback(() => {
    setEditMode(false);
    setSelectedTrees(new Set());
  }, []);
  // Temporary "just planted" spotlight so a freshly placed tree is easy to spot.
  // seq increments on every plant so re-planting the same tile re-triggers it.
  /** Goes up each time the garden gets bigger, to set off the ground's animation. */
  const [gardenGrew, setGardenGrew] = useState(0);
  const gardenGrewAt = useRef(0);
  const [justPlantedTile, setJustPlantedTile] = useState<{ row: number; col: number; seq: number } | null>(null);
  const plantSeqRef = useRef(0);

  // Modal animations
  const plantModalScale = useRef(new Animated.Value(0.85)).current;
  const plantModalOpacity = useRef(new Animated.Value(0)).current;
  const skipModalScale = useRef(new Animated.Value(0.85)).current;
  const skipModalOpacity = useRef(new Animated.Value(0)).current;
  
  // Rest period management. Called before the prayer and garden hooks because
  // both need `restSpans` to leave rest time out of their reckoning.
  const {
    isResting,
    restPeriod,
    restSpans,
    startRestPeriod,
    endRestPeriod,
    getDaysRemaining
  } = useRestPeriod();

  const premium = usePremium();
  const reviewPrompt = useReviewPrompt();
  const consistency = useConsistencyMultiplier();

  // ── Celebrations: full-screen moments, one at a time ───────────────────────
  // Anything worth marking is queued here (lib/celebrations decides the order);
  // the pump further down shows the next one once nothing else is on screen.
  const [celebrationQueue, setCelebrationQueue] = useState<Celebration[]>([]);
  const [celebration, setCelebration] = useState<{ item: Celebration; id: number } | null>(null);
  const celebrate = useCallback((item: Celebration, delayMs = 0) => {
    const add = () => setCelebrationQueue(q => enqueue(q, item));
    if (delayMs > 0) setTimeout(add, delayMs); else add();
  }, []);
  // A streak-saved screen this session already says welcome back, in effect.
  const freezeCelebratedRef = useRef(false);
  // Set to true when auto-consume fires so the consistency useEffect skips the reset
  const allFreezeUsedTodayRef = useRef(false);
  // XP multiplier from consistency
  const combinedXpMultiplier = consistency.multiplier;

  // Boosts - refs used internally by useBoosts, so we can pass initial values
  // and wire them to prayerState after it's created
  const boostCoinsRef = useRef(0);
  const boostSpendRef = useRef<(amount: number, reason: string) => void>(() => {});
  const boosts = useBoosts(boostCoinsRef.current, boostSpendRef.current);

  const prayerState = usePrayerState(
    premium.limits.coinMultiplier,
    combinedXpMultiplier,
    boosts.xpMultiplier,
    boosts.coinBonus,
    prayerConfig,
  );

  // Wire boost refs to prayerState (useBoosts reads these via ref on user action)
  boostCoinsRef.current = prayerState.coins;
  boostSpendRef.current = (amount: number, _reason: string) => prayerState.spendCoins(amount);
  const challengesHook = useChallenges();
  const [showPaywall, setShowPaywall] = useState(false);
  const [paywallReason, setPaywallReason] = useState<'garden_limit' | 'premium_tree' | 'settings' | 'insights' | 'dhikr_library' | 'reflection_archive' | 'general'>('general');
  const [showDhikrNudge, setShowDhikrNudge] = useState(false);
  const [showQibla, setShowQibla] = useState(false);
  const [qiblaSeen, setQiblaSeen] = useState(true); // default true so the pulse never flashes before load

  // Load the one-time Qibla-seen flag (drives the attention pulse).
  useEffect(() => {
    AsyncStorage.getItem('@GrowPray:qiblaSeen').then((v) => {
      setQiblaSeen(v === 'true');
    }).catch(() => setQiblaSeen(true));
  }, []);

  const openQibla = useCallback(() => {
    setShowQibla(true);
    if (!qiblaSeen) {
      setQiblaSeen(true);
      AsyncStorage.setItem('@GrowPray:qiblaSeen', 'true').catch(() => {});
    }
  }, [qiblaSeen]);

  // ── First-run tutorial ──────────────────────────────────────────────────────
  const tutorial = useTutorial();
  // Use window metrics directly (not the hook) since AppInner renders the provider.
  const insets = initialWindowMetrics?.insets ?? { top: 44, bottom: 34, left: 0, right: 0 };
  const tutorialTriggeredRef = useRef(false);

  // Approximate screen rects for each tutorial target (robust, no deep refs).
  const rectForStep = useCallback((id: string): TutorialRect | null => {
    const { width: SW, height: SH } = Dimensions.get('window');
    const top = insets.top;
    const bottom = insets.bottom;
    switch (id) {
      case 'garden':
        return null; // centered caption
      case 'qibla':
        return { x: 8, y: top + 2, width: 48, height: 50 };
      case 'settings':
        return { x: SW - 66, y: top + 2, width: 56, height: 50 };
      case 'stats':
        return { x: SW * 0.16, y: top + 2, width: SW * 0.68, height: 46 };
      case 'prayerBar':
        return { x: 20, y: SH - bottom - 195, width: SW - 40, height: 98 };
      case 'tabs':
        return { x: 20, y: SH - bottom - 70, width: SW - 40, height: 56 };
      default:
        return null;
    }
  }, [insets.top, insets.bottom]);

  const tutorialRect = tutorial.active && tutorial.currentStep
    ? rectForStep(tutorial.currentStep.id)
    : null;

  // Start the tour once the garden is visible for a user who hasn't seen it.
  useEffect(() => {
    if (showOnboarding !== false) return;       // still onboarding/loading
    if (showPreparing) return;                   // wait for garden reveal
    if (!tutorial.completedLoaded) return;
    if (tutorialTriggeredRef.current) return;
    if (tutorial.hasCompleted()) return;
    tutorialTriggeredRef.current = true;
    const t = setTimeout(() => tutorial.start(), 650);
    return () => clearTimeout(t);
  }, [showOnboarding, showPreparing, tutorial.completedLoaded]);

  // Garden state hook - organic tile recovery based on XP
  // Free users capped at limits.maxGridSize; premium gets full MAX_GRID_SIZE
  const gardenState = useGardenState(prayerState.xp, prayerState.coins, (amount) => {
    prayerState.spendCoins(amount);
  }, premium.limits.maxGridSize, restSpans, prayerState.stateLoaded);

  // Stable refs for callbacks that need latest state without re-creating closures
  const gardenStateRef = useRef(gardenState);
  gardenStateRef.current = gardenState;
  const earnCoinsRef = useRef(prayerState.earnCoins);
  earnCoinsRef.current = prayerState.earnCoins;

  // Clean up choppingTrees only after gardenData confirms the removal is committed.
  // This prevents the flash where choppingTrees loses a key before isDeadTreeRemoved
  // returns true, which would briefly re-show the static dead tree.
  useEffect(() => {
    if (choppingTrees.size === 0) return;
    setChoppingTrees(prev => {
      if (prev.size === 0) return prev;
      const next = new Set(prev);
      let changed = false;
      for (const key of prev) {
        const [r, c] = key.split(',').map(Number);
        if (gardenState.isDeadTreeRemoved(r, c)) {
          next.delete(key);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [gardenState.isDeadTreeRemoved]);

  // Mark app as fully ready once loading overlay has completely faded out
  useEffect(() => {
    if (!isReady || gardenState.loading || !prayerState.stateLoaded || appFullyReady) return;
    const elapsed = Date.now() - appMountTime.current;
    const delay = Math.max(0, MIN_SPLASH_MS - elapsed) + 400 + 300; // fade (400ms) + buffer (300ms)
    const t = setTimeout(() => setAppFullyReady(true), delay);
    return () => clearTimeout(t);
  }, [isReady, gardenState.loading, prayerState.stateLoaded, appFullyReady]);

  // Prompt user when garden is ready to expand (opt-in, with delay to prevent rapid re-triggering)
  // Guard against loading: never show while AsyncStorage load is in progress
  // If user dismissed the prompt, don't auto-show again until a new expansion tier is reached
  useEffect(() => {
    if (!appFullyReady || gardenState.loading || !gardenState.canExpand || showExpansionModal || expansionDismissed) return;
    const timer = setTimeout(() => {
      setShowExpansionModal(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // Ready for another size already? Let the new ground finish arriving first.
    }, Math.max(500, gardenGrewAt.current + 5200 - Date.now()));
    return () => clearTimeout(timer);
  }, [appFullyReady, gardenState.loading, gardenState.canExpand, showExpansionModal, expansionDismissed]);

  // Reset dismissal flag when a new expansion tier becomes available
  const lastDismissedSizeRef = useRef<number | null>(null);
  useEffect(() => {
    if (gardenState.canExpand && gardenState.pendingGridSize !== lastDismissedSizeRef.current) {
      setExpansionDismissed(false);
    }
  }, [gardenState.canExpand, gardenState.pendingGridSize]);

  // The ground coming back. It answers the prayer's own sound a third of a second
  // later and plays once, however many tiles changed. Opening the app also
  // arrives here, as every tile goes from nothing to its real state, so nothing
  // sounds until the garden has settled.
  const groundCanSoundRef = useRef(false);
  useEffect(() => {
    if (!prayerState.stateLoaded || gardenState.loading) return;
    const t = setTimeout(() => { groundCanSoundRef.current = true; }, 1500);
    return () => clearTimeout(t);
  }, [prayerState.stateLoaded, gardenState.loading]);
  useEffect(() => {
    if (gardenState.pendingTransitions.length > 0 && groundCanSoundRef.current) playSound('ground', 350);
  }, [gardenState.pendingTransitions]);

  // Clear tile transitions after animations complete (~2s max stagger + animation time)
  useEffect(() => {
    if (gardenState.pendingTransitions.length > 0) {
      const timer = setTimeout(() => gardenState.clearTransitions(), 2500);
      return () => clearTimeout(timer);
    }
  }, [gardenState.pendingTransitions]);

  // Consistency multiplier: record perfect day when all 5 prayers are completed
  useEffect(() => {
    // Wait for the saved run: counting on from an unloaded 0 overwrote it with 1.
    if (!consistency.loaded || !prayerState.recordDay) return;
    if (prayerState.completedPrayers.size === 5) {
      consistency.recordPerfectDay(prayerState.recordDay).then(result => {
        // Null when this day was counted already, as on reopening the app.
        if (!result) return;
        // After the reward toast, as the streak milestone has always waited.
        celebrate({ kind: 'perfectDay', run: result.after, coins: COINS_ALL_FIVE_BONUS }, 1800);
        const bonus = bonusReached(result.before, result.after);
        if (bonus) celebrate({ kind: 'bonus', days: bonus.days, multiplier: bonus.multiplier }, 1800);
      }).catch(() => {});
    }
  }, [prayerState.completedPrayers.size, prayerState.recordDay, consistency.loaded]);

  // Consistency multiplier: reset when prayers are missed (after freeze resolution)
  useEffect(() => {
    if (!prayerState.stateLoaded || !consistency.loaded) return;
    if (prayerState.missedPrayers.length > 0) return; // wait until freeze resolution
    // All-prayer freeze protects the consistency multiplier - skip reset for this render
    if (allFreezeUsedTodayRef.current) {
      allFreezeUsedTodayRef.current = false;
      if (prayerState.recordDay) consistency.preservePerfectDays(prayerState.recordDay);
      return;
    }
    const anyBroken = Object.values(prayerState.streaks).some(s => s === 0);
    if (anyBroken && consistency.perfectDays > 0) {
      consistency.resetPerfectDays();
    }
  }, [prayerState.stateLoaded, prayerState.missedPrayers.length, prayerState.streaks, consistency.loaded]);

  // Animate plant modal on visibility change
  useEffect(() => {
    if (plantTarget !== null) {
      plantModalScale.setValue(0.85);
      plantModalOpacity.setValue(0);
      Animated.parallel([
        Animated.spring(plantModalScale, {
          toValue: 1,
          tension: 100,
          friction: 10,
          useNativeDriver: true,
        }),
        Animated.timing(plantModalOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [plantTarget]);

  // Animate skip modal on visibility change
  useEffect(() => {
    if (skipTileTarget !== null) {
      skipModalScale.setValue(0.85);
      skipModalOpacity.setValue(0);
      Animated.parallel([
        Animated.spring(skipModalScale, {
          toValue: 1,
          tension: 100,
          friction: 10,
          useNativeDriver: true,
        }),
        Animated.timing(skipModalOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [skipTileTarget]);

  // Handle tile tap (recovering tiles → show skip modal)
  const [banner, setBanner] = useState<{ text: string; icon: ImageSourcePropType } | null>(null);
  const bannerAnim = useRef(new Animated.Value(0)).current;
  const flashBanner = useCallback((text: string, icon: ImageSourcePropType) => {
    setBanner({ text, icon });
    bannerAnim.setValue(0);
    Animated.sequence([
      Animated.timing(bannerAnim, { toValue: 1, duration: 380, useNativeDriver: true }),
      Animated.delay(2800),
      Animated.timing(bannerAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
    ]).start(({ finished }) => { if (finished) setBanner(null); });
  }, []);

  const handleTilePress = useCallback((row: number, col: number, state: TileState) => {
    if (state === 'recovering') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (gardenStateRef.current.isFaded(row, col)) {
        flashBanner('This part has faded. Every prayer brings some back.', ICON_SEEDLING);
        return;
      }
      setTimeout(() => {
        setSkipTileTarget({ row, col });
      }, 75);
    }
  }, []);

  // A dead tree was tapped while another is already being felled. GardenScene
  // has already flashed and sounded the rejection; this names the rule, since
  // "that didn't work" and "you can only do one at a time" are different
  // messages and only the second one teaches anything.
  const handleChopBusy = useCallback(() => {
    setChopBusyNotice(true);
  }, []);

  // Handle dead tree tap (on recovering tiles → start chopping animation)
  const handleDeadTreePress = useCallback((row: number, col: number) => {
    // Only allow one tree to be chopped at a time
    if (choppingTrees.size > 0) return;
    const key = `${row},${col}`;
    setChoppingTrees(prev => new Set(prev).add(key));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, [choppingTrees]);

  // Called when chopping animation completes
  const handleChoppingComplete = useCallback(async (row: number, col: number) => {
    // Use refs to avoid re-creating this callback when gardenState/prayerState change
    const reward = await gardenStateRef.current.removeDeadTree(row, col);
    if (reward > 0) {
      earnCoinsRef.current(reward, 'dead_tree_removal');
      playSound('coins');
    }
    // choppingTrees cleanup is handled by the useEffect watching gardenState.isDeadTreeRemoved,
    // which fires only after gardenData is committed - eliminating the race condition.
  }, []);

  // Handle recovered tile tap (where dead tree was removed → offer to plant)
  const handlePlantPress = useCallback((row: number, col: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTimeout(() => {
      setPlantTarget({ row, col });
    }, 75);
  }, []);

  // Handle planted tree tap → offer to remove
  const handlePlantedTreePress = useCallback((row: number, col: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTimeout(() => {
      setRemoveTreeTarget({ row, col });
    }, 75);
  }, []);

  // Handle hold-to-move drag drop → relocate/swap the planted tree.
  // Pickup + success/error haptics are fired inside GardenScene. Returns the
  // commit result so the caller can keep the lifted "ghost" on screen until the
  // move is actually persisted (the tree either lands on the new tile or snaps
  // back - it can never vanish). Uses the ref so the callback stays stable.
  const handleMoveTree = useCallback(async (fromRow: number, fromCol: number, toRow: number, toCol: number): Promise<boolean> => {
    const moved = await gardenStateRef.current.movePlantedTree(fromRow, fromCol, toRow, toCol);
    if (!moved) return false;

    // Highlights are keyed by tile, so a move would otherwise leave the mark
    // behind on the tile - and after a swap it would be highlighting a tree the
    // user never picked. Exchanging membership of the two keys is right for both
    // cases: a swap sends each tree to the other tile, and a move onto empty
    // ground simply carries the mark along with the tree.
    const fromKey = `${fromRow},${fromCol}`;
    const toKey = `${toRow},${toCol}`;
    setSelectedTrees(prev => {
      if (!prev.has(fromKey) && !prev.has(toKey)) return prev;
      const hadFrom = prev.has(fromKey);
      const hadTo = prev.has(toKey);
      const next = new Set(prev);
      next.delete(fromKey);
      next.delete(toKey);
      if (hadFrom) next.add(toKey);
      if (hadTo) next.add(fromKey);
      return next;
    });
    return true;
  }, []);

  // Refs for stable callbacks (avoid re-creating on every state change)
  const plantTargetRef = useRef(plantTarget);
  plantTargetRef.current = plantTarget;
  const challengesRef = useRef(challengesHook);
  challengesRef.current = challengesHook;
  const prayerXpRef = useRef(prayerState.xp);
  prayerXpRef.current = prayerState.xp;

  // Handle plant confirmation from PlantTreeModal - stable callback via refs
  const handlePlantConfirm = useCallback(async (selectedTreeType: string) => {
    const target = plantTargetRef.current;
    if (target) {
      const canUse = await gardenStateRef.current.useTreeFromInventory(selectedTreeType);
      if (canUse) {
        const success = await gardenStateRef.current.plantTree(
          target.row, target.col, selectedTreeType, prayerXpRef.current
        );
        if (success) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          playSound('planted');
          challengesRef.current.recordTreePlanted();
          plantSeqRef.current += 1;
          setJustPlantedTile({ row: target.row, col: target.col, seq: plantSeqRef.current });
        }
      }
    }
    setPlantTarget(null);
  }, []);

  // Stable close handler
  const handlePlantClose = useCallback(() => setPlantTarget(null), []);

  // Handle opening shop from plant modal
  const handleOpenShopFromPlant = useCallback(() => {
    setPlantTarget(null);
    setActiveTab('shop');
  }, []);

  // Handle shop tree purchase
  const handlePurchaseTree = useCallback(async (treeId: string): Promise<boolean> => {
    const item = TREE_CATALOG.find(t => t.id === treeId);
    if (!item) return false;
    return gardenState.purchaseTree(treeId, item.price);
  }, [gardenState]);

  // The set of missed prayers already dealt with. Per set rather than once per
  // launch: the app can stay open for days, and each morning is judged afresh.
  const resolvedMissedRef = useRef<string[] | null>(null);

  // Handle streak freeze purchase
  const handlePurchaseFreeze = useCallback(async (cost: number): Promise<boolean> => {
    if (prayerState.coins < cost) return false;
    prayerState.spendCoins(cost);
    const updated = freezeCount + 1;
    setFreezeCount(updated);
    try {
      await AsyncStorage.setItem('@GrowPray:freezeInventory', JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to save freeze inventory:', e);
    }
    return true;
  }, [prayerState, freezeCount]);

  // Handle IAP coin purchase - routes through RevenueCat / App Store.
  // `productId` is the App Store product identifier (e.g. growpray_coins_500);
  // `coinAmount` is the trusted amount from COIN_PACKAGES to credit on success.
  const handlePurchaseCoins = useCallback(async (productId: string, coinAmount: number): Promise<boolean> => {
    try {
      const purchased = await premium.purchaseCoins(productId);
      if (!purchased) return false; // cancelled or failed - credit nothing
      await prayerState.earnCoins(coinAmount, `iap_${productId}`);
      return true;
    } catch (e) {
      console.error('Failed to process coin purchase:', e);
      return false;
    }
  }, [premium, prayerState]);

  // ─── Challenges wrappers ──────────────────────────────────────────────────
  // Wrap prayer toggle to also track challenge progress
  /**
   * Show the dhikr suggestion only if it's genuinely worth showing.
   *
   * Silent no-op in every rejected case - the point is that the user should not
   * be able to feel a rule being applied, only that the prompt turns up
   * occasionally rather than after every prayer.
   */
  const maybeShowDhikrNudge = useCallback(async () => {
    try {
      // 1. Already done dhikr today - there is nothing to suggest.
      const streakRaw = await AsyncStorage.getItem(DHIKR_STREAK_KEY_READONLY);
      if (streakRaw) {
        const streak = JSON.parse(streakRaw);
        if (streak?.lastDate === dhikrDayKey()) return;
      }

      // 2. Too soon since the last nudge.
      const lastRaw = await AsyncStorage.getItem(DHIKR_NUDGE_KEY);
      const last = lastRaw ? parseInt(lastRaw, 10) : 0;
      if (last && Date.now() - last < DHIKR_NUDGE_MIN_HOURS * 60 * 60 * 1000) return;

      // 3. Past the cooldown, still only sometimes - so it never becomes a
      //    predictable "every Fajr" fixture the user tunes out.
      if (Math.random() > DHIKR_NUDGE_CHANCE) return;

      await AsyncStorage.setItem(DHIKR_NUDGE_KEY, String(Date.now()));
      setTimeout(() => setShowDhikrNudge(true), 1600);
    } catch {
      // Non-critical - if storage fails, simply don't nudge.
    }
  }, []);

  const handleTogglePrayerWithChallenges = useCallback(async (prayer: string, opts?: { trusted?: boolean }) => {
    const wasCompleted = prayerState.completedPrayers.has(prayer);
    const status = prayerState.getPrayerWindowStatus(prayer);
    const isOnTime = !!opts?.trusted || status === 'active';

    // Execute prayer toggle - bypass time-window if debug mode is on
    let outcome: 'completed' | 'uncompleted' | null;
    if (__DEV__ && debugPrayersUnlocked) {
      await prayerState.debugTogglePrayer(prayer);
      outcome = wasCompleted ? 'uncompleted' : 'completed';
    } else {
      outcome = await prayerState.togglePrayerCompleted(prayer, opts);
    }

    // The tap changed nothing - a second tap on a logged prayer (un-logging is
    // dev-only), or a window that closed between render and tap. Challenge
    // progress must not move either: before this check, re-tapping a logged
    // prayer ran the "undo" branch below and wound the day's challenges back.
    if (!outcome) return;

    // Distinct prayers completed today AFTER this toggle. `completedPrayers` in
    // this closure is the pre-toggle set, so add/subtract the one we just changed.
    // This drives the "all 5" challenge off real distinct prayers, not raw taps.
    const distinctCompletedToday = wasCompleted
      ? Math.max(0, prayerState.completedPrayers.size - 1)
      : prayerState.completedPrayers.size + 1;

    // Update challenges
    if (outcome === 'uncompleted') {
      challengesHook.undoPrayerCompletion(prayer, isOnTime, distinctCompletedToday);
    } else {
      challengesHook.recordPrayerCompletion(prayer, isOnTime, distinctCompletedToday);
      // Gentle, dismissible nudge to continue with dhikr. Never blocks
      // completion, and heavily rate-limited - see maybeShowDhikrNudge.
      maybeShowDhikrNudge();
    }
  }, [prayerState, challengesHook, debugPrayersUnlocked, maybeShowDhikrNudge]);

  // A tap on the prayer bar. A prayer whose window has closed can still be
  // logged, but only as made up - and since a log cannot be undone, it asks
  // first and says plainly what that means.
  const handlePrayerTap = useCallback((prayer: string) => {
    const alreadyLogged = prayerState.completedPrayers.has(prayer) || prayerState.madeUpPrayers.has(prayer);
    if (!alreadyLogged && !debugPrayersUnlocked && prayerState.getPrayerWindowStatus(prayer) === 'missed') {
      Alert.alert(
        `Log ${prayer} as made up?`,
        `Its time has passed, so this won't count towards your ${prayer} streak. A made-up prayer earns ${XP_MADE_UP} XP.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Log as made up', onPress: () => { prayerState.logMadeUpPrayer(prayer); } },
        ],
      );
      return;
    }
    handleTogglePrayerWithChallenges(prayer);
  }, [prayerState, debugPrayersUnlocked, handleTogglePrayerWithChallenges]);

  // Claim challenge reward → credit coins
  const handleClaimChallengeReward = useCallback(async (challengeId: ChallengeId) => {
    const reward = await challengesHook.claimReward(challengeId);
    if (reward > 0) {
      // Sounded here rather than on the button so it only fires when a reward
      // was genuinely credited - a double-tap that claims nothing stays silent.
      playSound('coins');
      await prayerState.earnCoins(reward, `challenge_${challengeId}`);
    }
  }, [challengesHook, prayerState]);

  // ─── Debug: random garden generator (dev only, never shipped) ───────────
  // Rolls a fresh garden for App Store screenshots. Premium is granted first
  // so the larger sizes aren't clamped by the free grid cap. The generator
  // sets XP itself (it has to land just under the expansion gate - see the
  // note in useGardenState), so it takes the setter rather than a value.
  // Purely a data write, so "Reset All Progress" cleans it up afterwards.
  // ─── Debug: edit display name (dev only, never shipped) ─────────────────
  // The name is normally only ever entered once, during onboarding. This
  // lets it be corrected/changed without replaying the whole onboarding flow.
  const handleEditName = useCallback(() => {
    Alert.prompt(
      'Edit Name',
      'This is the name used in "Assalamu alaikum, {name}" at the top of the garden.',
      async (text) => {
        const trimmed = (text || '').trim();
        setUserName(trimmed || null);
        if (trimmed) await AsyncStorage.setItem('@JannahGarden:userName', trimmed);
        else await AsyncStorage.removeItem('@JannahGarden:userName');
      },
      'plain-text',
      userName || '',
    );
  }, [userName]);

  const handleGenerateGarden = useCallback(async () => {
    if (!premium.isPremium) await premium.togglePremiumDebug();
    const { gridSize, treeCount } = await gardenState.debugGenerateGarden(
      prayerState.debugSetXP,
      { size: genSize, density: genDensity },
    );
    setLastGeneratedGarden({ gridSize, treeCount });
    setShowDebugModal(false);
  }, [premium, prayerState, gardenState, genSize, genDensity]);

  // ─── Debug: keep prayer highlights in step with a forced sky (dev only) ──
  // Forcing the sky to night while Dhuhr sits highlighted as the active prayer
  // looks obviously wrong in a screenshot. When (and only when) the sky is
  // overridden, pick a prayer that belongs to that half of the day and drive
  // the highlights from it. Null override = real clock, untouched.
  const debugPrayerView = useMemo(() => {
    if (!__DEV__ || debugDayOverride === null) return null;
    return debugDayOverride
      ? { active: 'Dhuhr', next: 'Asr' }      // daytime
      : { active: 'Maghrib', next: 'Isha' };  // night
  }, [debugDayOverride]);

  const displayNextPrayer = debugPrayerView ? debugPrayerView.next : prayerState.nextPrayer;

  // Everything that isn't the forced-active prayer reports 'upcoming' rather
  // than 'missed' - a row of red "missed" rings is not what these screenshots
  // are for. Genuinely completed prayers still win, since the bar checks
  // completedPrayers before calling this.
  const displayGetPrayerWindowStatus = useCallback(
    (prayer: string): 'active' | 'missed' | 'upcoming' => {
      if (!debugPrayerView) return prayerState.getPrayerWindowStatus(prayer);
      return prayer === debugPrayerView.active ? 'active' : 'upcoming';
    },
    [debugPrayerView, prayerState],
  );

  // Stable callbacks for modals (prevents re-renders via React.memo)
  const closeSettings = useCallback(() => setActiveTab('garden'), []);
  const openPaywallFromSettings = useCallback(() => {
    setPaywallReason('general');
    setShowPaywall(true);
  }, []);
  const noopResetProgress = useCallback(() => {}, []);

  // When any fullscreen modal is open, freeze the garden to free the JS thread
  // Anything that covers the garden. Everything here must be listed, not just
  // the heavy screens: this now also gates touch on the garden, and a modal
  // missing from the list leaves live pan/pinch handlers underneath it.
  // Leaving the garden tab is a deliberate, lasting switch - unlike a modal,
  // which can flicker open/closed. GardenScene debounces its hide by 80ms to
  // ride out those flickers, but the tab pages sit on a translucent background,
  // so during that 80ms the garden stayed visible THROUGH the new page and then
  // snapped away - the "flash". Tell the scene to skip the debounce for this
  // case so the garden is gone on the same frame the page appears.
  const isOffGardenTab = activeTab !== 'garden';

  const isAnyModalOpen = showPaywall || showRestModal || showExpansionModal || showMultiplierModal || confirmBulkRemove
    || removeTreeTarget !== null || isOffGardenTab;

  // Load freeze inventory from storage (migrates old { single, all } format to a single count)
  useEffect(() => {
    AsyncStorage.getItem('@GrowPray:freezeInventory').then((val) => {
      if (val) {
        try {
          const parsed = JSON.parse(val);
          if (typeof parsed === 'number') {
            setFreezeCount(parsed);
          } else if (typeof parsed === 'object' && parsed !== null) {
            // Migrate old { single, all } format
            setFreezeCount((parsed.single || 0) + (parsed.all || 0));
          }
        } catch (e) {
          console.error('Failed to load freeze inventory:', e);
        }
      }
    }).catch(() => {}).finally(() => setFreezeInventoryLoaded(true));
  }, []);

  // ── Premium: 3 free streak freezes each calendar month ──────────────────────
  //
  // The paywall, the store listing and PREMIUM_LIMITS have all promised these
  // since launch, and nothing ever granted them. They arrive on the first open
  // of each month while Premium is active (a trial counts), and straight away
  // when someone subscribes mid-session - hence keying the check on isPremium
  // rather than running it once.
  useEffect(() => {
    if (!appFullyReady || !freezeInventoryLoaded || premium.loading) return;
    if (monthlyFreezesCheckedFor === premium.isPremium) return;
    let cancelled = false;
    (async () => {
      try {
        const grant = premium.limits.monthlyFreeFreezes;
        if (premium.isPremium && grant > 0) {
          const now = new Date();
          const lastGrant = await AsyncStorage.getItem(PREMIUM_FREEZE_GRANT_KEY);
          if (monthlyFreezesDue(lastGrant, now)) {
            const updated = freezeCountRef.current + grant;
            // One write for both, so a crash cannot leave the month marked as
            // granted with no freezes added.
            await AsyncStorage.multiSet([
              ['@GrowPray:freezeInventory', JSON.stringify(updated)],
              [PREMIUM_FREEZE_GRANT_KEY, monthKey(now)],
            ]);
            if (cancelled) return;
            freezeCountRef.current = updated;
            setFreezeCount(updated);
            flashBanner(`Premium: ${grant} streak freezes added for this month.`, SINGLE_FREEZE_ICON);
          }
        }
      } catch (e) {
        console.error('Failed to grant monthly freezes:', e);
      } finally {
        if (!cancelled) setMonthlyFreezesCheckedFor(premium.isPremium);
      }
    })();
    return () => { cancelled = true; };
  }, [appFullyReady, freezeInventoryLoaded, premium.loading, premium.isPremium, monthlyFreezesCheckedFor]);

  // ── The streak freeze onboarding gives everyone ─────────────────────────────
  // Waits for the monthly check above, so the two never write the count at once.
  const starterFreezeAdded = useRef(false);
  useEffect(() => {
    if (!appFullyReady || showOnboarding !== false || !freezeInventoryLoaded || monthlyFreezesCheckedFor === null) return;
    if (monthlyFreezesCheckedFor !== premium.isPremium) return;
    (async () => {
      try {
        const [pending, given] = await Promise.all([
          AsyncStorage.getItem(STARTER_FREEZE_PENDING_KEY), AsyncStorage.getItem(STARTER_FREEZE_GIVEN_KEY),
        ]);
        // Given once per phone, even if onboarding is replayed.
        if (pending !== '1' || given === 'true' || starterFreezeAdded.current) return;
        starterFreezeAdded.current = true;
        const updated = freezeCountRef.current + 1;
        freezeCountRef.current = updated;
        setFreezeCount(updated);
        await AsyncStorage.multiSet([
          ['@GrowPray:freezeInventory', JSON.stringify(updated)],
          [STARTER_FREEZE_GIVEN_KEY, 'true'],
          [STARTER_FREEZE_PENDING_KEY, '0'],
        ]);
      } catch (e) {
        console.error('Failed to add the starter freeze:', e);
      }
    })();
  }, [appFullyReady, showOnboarding, freezeInventoryLoaded, monthlyFreezesCheckedFor, premium.isPremium]);

  // Auto-consume freeze when missed prayers detected - fires after loading screen is gone
  useEffect(() => {
    if (!appFullyReady || !prayerState.stateLoaded) return;
    // Wait until this month's Premium freezes have been checked. Otherwise a
    // subscriber opening on the 1st with a missed prayer and an empty inventory
    // lost the streak a moment before the freezes that would have saved it arrived.
    if (monthlyFreezesCheckedFor === null) return;
    if (prayerState.missedPrayers.length === 0) return;
    if (resolvedMissedRef.current === prayerState.missedPrayers) return;
    resolvedMissedRef.current = prayerState.missedPrayers;

    const protectable = prayerState.missedPrayers.filter(p => (prayerState.streaks[p] || 0) > 0);

    if (protectable.length === 0) {
      // Nothing worth protecting - resolve immediately with no freeze
      prayerState.resolveStreakFreeze([]);
      return;
    }

    if (freezeCount > 0) {
      // Consume one freeze and protect all missed prayers silently
      allFreezeUsedTodayRef.current = true;
      const updated = freezeCount - 1;
      setFreezeCount(updated);
      AsyncStorage.setItem('@GrowPray:freezeInventory', JSON.stringify(updated));
      const missed = [...prayerState.missedPrayers];
      prayerState.resolveStreakFreeze(missed);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const span = prayerState.missedSpan;
      freezeCelebratedRef.current = true;
      celebrate({
        kind: 'freezeSaved',
        missed,
        wholeDays: span ? Math.max(0, span.to - span.from - 1) : 0,
        freezesLeft: updated,
        streaks: { ...prayerState.streaks },
      });
      if (span) {
        AsyncStorage.getItem(FREEZE_LOG_KEY).then((raw) => {
          const log = raw ? JSON.parse(raw) : {};
          const merged = mergeFreezeLog(log, freezeCoverage(span.from, span.to, missed), span.to);
          return AsyncStorage.setItem(FREEZE_LOG_KEY, JSON.stringify(merged));
        }).catch(() => {});
      }
    } else {
      // No freezes - let streaks break silently
      prayerState.resolveStreakFreeze([]);
    }
  }, [appFullyReady, prayerState.stateLoaded, prayerState.missedPrayers, freezeCount, monthlyFreezesCheckedFor]);

  // A streak milestone (7, 30 or 100 days) is noticed in usePrayerState.
  useEffect(() => {
    const m = prayerState.milestonePopup;
    if (!m.visible) return;
    celebrate({ kind: 'streak', prayer: m.prayer, days: m.streak, coins: m.bonus });
    prayerState.hideMilestonePopup();
  }, [prayerState.milestonePopup.visible]);

  // A tree reaching its last stage. Only a rise in XP counts, and only for a
  // tree on healthy ground: a withering one is not shown as flourishing.
  const flourishXpRef = useRef<number | null>(null);
  useEffect(() => {
    if (!prayerState.stateLoaded || gardenState.loading) return;
    const previous = flourishXpRef.current;
    flourishXpRef.current = prayerState.xp;
    if (previous === null) return;
    const planted = gardenState.gardenData.plantedTrees;
    const grown = newlyFlourished(planted, previous, prayerState.xp).filter(([key]) => {
      const [row, col] = key.split(',').map(Number);
      return gardenState.getTileState(row, col) === 'recovered';
    });
    if (grown.length === 0) return;
    celebrate({ kind: 'flourished', treeType: grown[0][1], trees: Object.keys(planted).length }, 1800);
  }, [prayerState.xp, prayerState.stateLoaded, gardenState.loading]);

  // The niyyah from onboarding: a line in the garden, a word in the weekly
  // recap, and a screen of its own when its thirty days are done.
  const [niyyah, setNiyyah] = useState<Niyyah | null>(null);
  useEffect(() => {
    if (showOnboarding !== false) return;
    AsyncStorage.getItem(NIYYAH_KEY).then(raw => setNiyyah(readNiyyah(raw))).catch(() => {});
  }, [showOnboarding]);
  const niyyahToday = dayNumberFromDateString(prayerState.recordDay);
  const niyyahLine = niyyah && niyyahToday !== null ? gardenLine(niyyah, niyyahToday) : null;
  const renewNiyyah = useCallback(() => {
    setNiyyah(old => {
      if (!old) return old;
      const next = { ...old, plantedAt: Date.now() };
      AsyncStorage.setItem(NIYYAH_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  // Once a session, after the freeze step has had its say: "welcome back"
  // after a whole day away, and last week's recap in the week after it.
  const sessionCelebrationsRef = useRef(false);
  useEffect(() => {
    if (sessionCelebrationsRef.current) return;
    if (!appFullyReady || !prayerState.stateLoaded || showOnboarding !== false || showPreparing) return;
    if (!prayerState.recordDay || monthlyFreezesCheckedFor === null) return;
    if (prayerState.missedPrayers.length > 0) return; // the freeze step goes first
    // A moment's grace: the missed-prayer check runs just after the day is known.
    const timer = setTimeout(async () => {
      if (sessionCelebrationsRef.current) return;
      sessionCelebrationsRef.current = true;
      try {
        const today = dayNumberFromDateString(prayerState.recordDay);
        if (today === null) return;
        const [timingRaw, freezeRaw, restRaw, restHistoryRaw, welcomedFor, recapShown, niyyahRaw, niyyahDoneFor] = await Promise.all([
          AsyncStorage.getItem(PRAYER_TIMING_LOG_KEY),
          AsyncStorage.getItem(FREEZE_LOG_KEY),
          AsyncStorage.getItem(REST_PERIOD_KEY),
          AsyncStorage.getItem(REST_HISTORY_KEY),
          AsyncStorage.getItem(WELCOMED_FOR_KEY),
          AsyncStorage.getItem(RECAP_SHOWN_KEY),
          AsyncStorage.getItem(NIYYAH_KEY),
          AsyncStorage.getItem(NIYYAH_DONE_KEY),
        ]);
        const rests = restSpansFromStorage(restRaw, restHistoryRaw);
        const input = {
          history: prayerState.prayerHistory,
          timing: timingRaw ? JSON.parse(timingRaw) : {},
          freezes: freezeRaw ? JSON.parse(freezeRaw) : {},
          isRestDay: (day: number) => isDayExcused(day, rests),
        };
        const backFrom = welcomeBackDue(input, today, welcomedFor);
        if (backFrom) {
          await AsyncStorage.setItem(WELCOMED_FOR_KEY, backFrom);
          if (!freezeCelebratedRef.current) {
            const next = prayerState.nextPrayer;
            const time = next && prayerState.timings?.[next as keyof typeof prayerState.timings];
            celebrate({
              kind: 'welcomeBack',
              streaksKept: Object.values(prayerState.streaks).some(n => n > 0),
              nextPrayer: next,
              nextTime: time ? formatTime12h(String(time)) : null,
            });
          }
        }
        const intention = readNiyyah(niyyahRaw);
        const recap = recapDue(input, today, recapShown);
        if (recap) {
          await AsyncStorage.setItem(RECAP_SHOWN_KEY, recap.endKey);
          // Straight after "welcome back", a recap of the week away would only sting.
          if (!backFrom) {
            celebrate({
              kind: 'weekRecap',
              recap,
              bestStreak: Math.max(0, ...Object.values(prayerState.streaks)),
              trees: Object.keys(gardenState.gardenData.plantedTrees).length,
              niyyah: intention && recapNiyyah(intention, input, recap.endKey),
            });
          }
        }
        // Not on the day someone comes back: "welcome back" is enough for one visit.
        if (intention && !backFrom && niyyahDue(intention, today, niyyahDoneFor)) {
          await AsyncStorage.setItem(NIYYAH_DONE_KEY, String(intention.plantedAt));
          const from = plantedDay(intention);
          celebrate({
            kind: 'niyyah',
            text: intention.text,
            line: keptLine(intention.goalId, keptBetween(input, from, from + NIYYAH_DAYS - 1)),
            stage: treeStageIndex(prayerState.xp),
          });
        }
      } catch (e) {
        console.error('Celebration check failed:', e);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [appFullyReady, prayerState.stateLoaded, showOnboarding, showPreparing, prayerState.recordDay, monthlyFreezesCheckedFor, prayerState.missedPrayers.length]);

  const [showFullGarden, setShowFullGarden] = useState(false);
  // Shows the next celebration once nothing else needs the screen.
  const celebrationsBlocked = !appFullyReady || showOnboarding !== false || showPreparing || tutorial.active
    || showPaywall || showRestModal || showExpansionModal || showMultiplierModal || showFullGarden || plantTarget !== null;
  useEffect(() => {
    if (celebration || celebrationsBlocked || celebrationQueue.length === 0) return;
    const [first, ...rest] = celebrationQueue;
    setCelebrationQueue(rest);
    setCelebration({ item: first, id: Date.now() });
  }, [celebration, celebrationsBlocked, celebrationQueue]);
  // ── A free garden with no ground left ──────────────────────────────────────
  //
  // This is where people first meet the size limit, so it waits until every
  // tile is green, shows them what they grew, and asks once. From then on the
  // way to more room is the small button at the garden's edge.
  const [fullGardenSeen, setFullGardenSeen] = useState<boolean | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(FULL_GARDEN_SEEN_KEY).then((v) => setFullGardenSeen(v === 'true')).catch(() => setFullGardenSeen(true));
  }, []);
  useEffect(() => {
    if (fullGardenSeen !== false || showFullGarden || !gardenState.gardenFull) return;
    if (premium.loading || premium.isPremium || celebration || celebrationsBlocked || celebrationQueue.length > 0 || activeTab !== 'garden') return;
    // After the prayer that filled it has had its own moment.
    const t = setTimeout(() => {
      setFullGardenSeen(true);
      setShowFullGarden(true);
      AsyncStorage.setItem(FULL_GARDEN_SEEN_KEY, 'true').catch(() => {});
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }, 2600);
    return () => clearTimeout(t);
  }, [fullGardenSeen, showFullGarden, gardenState.gardenFull, premium.loading, premium.isPremium, celebration, celebrationsBlocked, celebrationQueue.length, activeTab]);
  // The garden's own sounds, behind every page for as long as the app is open.
  // On until someone turns them off in Settings.
  const { garden: gardenSoundsOn } = useSoundSettings();
  const [appInFront, setAppInFront] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setAppInFront(state === 'active'));
    return () => sub.remove();
  }, []);
  const hearGarden = gardenSoundsOn && appInFront && appFullyReady && showOnboarding === false && !showPreparing;

  const openMoreRoom = useCallback(() => { setPaywallReason('garden_limit'); setShowPaywall(true); }, []);
  const grownTrees = useMemo<GrownTree[]>(() => {
    if (!showFullGarden) return [];
    const middle = Math.floor(MAX_GRID_SIZE / 2);
    const corner = middle - Math.floor(gardenState.gridSize / 2);
    // The tree everyone starts with stands in the middle and has grown since day one.
    const all = { [`${middle},${middle}`]: { type: 'Basic', plantedAtXP: 0 }, ...gardenState.gardenData.plantedTrees };
    return Object.entries(all).map(([key, tree]) => {
      const [row, col] = key.split(',').map(Number);
      return { row: row - corner, col: col - corner, type: tree.type, stage: treeStageIndex(prayerState.xp - tree.plantedAtXP) };
    });
  }, [showFullGarden, gardenState.gridSize, gardenState.gardenData.plantedTrees, prayerState.xp]);

  const closeCelebration = useCallback(() => {
    const kind = celebration?.item.kind;
    setCelebration(null);
    if (kind === 'streak' || kind === 'bonus') reviewPrompt.onHappyMoment('streak-milestone');
  }, [celebration]);

  useEffect(() => {
    AsyncStorage.getItem('@GrowPray:onboardingComplete').then((val) => {
      setShowOnboarding(val !== 'true');
    }).catch(() => setShowOnboarding(true));
  }, []);

  const handleOnboardingComplete = useCallback(() => {
    cameFromOnboarding.current = true;
    // Persist completion against the key App.tsx reads on launch, so onboarding
    // doesn't re-appear on every cold start. (OnboardingScreen writes a legacy
    // key under a different namespace; this is the authoritative one.)
    AsyncStorage.setItem('@GrowPray:onboardingComplete', 'true').catch(() => {});
    // Hide the garden before it first renders - revealed after PreparingScreen
    gardenRevealAnim.setValue(0);
    setShowOnboarding(false);
    setShowPreparing(true);
  }, []);

  // ── Onboarding hand-off: plant the niyyah seed ─────────────────────────────
  // Onboarding writes a pending flag when the user "plants" their intention;
  // we consume it here through the REAL gardenState.plantTree path so the seed
  // exists as an actual sapling when the garden first paints. Tries the four
  // starting cardinal tiles (all recovered from day one) until one takes.
  const niyyahSeedConsumed = useRef(false);
  useEffect(() => {
    if (niyyahSeedConsumed.current) return;
    if (showOnboarding !== false || gardenState.loading) return;
    niyyahSeedConsumed.current = true;
    (async () => {
      try {
        const pending = await AsyncStorage.getItem('@GrowPray:niyyahSeedPending');
        if (pending !== '1') return;
        const c = Math.floor(MAX_GRID_SIZE / 2);
        const spots: [number, number][] = [[c, c + 1], [c + 1, c], [c, c - 1], [c - 1, c]];
        for (const [r, col] of spots) {
          // eslint-disable-next-line no-await-in-loop
          const ok = await gardenState.plantTree(r, col, 'Basic', prayerState.xp);
          if (ok) break;
        }
        await AsyncStorage.removeItem('@GrowPray:niyyahSeedPending');
      } catch {
        // Non-critical: the niyyah record itself is already saved.
      }
    })();
  }, [showOnboarding, gardenState.loading]);

  // ── Onboarding hand-off: mark the first prayer ─────────────────────────────
  // If the user answered "Yes, alhamdulillah" during onboarding, mark that
  // prayer through the real togglePrayerCompleted path (XP, coins, streaks,
  // reward toast) once prayer times have loaded. If the window closed in the
  // meantime (rare), drop the flag quietly - never fake a completion.
  const [pendingFirstPrayer, setPendingFirstPrayer] = useState<{ prayer: string; answeredAt: number | null } | null>(null);
  useEffect(() => {
    if (showOnboarding !== false) return;
    AsyncStorage.getItem('@GrowPray:onboardingPrayerMarked')
      .then((v) => {
        if (!v) return;
        // Current format is { prayer, answeredAt }; builds before this stored
        // the bare prayer name.
        try {
          const parsed = JSON.parse(v);
          if (parsed && typeof parsed.prayer === 'string') {
            setPendingFirstPrayer({
              prayer: parsed.prayer,
              answeredAt: typeof parsed.answeredAt === 'number' ? parsed.answeredAt : null,
            });
            return;
          }
        } catch { /* not JSON - legacy value */ }
        setPendingFirstPrayer({ prayer: v, answeredAt: null });
      })
      .catch(() => {});
  }, [showOnboarding]);
  useEffect(() => {
    if (!pendingFirstPrayer) return;
    if (!prayerState.stateLoaded || !prayerState.timings) return;
    const { prayer: p, answeredAt } = pendingFirstPrayer;
    setPendingFirstPrayer(null);
    AsyncStorage.removeItem('@GrowPray:onboardingPrayerMarked').catch(() => {});
    if (prayerState.completedPrayers.has(p)) return;
    // Onboarding only asks about a prayer whose window is open, and tells the
    // user it has been marked. If they then spend a few minutes on the offer
    // and the window closes, that answer still stands - so a recent answer is
    // honoured without re-checking the window. An old one (the app was left
    // mid-onboarding and reopened hours later) must pass the normal check.
    const age = answeredAt === null ? Infinity : Date.now() - answeredAt;
    const recent = age >= 0 && age < FIRST_PRAYER_TRUST_MS;
    if (!recent && !prayerState.canCompletePrayer(p)) return;
    // Through the same wrapper as a tap on the prayer bar, so challenge
    // progress counts the first prayer too.
    handleTogglePrayerWithChallenges(p, { trusted: recent });
  }, [pendingFirstPrayer, prayerState.stateLoaded, prayerState.timings, prayerState.completedPrayers, handleTogglePrayerWithChallenges]);

  const handleGardenRenderReady = useCallback(() => {
    setGardenRendered(true);
  }, []);

  // Safety valve: first paint is gated on the centre tree image reporting back
  // (see onCenterTreeLoaded in GardenScene). That is the right signal, but it
  // is a single point of failure - if it never arrives, the splash sits there
  // forever and the app is unopenable, with no way in to fix the state that
  // caused it. A very large garden can delay the first layout pass long enough
  // to hit this. Lift the splash regardless after a few seconds: showing a
  // still-settling garden beats showing a splash that never leaves.
  useEffect(() => {
    if (gardenRendered) return;
    const t = setTimeout(() => setGardenRendered(true), 6000);
    return () => clearTimeout(t);
  }, [gardenRendered]);

  const handlePreparingDone = useCallback(() => {
    setShowPreparing(false);
    // Fade the garden in as the PreparingScreen fades out
    Animated.timing(gardenRevealAnim, {
      toValue: 1,
      duration: 600,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, []);
  
  // Hayd Days is started from Settings, but its banner (and the End button)
  // lives on the garden. Send the user there when it begins so they see it
  // take effect. The tab bar stays live throughout, so dhikr, the shop and
  // Settings are all still reachable for the days it runs.
  useEffect(() => {
    if (isResting) setActiveTab('garden');
  }, [isResting]);
  
  // Initialize notifications with prayer timings and completed prayers
  // Ending a rest brings the prayer bar and tab bar back. Both are mounted on
  // `!isResting`, so without this they appeared fully formed on the same frame
  // the state flipped - the banner faded politely and then the whole bottom of
  // the screen snapped in behind it. Fade + lift them into place instead so the
  // return reads as one continuous motion.
  const restChromeReveal = useRef(new Animated.Value(isResting ? 0 : 1)).current;
  useEffect(() => {
    if (isResting) {
      // Reset while unmounted so the next reveal starts from hidden.
      restChromeReveal.setValue(0);
      return;
    }
    Animated.timing(restChromeReveal, {
      toValue: 1,
      duration: 340,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [isResting, restChromeReveal]);

  // The garden's "withering" alerts are timed from the last XP gain. Rest time
  // does not count towards decay, so it must not count towards the alerts
  // either: shift the starting point forward by however much rest has passed.
  const lastXpAt = gardenState.lastXPGainTimestamp;
  const decayClockStart = lastXpAt
    ? lastXpAt + restOverlapMs(lastXpAt, Date.now(), restSpans)
    : lastXpAt;

  const { 
    notificationsEnabled, 
    toggleNotifications,
    cancelPrayerNotification,
    sendTestNotifications,
    reflectionReminderEnabled,
    toggleReflectionReminder,
  } = useNotifications(
    prayerState.timings,
    prayerState.completedPrayers,
    prayerState.deadlines,
    decayClockStart,
    gardenState.totalRecoveredTiles > 0,
    showOnboarding === false,
    prayerState.upcoming,
    dayKeyFromDateString(prayerState.recordDay),
    // During a rest nothing is sent before it ends, but the alerts for after it
    // are booked now, so they come back even if the app is not opened that day.
    restPeriod ? Date.parse(restPeriod.endDate) : null,
  );

  // Pre-load the loading screen image first, then load everything else
  useEffect(() => {
    const loadAssets = async () => {
      try {
        // Pre-load the loading screen image so it's immediately available
        await Asset.loadAsync([LOADING_SCREEN_IMAGE]);

        // Batch 1: Ground tiles & decorations
        await Asset.loadAsync([
          require('./assets/Garden Assets/Ground Tiles/Dead_Tile.png'),
          require('./assets/Garden Assets/Ground Tiles/Recovering_Tile.png'),
          require('./assets/Garden Assets/Ground Tiles/Recovered_Tile.png'),
          require('./assets/Garden Assets/Ground Tiles/Dead_Grass_Tuft.png'),
          require('./assets/Garden Assets/Ground Tiles/Pebbles.png'),
          require('./assets/Garden Assets/Ground Tiles/Wildflowers.png'),
          require('./assets/Garden Assets/Ground Tiles/Grass_Blades.png'),
          require('./assets/Garden Assets/Ground Tiles/Mushrooms.png'),
          require('./assets/Garden Assets/Ground Tiles/Clovers.png'),
          ...(SIDE_PICTURES as number[]),
          ...(ARRIVAL_PICTURES as number[]),
          ...TUFT_PICTURES,
        ]);
        setAssetsProgress(p => ({ ...p, groundTiles: true }));

        // Batch 2: All tree sprites
        await Asset.loadAsync([
          require('./assets/Garden Assets/Tree Types/Basic Trees/Sapling_converted.png'),
          require('./assets/Garden Assets/Tree Types/Basic Trees/Growing_Tree_converted.png'),
          require('./assets/Garden Assets/Tree Types/Basic Trees/Grown_Tree_converted.png'),
          require('./assets/Garden Assets/Tree Types/Basic Trees/Flourishing_Tree_converted.png'),
          require('./assets/Garden Assets/Tree Types/Basic Trees/Dead_Tree.png'),
          require('./assets/Garden Assets/Tree Types/Palm Trees/Palm_Sapling.png'),
          require('./assets/Garden Assets/Tree Types/Palm Trees/Palm_Growing.png'),
          require('./assets/Garden Assets/Tree Types/Palm Trees/Palm_Grown.png'),
          require('./assets/Garden Assets/Tree Types/Palm Trees/Palm_Flourishing.png'),
          require('./assets/Garden Assets/Tree Types/Willow Trees/Willow_Sapling.png'),
          require('./assets/Garden Assets/Tree Types/Willow Trees/Willow_Growing.png'),
          require('./assets/Garden Assets/Tree Types/Willow Trees/Willow_Grown.png'),
          require('./assets/Garden Assets/Tree Types/Willow Trees/Willow_Flourishing.png'),
          require('./assets/Garden Assets/Tree Types/Oak Trees/Oak_Sapling.png'),
          require('./assets/Garden Assets/Tree Types/Oak Trees/Oak_Growing.png'),
          require('./assets/Garden Assets/Tree Types/Oak Trees/Oak_Grown.png'),
          require('./assets/Garden Assets/Tree Types/Oak Trees/Oak_Flourishing.png'),
          require('./assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Sapling.png'),
          require('./assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Growing.png'),
          require('./assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Grown.png'),
          require('./assets/Garden Assets/Tree Types/Cherry Blossom Trees/Cherry_Blossom_Flourishing.png'),
          require('./assets/Garden Assets/Tree Types/Maple Trees/Maple_Sapling.png'),
          require('./assets/Garden Assets/Tree Types/Maple Trees/Maple_Growing.png'),
          require('./assets/Garden Assets/Tree Types/Maple Trees/Maple_Grown.png'),
          require('./assets/Garden Assets/Tree Types/Maple Trees/Maple_Flourishing.png'),
          require('./assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Sapling.png'),
          require('./assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Growing.png'),
          require('./assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Grown.png'),
          require('./assets/Garden Assets/Tree Types/Golden Trees/Golden_Tree_Flourishing.png'),
          require('./assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Sapling.png'),
          require('./assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Growing.png'),
          require('./assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Grown.png'),
          require('./assets/Garden Assets/Tree Types/Cedar Trees/Cedar_Flourished.png'),
          ...Object.values(FADED_TREES).flat() as number[],
        ]);
        setAssetsProgress(p => ({ ...p, trees: true }));

        // Batch 3: Effects & UI icons
        await Asset.loadAsync([
          require('./assets/Garden Assets/Effects/Ember_Mote.png'),
          require('./assets/Garden Assets/Effects/Dew_Sparkle.png'),
          require('./assets/Garden Assets/Effects/Pollen_Mote.png'),
          require('./assets/Garden Assets/Effects/Falling_Leaf.png'),
          require('./assets/Garden Assets/Effects/Fruit_Common.png'),
          require('./assets/Garden Assets/Effects/Fruit_Premium.png'),
          require('./assets/Garden Assets/Effects/xp_badge.png'),
          require('./assets/Garden Assets/Icons/Axe.png'),
          require('./assets/Garden Assets/Icons/Fajr.png'),
          require('./assets/Garden Assets/Icons/Dhuhr.png'),
          require('./assets/Garden Assets/Icons/Asr.png'),
          require('./assets/Garden Assets/Icons/Maghrib.png'),
          require('./assets/Garden Assets/Icons/Isha.png'),
          require('./assets/Garden Assets/Icons/Icon_Coin.png'),
          require('./assets/Garden Assets/Icons/Icon_Handful.png'),
          require('./assets/Garden Assets/Icons/Icon_Pouch.png'),
          require('./assets/Garden Assets/Icons/Icon_Chest.png'),
          require('./assets/Garden Assets/Icons/Icon_Treasury.png'),
          require('./assets/Garden Assets/Icons/Streak_Freeze.png'),
          require('./assets/Garden Assets/Icons/5_Streak_Freeze.png'),
          require('./assets/Garden Assets/Icons/Icon_Fire.png'),
          require('./assets/Garden Assets/Icons/Icon_XP.png'),
          require('./assets/Garden Assets/Icons/Icon_Lightning.png'),
          require('./assets/Garden Assets/Icons/Icon_Seedling.png'),
          require('./assets/Garden Assets/Icons/Icon_Moon.png'),
          require('./assets/Garden Assets/Icons/Icon_Trophy.png'),
          require('./assets/Garden Assets/Icons/Icon_Crown.png'),
          require('./assets/Garden Assets/Icons/Icon_Star.png'),
          require('./assets/Garden Assets/Icons/Icon_Sparkle.png'),
          require('./assets/Garden Assets/Icons/Icon_Bell.png'),
          require('./assets/Garden Assets/Icons/Icon_Location.png'),
          require('./assets/Garden Assets/Icons/Icon_Tree.png'),
          require('./assets/Garden Assets/Icons/Icon_Warning.png'),
          require('./assets/Garden Assets/Icons/Icon_Hands.png'),
        ]);
        setAssetsProgress(p => ({ ...p, uiAssets: true }));
      } catch (error) {
        console.error('Error loading assets:', error);
        // Mark all done on error so app doesn't hang
        setAssetsProgress({ groundTiles: true, trees: true, uiAssets: true });
      }
    };

    // Preloading warms the image cache so the garden paints without pop-in. It
    // is an optimisation, not a requirement - anything not preloaded still
    // loads lazily when it first renders.
    //
    // The catch above only handles a request that REJECTS. In a dev client
    // every asset is fetched over HTTP from the bundler, so a request that
    // simply stalls - bundler restarted mid-load, flaky network, VPN routing -
    // leaves the await pending forever. That never reaches the catch, so
    // assetsProgress stays false, isReady never flips, and the app sits on the
    // loading screen permanently with no way in to fix whatever caused it.
    // A warm cache is worth waiting for, but never indefinitely.
    let cancelled = false;
    const timeout = new Promise<void>(resolve => setTimeout(resolve, 15000));
    Promise.race([loadAssets(), timeout]).then(() => {
      if (!cancelled) setAssetsProgress({ groundTiles: true, trees: true, uiAssets: true });
    });
    return () => { cancelled = true; };
  }, []);

  // Day/night state - must be called unconditionally before any early return below,
  // otherwise hook order changes across renders (onboarding -> app) and React throws.
  const isDay = useIsDay(prayerState.timings?.Sunrise, prayerState.timings?.Sunset, debugDayOverride);
  useEffect(() => (hearGarden ? startGardenSounds(isDay) : undefined), [hearGarden, isDay]);

  // Show onboarding for first-time users
  if (showOnboarding === null) {
    return (
      <View style={{ flex: 1, backgroundColor: THEME.bg }}>
        <StatusBar style="light" />
        <LoadingOverlay
          ready={false}
          onImageLoaded={() => SplashScreen.hideAsync().catch(() => {})}
        />
      </View>
    );
  }

  if (showOnboarding) {
    // Its screens call useSafeAreaInsets, which throws without a provider above
    // it, so onboarding needs its own.
    return (
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <OnboardingFlow
            onComplete={handleOnboardingComplete}
            onMadhabChange={setMadhab}
            onPurchaseMonthly={premium.purchaseMonthly}
            onPurchaseYearly={premium.purchaseYearly}
            onRestore={premium.restorePurchases}
            onHappyMoment={reviewPrompt.onHappyMoment}
            prices={premium.prices}
            trialEligible={premium.trialEligible}
            isPremium={premium.isPremium}
            city={{
              name: manualCity,
              coords: usableCoords,
              offClock: !!manualCoords && !usableCoords,
              onSearch: handleManualCitySearch,
              onSelect: handleManualCitySelect,
              onUseCurrent: handleClearManualCity,
            }}
          />
        <PrayerIconsPrerender />
        <LoadingOverlay
          ready={isReady}
          onImageLoaded={() => SplashScreen.hideAsync().catch(() => {})}
        />
      </SafeAreaProvider>
    );
  }

  // After onboarding: show "Preparing" overlay while data loads,
  // then cloud-reveal transition, then the bare garden.
  const appDataReady = isReady && !gardenState.loading && prayerState.stateLoaded;

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
    <DayNight isDay={isDay}>
    <SkyBackground isDay={isDay}>
      <StatusBar style="light" hidden={__DEV__ && debugStatusBarHidden} />
      {/* Decode prayer icons off-screen before FloatingPrayerBar first mounts */}
      <PrayerIconsPrerender />
      
      {/* Content area - fills space above bottom bar */}
      <View style={{ flex: 1 }}>

      {/* Fullscreen Garden Scene - invisible until PreparingScreen fades out */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: gardenRevealAnim }]} pointerEvents="box-none">
      <GardenScene
        xp={prayerState.xp}
        gridSize={gardenState.gridSize}
        getTileState={gardenState.getTileState}
        isDeadTreeRemoved={gardenState.isDeadTreeRemoved}
        getPlantedTree={gardenState.getPlantedTree}
        choppingTrees={choppingTrees}
        pendingTransitions={gardenState.pendingTransitions}
        onTilePress={handleTilePress}
        onDeadTreePress={handleDeadTreePress}
        onChopBusy={handleChopBusy}
        onPlantPress={handlePlantPress}
        onPlantedTreePress={handlePlantedTreePress}
        onMoveTree={handleMoveTree}
        editMode={editMode}
        selectedTrees={selectedTrees}
        onToggleTreeSelection={toggleTreeSelection}
        justPlantedTile={justPlantedTile}
        grew={gardenGrew}
        onChoppingComplete={handleChoppingComplete}
        frozen={isAnyModalOpen}
        hideImmediately={isOffGardenTab}
        isDay={isDay}
        dataReady={appDataReady}
        onRenderReady={handleGardenRenderReady}
        onDoubleTap={__DEV__ ? () => setScreenshotChromeHidden(v => !v) : undefined}
      />
      </Animated.View>
      
      {/* Subtle expand button - shown when expansion is available but was dismissed */}
      {gardenState.canExpand && !showExpansionModal && expansionDismissed && activeTab === 'garden' && (
        <TouchableOpacity
          onPress={() => {
            setShowExpansionModal(true);
            Haptics.selectionAsync();
          }}
          activeOpacity={0.7}
          style={{
            position: 'absolute',
            bottom: 12,
            right: 12,
            backgroundColor: '#22c55e',
            borderRadius: 12,
            paddingVertical: 6,
            paddingHorizontal: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            zIndex: 50,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.25,
            shadowRadius: 3,
            elevation: 3,
          }}
        >
          <Image source={ICON_SEEDLING} style={{ width: 12, height: 12 }} resizeMode="contain" />
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#0f1526' }}>Expand</Text>
        </TouchableOpacity>
      )}

      {/* The way to a larger garden once this one is full and that has been said */}
      {gardenState.gridLimitReached && fullGardenSeen && !premium.isPremium && !premium.loading && !editMode && activeTab === 'garden' && (
        <TouchableOpacity
          onPress={() => { Haptics.selectionAsync(); openMoreRoom(); }}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Give your garden more room"
          hitSlop={8}
          style={{
            position: 'absolute', bottom: 12, right: 12, zIndex: 50, minHeight: 34, borderRadius: 17, paddingHorizontal: 13,
            flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(16,27,56,0.82)',
          }}
        >
          <MaterialCommunityIcons name="sprout" size={16} color="#f3c471" />
          <Text style={{ fontSize: 13.5, fontWeight: '600', color: '#fff' }}>More room</Text>
        </TouchableOpacity>
      )}

      {/* Edit-mode exit - prominent centered "Done" pill + hint. Wrapped in a
          full-width box so it reliably centers regardless of content layout. */}
      {editMode && activeTab === 'garden' && (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            bottom: 30,
            left: 0,
            right: 0,
            alignItems: 'center',
            zIndex: 100,
          }}
        >
          <View style={{
            backgroundColor: 'rgba(15,21,38,0.9)',
            borderRadius: 10,
            paddingVertical: 5,
            paddingHorizontal: 12,
            marginBottom: 10,
          }}>
            <Text style={{ fontSize: 11, fontWeight: '600', color: 'rgba(232,224,214,0.7)', letterSpacing: 0.3 }}>
              {selectedTrees.size > 0
                ? `${selectedTrees.size} selected · tap to add or remove`
                : 'Hold to move · tap to select'}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {/* Appears only once something is highlighted, so a destructive
                button never sits next to Done waiting to be mis-tapped. */}
            {selectedTrees.size > 0 && (
              <TouchableOpacity
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  setConfirmBulkRemove(true);
                }}
                activeOpacity={0.85}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: THEME.danger,
                  borderRadius: 12,
                  paddingVertical: 13,
                  paddingHorizontal: 20,
                  shadowColor: '#000',
                  shadowOpacity: 0.3,
                  shadowRadius: 12,
                  shadowOffset: { width: 0, height: 4 },
                  elevation: 8,
                }}
              >
                <MaterialCommunityIcons name="trash-can-outline" size={17} color="#fff" />
                <Text style={{ fontSize: 16, fontWeight: '600', color: '#fff' }}>
                  Delete {selectedTrees.size}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => {
                exitEditMode();
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
              activeOpacity={0.85}
              style={{
                backgroundColor: THEME.accent,
                borderRadius: 12,
                paddingVertical: 13,
                paddingHorizontal: selectedTrees.size > 0 ? 26 : 44,
                shadowColor: '#000',
                shadowOpacity: 0.3,
                shadowRadius: 12,
                shadowOffset: { width: 0, height: 4 },
                elevation: 8,
              }}
            >
              <Text style={{ fontSize: 16, fontWeight: '600', color: '#000' }}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Bulk delete confirmation. One dialog for the whole selection - the
          point of selecting is not to answer this once per tree - but it still
          carries the no-refund warning the single-tree flow does, because
          removal is permanent and trees are bought with coins. */}
      <Modal
        visible={confirmBulkRemove}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmBulkRemove(false)}
      >
        <View style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.7)',
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: 32,
        }}>
          <View style={{
            backgroundColor: THEME.bg,
            borderRadius: 20,
            padding: 24,
            alignItems: 'center',
            width: '100%',
            maxWidth: 300,
          }}>
            <Text style={{ fontSize: 18, fontWeight: '700', color: THEME.text, marginBottom: 8 }}>
              Delete {selectedTrees.size} {selectedTrees.size === 1 ? 'tree' : 'trees'}?
            </Text>
            <Text style={{ fontSize: 13, color: THEME.textSecondary, textAlign: 'center', marginBottom: 18, lineHeight: 18 }}>
              This can't be undone and deleting won't refund them.
            </Text>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={async () => {
                const keys = Array.from(selectedTrees);
                setConfirmBulkRemove(false);
                const removed = await gardenState.removePlantedTrees(keys);
                setSelectedTrees(new Set());
                if (removed > 0) {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                  playSound('lift');
                }
              }}
              style={{
                width: '100%',
                backgroundColor: THEME.dangerMuted,
                paddingVertical: 14,
                borderRadius: 12,
                alignItems: 'center',
                marginBottom: 8,
              }}
            >
              <Text style={{ color: THEME.danger, fontSize: 16, fontWeight: '600' }}>
                Delete {selectedTrees.size === 1 ? 'tree' : `all ${selectedTrees.size}`}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setConfirmBulkRemove(false)}
              style={{
                width: '100%',
                backgroundColor: THEME.bgCard,
                paddingVertical: 14,
                borderRadius: 12,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: THEME.textSecondary, fontSize: 16, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Rest Overlay renders down in the bottom bar area, not here - see the
          bottom SafeAreaView. It has to sit in the same space the prayer and
          tab bars occupy, or it floats above them with dead space underneath. */}
      
      {/* Reward Toast - unified XP + coins notification */}
      <RewardToast
        xp={prayerState.rewardPopup.xp}
        baseXp={prayerState.rewardPopup.baseXp}
        multiplier={prayerState.rewardPopup.multiplier}
        coins={prayerState.rewardPopup.coins}
        visible={prayerState.rewardPopup.visible}
        onComplete={prayerState.hideRewardPopup}
      />

      {/* Celebrations: streaks, perfect days, bonus, trees, freezes, recap, welcome back */}
      <CelebrationHost item={celebration?.item ?? null} id={celebration?.id ?? 0} onClose={closeCelebration} onRenewNiyyah={renewNiyyah} isDay={isDay} />
      
      {/* Hayd Days sheet */}
      <PeriodModeSheet
        visible={showRestModal}
        onClose={() => setShowRestModal(false)}
        onConfirm={(days) => startRestPeriod(days, prayerState.streaks)}
        currentStreak={Math.max(...Object.values(prayerState.streaks))}
      />
      
      {/* Settings Modal removed - rendered as a full tab below */}

      {/* Garden Expansion Confirmation Modal */}
      <Modal
        visible={showExpansionModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowExpansionModal(false)}
      >
        <View style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.6)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 32,
        }}>
          <View style={{
            backgroundColor: THEME.bg,
            borderRadius: 24,
            padding: 32,
            alignItems: 'center',
            width: '100%',
            maxWidth: 340,
          }}>
            <Image source={ICON_SEEDLING} style={{ width: 48, height: 48, marginBottom: 12 }} resizeMode="contain" />
            <Text style={{ fontSize: 22, fontWeight: '800', color: THEME.accent, marginBottom: 8 }}>
              Ready to Expand!
            </Text>
            <Text style={{ fontSize: 16, color: THEME.text, textAlign: 'center', marginBottom: 4 }}>
              Your garden can grow to
            </Text>
            <Text style={{ fontSize: 28, fontWeight: '900', color: THEME.text, marginBottom: 16 }}>
              {gardenState.pendingGridSize} × {gardenState.pendingGridSize}
            </Text>
            <Text style={{ fontSize: 14, color: THEME.textSecondary, textAlign: 'center', marginBottom: 24, lineHeight: 20 }}>
              New dead tiles will appear at the edges. Keep praying to heal them!
            </Text>
            <TouchableOpacity
              onPress={async () => {
                // The close MUST happen even if the write fails. This modal is
                // one of the flags behind `isAnyModalOpen`, which freezes the
                // garden to opacity 0 - so an exception escaping here left the
                // modal flag stuck on and the garden invisible with no way back
                // short of a relaunch.
                try {
                  // Together, so the new ground is hidden until its turn to rise.
                  setGardenGrew((n) => n + 1);
                  gardenGrewAt.current = Date.now();
                  await gardenState.confirmExpansion();
                } finally {
                  setShowExpansionModal(false);
                }
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                // The ground rumbles and spreads, then everything celebrates.
                playSound('biggerGround');
                playSound('biggerCelebration', 1450);
                // Not over the top of the animation.
                setTimeout(() => reviewPrompt.onHappyMoment('garden-expanded'), 4400);
              }}
              style={{
                backgroundColor: '#22c55e',
                paddingHorizontal: 32,
                paddingVertical: 14,
                borderRadius: 14,
                marginBottom: 12,
              }}
            >
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>
                Expand!
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setShowExpansionModal(false);
                setExpansionDismissed(true);
                lastDismissedSizeRef.current = gardenState.pendingGridSize;
              }}
              style={{
                paddingHorizontal: 24,
                paddingVertical: 10,
              }}
            >
              <Text style={{ color: '#6b7280', fontSize: 14, fontWeight: '600' }}>
                Not yet
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Skip Tile Recovery Modal - spend coins to instantly recover a tile */}
      <Modal
        visible={skipTileTarget !== null}
        transparent
        animationType="none"
        onRequestClose={() => setSkipTileTarget(null)}
      >
        <View style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.6)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 32,
        }}>
          <Animated.View style={{
            backgroundColor: THEME.bg,
            borderRadius: 20,
            padding: 24,
            alignItems: 'center',
            width: '100%',
            maxWidth: 320,
            transform: [{ scale: skipModalScale }],
            opacity: skipModalOpacity,
          }}>
            <Image source={ICON_SEEDLING} style={{ width: 36, height: 36, marginBottom: 8 }} resizeMode="contain" />
            <Text style={{ fontSize: 18, fontWeight: '700', color: THEME.accent, marginBottom: 8 }}>
              Speed Up Recovery?
            </Text>
            <Text style={{ fontSize: 14, color: THEME.text, textAlign: 'center', marginBottom: 16, lineHeight: 20 }}>
              This tile is recovering. Spend coins to restore it instantly!
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}>
              <Image source={ICON_COIN} style={{ width: 18, height: 18 }} resizeMode="contain" />
              <Text style={{ fontSize: 20, fontWeight: '800', color: '#fbbf24' }}>
                {skipTileTarget ? gardenState.getSkipCost(skipTileTarget.row, skipTileTarget.col) : 0} coins
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginBottom: 20 }}>
              <Text style={{ fontSize: 12, color: THEME.textSecondary }}>You have:</Text>
              <Image source={ICON_COIN} style={{ width: 11, height: 11 }} resizeMode="contain" />
              <Text style={{ fontSize: 12, color: THEME.textSecondary }}>{prayerState.coins}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <TouchableOpacity
                onPress={() => setSkipTileTarget(null)}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: THEME.textSecondary, fontSize: 14, fontWeight: '600' }}>Wait</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  if (skipTileTarget) {
                    const success = await gardenState.skipRecoveryWithCoins(skipTileTarget.row, skipTileTarget.col);
                    if (success) {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      playSound('spend');
                      playSound('ground', 350);
                    }
                  }
                  setSkipTileTarget(null);
                }}
                disabled={skipTileTarget ? prayerState.coins < gardenState.getSkipCost(skipTileTarget.row, skipTileTarget.col) : true}
                style={{
                  flex: 1,
                  backgroundColor: skipTileTarget && prayerState.coins >= gardenState.getSkipCost(skipTileTarget.row, skipTileTarget.col)
                    ? '#22c55e' : '#374151',
                  paddingVertical: 12,
                  borderRadius: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>Restore!</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </View>
      </Modal>

      {/* Plant Tree Modal - tap recovered tile (with dead tree removed) to plant */}
      <PlantTreeModal
        plantTarget={plantTarget}
        onClose={handlePlantClose}
        onOpenShop={handleOpenShopFromPlant}
        onPlant={handlePlantConfirm}
        treeInventory={gardenState.treeInventory}
        getOwnedTreeTypes={gardenState.getOwnedTreeTypes}
        plantModalScale={plantModalScale}
        plantModalOpacity={plantModalOpacity}
      />

      {/* Planted Tree Options Modal - Move (enter edit mode) / Remove / Cancel */}
      <Modal
        visible={removeTreeTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setRemoveTreeTarget(null)}
      >
        <View style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.6)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 32,
        }}>
          <View style={{
            backgroundColor: THEME.bg,
            borderRadius: 20,
            padding: 24,
            alignItems: 'center',
            width: '100%',
            maxWidth: 300,
          }}>
            <Text style={{ fontSize: 18, fontWeight: '700', color: THEME.text, marginBottom: 14 }}>
              Tree Options
            </Text>
            {/* Growth progress - shown when tree is not yet flourishing */}
            {(() => {
              const planted = removeTreeTarget ? gardenState.getPlantedTree(removeTreeTarget.row, removeTreeTarget.col) : null;
              if (!planted) return null;
              const treeXP = prayerState.xp - planted.plantedAtXP;
              const STAGES = [
                { label: 'Sapling', min: 0, next: 15 },
                { label: 'Growing', min: 15, next: 75 },
                { label: 'Grown', min: 75, next: 175 },
                { label: 'Flourishing', min: 175, next: null },
              ];
              const stageIdx = [...STAGES].reverse().findIndex(s => treeXP >= s.min);
              const current = STAGES[STAGES.length - 1 - stageIdx];
              const progress = current.next ? Math.min((treeXP - current.min) / (current.next - current.min), 1) : 1;
              const xpLeft = current.next ? current.next - treeXP : 0;
              return (
                <View style={{ width: '100%', marginBottom: 18 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
                    <Text style={{ fontSize: 11, color: THEME.textSecondary, fontWeight: '600' }}>{current.label}</Text>
                    {current.next ? (
                      <Text style={{ fontSize: 11, color: 'rgba(232,224,214,0.4)' }}>{xpLeft} XP to {STAGES[STAGES.length - 1 - stageIdx + 1]?.label}</Text>
                    ) : (
                      <Text style={{ fontSize: 11, color: THEME.success }}>Fully grown</Text>
                    )}
                  </View>
                  <View style={{ height: 4, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 2 }}>
                    <View style={{ height: 4, width: `${progress * 100}%`, backgroundColor: current.next ? THEME.accent : THEME.success, borderRadius: 2 }} />
                  </View>
                </View>
              );
            })()}

            {/* Move tree - primary action (accent fill, dark label) */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                setRemoveTreeTarget(null);
                setEditMode(true);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              }}
              style={{
                width: '100%',
                backgroundColor: THEME.accent,
                paddingVertical: 14,
                borderRadius: 12,
                alignItems: 'center',
                marginBottom: 10,
              }}
            >
              <Text style={{ color: '#000', fontSize: 16, fontWeight: '600' }}>Edit tree</Text>
            </TouchableOpacity>

            {/* Remove tree - muted destructive (soft danger fill, danger label) */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={async () => {
                if (removeTreeTarget) {
                  await gardenState.removePlantedTree(removeTreeTarget.row, removeTreeTarget.col);
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  playSound('lift');
                }
                setRemoveTreeTarget(null);
              }}
              style={{
                width: '100%',
                backgroundColor: THEME.dangerMuted,
                paddingVertical: 14,
                borderRadius: 12,
                alignItems: 'center',
                marginBottom: 8,
              }}
            >
              <Text style={{ color: THEME.danger, fontSize: 16, fontWeight: '600' }}>Remove tree</Text>
            </TouchableOpacity>
            <Text style={{ fontSize: 11, color: THEME.textMuted, textAlign: 'center', marginBottom: 14 }}>
              Removing won't refund the tree.
            </Text>

            {/* Cancel - subtle card fill */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setRemoveTreeTarget(null)}
              style={{
                width: '100%',
                backgroundColor: THEME.bgCard,
                paddingVertical: 14,
                borderRadius: 12,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: THEME.textSecondary, fontSize: 16, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Consistency Multiplier Detail Modal */}
      <Modal
        visible={showMultiplierModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMultiplierModal(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowMultiplierModal(false)}>
          <View style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.7)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 24,
          }}>
            <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
              <View style={{
                backgroundColor: THEME.bg,
                borderRadius: 24,
                width: '100%',
                maxWidth: 360,
                padding: 24,
              }}>
                {/* Header */}
                <View style={{ alignItems: 'center', marginBottom: 20 }}>
                  <Image source={ICON_LIGHTNING} style={{ width: 32, height: 32, marginBottom: 8 }} resizeMode="contain" />
                  <Text style={{ color: THEME.text, fontSize: 20, fontWeight: '800' }}>
                    Consistency Multiplier
                  </Text>
                  <Text style={{ color: '#9ca3af', fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 18 }}>
                    Complete all 5 prayers daily to build your multiplier. All XP earned is boosted!
                  </Text>
                </View>

                {/* Current status */}
                <View style={{
                  backgroundColor: 'rgba(251, 191, 36, 0.08)',
                  borderRadius: 16,
                  padding: 16,
                  alignItems: 'center',
                  marginBottom: 16,
                }}>
                  <Text style={{ color: '#fbbf24', fontSize: 28, fontWeight: '800' }}>
                    {consistency.multiplier}× XP
                  </Text>
                  <Text style={{ color: '#9ca3af', fontSize: 12, marginTop: 4 }}>
                    {consistency.perfectDays} perfect {consistency.perfectDays === 1 ? 'day' : 'days'} in a row
                  </Text>
                  {consistency.nextTier && (
                    <View style={{ width: '100%', marginTop: 10 }}>
                      <View style={{
                        height: 6,
                        backgroundColor: 'rgba(107, 114, 128, 0.3)',
                        borderRadius: 3,
                        overflow: 'hidden',
                      }}>
                        <View style={{
                          height: '100%',
                          backgroundColor: '#fbbf24',
                          borderRadius: 3,
                          width: (() => {
                            const thresholds = [0, 7, 14, 30, 60];
                            const nextThreshold = consistency.perfectDays + consistency.nextTier.daysNeeded;
                            const currentThreshold = thresholds[thresholds.indexOf(nextThreshold) - 1] || 0;
                            const bandWidth = nextThreshold - currentThreshold;
                            const progress = consistency.perfectDays - currentThreshold;
                            return `${Math.min(100, (progress / bandWidth) * 100)}%`;
                          })(),
                        }} />
                      </View>
                      <Text style={{ color: '#d4a939', fontSize: 11, textAlign: 'center', marginTop: 6, fontWeight: '600' }}>
                        {consistency.nextTier.daysNeeded} more {consistency.nextTier.daysNeeded === 1 ? 'day' : 'days'} until {consistency.nextTier.nextMultiplier}×
                      </Text>
                    </View>
                  )}
                  {!consistency.nextTier && (
                    <Text style={{ color: '#4ade80', fontSize: 11, marginTop: 6, fontWeight: '600' }}>
                      Maximum tier reached!
                    </Text>
                  )}
                </View>

                {/* Tier ladder */}
                <View style={{ marginBottom: 16 }}>
                  <Text style={{ color: '#9ca3af', fontSize: 11, fontWeight: '600', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 10 }}>
                    Tier Ladder
                  </Text>
                  {[
                    { days: 60, mult: '2.0×', label: '60+ days', color: '#f59e0b' },
                    { days: 30, mult: '1.75×', label: '30 days', color: '#fbbf24' },
                    { days: 14, mult: '1.5×', label: '14 days', color: '#d4a939' },
                    { days: 7, mult: '1.25×', label: '7 days', color: '#b8943a' },
                    { days: 0, mult: '1.0×', label: 'Start', color: '#6b7280' },
                  ].map((tier, i) => {
                    const isCurrentTier = consistency.perfectDays >= tier.days && 
                      (i === 0 || consistency.perfectDays < [60, 30, 14, 7, 0][i - 1]);
                    return (
                      <View key={tier.days} style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingVertical: 7,
                        paddingHorizontal: 10,
                        borderRadius: 10,
                        backgroundColor: isCurrentTier ? 'rgba(251, 191, 36, 0.1)' : 'transparent',
                        marginBottom: 3,
                      }}>
                        <View style={{
                          width: 8,
                          height: 8,
                          borderRadius: 4,
                          backgroundColor: consistency.perfectDays >= tier.days ? tier.color : 'rgba(107, 114, 128, 0.3)',
                          marginRight: 10,
                        }} />
                        <Text style={{
                          color: consistency.perfectDays >= tier.days ? tier.color : '#4a5568',
                          fontSize: 13,
                          fontWeight: isCurrentTier ? '700' : '500',
                          flex: 1,
                        }}>
                          {tier.mult}
                        </Text>
                        <Text style={{
                          color: consistency.perfectDays >= tier.days ? '#9ca3af' : '#4a5568',
                          fontSize: 11,
                        }}>
                          {tier.label}
                        </Text>
                        {isCurrentTier && (
                          <Text style={{ fontSize: 10, marginLeft: 6 }}>◀</Text>
                        )}
                      </View>
                    );
                  })}
                </View>

                {/* How it works */}
                <View style={{
                  backgroundColor: 'rgba(107, 114, 128, 0.1)',
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 16,
                }}>
                  <Text style={{ color: '#9ca3af', fontSize: 11, lineHeight: 16 }}>
                    Missing any prayer resets your streak to 0.{'\n'}
                    Use streak freezes from the shop to protect your progress.
                  </Text>
                </View>

                {/* Close button */}
                <TouchableOpacity
                  onPress={() => setShowMultiplierModal(false)}
                  style={{
                    backgroundColor: 'rgba(251, 191, 36, 0.15)',
                    paddingVertical: 12,
                    borderRadius: 12,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#fbbf24', fontSize: 14, fontWeight: '700' }}>Got it</Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* "One tree at a time" notice - sits above the prayer bar rather than at
          the top, so it appears near where the user just tapped. */}
      {chopBusyNotice && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: 160,
            left: 24,
            right: 24,
            zIndex: 1000,
            alignItems: 'center',
            opacity: chopNoticeAnim,
            transform: [{ translateY: chopNoticeAnim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
          }}
        >
          <View style={{
            backgroundColor: 'rgba(15,21,38,0.96)',
            borderWidth: 1,
            borderColor: 'rgba(232,168,124,0.4)',
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderRadius: 14,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
          }}>
            <Image source={AXE_ICON} style={{ width: 16, height: 16 }} resizeMode="contain" />
            <Text style={{ color: THEME.text, fontSize: 13, fontWeight: '600' }}>
              One tree at a time
            </Text>
          </View>
        </Animated.View>
      )}

      {/* Streak Protected Banner */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 100,
          left: 24,
          right: 24,
          zIndex: 1000,
          alignItems: 'center',
          opacity: bannerAnim,
          transform: [{ translateY: bannerAnim.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }],
        }}
      >
        <View style={{
          backgroundColor: 'rgba(6, 24, 44, 0.97)',
          borderWidth: 1,
          borderColor: 'rgba(120, 210, 240, 0.45)',
          paddingHorizontal: 18,
          paddingVertical: 11,
          borderRadius: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        }}>
          {banner && <Image source={banner.icon} style={{ width: 18, height: 18 }} resizeMode="contain" />}
          <Text style={{
            color: '#b8e0f5',
            fontSize: 14,
            fontWeight: '600',
            letterSpacing: 0.1,
            flexShrink: 1,
          }}>
            {banner?.text}
          </Text>
        </View>
      </Animated.View>

      <FullGarden
        visible={showFullGarden}
        isDay={isDay}
        size={gardenState.gridSize}
        trees={grownTrees}
        onKeep={() => setShowFullGarden(false)}
        onMoreRoom={() => {
          setShowFullGarden(false);
          // iOS will not open one full screen over another that is still closing.
          setTimeout(openMoreRoom, 450);
        }}
      />

      {/* Paywall Modal */}
      <PaywallModal
        visible={showPaywall}
        onClose={() => setShowPaywall(false)}
        onPurchaseMonthly={premium.purchaseMonthly}
        onPurchaseYearly={premium.purchaseYearly}
        onRestore={premium.restorePurchases}
        triggerReason={paywallReason}
        prices={premium.prices}
        trialEligible={premium.trialEligible}
      />

      {/* Qibla compass - full-screen surface; unmounts on close so the magnetometer stops */}
      <Modal
        visible={showQibla}
        animationType="slide"
        onRequestClose={() => setShowQibla(false)}
      >
        {/* Only the bottom edge here - QiblaScreen applies its own top inset,
            because a SafeAreaView inside a Modal resolved it as zero. */}
        <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: '#0f1526' }}>
          <QiblaScreen
            manualCoords={usableCoords ? { lat: usableCoords.lat, lng: usableCoords.lng } : null}
            active={showQibla}
            onClose={() => setShowQibla(false)}
          />
        </SafeAreaView>
      </Modal>

      {/* Post-prayer dhikr nudge - gentle, dismissible, never blocks completion */}
      <Modal
        visible={showDhikrNudge}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDhikrNudge(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 32 }}
          onPress={() => setShowDhikrNudge(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#0f1526',
              borderRadius: 22,
              paddingVertical: 26,
              paddingHorizontal: 24,
              alignItems: 'center',
              width: '100%',
              maxWidth: 320,
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.08)',
            }}
          >
            <View style={{
              width: 54, height: 54, borderRadius: 27,
              backgroundColor: 'rgba(232,168,124,0.14)',
              alignItems: 'center', justifyContent: 'center', marginBottom: 14,
            }}>
              <MaterialCommunityIcons name="star-crescent" size={26} color="#e8a87c" />
            </View>
            <Text style={{ fontSize: 19, fontWeight: '800', color: '#e8e0d6', fontFamily: FONTS.display, textAlign: 'center', marginBottom: 6 }}>
              Continue with dhikr?
            </Text>
            <Text style={{ fontSize: 13, color: 'rgba(232,224,214,0.6)', textAlign: 'center', lineHeight: 19, marginBottom: 20 }}>
              Take a moment for the adhkar after your salah.
            </Text>
            <TouchableOpacity
              onPress={() => { setShowDhikrNudge(false); setActiveTab('dhikr'); }}
              activeOpacity={0.85}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#e8a87c', paddingHorizontal: 24, paddingVertical: 13, borderRadius: 14, width: '100%', justifyContent: 'center' }}
            >
              <Text style={{ fontSize: 14, fontWeight: '800', color: '#1a1205' }}>Open Dhikr</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowDhikrNudge(false)} activeOpacity={0.7} style={{ paddingVertical: 12, marginTop: 4 }}>
              <Text style={{ fontSize: 13, color: 'rgba(232,224,214,0.5)', fontWeight: '600' }}>Not now</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Debug Modal - Decay Testing (dev only - never shipped in production) */}
      {__DEV__ && (
      <Modal
        visible={showDebugModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDebugModal(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowDebugModal(false)}>
        <View style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.7)',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 32,
        }}>
          <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
          <View style={{
            backgroundColor: THEME.bg,
            borderRadius: 20,
            width: '100%',
            maxWidth: 340,
            maxHeight: '85%',
          }}>
            <ScrollView
              contentContainerStyle={{ padding: 24, alignItems: 'center' }}
              showsVerticalScrollIndicator={true}
            >
            <Text style={{ fontSize: 32, marginBottom: 8 }}>🐛</Text>
            <Text style={{ fontSize: 18, fontWeight: '700', color: '#ff6b6b', marginBottom: 8 }}>
              Debug: Decay Testing
            </Text>
            <Text style={{ fontSize: 12, color: '#aaa', textAlign: 'center', marginBottom: 20 }}>
              Simulate inactivity to test tile decay and tree withering
            </Text>

            <View style={{ width: '100%', gap: 12 }}>
              <TouchableOpacity
                onPress={async () => {
                  const threeDaysAgo = Date.now() - (3 * 24 * 60 * 60 * 1000);
                  await gardenState.setLastXPTimestamp(threeDaysAgo);
                  setShowDebugModal(false);
                }}
                style={{
                  backgroundColor: '#4a5568',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>📅 Simulate 3 Days Inactive</Text>
                <Text style={{ color: '#cbd5e0', fontSize: 11, marginTop: 4 }}>Outer ring decayed</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={async () => {
                  const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
                  await gardenState.setLastXPTimestamp(sevenDaysAgo);
                  setShowDebugModal(false);
                }}
                style={{
                  backgroundColor: '#742a2a',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>☠️ Simulate 7 Days Inactive</Text>
                <Text style={{ color: '#feb2b2', fontSize: 11, marginTop: 4 }}>Full decay (only center cross remains)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={async () => {
                  await gardenState.updateLastXPTimestamp();
                  setShowDebugModal(false);
                }}
                style={{
                  backgroundColor: '#2d5a2d',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>✅ Reset to Now</Text>
                <Text style={{ color: '#a3e6a3', fontSize: 11, marginTop: 4 }}>Stop decay</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={async () => {
                  await premium.togglePremiumDebug();
                  setShowDebugModal(false);
                }}
                style={{
                  backgroundColor: premium.isPremium ? '#742a2a' : '#7c5d24',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>
                  {premium.isPremium ? '🔒 Remove Premium' : '👑 Grant Premium'}
                </Text>
                <Text style={{ color: premium.isPremium ? '#feb2b2' : '#fbbf24', fontSize: 11, marginTop: 4 }}>
                  Currently: {premium.isPremium ? 'PREMIUM' : 'FREE'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={async () => {
                  await prayerState.earnCoins(100000);
                }}
                style={{
                  backgroundColor: '#7c5d24',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: '#fbbf24',
                  marginTop: 8,
                }}
              >
                <Text style={{ color: '#fbbf24', fontSize: 14, fontWeight: '600' }}>
                  💰 +100,000 Coins
                </Text>
                <Text style={{ color: 'rgba(251,191,36,0.6)', fontSize: 11, marginTop: 4 }}>
                  Current: {prayerState.coins.toLocaleString()} - tap to top up
                </Text>
              </TouchableOpacity>

              {/* Garden generator: pick a size and a planting density, then
                  roll. Species and maturity stay random within the picks, so
                  the same pair still gives a different garden each tap. */}
              <View
                style={{
                  backgroundColor: '#2d3a52',
                  paddingVertical: 12,
                  paddingHorizontal: 12,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#93a5dc',
                  marginTop: 8,
                }}
              >
                <Text style={{ color: '#93a5dc', fontSize: 14, fontWeight: '600', textAlign: 'center' }}>
                  🎲 Generate Random Garden
                </Text>

                {([
                  { label: 'Size', value: genSize, set: setGenSize, opts: [
                    { key: 'small' as const,  text: 'Small',  hint: '5-7' },
                    { key: 'medium' as const, text: 'Medium', hint: '9-13' },
                    { key: 'large' as const,  text: 'Large',  hint: '15-19' },
                  ] },
                  { label: 'Trees', value: genDensity, set: setGenDensity, opts: [
                    { key: 'sparse' as const,  text: 'Sparse',  hint: '10-20%' },
                    { key: 'partial' as const, text: 'Partial', hint: '30-50%' },
                    { key: 'dense' as const,   text: 'Dense',   hint: '72-92%' },
                  ] },
                ] as const).map((row) => (
                  <View key={row.label} style={{ marginTop: 10 }}>
                    <Text style={{ color: 'rgba(147,165,220,0.6)', fontSize: 10, fontWeight: '700', letterSpacing: 1, marginBottom: 5 }}>
                      {row.label.toUpperCase()}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {row.opts.map((o) => {
                        const active = row.value === o.key;
                        return (
                          <TouchableOpacity
                            key={o.key}
                            onPress={() => { (row.set as (v: string) => void)(o.key); Haptics.selectionAsync(); }}
                            style={{
                              flex: 1,
                              paddingVertical: 8,
                              borderRadius: 9,
                              alignItems: 'center',
                              backgroundColor: active ? '#93a5dc' : 'rgba(147,165,220,0.10)',
                              borderWidth: 1,
                              borderColor: active ? '#93a5dc' : 'rgba(147,165,220,0.30)',
                            }}
                          >
                            <Text style={{ color: active ? '#1a2338' : '#93a5dc', fontSize: 12, fontWeight: '700' }}>
                              {o.text}
                            </Text>
                            <Text style={{ color: active ? 'rgba(26,35,56,0.65)' : 'rgba(147,165,220,0.5)', fontSize: 9, marginTop: 1 }}>
                              {o.hint}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ))}

                <TouchableOpacity
                  onPress={handleGenerateGarden}
                  style={{
                    marginTop: 12,
                    backgroundColor: '#93a5dc',
                    paddingVertical: 11,
                    borderRadius: 10,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#1a2338', fontSize: 14, fontWeight: '700' }}>
                    Generate
                  </Text>
                </TouchableOpacity>

                <Text style={{ color: 'rgba(147,165,220,0.6)', fontSize: 11, marginTop: 8, textAlign: 'center' }}>
                  {lastGeneratedGarden
                    ? `Last: ${lastGeneratedGarden.gridSize}x${lastGeneratedGarden.gridSize}, ${lastGeneratedGarden.treeCount} trees`
                    : 'Species and maturity stay random - tap to reroll'}
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setScreenshotChromeHidden(false)}
                style={{
                  backgroundColor: '#2d3a52',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: '#93a5dc',
                  marginTop: 8,
                }}
              >
                <Text style={{ color: '#93a5dc', fontSize: 14, fontWeight: '600' }}>
                  👁️ Force Show UI
                </Text>
                <Text style={{ color: 'rgba(147,165,220,0.6)', fontSize: 11, marginTop: 4 }}>
                  {screenshotChromeHidden
                    ? 'Chrome is currently hidden - tap to bring it back'
                    : 'Safety net if double-tap ever leaves chrome stuck hidden'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  // Auto -> Day -> Night -> Auto
                  setDebugDayOverride(v => (v === null ? true : v === true ? false : null));
                }}
                style={{
                  backgroundColor: '#3b3a1a',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: '#e8c874',
                  marginTop: 8,
                }}
              >
                <Text style={{ color: '#e8c874', fontSize: 14, fontWeight: '600' }}>
                  {debugDayOverride === null ? '🕐 Sky: Auto' : debugDayOverride ? '☀️ Sky: Day' : '🌙 Sky: Night'}
                </Text>
                <Text style={{ color: 'rgba(232,200,116,0.6)', fontSize: 11, marginTop: 4 }}>
                  Tap to cycle - forces the day/night background regardless of the clock
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setDebugStatusBarHidden(v => !v)}
                style={{
                  backgroundColor: debugStatusBarHidden ? '#3a2d52' : '#2d3a52',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: '#93a5dc',
                  marginTop: 8,
                }}
              >
                <Text style={{ color: '#93a5dc', fontSize: 14, fontWeight: '600' }}>
                  {debugStatusBarHidden ? '📵 Status Bar: Hidden' : '📶 Status Bar: Shown'}
                </Text>
                <Text style={{ color: 'rgba(147,165,220,0.6)', fontSize: 11, marginTop: 4 }}>
                  Hides the iOS clock/battery so it can't contradict the forced sky
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  // Cycle through multiplier tiers for testing
                  const tiers = [0, 7, 14, 30, 60];
                  const currentIdx = tiers.findIndex(t => consistency.perfectDays < (tiers[tiers.indexOf(t) + 1] || Infinity));
                  const nextIdx = (currentIdx + 1) % tiers.length;
                  consistency.debugSetPerfectDays(tiers[nextIdx]);
                }}
                style={{
                  backgroundColor: '#1a365d',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                  marginTop: 8,
                }}
              >
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>
                  ⚡ Set Multiplier ({consistency.multiplier}×)
                </Text>
                <Text style={{ color: '#90cdf4', fontSize: 11, marginTop: 4 }}>
                  Perfect days: {consistency.perfectDays} → Tap to cycle
                </Text>
              </TouchableOpacity>

              {/* ── Edit display name (dev only) ────────────────── */}
              <TouchableOpacity
                onPress={handleEditName}
                style={{
                  backgroundColor: '#2d3a52',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                  marginTop: 8,
                }}
              >
                <Text style={{ color: '#93a5dc', fontSize: 14, fontWeight: '600' }}>
                  ✏️ Edit Name
                </Text>
                <Text style={{ color: 'rgba(147,165,220,0.6)', fontSize: 11, marginTop: 4 }}>
                  Current: {userName || '(none set)'}
                </Text>
              </TouchableOpacity>

              {/* ── Replay onboarding (dev only) ──────────────── */}
              <TouchableOpacity
                onPress={async () => {
                  await AsyncStorage.multiRemove([
                    '@GrowPray:onboardingComplete',
                    '@JannahGarden:onboardingComplete',
                    '@JannahGarden:userName',
                    ONBOARDING_PROGRESS_KEY,
                  ]);
                  setShowDebugModal(false);
                  setShowOnboarding(true);
                }}
                style={{
                  backgroundColor: '#3b2f1a',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                  marginTop: 8,
                }}
              >
                <Text style={{ color: '#fbbf24', fontSize: 14, fontWeight: '600' }}>
                  🌱 Replay Onboarding
                </Text>
                <Text style={{ color: 'rgba(251,191,36,0.6)', fontSize: 11, marginTop: 4 }}>
                  Resets the intro flow so you can view it again
                </Text>
              </TouchableOpacity>

              {/* ── Challenge ticker (dev only) ───────────────── */}
              <View style={{ marginTop: 8, backgroundColor: '#1f2937', borderRadius: 12, padding: 12 }}>
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700', marginBottom: 2 }}>
                  ✅ Challenges
                </Text>
                <Text style={{ color: '#9ca3af', fontSize: 11, marginBottom: 8 }}>
                  Tap to complete (then claim in the Challenges tab). Tap again to reset.
                </Text>
                {[
                  { label: 'Daily', list: challengesHook.dailyChallengesList },
                  { label: 'Weekly', list: challengesHook.weeklyChallengesList },
                ].map((group) => (
                  <View key={group.label} style={{ marginTop: 4 }}>
                    <Text style={{ color: '#6b7280', fontSize: 10, fontWeight: '700', letterSpacing: 0.6, marginBottom: 4 }}>
                      {group.label.toUpperCase()}
                    </Text>
                    {group.list.map((c) => {
                      const done = c.progress >= c.target;
                      return (
                        <TouchableOpacity
                          key={c.id}
                          onPress={() => challengesHook.debugSetChallengeDone(c.id, !done)}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            paddingVertical: 8,
                            paddingHorizontal: 10,
                            marginBottom: 4,
                            borderRadius: 8,
                            backgroundColor: done ? '#2d5a2d' : '#2d3748',
                          }}
                        >
                          <Text style={{ fontSize: 16, marginRight: 8 }}>{done ? '☑️' : '⬜'}</Text>
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: '#fff', fontSize: 13, fontWeight: '600' }}>{c.title}</Text>
                            <Text style={{ color: '#9ca3af', fontSize: 10.5 }}>
                              {c.progress}/{c.target}{c.claimed ? ' · claimed' : ''}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </View>

              {/* ── Prayer unlock toggle ──────────────────────── */}
              <TouchableOpacity
                onPress={() => setDebugPrayersUnlocked(v => !v)}
                style={{
                  backgroundColor: debugPrayersUnlocked ? '#2d5a2d' : '#2d3748',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: debugPrayersUnlocked ? '#48bb78' : '#4a5568',
                }}
              >
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>
                  {debugPrayersUnlocked ? '🔓 Prayer Icons: Always Tappable' : '🔒 Prayer Icons: Time-Locked'}
                </Text>
                <Text style={{ color: debugPrayersUnlocked ? '#68d391' : '#cbd5e0', fontSize: 11, marginTop: 4 }}>
                  {debugPrayersUnlocked ? 'Tap to re-enable time locks' : 'Tap to bypass time windows'}
                </Text>
              </TouchableOpacity>

              {/* ── Freeze testing ───────────────────────────── */}
              <TouchableOpacity
                onPress={async () => {
                  // Grant 3 freezes to test inventory display and auto-consume
                  const updated = freezeCount + 3;
                  setFreezeCount(updated);
                  await AsyncStorage.setItem('@GrowPray:freezeInventory', JSON.stringify(updated));
                }}
                style={{
                  backgroundColor: '#1a3a4a',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: '#4fd1c5',
                  marginTop: 8,
                }}
              >
                <Text style={{ color: '#4fd1c5', fontSize: 14, fontWeight: '600' }}>🧊 +3 Streak Freezes</Text>
                <Text style={{ color: '#81e6d9', fontSize: 11, marginTop: 4 }}>
                  Current: {freezeCount} freeze{freezeCount !== 1 ? 's' : ''}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={async () => {
                  // Simulate missed prayers; a new set always runs the
                  // auto-consume effect again
                  const simMissed = ['Fajr', 'Dhuhr'];
                  const updatedStreaks = { ...prayerState.streaks };
                  simMissed.forEach(p => { if ((updatedStreaks[p] || 0) === 0) updatedStreaks[p] = 5; });
                  await AsyncStorage.setItem('@GrowPray:streaks', JSON.stringify({ counts: updatedStreaks, lastDate: new Date().toDateString() }));
                  await AsyncStorage.removeItem('@GrowPray:freezeResolvedDate');
                  await prayerState.debugSimulateMissed(simMissed);
                  setShowDebugModal(false);
                }}
                style={{
                  backgroundColor: '#1a3a4a',
                  paddingVertical: 14,
                  borderRadius: 12,
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: '#4fd1c5',
                  marginTop: 8,
                }}
              >
                <Text style={{ color: '#4fd1c5', fontSize: 14, fontWeight: '600' }}>🧊 Test Auto-Consume</Text>
                <Text style={{ color: '#81e6d9', fontSize: 11, marginTop: 4 }}>
                  Fajr + Dhuhr missed - freeze consumes automatically
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setShowDebugModal(false)}
                style={{
                  paddingVertical: 12,
                  borderRadius: 12,
                  alignItems: 'center',
                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                  marginTop: 8,
                }}
              >
                <Text style={{ color: '#aaa', fontSize: 14, fontWeight: '600' }}>Close</Text>
              </TouchableOpacity>
            </View>

            <View style={{
              marginTop: 16,
              padding: 12,
              backgroundColor: 'rgba(255,107,107,0.1)',
              borderRadius: 8,
            }}>
              <Text style={{ fontSize: 11, color: '#ff6b6b', textAlign: 'center' }}>
                Days since last XP: {gardenState.daysSinceLastXP.toFixed(1)}
              </Text>
              <Text style={{ fontSize: 11, color: '#ff6b6b', textAlign: 'center', marginTop: 4 }}>
                Decaying: {gardenState.isDecaying ? 'YES' : 'NO'}
              </Text>
            </View>
            </ScrollView>
          </View>
          </TouchableWithoutFeedback>
        </View>
        </TouchableWithoutFeedback>
      </Modal>
      )}

      {/* The solid navy behind Settings. Always mounted, so covering the garden is a
          single opacity change. It runs past the bottom because the content area
          grows when the prayer bar leaves. */}
      <View
        collapsable={false}
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: -400, backgroundColor: THEME.bg, opacity: activeTab === 'settings' ? 1 : 0 }}
      />

      {/* Tab pages - built ahead of time or on first visit, then kept alive and frozen when hidden. */}
      {visitedTabs.has('shop') && (
      <TabPage
        visible={activeTab === 'shop'}
      >
        <ShopModal
          coins={prayerState.coins}
          inventory={gardenState.treeInventory}
          onPurchaseTree={handlePurchaseTree}
          isPremium={premium.isPremium}
          onPremiumTap={() => { setPaywallReason('premium_tree'); setShowPaywall(true); }}
          freezeCount={freezeCount}
          onPurchaseFreeze={handlePurchaseFreeze}
          onPurchaseCoins={handlePurchaseCoins}
          boostInventory={boosts.inventory}
          activeBoost={boosts.activeBoost}
          boostTimeRemainingMs={boosts.timeRemainingMs}
          onPurchaseBoost={boosts.purchaseBoost}
          onActivateBoost={boosts.activateBoost}
        />
      </TabPage>
      )}
      {visitedTabs.has('challenges') && (
      <TabPage
        visible={activeTab === 'challenges'}
      >
        <ChallengesModal
          visible={activeTab === 'challenges'}
          coins={prayerState.coins}
          challenges={challengesHook.challengesList}
          onClaimReward={handleClaimChallengeReward}
        />
      </TabPage>
      )}
      {visitedTabs.has('history') && (
      <TabPage
        visible={activeTab === 'history'}
      >
        <PrayerHistoryModal
          streaks={prayerState.streaks}
          prayerHistory={prayerState.prayerHistory}
          completedToday={prayerState.completedPrayers}
          completedDay={dayKeyFromDateString(prayerState.recordDay)}
          restSpans={restSpans}
          isPremium={premium.isPremium}
          onOpenPaywall={(reason) => { setPaywallReason(reason); setShowPaywall(true); }}
        />
      </TabPage>
      )}
      {visitedTabs.has('dhikr') && (
      <TabPage
        visible={activeTab === 'dhikr'}
      >
        <DhikrScreen
          isPremium={premium.isPremium}
          onOpenPaywall={(reason) => { setPaywallReason(reason); setShowPaywall(true); }}
          reflectionReminderEnabled={reflectionReminderEnabled}
          onToggleReflectionReminder={toggleReflectionReminder}
        />
      </TabPage>
      )}
      {visitedTabs.has('settings') && (
      <TabPage
        // Solid, unlike the other tabs: Settings looks the same day and night.
        visible={activeTab === 'settings'}
        backgroundColor={THEME.bg}
      >
        <SettingsModal
          onClose={closeSettings}
          madhab={madhab}
          onChangeMadhab={handleSetMadhab}
          manualCity={manualCity}
          locationOff={!!prayerState.locationError}
          cityOffClock={cityOffClock}
          onManualCitySearch={handleManualCitySearch}
          onManualCitySelect={handleManualCitySelect}
          onClearManualCity={handleClearManualCity}
          notificationsEnabled={notificationsEnabled}
          onToggleNotifications={toggleNotifications}
          isPremium={premium.isPremium}
          onOpenPaywall={openPaywallFromSettings}
          onRestorePurchases={premium.restorePurchases}
          onResetProgress={noopResetProgress}
          // Hayd Days is only offered to sisters.
          onRest={gender === 'female' ? () => setShowRestModal(true) : undefined}
          isResting={isResting}
          gender={gender}
          onChangeGender={handleSetGender}
          onDebug={() => setShowDebugModal(true)}
          onReplayTutorial={() => { setActiveTab('garden'); setTimeout(() => tutorial.replay(), 400); }}
        />
      </TabPage>
      )}

      {/* Top Info Bar - Floating overlay with gradient backdrop */}
      {/* Hidden, not unmounted, on the other tabs: rebuilding it on every return
          to the garden made the bar appear late and then drop into place. */}
      {!screenshotChromeHidden && (
      <View
        collapsable={false}
        pointerEvents={activeTab === 'garden' ? 'box-none' : 'none'}
        style={{ 
          position: 'absolute', 
          top: 0, 
          left: 0, 
          right: 0,
          zIndex: 300,
          opacity: activeTab === 'garden' ? 1 : 0,
        }}
      >
        {/* Soft gradient transition - deep navy fading into transparent */}
        <LinearGradient
          colors={[
            'rgba(10,14,28,0.88)',   // deep navy, near-opaque
            'rgba(10,14,28,0.65)',   // still strong
            'rgba(10,14,28,0.30)',   // semi-transparent
            'rgba(10,14,28,0.08)',   // light fade
            'rgba(10,14,28,0)',      // fully transparent
          ]}
          locations={[0, 0.3, 0.55, 0.8, 1]}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 300,
          }}
          pointerEvents="none"
        />

        {/* Subtle ambient floating particles */}
        <AmbientParticles />

        <TopInset>
        {prayerState.loading ? (
          <View style={{ paddingVertical: 16 }}>
            <ActivityIndicator size="small" color="#8b7355" />
          </View>
        ) : (
          <TopInfoBar 
            streaks={prayerState.streaks}
            coins={prayerState.coins}
            xp={prayerState.xp}
            nextPrayer={isResting ? null : displayNextPrayer}
            nextPrayerTime={(!isResting && displayNextPrayer && prayerState.timings) ? prayerState.timings[displayNextPrayer] : null}
            timeUntilNext={isResting ? 'Resting' : prayerState.timeUntilNext}
            ringProgress={isResting ? 0 : prayerState.ringProgress}
            freezeCount={freezeCount}
            consistencyMultiplier={consistency.multiplier * boosts.xpMultiplier}
            onMultiplierPress={() => setShowMultiplierModal(true)}
            activeBoostIcon={boosts.activeBoost ? BOOST_CATALOG.find(b => b.id === boosts.activeBoost!.boostId)?.icon : undefined}
            activeBoostName={boosts.activeBoost ? BOOST_CATALOG.find(b => b.id === boosts.activeBoost!.boostId)?.name : undefined}
            activeBoostColor={boosts.activeBoost ? BOOST_CATALOG.find(b => b.id === boosts.activeBoost!.boostId)?.color : undefined}
            boostTimeRemaining={boosts.activeBoost ? (() => { const ms = boosts.timeRemainingMs; const h = Math.floor(ms / 3600000); const m = Math.floor((ms % 3600000) / 60000); return h > 0 ? `${h}h ${m}m left` : `${m}m left`; })() : undefined}
            onOpenSettings={() => setActiveTab('settings')}
            onOpenQibla={openQibla}
            userName={userName}
            niyyahLine={niyyahLine}
          />
        )}
        </TopInset>
      </View>
      )}

      </View>
      {/* End content area */}

      {/* Screenshot Mode chrome toggle: no visible control at all - double-tap
          anywhere on the garden (see GardenScene's onDoubleTap) is the only
          trigger. The earlier floating eye icon was unreliable to re-tap once
          invisible, so it's gone entirely rather than patched further; the
          double-tap gesture and the tab bar (never unmounted, see below) are
          the only ways to toggle/recover chrome now. */}

      {/* Bottom area: Prayer Bar + Tab Bar - liquid glass.
          Always mounted - the tab bar living here is the one and only way to
          reach Settings/Developer Tools, so it must never be conditionally
          unmounted by Screenshot Mode or anything else. It goes invisible
          instead when chrome is hidden, same reasoning as the eye icon above. */}
      <SafeAreaView
        edges={['bottom']}
        style={{
          backgroundColor: activeTab === 'settings' ? THEME.bg : 'transparent',
          zIndex: 300,
        }}
      >
        {/* Floating Prayer Bar.
            Deliberately NOT unmounted during a rest. Both bars live in a flex
            column, so unmounting them shrank this container and the content
            area above it grew to fill the gap - which re-centred the garden.
            Ending the rest then snapped it back, and no amount of fading could
            hide a layout change. Keeping them mounted holds the height constant
            so the garden never moves; only visibility animates. */}
        {/* Location fallback warning.
            When permission is refused and no city has been set by hand,
            usePrayerTimes quietly falls back to London so the app still
            functions - but until now nothing said so, and the user was shown
            London's times as if they were their own. In a prayer app that is
            the worst possible silent failure, so the fallback now announces
            itself and the fix is one tap away. Suppressed once a manual city
            exists, because then the times are genuinely correct. */}
        {activeTab === 'garden' && !screenshotChromeHidden && prayerState.locationError && !usableCoords && (
          <TouchableOpacity
            onPress={() => { Haptics.selectionAsync(); setActiveTab('settings'); }}
            activeOpacity={0.85}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              marginHorizontal: 12,
              marginBottom: 8,
              paddingVertical: 10,
              paddingHorizontal: 12,
              borderRadius: 12,
              backgroundColor: 'rgba(251,191,36,0.14)',
              borderWidth: 1,
              borderColor: 'rgba(251,191,36,0.42)',
            }}
          >
            <MaterialCommunityIcons name="map-marker-alert-outline" size={18} color="#fbbf24" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: '#fbbf24', fontSize: 12.5, fontWeight: '800' }}>
                These are London times
              </Text>
              <Text style={{ color: 'rgba(251,191,36,0.75)', fontSize: 11, marginTop: 1 }}>
                Location is off - tap to set your city
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color="#fbbf24" />
          </TouchableOpacity>
        )}

        {/* Prayer bar - or, during Hayd Days, the banner that stands in for
            it. The bar stays mounted (invisible, untouchable) underneath so the
            slot keeps its height and the garden never shifts when the mode
            starts or ends. */}
        {/* display: 'none' on the other tabs, so it gives up its space without
            being rebuilt (and its blur redrawn) on every return. */}
        {!screenshotChromeHidden && (isResting || (!prayerState.loading && prayerState.timings)) && (
          <View collapsable={false} style={{ display: activeTab === 'garden' ? 'flex' : 'none' }}>
            {!prayerState.loading && prayerState.timings ? (
              <Animated.View
                pointerEvents={isResting ? 'none' : 'auto'}
                style={{
                  opacity: restChromeReveal,
                  transform: [{ translateY: restChromeReveal.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
                }}
              >
                <FloatingPrayerBar
                  timings={prayerState.timings}
                  nextPrayer={displayNextPrayer}
                  completedPrayers={prayerState.completedPrayers}
                  madeUpPrayers={prayerState.madeUpPrayers}
                  onTogglePrayer={handlePrayerTap}
                  getPrayerWindowStatus={displayGetPrayerWindowStatus}
                  getMinutesLeftInWindow={prayerState.getMinutesLeftInWindow}
                  debugPrayersUnlocked={debugPrayersUnlocked}
                />
              </Animated.View>
            ) : (
              <View style={{ height: 104 }} />
            )}
            {isResting && restPeriod && (
              <View
                pointerEvents="box-none"
                style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'center' }}
              >
                <PeriodModeBanner
                  startDate={restPeriod.startDate}
                  endDate={restPeriod.endDate}
                  onEnd={endRestPeriod}
                />
              </View>
            )}
          </View>
        )}

        {/* Bottom Tab Bar - never unmounted, and live during Hayd Days too:
            there are several days in it, and dhikr, du'a, the shop and Settings
            are all still hers to use. */}
        <View style={{ opacity: (screenshotChromeHidden && activeTab === 'garden') ? 0.01 : 1 }}>
          <BottomTabBar
            activeTab={activeTab}
            onTabChange={(tab) => {
              setActiveTab(tab as 'garden' | 'shop' | 'challenges' | 'history' | 'settings' | 'dhikr');
            }}
            challengeClaimable={challengesHook.totalClaimable}
          />
        </View>
      </SafeAreaView>




    </SkyBackground>
    </DayNight>
      {/* Preparing overlay - hides the garden while it loads after onboarding */}
      {showPreparing && (
        <PreparingScreen
          progress={{
            prayerData: prayerState.stateLoaded,
            gardenData: !gardenState.loading,
            gardenRendered: gardenRendered,
          }}
          onDone={handlePreparingDone}
        />
      )}
      {/* Normal loading overlay for returning users (skip if we came from onboarding) */}
      {/* Gate on gardenRendered too: appDataReady only means assets finished
          DOWNLOADING - the splash must stay until the garden has actually PAINTED
          (center tree image decoded), or it lifts onto a half-drawn garden. */}
      {!cameFromOnboarding.current && !showPreparing && (
        <LoadingOverlay
          ready={appDataReady && gardenRendered}
          onImageLoaded={() => SplashScreen.hideAsync().catch(() => {})}
        />
      )}

      {/* First-run tutorial - overlays everything once the garden is visible */}
      <TutorialOverlay
        visible={tutorial.active}
        step={tutorial.currentStep}
        rect={tutorialRect}
        stepIndex={tutorial.stepIndex}
        totalSteps={tutorial.totalSteps}
        onNext={tutorial.next}
        onSkip={tutorial.skip}
      />
    </SafeAreaProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
