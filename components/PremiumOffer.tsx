import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PREMIUM_LIMITS, PREMIUM_PLANS, type LocalizedPrices, type TrialEligibility } from '../hooks/usePremium';
import { track } from '../hooks/analytics';
import { FONTS } from '../theme/typography';
import { dayLabel, reminderDay, trialEndsOn } from '../lib/trialReminder';

// The Premium offer, shared by the in-app paywall and the last step of
// onboarding so the two can never drift apart in what they promise.
//
// The layout answers three questions in order: what do I get (three things,
// pictured), what happens next (a dated timeline that ends with when I pay and
// how to stop), and what does it cost (two plans, the yearly one picked).

const HERO = require('../assets/Garden Assets/Paywall/Paywall_Header.jpg');
const HERO_RATIO = 780 / 1179; // the picture's height over its width
const HERO_SKY = '#0a111d'; // its topmost sky, carried on above it
const CROWN = 0.215; // how far down the picture the tallest tree starts
const ROOTS = 0.8; // and where the lowest roots end

// Full screen, the whole offer has to be readable without scrolling. These are
// the same things in the same order, a little closer together each step; the
// page takes the first that fits. Only very large text sizes ever scroll.
const FITS = [
  { title: 33, titleLine: 40, icon: 44, glyph: 22, gap: 12, oneLine: false, plus: true, step: 47, plan: 60, planGap: 16, cta: 54 },
  { title: 31, titleLine: 37, icon: 40, glyph: 20, gap: 9, oneLine: false, plus: false, step: 43, plan: 54, planGap: 15, cta: 52 },
  { title: 29, titleLine: 34, icon: 36, glyph: 18, gap: 8, oneLine: true, plus: false, step: 40, plan: 50, planGap: 14, cta: 50 },
  { title: 26, titleLine: 30, icon: 32, glyph: 17, gap: 5, oneLine: true, plus: false, step: 37, plan: 46, planGap: 13, cta: 48 },
];

// Apple requires working links to the Terms of Use and Privacy Policy wherever
// a subscription is sold (Guideline 3.1.2).
const PRIVACY_POLICY_URL = 'https://growpray.com/privacy-policy.html';
const TERMS_OF_USE_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

const C = {
  navy: '#0f1526',
  card: '#182039',
  cardLine: '#27304c',
  text: '#f1ede6',
  sub: '#aab2c4',
  muted: '#7a839a',
  gold: '#f3c471',
  peach: '#e8a87c',
  ink: '#14182a',
};

export type Plan = 'monthly' | 'yearly';

export interface PremiumOfferProps {
  /** 'screen' fills the page with the picture under the clock; 'card' sits inside onboarding's frame. */
  variant: 'screen' | 'card';
  prices: LocalizedPrices;
  trialEligible?: TrialEligibility;
  plan: Plan;
  onPlan: (p: Plan) => void;
  onStart: () => void;
  purchasing: boolean;
  onRestore: () => void;
  restoring: boolean;
  error?: string | null;
  /** One line under the title saying why the paywall opened, when it was opened by something. */
  context?: string;
  onClose?: () => void;
  /** Onboarding's way past the offer. */
  decline?: { label: string; onPress: () => void };
  /** For analytics: where this offer is being shown. */
  source: string;
}

// ─── Fireflies over the hill ─────────────────────────────────────────────────

// Where each firefly hangs in the picture, as fractions of its width and height.
const FLIES = [
  [0.22, 0.62], [0.36, 0.55], [0.45, 0.68], [0.57, 0.5], [0.66, 0.64],
  [0.75, 0.47], [0.83, 0.6], [0.3, 0.44], [0.6, 0.73],
];

function Fireflies({ width, height }: { width: number; height: number }) {
  const [reduce, setReduce] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then(r => live && setReduce(r)).catch(() => live && setReduce(false));
    return () => { live = false; };
  }, []);
  const values = useRef(FLIES.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (reduce !== false) return;
    const loops = values.map((v, i) => {
      const half = 1300 + ((i * 377) % 900);
      return Animated.loop(Animated.sequence([
        Animated.delay((i * 530) % 1700),
        Animated.timing(v, { toValue: 1, duration: half, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: half, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]));
    });
    loops.forEach(l => l.start());
    return () => loops.forEach(l => l.stop());
  }, [reduce]);
  if (reduce === null) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {FLIES.map(([fx, fy], i) => {
        const v = values[i];
        return (
          <Animated.View key={i} style={{
            position: 'absolute', left: fx * width - 7, top: fy * height - 7, width: 14, height: 14,
            alignItems: 'center', justifyContent: 'center',
            opacity: reduce ? 0.7 : v.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] }),
            transform: reduce ? [] : [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [2, -4] }) }],
          }}>
            <View style={s.flyGlow} />
            <View style={s.flyCore} />
          </Animated.View>
        );
      })}
    </View>
  );
}

// ─── The offer ───────────────────────────────────────────────────────────────

export function PremiumOffer(props: PremiumOfferProps) {
  const { variant, prices, plan, onPlan, onStart, purchasing, onRestore, restoring, error, context, onClose, decline, source } = props;
  const card = variant === 'card';
  const { width: winW, height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [boxW, setBoxW] = useState(card ? winW - 40 : winW);

  const trialDays = PREMIUM_PLANS[plan].trialDays;
  const trial = props.trialEligible ? props.trialEligible[plan] : true;
  const endsOn = useMemo(() => dayLabel(trialEndsOn(Date.now(), trialDays)), [trialDays]);
  const yearlyPrice = prices.yearly;
  const price = plan === 'yearly' ? `${yearlyPrice} a year` : `${prices.monthly} a month`;

  // The picture keeps its shape. Full screen, a short phone trims the sky above
  // the trees. Onboarding's card is shorter still, so there it is framed on the
  // trees themselves (crowns to roots) and the grass below fades into the card.
  const naturalH = boxW * HERO_RATIO;
  //
  // Full screen, the crowns start just below the clock and the notch, and the
  // picture takes whatever height the words leave over.
  const [fitStep, setFitStep] = useState(0);
  const [pageH, setPageH] = useState(winH);
  // The height of the words, and which step it was measured at: moving on again
  // before the new step has been measured would skip straight to the tightest.
  const [words, setWords] = useState({ step: -1, h: 0 });
  const fit = FITS[fitStep];
  const bottomPad = Math.max(insets.bottom - 6, 12);
  const crownGap = insets.top + 6;
  const leastHero = crownGap + naturalH * (ROOTS - CROWN) * (fitStep === FITS.length - 1 ? 0.8 : 1);
  const spare = pageH - bottomPad - words.h;
  const fits = spare >= leastHero;
  useEffect(() => {
    if (!card && words.step === fitStep && !fits && fitStep < FITS.length - 1) setFitStep(fitStep + 1);
  }, [card, words, fits, fitStep]);
  const heroH = card ? naturalH * 0.62 : Math.min(Math.max(spare, leastHero), crownGap + naturalH * (1 - CROWN));
  const heroTop = card ? -naturalH * 0.18 : crownGap - naturalH * CROWN;

  const pick = (p: Plan) => {
    onPlan(p);
    track('paywall_plan_selected', { plan: p, source });
  };

  // Onboarding's card has less room, so the same three things in one line each.
  const short = card || fit.oneLine;
  const features = [
    { icon: 'tree' as const, text: short ? 'Every tree' : 'Every tree\nin the shop' },
    { icon: 'arrow-expand-all' as const, text: short ? 'No garden limit' : 'A garden\nwith no limit' },
    { icon: 'snowflake' as const, text: short ? `${PREMIUM_LIMITS.monthlyFreeFreezes} freezes a month` : `${PREMIUM_LIMITS.monthlyFreeFreezes} streak freezes\na month` },
  ];
  const steps = [
    { icon: 'lock-open-variant' as const, title: 'Today: everything opens', sub: `All of Premium, free for ${trialDays} days.`, lit: true },
    { icon: 'bell' as const, title: `Day ${reminderDay(trialDays)}: a reminder`, sub: 'We let you know before your trial ends.' },
    { icon: 'check' as const, title: `Day ${trialDays}: your plan begins`, sub: `Cancel any time before ${endsOn}.` },
  ];

  const icon = card ? 36 : fit.icon;
  const planSize = { minHeight: card ? 50 : fit.plan, paddingVertical: card || fitStep > 0 ? 6 : 10 };

  const body = (
    <>
      <View style={{ height: heroH, overflow: 'hidden', backgroundColor: card ? undefined : HERO_SKY }}>
        <Image source={HERO} style={{ position: 'absolute', left: 0, top: heroTop, width: boxW, height: naturalH }} resizeMode="cover" />
        <View style={{ position: 'absolute', left: 0, top: heroTop, width: boxW, height: naturalH }}>
          <Fireflies width={boxW} height={naturalH} />
        </View>
        <LinearGradient pointerEvents="none" colors={['rgba(15,21,38,0)', C.navy]} locations={[0, 1]}
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: card ? 18 : 28 }} />
      </View>

      <View style={{ paddingHorizontal: card ? 16 : 20 }} onLayout={e => setWords({ step: fitStep, h: e.nativeEvent.layout.height })}>
        <Text accessibilityRole="header" style={[s.title, card ? { fontSize: 29, lineHeight: 33, marginTop: 2 } : { fontSize: fit.title, lineHeight: fit.titleLine }]}>
          Grow Pray <Text style={{ color: C.gold }}>Premium</Text>
        </Text>
        {!!context && <Text style={s.context}>{context}</Text>}

        <View style={[s.features, { marginTop: card ? 10 : fit.gap }]}>
          {features.map(f => (
            <View key={f.icon} style={s.feature}>
              <View style={[s.featureIcon, { width: icon, height: icon, borderRadius: icon / 2 }]}>
                <MaterialCommunityIcons name={f.icon} size={card ? 18 : fit.glyph} color={C.peach} />
              </View>
              <Text style={[s.featureText, short && { fontSize: 13, lineHeight: 17 }, !card && fitStep === 3 && { marginTop: 4 }]}>{f.text}</Text>
            </View>
          ))}
        </View>
        {!card && fit.plus && <Text style={s.plus}>Plus {PREMIUM_LIMITS.coinMultiplier}× coins, insights, verse notes and more.</Text>}

        {trial && (
          <View style={[s.timeline, { marginTop: card ? 10 : fit.gap + 2 }]}>
            {steps.map((st, i) => (
              <View key={st.title} style={[s.step, { minHeight: card ? 41 : fit.step }]}>
                <View style={s.stepRail}>
                  {i < steps.length - 1 && <View style={s.stepLine} />}
                  <View style={[s.stepIcon, st.lit && s.stepIconLit]}>
                    <MaterialCommunityIcons name={st.icon} size={17} color={st.lit ? C.ink : C.peach} />
                  </View>
                </View>
                <View style={{ flex: 1, paddingTop: 2 }}>
                  <Text style={[s.stepTitle, short && { fontSize: 14.5 }]}>{st.title}</Text>
                  <Text style={[s.stepSub, short && { fontSize: 13, marginTop: 0 }]}>{st.sub}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={[s.plans, { marginTop: card ? 8 : fit.gap }]}>
          <TouchableOpacity
            accessibilityRole="radio" accessibilityState={{ selected: plan === 'monthly' }}
            onPress={() => pick('monthly')} activeOpacity={0.85}
            style={[s.plan, plan === 'monthly' && s.planOn, planSize]}
          >
            <Text style={s.planName}>Monthly</Text>
            <View style={{ flex: 1 }} />
            <Text style={s.planPrice}>{prices.monthly}<Text style={s.planUnit}>/mo</Text></Text>
            <Tick on={plan === 'monthly'} />
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="radio" accessibilityState={{ selected: plan === 'yearly' }}
            onPress={() => pick('yearly')} activeOpacity={0.85}
            style={[s.plan, plan === 'yearly' && s.planOn, planSize, { marginTop: card ? 14 : fit.planGap }]}
          >
            <View style={s.badge}>
              <Text style={s.badgeText}>{prices.savings ? `Save ${prices.savings}` : 'Best value'}</Text>
            </View>
            <View style={{ flex: 1, paddingTop: card ? 0 : 5 }}>
              <Text style={s.planName}>Yearly</Text>
              <Text style={s.planMeta} numberOfLines={1}>
                {prices.savings ? <><Text style={s.strike}>{prices.yearlyOriginal}</Text>{'  '}</> : null}
                Just {prices.yearlyPerMonth} a month
              </Text>
            </View>
            <Text style={s.planPrice}>{yearlyPrice}<Text style={s.planUnit}>/yr</Text></Text>
            <Tick on={plan === 'yearly'} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          accessibilityRole="button" onPress={onStart} disabled={purchasing} activeOpacity={0.85}
          style={[s.cta, { marginTop: card ? 12 : fit.gap + 2, height: card ? 50 : fit.cta }, purchasing && { opacity: 0.75 }]}
        >
          {purchasing
            ? <ActivityIndicator color={C.ink} />
            : <Text style={s.ctaText}>{trial ? `Start my ${trialDays} free days` : 'Subscribe'}</Text>}
        </TouchableOpacity>
        {!!error && <Text style={s.error}>{error}</Text>}
        {/* Billed amount stated plainly beside the trial: App Review 3.1.2(c). */}
        <Text style={s.fine}>
          {trial
            ? (card ? `Nothing to pay today, then ${price}.` : `Nothing to pay today. Then ${price} until you cancel.`)
            : `${price} until you cancel. Cancel any time in your iPhone's Settings.`}
        </Text>

        {decline && (
          <TouchableOpacity onPress={decline.onPress} style={[s.decline, card && { height: 40 }]} activeOpacity={0.7}>
            <Text style={s.declineText}>{decline.label}</Text>
          </TouchableOpacity>
        )}
        {card && (
          <Text style={s.promise}>The full Qur'an, Nawawi's hadith, prayer times and duas stay free for everyone, always.</Text>
        )}

        <View style={s.legal}>
          <TouchableOpacity onPress={onRestore} disabled={restoring} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={s.legalLink}>{restoring ? 'Restoring…' : 'Restore purchases'}</Text>
          </TouchableOpacity>
          <Text style={s.legalDot}>·</Text>
          <TouchableOpacity onPress={() => { Linking.openURL(TERMS_OF_USE_URL).catch(() => {}); }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={s.legalLink}>Terms</Text>
          </TouchableOpacity>
          <Text style={s.legalDot}>·</Text>
          <TouchableOpacity onPress={() => { Linking.openURL(PRIVACY_POLICY_URL).catch(() => {}); }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={s.legalLink}>Privacy</Text>
          </TouchableOpacity>
        </View>
      </View>
    </>
  );

  if (card) {
    return (
      <View style={s.card} onLayout={e => setBoxW(e.nativeEvent.layout.width)}>
        {body}
        <View style={{ height: 10 }} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.navy }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: bottomPad }}
        showsVerticalScrollIndicator={false}
        bounces={false}
        scrollEnabled={!fits}
        onLayout={e => { setBoxW(e.nativeEvent.layout.width); setPageH(e.nativeEvent.layout.height); }}
      >
        {body}
      </ScrollView>
      {onClose && (
        <TouchableOpacity
          accessibilityRole="button" accessibilityLabel="Close"
          onPress={onClose} activeOpacity={0.7} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={[s.close, { top: insets.top + 8 }]}
        >
          <MaterialCommunityIcons name="close" size={22} color="#fff" />
        </TouchableOpacity>
      )}
    </View>
  );
}

function Tick({ on }: { on: boolean }) {
  return (
    <View style={[s.tick, on && s.tickOn]}>
      {on && <MaterialCommunityIcons name="check" size={16} color={C.ink} />}
    </View>
  );
}

const s = StyleSheet.create({
  flyGlow: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: 'rgba(255,214,120,0.16)' },
  flyCore: {
    width: 3.5, height: 3.5, borderRadius: 2, backgroundColor: '#fff0be',
    shadowColor: '#ffd36b', shadowOpacity: 1, shadowRadius: 4, shadowOffset: { width: 0, height: 0 },
  },
  title: { fontFamily: FONTS.display, fontSize: 33, lineHeight: 40, color: '#fbf6ee', textAlign: 'center', letterSpacing: -0.3 },
  context: { fontSize: 14, lineHeight: 19, color: C.sub, textAlign: 'center', marginTop: 4, marginHorizontal: 12 },
  features: { flexDirection: 'row', marginTop: 12 },
  feature: { flex: 1, alignItems: 'center' },
  featureIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(232,168,124,0.14)', alignItems: 'center', justifyContent: 'center' },
  featureText: { marginTop: 7, fontSize: 14, lineHeight: 18, color: C.text, textAlign: 'center' },
  plus: { marginTop: 8, fontSize: 12, lineHeight: 16, color: C.muted, textAlign: 'center', marginHorizontal: 8 },
  timeline: { marginTop: 14, paddingHorizontal: 4 },
  step: { flexDirection: 'row', gap: 14, minHeight: 47 },
  stepRail: { width: 32, alignItems: 'center' },
  stepLine: { position: 'absolute', top: 30, bottom: -2, width: 2, backgroundColor: '#2a3350' },
  stepIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#1e2742', alignItems: 'center', justifyContent: 'center' },
  stepIconLit: { backgroundColor: C.peach },
  stepTitle: { color: '#fbf6ee', fontSize: 16, fontWeight: '700' },
  stepSub: { color: C.sub, fontSize: 14, marginTop: 1 },
  plans: { marginTop: 10 },
  plan: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingHorizontal: 16, paddingVertical: 10,
    borderRadius: 18, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.cardLine,
  },
  planOn: { borderColor: C.gold, borderWidth: 2, backgroundColor: '#1c2236' },
  planName: { color: '#fbf6ee', fontSize: 17, fontWeight: '700' },
  planMeta: { color: C.sub, fontSize: 13, marginTop: 2 },
  strike: { textDecorationLine: 'line-through', color: C.muted },
  planPrice: { color: '#fbf6ee', fontSize: 18, fontWeight: '700' },
  planUnit: { color: C.sub, fontSize: 13, fontWeight: '500' },
  badge: { position: 'absolute', top: -11, left: 14, height: 22, paddingHorizontal: 9, borderRadius: 11, backgroundColor: C.gold, justifyContent: 'center' },
  badgeText: { color: C.ink, fontSize: 12, fontWeight: '700' },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#4a5372', alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: C.gold, borderColor: C.gold },
  cta: { marginTop: 14, height: 54, borderRadius: 28, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: C.ink, fontSize: 18, fontWeight: '700' },
  error: { color: '#f87171', fontSize: 13, textAlign: 'center', marginTop: 8 },
  fine: { color: C.sub, fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 18 },
  decline: { marginTop: 8, height: 42, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(247,241,232,0.2)', alignItems: 'center', justifyContent: 'center' },
  declineText: { color: 'rgba(247,241,232,0.72)', fontSize: 14, fontWeight: '700' },
  promise: { color: C.muted, fontSize: 11.5, lineHeight: 15, textAlign: 'center', marginTop: 8, marginHorizontal: 6 },
  legal: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 9 },
  legalLink: { color: C.muted, fontSize: 12, fontWeight: '500' },
  legalDot: { color: '#4a5372', fontSize: 12 },
  card: { backgroundColor: C.navy, borderRadius: 28, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  close: {
    position: 'absolute', right: 16, width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(15,21,38,0.55)', alignItems: 'center', justifyContent: 'center',
  },
});
