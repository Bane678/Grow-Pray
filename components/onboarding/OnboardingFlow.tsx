// Onboarding: fifteen steps, all under the live sky and most of them in the
// person's own garden. What each step says and sets up is in lib/onboarding.ts.
//
// Answers are saved after every step, so closing the app part way brings people
// back to where they were. Nothing reaches the rest of the app until the end,
// when finish() writes it all at once.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, AppState, BackHandler, Easing, Image, KeyboardAvoidingView, Linking, Platform,
  StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONTS } from '../../theme/typography';
import { track } from '../../hooks/analytics';
import { useIsDay } from '../../hooks/useIsDay';
import { usePrayerTimes, type Madhab } from '../../hooks/usePrayerTimes';
import type { LocalizedPrices, TrialEligibility } from '../../hooks/usePremium';
import { PREMIUM_PLANS } from '../../hooks/usePremium';
import { DEADLINE_WARNING_MINUTES, PRAYER_MESSAGES, deadlineMessage } from '../../lib/reminderWords';
import { containsProfanity } from '../../lib/nameFilter';
import { nextPrayerInstant, openPrayerWindow, type PrayerName } from '../../lib/prayerCalc';
import {
  BLOCKERS, FRESH, NIYYAHS, STEPS, clock12, niyyahText, readProgress, readyLines, secondReminderPrayers,
  type Progress, type StepKind,
} from '../../lib/onboarding';
import { useReduceMotion } from '../Celebrations';
import { LocationSheet, splitPlace, type CityResult } from '../LocationSheet';
import type { Plan } from '../PremiumOffer';
import { Tap } from '../SettingsList';
import { GardenOn, SAPLING_PICTURE, BARE_TREES, bareGround, firstGround, secondGround } from './GardenPicture';
import { Ahead } from './Ahead';
import { LastLookStep, PremiumStep } from './Offers';
import { PlantNiyyah } from './PlantNiyyah';
import { WaterSapling } from './WaterSapling';
import { Button, Frame, MotionContext, Note, O, Option, Sky, TextButton, Title, useGlass, type IconName } from './ui';

export const ONBOARDING_PROGRESS_KEY = '@GrowPray:onboardingProgress';

const PRAYERS: { name: PrayerName; when: string; art: any; /** How far down the picture its sun, moon or star sits. */ middle: number }[] = [
  { name: 'Fajr', when: 'Before sunrise', art: require('../../assets/Garden Assets/Icons/Fajr.png'), middle: 0.36 },
  { name: 'Dhuhr', when: 'Midday', art: require('../../assets/Garden Assets/Icons/Dhuhr.png'), middle: 0.45 },
  { name: 'Asr', when: 'Afternoon', art: require('../../assets/Garden Assets/Icons/Asr.png'), middle: 0.62 },
  { name: 'Maghrib', when: 'After sunset', art: require('../../assets/Garden Assets/Icons/Maghrib.png'), middle: 0.5 },
  { name: 'Isha', when: 'Night', art: require('../../assets/Garden Assets/Icons/Isha.png'), middle: 0.42 },
];
const AYAH = require('../../assets/Garden Assets/Icons/Onboarding_Ayah.png');
const FIRE = require('../../assets/Garden Assets/Icons/Icon_Fire.png');
const APP_ICON = require('../../assets/app-icon-ios-1024.png');
// Steps filled with cards, where the moon would show from behind one.
const MOON_AWAY: StepKind[] = ['blockers', 'you', 'times', 'remind', 'ahead', 'ready'];
const WITH_SAPLING = { ...BARE_TREES, '2,2': SAPLING_PICTURE };

export interface OnboardingCity {
  name: string;
  coords?: { lat: number; lng: number; countryCode?: string; timezone?: string };
  offClock: boolean;
  onSearch: (city: string) => Promise<CityResult[]>;
  onSelect: (result: CityResult) => Promise<string | null>;
  onUseCurrent: () => void;
}

export interface OnboardingFlowProps {
  onComplete: () => void;
  onMadhabChange?: (m: Madhab) => void;
  onPurchaseMonthly?: () => Promise<boolean>;
  onPurchaseYearly?: () => Promise<boolean>;
  onRestore?: () => Promise<boolean>;
  onHappyMoment?: (moment: 'onboarding-first-prayer') => void;
  prices?: LocalizedPrices;
  trialEligible?: TrialEligibility;
  /** Already subscribed, so there is nothing to offer. */
  isPremium?: boolean;
  city: OnboardingCity;
}

const FALLBACK_PRICES: LocalizedPrices = {
  monthly: PREMIUM_PLANS.monthly.price,
  yearly: PREMIUM_PLANS.yearly.price,
  yearlyPerMonth: PREMIUM_PLANS.yearly.monthlyEquivalent,
  yearlyOriginal: PREMIUM_PLANS.yearly.originalPrice,
  savings: PREMIUM_PLANS.yearly.savings,
  loaded: false,
};

/** Waits for saved progress before anything is drawn, so nothing jumps. */
export function OnboardingFlow(props: OnboardingFlowProps) {
  const [saved, setSaved] = useState<Progress | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(ONBOARDING_PROGRESS_KEY)
      .then((raw) => setSaved(readProgress(raw)))
      .catch(() => setSaved(FRESH));
  }, []);
  return saved ? <Flow {...props} saved={saved} /> : <View style={{ flex: 1, backgroundColor: O.navy }} />;
}

function Flow({ saved, city, isPremium, ...props }: OnboardingFlowProps & { saved: Progress }) {
  const [p, setP] = useState<Progress>(saved);
  const latest = useRef(p);
  latest.current = p;
  const reduce = useReduceMotion();
  const finishing = useRef(false);

  const update = useCallback((change: Partial<Progress>) => {
    const next = { ...latest.current, ...change };
    latest.current = next;
    setP(next);
    if (!finishing.current) AsyncStorage.setItem(ONBOARDING_PROGRESS_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const index = STEPS.indexOf(p.step);
  useEffect(() => {
    // Which step, and nothing about what was answered on it.
    track('onboarding_step_viewed', { step_index: index, step_kind: p.step, is_insight: false, flow: 2 });
  }, [p.step]);

  // ── Prayer times ──────────────────────────────────────────────────────────
  const located = p.location === 'granted' || !!city.coords;
  const times = usePrayerTimes({ madhab: p.madhab, methodKey: null, manualCoords: city.coords, locationReady: located });
  // When the phone can't be found the hook answers with London. Never show that as theirs.
  const lost = located && !city.coords && times.locationError !== null;
  const known = located && !lost && !!times.timings;
  const isDay = useIsDay(known ? times.timings?.Sunrise : undefined, known ? times.timings?.Sunset : undefined);

  // Someone who goes to Settings to switch a permission on should find it noticed.
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active') return;
      try {
        const [place, notes] = await Promise.all([Location.getForegroundPermissionsAsync(), Notifications.getPermissionsAsync()]);
        const now = latest.current;
        const change: Partial<Progress> = {};
        if (now.location === 'denied' && place.status === 'granted') change.location = 'granted';
        if (now.reminders === 'denied' && notes.status === 'granted') change.reminders = 'granted';
        if (now.reminders === 'granted' && notes.status === 'denied') change.reminders = 'denied';
        if (Object.keys(change).length === 0) return;
        if (change.location === 'granted' && now.step === 'where') change.step = 'times';
        if (change.reminders === 'granted' && now.step === 'remind') change.step = 'first';
        update(change);
      } catch { /* checked again next time */ }
    });
    return () => sub.remove();
  }, [update]);

  // ── Moving about ──────────────────────────────────────────────────────────
  const finish = useCallback(async (startedTrial: boolean) => {
    if (finishing.current) return;
    finishing.current = true;
    const a = latest.current;
    const name = a.name.trim();
    // Its thirty days begin with the garden, even if onboarding was left for a while.
    const niyyah = { goalId: a.goal, text: niyyahText(a.goal), name, plantedAt: Date.now() };
    const pairs: [string, string][] = [
      ['@JannahGarden:userName', name],
      ['@GrowPray:madhab', a.madhab],
      ['@GrowPray:onboardingBlockers', JSON.stringify(a.blockers)],
      ['@GrowPray:secondReminders', JSON.stringify(secondReminderPrayers(a))],
      ['@GrowPray:starterFreezePending', '1'],
      ['@GrowPray:locationPrompted', 'true'],
      ['@GrowPray:notificationsPrompted', 'true'],
      ['@JannahGarden:onboardingComplete', 'true'],
    ];
    if (a.goal) pairs.push(['@GrowPray:onboardingGoal', a.goal]);
    if (a.hardest) pairs.push(['@GrowPray:hardestPrayer', a.hardest]);
    if (a.gender) pairs.push(['@GrowPray:gender', a.gender]);
    if (a.planted) pairs.push(['@GrowPray:niyyah', JSON.stringify(niyyah)], ['@GrowPray:niyyahSeedPending', '1']);
    if (a.marked) pairs.push(['@GrowPray:onboardingPrayerMarked', JSON.stringify(a.marked)]);
    try {
      await AsyncStorage.multiSet(pairs);
      await AsyncStorage.removeItem(ONBOARDING_PROGRESS_KEY);
    } catch { /* never hold anyone here because a write failed */ }
    props.onMadhabChange?.(a.madhab);
    track('onboarding_completed', { started_trial: startedTrial });
    props.onComplete();
  }, [props.onMadhabChange, props.onComplete]);

  const go = useCallback((step: StepKind, change: Partial<Progress> = {}) => update({ ...change, step }), [update]);
  const next = useCallback((change: Partial<Progress> = {}) => {
    const to = STEPS[STEPS.indexOf(latest.current.step) + 1];
    if (!to || (to === 'premium' && isPremium)) { update(change); finish(false); return; }
    go(to, change);
  }, [go, finish, isPremium, update]);
  const back = useCallback((): boolean => {
    const at = latest.current.step;
    if (at === 'welcome' || at === 'premium') return false;
    // From the grown garden, back to the question it answered.
    if (at === 'first' && (latest.current.marked || latest.current.later)) { update({ marked: null, later: false, watered: false }); return true; }
    go(STEPS[STEPS.indexOf(at) - 1]);
    return true;
  }, [go, update]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => back());
    return () => sub.remove();
  }, [back]);

  // ── Permissions ───────────────────────────────────────────────────────────
  //
  // App Review 5.1.1(iv), which 1.0 was once rejected under: the screen before a
  // permission request leads straight into it, with one plainly worded button.
  // Other ways on appear only once iOS has actually asked.
  const [asking, setAsking] = useState(false);
  const askLocation = async () => {
    if (asking) return;
    setAsking(true);
    let status: 'granted' | 'denied' = 'denied';
    try { status = (await Location.requestForegroundPermissionsAsync()).status === 'granted' ? 'granted' : 'denied'; } catch { /* as declined */ }
    setAsking(false);
    track('permission_result', { permission: 'location', status });
    if (status === 'granted') go('times', { location: status }); else update({ location: status });
  };
  const askReminders = async () => {
    if (asking) return;
    setAsking(true);
    let status: 'granted' | 'denied' = 'denied';
    try { status = (await Notifications.requestPermissionsAsync()).status === 'granted' ? 'granted' : 'denied'; } catch { /* as declined */ }
    setAsking(false);
    track('permission_result', { permission: 'notifications', status });
    if (status === 'granted') go('first', { reminders: status }); else update({ reminders: status });
  };

  const [choosingCity, setChoosingCity] = useState(false);
  const selectCity = async (result: CityResult) => {
    const problem = await city.onSelect(result);
    if (!problem && (latest.current.step === 'where' || latest.current.step === 'times')) go('times');
    return problem;
  };

  // ── Premium ───────────────────────────────────────────────────────────────
  const [plan, setPlan] = useState<Plan>('yearly');
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const start = async () => {
    if (purchasing || restoring) return;
    setPurchasing(true);
    setProblem(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    let ok = false;
    try { ok = !!(await (plan === 'yearly' ? props.onPurchaseYearly : props.onPurchaseMonthly)?.()); } catch { /* as not completed */ }
    setPurchasing(false);
    if (ok) await finish(true);
    else setProblem('That didn’t go through, and you haven’t been charged. You can try again.');
  };
  const restore = async () => {
    if (purchasing || restoring) return;
    setRestoring(true);
    setProblem(null);
    let ok = false;
    try { ok = !!(await props.onRestore?.()); } catch { /* as nothing found */ }
    setRestoring(false);
    if (ok) await finish(false);
    else setProblem('No Premium subscription was found for this Apple Account.');
  };
  const offer = {
    plan, prices: props.prices ?? FALLBACK_PRICES, trialEligible: props.trialEligible,
    niyyah: niyyahText(p.goal), remindersOn: p.reminders === 'granted', onStart: start, purchasing, onRestore: restore, restoring, error: problem,
  };

  // ── The steps ─────────────────────────────────────────────────────────────
  const niyyah = niyyahText(p.goal);
  const steps: Record<StepKind, () => React.ReactNode> = {
    welcome: () => (
      <Frame
        centered
        title={<Title style={{ fontSize: 46, lineHeight: 54, textAlign: 'center' }}>Salaam.</Title>}
        sub="This garden is yours. Every salah you keep brings it to life."
        garden={(area) => <GardenOn area={area} ground={bareGround} />}
        footer={<><Button label="Bismillah" onPress={() => next()} /><Note>No account. It stays on this phone.</Note></>}
      />
    ),
    ayah: () => <Ayah onContinue={() => next()} />,
    niyyah: () => (
      <Niyyah goal={p.goal} onChoose={(goal) => next(goal === latest.current.goal ? {} : { goal, planted: false, plantedAt: null })} />
    ),
    plant: () => (
      <PlantNiyyah
        niyyah={niyyah} planted={p.planted} onContinue={() => next()}
        onPlanted={() => update({ planted: true, plantedAt: Date.now() })}
      />
    ),
    hardest: () => <Hardest chosen={p.hardest} onChoose={(hardest) => next({ hardest })} />,
    blockers: () => (
      <Frame title="What gets in the way?" sub="Choose any. We’ll show you what helps." footer={<Button label="Continue" onPress={() => next()} />}>
        <View style={s.options}>
          {BLOCKERS.map((b) => {
            const on = p.blockers.includes(b.id);
            return (
              <Option
                key={b.id} multi icon={b.icon as IconName} label={b.text} detail={b.help} selected={on}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  update({ blockers: on ? p.blockers.filter((x) => x !== b.id) : [...p.blockers, b.id] });
                }}
              />
            );
          })}
        </View>
      </Frame>
    ),
    you: () => <You p={p} update={update} onContinue={() => next()} />,
    where: () => {
      if (city.coords) {
        return (
          <Frame
            title="Where do you pray?" sub={`Using ${splitPlace(city.name).city}.`}
            garden={(area) => <GardenOn area={area} ground={firstGround} trees={WITH_SAPLING} />}
            footer={<><Button label="Continue" onPress={() => next()} /><Button quiet label="Choose another city" icon="city-variant-outline" onPress={() => setChoosingCity(true)} /></>}
          />
        );
      }
      if (p.location === 'denied') {
        return (
          <Frame
            key="denied" title="Choose your city instead." sub="Prayer times and the qibla only need to know roughly where you are."
            garden={(area) => <GardenOn area={area} ground={firstGround} trees={WITH_SAPLING} />}
            footer={
              <>
                <Button label="Choose my city" icon="city-variant-outline" onPress={() => setChoosingCity(true)} />
                <Button quiet label="Turn on location in Settings" onPress={() => { Linking.openSettings().catch(() => {}); }} />
                <TextButton label="Do this later" onPress={() => next()} />
              </>
            }
          />
        );
      }
      return (
        <Frame
          title="Where do you pray?"
          sub="Prayer times and the qibla depend on where you are. If you’d rather not share your location, you can choose a city next."
          garden={(area) => <GardenOn area={area} ground={firstGround} trees={WITH_SAPLING} />}
          footer={<Button label="Continue" busy={asking} onPress={p.location === 'granted' ? () => next() : askLocation} />}
        />
      );
    },
    times: () => (
      <Times
        times={known ? times.timings : null} upcoming={times.upcoming} waiting={located && !lost && !times.timings}
        place={city.coords ? splitPlace(city.name).city : null} madhab={p.madhab}
        onMadhab={(madhab) => { Haptics.selectionAsync().catch(() => {}); update({ madhab }); }}
        onChooseCity={() => setChoosingCity(true)} onContinue={() => next()}
      />
    ),
    remind: () => (
      <Remind
        prayer={secondReminderPrayers(p).find((x) => x !== 'Isha') ?? 'Fajr'} times={known ? times.timings : null}
        declined={p.reminders === 'denied'} busy={asking}
        onAsk={p.reminders === 'granted' ? () => next() : askReminders} onContinue={() => next()}
      />
    ),
    first: () => (
      <FirstPrayer
        marked={p.marked?.prayer ?? null} later={p.later} watered={p.watered} upcoming={known ? times.upcoming : null}
        onYes={(prayer) => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          update({ marked: { prayer, answeredAt: Date.now() } });
          props.onHappyMoment?.('onboarding-first-prayer');
        }}
        onLater={() => update({ later: true })} onWatered={() => update({ watered: true })}
        onContinue={() => next()}
      />
    ),
    ahead: () => <Ahead onContinue={() => next()} />,
    ready: () => <Ready p={p} niyyah={niyyah} onContinue={() => next()} />,
    premium: () => <PremiumStep {...offer} onPlan={(x) => { setPlan(x); setProblem(null); }} onDecline={() => { setProblem(null); go('lastLook'); }} />,
    lastLook: () => <LastLookStep {...offer} onDecline={() => finish(false)} />,
  };

  const bar = p.step !== 'welcome' && p.step !== 'premium' && p.step !== 'lastLook';
  return (
    <MotionContext.Provider value={reduce}>
      <StatusBar style="light" />
      <Sky isDay={isDay} moon={MOON_AWAY.includes(p.step) ? 'away' : 'clear'}>
        {p.step === 'ayah' && <Image source={AYAH} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} resizeMode="cover" />}
        {p.step === 'hardest' && <View style={[StyleSheet.absoluteFill, { backgroundColor: '#14204a' }]} />}
        {p.step === 'premium'
          ? steps.premium()
          : (
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
              <TopBar index={index} shown={bar} hideProgress={p.step === 'ayah'} compact={p.step === 'lastLook'} onBack={back} />
              <View key={p.step} style={{ flex: 1 }}>{steps[p.step]()}</View>
            </KeyboardAvoidingView>
          )}
      </Sky>
      <LocationSheet
        visible={choosingCity} onClose={() => setChoosingCity(false)}
        manualCity={city.name} locationOff={p.location === 'denied' || lost} cityOffClock={city.offClock}
        offNote={lost ? 'We couldn’t find your phone just now. Search for your city above.' : 'Location is off. Search for your city above, or turn location on.'}
        onSearch={city.onSearch} onSelect={selectCity} onUseCurrent={city.onUseCurrent}
      />
    </MotionContext.Provider>
  );
}

// ─── Back, and how far along ─────────────────────────────────────────────────

function TopBar({ index, shown, hideProgress, compact, onBack }: {
  index: number; shown: boolean; hideProgress: boolean;
  /** Nothing in the bar, so give its space to the step. */
  compact: boolean; onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const long = width - 14 - 44 - 6 - 28;
  const at = useRef(new Animated.Value(index / STEPS.length)).current;
  useEffect(() => {
    Animated.timing(at, { toValue: (index + 1) / STEPS.length, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [index]);
  return (
    <View style={{ height: insets.top + (compact ? 14 : 52), paddingTop: insets.top + 4, paddingLeft: 10, flexDirection: 'row', alignItems: 'center' }}>
      {shown && (
        <>
          <Tap onPress={onBack} accessibilityRole="button" accessibilityLabel="Back" style={s.back} pressedStyle={{ opacity: 0.6 }}>
            <MaterialCommunityIcons name="chevron-left" size={32} color="#fff" />
          </Tap>
          {!hideProgress && (
            <View
              accessible accessibilityRole="progressbar" accessibilityLabel="Setting up"
              accessibilityValue={{ min: 0, max: STEPS.length, now: index + 1 }}
              style={{ width: long, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.26)', overflow: 'hidden', marginLeft: 6 }}
            >
              <Animated.View style={{
                width: long, height: 5, borderRadius: 3, backgroundColor: O.gold,
                transform: [{ translateX: at.interpolate({ inputRange: [0, 1], outputRange: [-long, 0] }) }],
              }} />
            </View>
          )}
        </>
      )}
    </View>
  );
}

// ─── Steps with something of their own ───────────────────────────────────────

function Ayah({ onContinue }: { onContinue: () => void }) {
  const { height } = useWindowDimensions();
  return (
    <Frame footer={<Button label="Continue" onPress={onContinue} />}>
      <View style={{ paddingHorizontal: 22, paddingTop: height * 0.07 }}>
        <Title style={{ fontSize: 33, lineHeight: 44, textAlign: 'center' }}>“For Prayer restrains from shameful and unjust deeds.”</Title>
        <Text maxFontSizeMultiplier={1.4} style={s.source}>Qur’an 29:45</Text>
      </View>
    </Frame>
  );
}

function Niyyah({ goal, onChoose }: { goal: string | null; onChoose: (id: string) => void }) {
  const [picked, setPicked] = useState(goal);
  const moving = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (moving.current) clearTimeout(moving.current); }, []);
  return (
    <Frame
      title="What is your niyyah for the next 30 days?" sub="Choose one. Next, you plant it."
      garden={(area) => <GardenOn area={area} most={0.66} ground={bareGround} />} groundMin={96}
    >
      <View accessibilityRole="radiogroup" style={[s.options, { marginTop: 0 }]}>
        {NIYYAHS.map((n) => (
          <Option
            key={n.id} icon={n.icon as IconName} label={n.text} selected={picked === n.id}
            onPress={() => {
              if (moving.current) return;
              Haptics.selectionAsync().catch(() => {});
              setPicked(n.id);
              // Long enough to see which one was chosen.
              moving.current = setTimeout(() => onChoose(n.id), 280);
            }}
          />
        ))}
      </View>
    </Frame>
  );
}

function Hardest({ chosen, onChoose }: { chosen: Progress['hardest']; onChoose: (p: PrayerName | 'all') => void }) {
  const insets = useSafeAreaInsets();
  const art = useWindowDimensions().width * 0.46;
  const [picked, setPicked] = useState(chosen);
  const moving = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (moving.current) clearTimeout(moving.current); }, []);
  const choose = (v: PrayerName | 'all') => {
    if (moving.current) return;
    Haptics.selectionAsync().catch(() => {});
    setPicked(v);
    moving.current = setTimeout(() => onChoose(v), 280);
  };
  const role = (v: string) => ({ accessibilityRole: 'radio' as const, accessibilityState: { selected: picked === v, checked: picked === v } });
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 22, paddingTop: 10, paddingBottom: 18 }}>
        <Title>Which prayer is hardest to keep?</Title>
        <Text maxFontSizeMultiplier={1.3} style={s.plainSub}>We’ll look after that one first.</Text>
      </View>
      {PRAYERS.map((x) => (
        <Tap key={x.name} onPress={() => choose(x.name)} {...role(x.name)} accessibilityLabel={`${x.name}. ${x.when}`} style={s.band} pressedStyle={{ opacity: 0.85 }}>
          {/* The whole picture on the right, fading into the page before it reaches the words. */}
          <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: art, overflow: 'hidden' }}>
            <Image source={x.art} style={{ position: 'absolute', right: 0, top: '50%', marginTop: -art * x.middle, width: art, height: art }} resizeMode="cover" />
            <LinearGradient colors={['rgb(15,27,60)', 'rgba(15,27,60,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 0 }} style={StyleSheet.absoluteFill} />
          </View>
          <View style={{ flex: 1 }}>
            <Text maxFontSizeMultiplier={1.2} style={s.bandName}>{x.name}</Text>
            <Text maxFontSizeMultiplier={1.2} style={s.bandWhen}>{x.when}</Text>
          </View>
          {picked === x.name && (
            <>
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 4, borderColor: O.gold }]} />
              <MaterialCommunityIcons name="check-circle" size={34} color={O.gold} />
            </>
          )}
        </Tap>
      ))}
      <Tap
        onPress={() => choose('all')} {...role('all')}
        style={[s.all, { paddingBottom: Math.max(insets.bottom, 8) }, picked === 'all' && { backgroundColor: O.gold }]} pressedStyle={{ opacity: 0.8 }}
      >
        <Text maxFontSizeMultiplier={1.25} style={[s.allText, picked === 'all' && { color: O.ink }]}>Honestly, all of them</Text>
      </Tap>
    </View>
  );
}

function You({ p, update, onContinue }: { p: Progress; update: (c: Partial<Progress>) => void; onContinue: () => void }) {
  const glass = useGlass();
  const [problem, setProblem] = useState<string | null>(null);
  const go = () => {
    if (containsProfanity(p.name)) { setProblem('Please choose a different name.'); return; }
    onContinue();
  };
  const pick = (gender: 'female' | 'male') => { Haptics.selectionAsync().catch(() => {}); update({ gender }); };
  return (
    <Frame
      title="What should we call you?" sub="Your garden greets you by name. Optional."
      footer={<><Button label="Continue" onPress={go} /><Note>We never see any of this.</Note></>}
    >
      <View style={{ paddingHorizontal: 22, marginTop: 20 }}>
        <TextInput
          value={p.name} onChangeText={(name) => { setProblem(null); update({ name }); }}
          placeholder="Your name" placeholderTextColor="#5d657c" accessibilityLabel="Your name"
          maxLength={24} autoCapitalize="words" autoCorrect={false} autoComplete="given-name" textContentType="givenName"
          returnKeyType="done" selectionColor="#b06f33" maxFontSizeMultiplier={1.3} style={s.input}
        />
        {!!problem && <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={s.problem}>{problem}</Text>}
        <Text maxFontSizeMultiplier={1.3} style={s.question}>Are you a sister or a brother?</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 10 }}>
          <Option icon="gender-female" label="Sister" selected={p.gender === 'female'} onPress={() => pick('female')} style={{ flex: 1 }} />
          <Option icon="gender-male" label="Brother" selected={p.gender === 'male'} onPress={() => pick('male')} style={{ flex: 1 }} />
        </View>
        {p.gender === 'female' && (
          <View style={[s.card, glass, { flexDirection: 'row', gap: 14, marginTop: 12 }]}>
            <MaterialCommunityIcons name="moon-waning-crescent" size={26} color="#c3cbf5" />
            <Text maxFontSizeMultiplier={1.35} style={[s.body, { flex: 1 }]}>
              <Text style={s.strong}>Hayd Days are ready for you.</Text>{'\n'}
              Turn them on in Settings when you need them. Reminders go quiet and your streaks are held.
            </Text>
          </View>
        )}
      </View>
    </Frame>
  );
}

function Times({ times, upcoming, waiting, place, madhab, onMadhab, onChooseCity, onContinue }: {
  times: Record<string, string> | null | any; upcoming: any; waiting: boolean; place: string | null; madhab: Madhab;
  onMadhab: (m: Madhab) => void; onChooseCity: () => void; onContinue: () => void;
}) {
  const glass = useGlass();
  const next = times && upcoming ? nextPrayerInstant(upcoming, new Date()) : null;
  // After Isha the next prayer is tomorrow's, and this list is today's.
  const nextToday = next && next.at.toDateString() === new Date().toDateString() ? next.prayer : null;
  const sub = times
    ? (place ? `${place}, worked out on this phone.` : 'For where you are, worked out on this phone.')
    : waiting ? 'Working them out on this phone.' : 'Choose a city and they’ll be here.';
  return (
    <Frame title="Your times for today" sub={sub} footer={<Button label="Continue" onPress={onContinue} />}>
      <View style={{ paddingHorizontal: 22, marginTop: 18, gap: 12 }}>
        {times || waiting ? (
          <View style={[s.card, glass, { padding: 8 }]}>
            {PRAYERS.map((x) => {
              const on = nextToday === x.name;
              const at = times ? clock12(times[x.name]) : '';
              return (
                <View key={x.name} accessible accessibilityLabel={`${x.name}, ${at}${on ? ', next' : ''}`} style={[s.time, on && { backgroundColor: O.gold }]}>
                  <Image source={x.art} style={{ width: 32, height: 32, borderRadius: 16 }} />
                  <Text maxFontSizeMultiplier={1.25} style={[s.timeText, { flex: 1 }, on && { color: O.ink }]}>{x.name}</Text>
                  <Text maxFontSizeMultiplier={1.25} style={[s.timeText, s.numbers, on && { color: O.ink }]}>{on ? `Next, ${at}` : at}</Text>
                </View>
              );
            })}
          </View>
        ) : (
          <Button quiet label="Choose my city" icon="city-variant-outline" onPress={onChooseCity} />
        )}
        <View style={[s.card, glass, { padding: 14 }]}>
          <Text maxFontSizeMultiplier={1.35} style={[s.body, { paddingHorizontal: 3 }]}>
            <Text style={s.strong}>Asr time.</Text> Schools of thought differ. Not sure? Leave it as it is.
          </Text>
          <View accessibilityRole="radiogroup" style={s.switch}>
            {([['standard', 'Earlier'], ['hanafi', 'Later (Hanafi)']] as const).map(([id, label]) => (
              <Tap
                key={id} onPress={() => onMadhab(id)} accessibilityRole="radio" accessibilityState={{ selected: madhab === id, checked: madhab === id }}
                style={[s.switchHalf, madhab === id && { backgroundColor: O.gold }]} pressedStyle={{ opacity: 0.8 }}
              >
                <Text maxFontSizeMultiplier={1.25} style={[s.switchText, madhab === id && { color: O.ink }]}>{label}</Text>
              </Tap>
            ))}
          </View>
        </View>
      </View>
    </Frame>
  );
}

/** Twenty to eight in the morning, less ten minutes: "7:30am". */
function minutesBefore(time24: string, minutes: number): string {
  const [h, m] = time24.split(':').map(Number);
  const t = (h * 60 + m - minutes + 1440) % 1440;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

function Remind({ prayer, times, declined, busy, onAsk, onContinue }: {
  prayer: PrayerName; times: any; declined: boolean; busy: boolean; onAsk: () => void; onContinue: () => void;
}) {
  if (declined) {
    return (
      <Frame
        key="declined" title="No reminders for now." sub="If you change your mind, you can turn them on in Settings."
        garden={(area) => <GardenOn area={area} ground={firstGround} trees={WITH_SAPLING} />}
        footer={<><Button label="Continue" onPress={onContinue} /><Button quiet label="Open Settings" onPress={() => { Linking.openSettings().catch(() => {}); }} /></>}
      />
    );
  }
  const endsAt: Record<string, string> = { Fajr: 'Sunrise', Dhuhr: 'Asr', Asr: 'Maghrib', Maghrib: 'Isha' };
  const starts = times ? clock12(times[prayer]) : null;
  const warns = times ? clock12(minutesBefore(times[endsAt[prayer]], DEADLINE_WARNING_MINUTES)) : null;
  return (
    <Frame
      title="Shall we remind you?" sub="This is what you’ll see on your phone."
      garden={(area) => <GardenOn area={area} most={0.84} ground={firstGround} trees={WITH_SAPLING} />}
      groundMin={120}
      above={
        <View style={{ paddingHorizontal: 22, marginTop: 8 }}>
          <Preview {...PRAYER_MESSAGES[prayer]} at={starts} />
          <Preview {...deadlineMessage(prayer)} at={warns} />
        </View>
      }
      footer={<Button label="Continue" busy={busy} onPress={onAsk} />}
    />
  );
}

function Preview({ title, body, at }: { title: string; body: string; at: string | null }) {
  return (
    <View accessible accessibilityLabel={`Example reminder: ${title}. ${body}`} style={s.preview}>
      <Image source={APP_ICON} style={{ width: 38, height: 38, borderRadius: 9 }} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Text maxFontSizeMultiplier={1.3} style={s.previewTitle}>{title}</Text>
          {at && <Text maxFontSizeMultiplier={1.3} style={s.previewAt}>{at}</Text>}
        </View>
        <Text maxFontSizeMultiplier={1.3} style={s.previewBody}>{body}</Text>
      </View>
    </View>
  );
}

function FirstPrayer({ marked, later, watered, upcoming, onYes, onLater, onWatered, onContinue }: {
  marked: PrayerName | null; later: boolean; watered: boolean; upcoming: any;
  onYes: (p: PrayerName) => void; onLater: () => void; onWatered: () => void; onContinue: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  const open = upcoming ? openPrayerWindow(upcoming, now) : null;
  const next = upcoming ? nextPrayerInstant(upcoming, now) : null;
  const garden = (area: any) => <GardenOn area={area} ground={marked ? secondGround : firstGround} trees={WITH_SAPLING} />;
  const go = <Button label="Continue" onPress={onContinue} />;
  if (marked) {
    return <Frame fade={false} centered title={<Title key="yes" style={{ textAlign: 'center' }}>{marked}, day 1.</Title>} sub="Your first streak has begun. Every prayer has its own, and each one grows your garden." garden={garden} footer={<><DayOne prayer={marked} />{go}</>} />;
  }
  if (open && later) return <WaterSapling prayer={open} watered={watered} onWatered={onWatered} onContinue={onContinue} />;
  if (open) {
    // Before Fajr, Isha still belongs to the night before.
    const early = open === 'Isha' && next?.prayer === 'Fajr' && next.at.toDateString() === now.toDateString();
    return (
      <Frame
        fade={false} centered title={early ? `Have you prayed ${open}?` : `Have you prayed ${open} today?`} sub="Either way, your garden starts here." garden={garden}
        footer={<><Button label="Yes, alhamdulillah" onPress={() => onYes(open)} /><Button quiet label="Not yet" onPress={onLater} /></>}
      />
    );
  }
  return next ? (
    <Frame
      centered title={`${next.prayer} is next, at ${clock12(`${next.at.getHours()}:${next.at.getMinutes()}`)}.`}
      sub="When you have prayed it, tap it in the app and your garden grows." garden={garden} footer={go}
    />
  ) : (
    <Frame centered title="Your garden is ready." sub="When you have prayed, tap that prayer in the app and your garden grows." garden={garden} footer={go} />
  );
}

/** The five streaks, with the first one begun. As tall as the button it replaces, so the garden stays put. */
function DayOne({ prayer }: { prayer: PrayerName }) {
  const glass = useGlass();
  return (
    <View accessible accessibilityLabel={`${prayer} streak, 1 day`} style={[s.streaks, glass]}>
      {PRAYERS.map((x) => {
        const on = x.name === prayer;
        return (
          <View key={x.name} style={[s.streak, on && { backgroundColor: O.gold }]}>
            <Image source={x.art} style={{ width: 30, height: 30, borderRadius: 15, opacity: on ? 1 : 0.5 }} />
            {on && <Image source={FIRE} style={{ width: 20, height: 20 }} resizeMode="contain" />}
            {on && <Text maxFontSizeMultiplier={1.2} style={s.streakDay}>1</Text>}
          </View>
        );
      })}
    </View>
  );
}

function Ready({ p, niyyah, onContinue }: { p: Progress; niyyah: string; onContinue: () => void }) {
  const glass = useGlass();
  const name = p.name.trim();
  return (
    <Frame title={name ? `${name}, this is ready for you.` : 'This is ready for you.'} footer={<Button label="Continue" onPress={onContinue} />}>
      <View style={{ paddingHorizontal: 22, marginTop: 18, gap: 12 }}>
        <View style={[s.card, glass]}>
          <Text maxFontSizeMultiplier={1.25} style={s.quote}>“{niyyah}”</Text>
          {readyLines(p).map((l) => (
            <View key={l.text} style={s.line}>
              <MaterialCommunityIcons name={l.icon as IconName} size={21} color={O.peach} style={{ marginTop: 1 }} />
              <View style={{ flex: 1 }}>
                <Text maxFontSizeMultiplier={1.35} style={s.lineText}>{l.text}</Text>
                {!!l.detail && <Text maxFontSizeMultiplier={1.35} style={s.lineDetail}>{l.detail}</Text>}
              </View>
            </View>
          ))}
        </View>
        <View style={[s.card, { backgroundColor: O.cream, alignItems: 'center' }]}>
          <Text maxFontSizeMultiplier={1.2} style={s.arabic} accessibilityLanguage="ar">فَاذْكُرُونِي أَذْكُرْكُمْ</Text>
          <Text maxFontSizeMultiplier={1.35} style={[s.dark, { fontSize: 16.5, lineHeight: 23 }]}>So remember Me; I will remember you.</Text>
          <Text maxFontSizeMultiplier={1.35} style={s.darkSource}>Qur’an 2:152</Text>
          <View style={s.rule} />
          <Text maxFontSizeMultiplier={1.35} style={s.dark}>
            <Text style={{ fontWeight: '700' }}>The full Qur’an is free, always.</Text>{'\n'}So are prayer times, qibla and duas.
          </Text>
        </View>
      </View>
    </Frame>
  );
}

const shadow = { textShadowColor: 'rgba(10,20,50,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8 };
const s = StyleSheet.create({
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  options: { paddingHorizontal: 22, marginTop: 18, gap: 8 },
  source: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: O.gold, textAlign: 'center', marginTop: 18, ...shadow },
  plainSub: { fontSize: 17, lineHeight: 24, marginTop: 8, color: '#fff' },
  band: { flex: 1, minHeight: 64, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, backgroundColor: 'rgb(15,27,60)' },
  bandName: { fontFamily: FONTS.display, fontSize: 27, lineHeight: 32, color: '#fff' },
  bandWhen: { fontSize: 15, lineHeight: 20, color: '#fff' },
  all: { minHeight: 66, paddingTop: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0b1330' },
  allText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  input: { minHeight: 58, borderRadius: 17, backgroundColor: O.cream, color: O.ink, paddingHorizontal: 18, fontSize: 19, fontWeight: '600' },
  problem: { color: O.error, fontSize: 15, lineHeight: 20, marginTop: 8, marginHorizontal: 4, ...shadow },
  question: { color: '#fff', fontSize: 17, lineHeight: 23, fontWeight: '600', marginTop: 26, marginBottom: 10, ...shadow },
  card: { borderRadius: 22, padding: 18 },
  body: { color: '#fff', fontSize: 16, lineHeight: 22 },
  strong: { fontWeight: '700' },
  time: { minHeight: 48, borderRadius: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  timeText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  numbers: { fontVariant: ['tabular-nums'] },
  switch: { flexDirection: 'row', backgroundColor: '#0a1230', borderRadius: 14, padding: 4, marginTop: 10 },
  switchHalf: { flex: 1, minHeight: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  switchText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  preview: { flexDirection: 'row', gap: 11, borderRadius: 20, backgroundColor: 'rgba(238,241,247,0.96)', paddingHorizontal: 14, paddingVertical: 12, marginTop: 10 },
  previewTitle: { flex: 1, color: O.ink, fontSize: 15.5, lineHeight: 20, fontWeight: '700' },
  previewAt: { color: '#4a5166', fontSize: 13.5, lineHeight: 20 },
  previewBody: { color: O.ink, fontSize: 15, lineHeight: 20, marginTop: 1 },
  streaks: { height: 56, borderRadius: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 9 },
  streak: { height: 40, borderRadius: 20, paddingHorizontal: 5, flexDirection: 'row', alignItems: 'center', gap: 5 },
  streakDay: { fontFamily: FONTS.display, fontSize: 21, lineHeight: 26, color: O.ink, paddingRight: 8 },
  quote: { fontFamily: FONTS.display, fontSize: 21, lineHeight: 28, color: '#fff', marginBottom: 8 },
  line: { flexDirection: 'row', gap: 13, paddingVertical: 7 },
  lineText: { color: '#fff', fontSize: 16.5, lineHeight: 22 },
  lineDetail: { color: O.soft, fontSize: 14.5, lineHeight: 19, marginTop: 1 },
  arabic: { fontFamily: FONTS.arabic, fontSize: 33, lineHeight: 60, color: O.ink, writingDirection: 'rtl', textAlign: 'center' },
  dark: { color: O.ink, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  darkSource: { color: '#7a4a1c', fontSize: 14.5, lineHeight: 20, fontWeight: '600', marginTop: 3 },
  rule: { height: 1, alignSelf: 'stretch', backgroundColor: '#d9d2c2', marginVertical: 12 },
});
