// The two moments Premium is offered in onboarding. Nothing here mentions the
// size of the garden: people meet that later, once they have filled it.
//
// App Review 3.1.2: both screens carry the billed price beside the trial, and
// links to restore, terms and privacy.

import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PREMIUM_LIMITS, PREMIUM_PLANS, type LocalizedPrices, type TrialEligibility } from '../../hooks/usePremium';
import { track } from '../../hooks/analytics';
import { REMIND_DAYS_BEFORE_END, dayLabel, trialEndsOn } from '../../lib/trialReminder';
import { TREE_ART } from '../Celebrations';
import { stageNames } from '../../lib/treeFeet';
import { Tap } from '../SettingsList';
import type { Plan } from '../PremiumOffer';
import { GardenOn, SAPLING_PICTURE, type PlantedPicture } from './GardenPicture';
import { FONTS } from '../../theme/typography';
import { Button, Frame, O, Title, useGlass, type IconName } from './ui';

const HEADER = require('../../assets/Garden Assets/Paywall/Paywall_Header.jpg');
const HEADER_RATIO = 780 / 1179;
const PRIVACY_POLICY_URL = 'https://growpray.com/privacy-policy.html';
const TERMS_OF_USE_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const DAY = 24 * 60 * 60 * 1000;

export interface OfferProps {
  /** "I intend to come back to my prayers." */
  niyyah: string;
  plan: Plan;
  prices: LocalizedPrices;
  trialEligible?: TrialEligibility;
  /** Whether the phone will really show the trial reminder. */
  remindersOn: boolean;
  onStart: () => void;
  purchasing: boolean;
  onRestore: () => void;
  restoring: boolean;
  error: string | null;
  onDecline: () => void;
}

/** One set of facts for both screens, so their dates and prices can't disagree. */
function useTerms({ plan, prices, trialEligible }: Pick<OfferProps, 'plan' | 'prices' | 'trialEligible'>) {
  const [now] = useState(() => Date.now());
  const days = PREMIUM_PLANS[plan].trialDays;
  const ends = trialEndsOn(now, days);
  return {
    days,
    trial: trialEligible ? trialEligible[plan] : true,
    chargedOn: dayLabel(ends),
    remindedOn: dayLabel(new Date(ends.getTime() - REMIND_DAYS_BEFORE_END * DAY)),
    cancelBy: dayLabel(new Date(ends.getTime() - DAY)),
    price: plan === 'yearly' ? `${prices.yearly} a year` : `${prices.monthly} a month`,
  };
}

function StartButton({ terms, onStart, purchasing }: { terms: ReturnType<typeof useTerms>; onStart: () => void; purchasing: boolean }) {
  const label = terms.trial ? `Start my ${terms.days} free days` : `Subscribe for ${terms.price}`;
  return (
    <Button label={label} onPress={onStart} busy={purchasing}>
      {purchasing ? <ActivityIndicator color={O.ink} /> : undefined}
    </Button>
  );
}

function Legal({ onRestore, restoring }: Pick<OfferProps, 'onRestore' | 'restoring'>) {
  const link = (label: string, onPress: () => void, role: 'button' | 'link') => (
    <Tap onPress={onPress} accessibilityRole={role} style={s.legalLink} pressedStyle={{ opacity: 0.6 }}>
      <Text maxFontSizeMultiplier={1.3} style={s.legalText}>{label}</Text>
    </Tap>
  );
  return (
    <View style={s.legal}>
      {link(restoring ? 'Restoring…' : 'Restore purchases', onRestore, 'button')}
      {link('Terms', () => { Linking.openURL(TERMS_OF_USE_URL).catch(() => {}); }, 'link')}
      {link('Privacy', () => { Linking.openURL(PRIVACY_POLICY_URL).catch(() => {}); }, 'link')}
    </View>
  );
}

function Problem({ error }: { error: string | null }) {
  return error ? <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" maxFontSizeMultiplier={1.4} style={s.error}>{error}</Text> : null;
}

// ─── The offer itself ────────────────────────────────────────────────────────

export function PremiumStep(props: OfferProps & { onPlan: (p: Plan) => void }) {
  const { plan, prices, remindersOn, onPlan, onDecline, error } = props;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const terms = useTerms(props);
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    track('paywall_viewed', { source: 'onboarding' });
  }, []);

  // A short phone gives up the picture before it gives up any words, and more of
  // it when a message appears, so the prices are never pushed under the button.
  const pictureH = width * HEADER_RATIO;
  const shownH = Math.min(pictureH, Math.max(insets.top + (error ? 8 : 54), height - 601 - insets.bottom - (error ? 48 : 0)));

  const gains: [IconName, string][] = [
    ['tree', 'Every tree'],
    ['hand-coin', PREMIUM_LIMITS.coinMultiplier === 2 ? 'Twice the coins' : `${PREMIUM_LIMITS.coinMultiplier}× the coins`],
  ];
  const steps: { icon: IconName; when: string; what: string }[] = [
    { icon: 'lock-open-variant', when: 'Today', what: 'Everything opens. You pay nothing.' },
    ...(remindersOn ? [{ icon: 'bell' as IconName, when: terms.remindedOn, what: 'We remind you the trial is ending.' }] : []),
    {
      icon: 'calendar-check', when: terms.chargedOn,
      what: `${plan === 'yearly' ? `${prices.yearly} for the year` : terms.price} begins, unless you cancel by ${terms.cancelBy}.`,
    },
  ];
  const pick = (p: Plan) => { onPlan(p); track('paywall_plan_selected', { plan: p, source: 'onboarding' }); };

  return (
    <View style={{ flex: 1, backgroundColor: O.navy }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingBottom: 12 }} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
        <View style={{ height: shownH, overflow: 'hidden' }}>
          <Image source={HEADER} style={{ position: 'absolute', left: 0, bottom: 0, width, height: pictureH }} resizeMode="cover" />
          <LinearGradient pointerEvents="none" colors={['rgba(15,21,38,0)', O.navy]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 64 }} />
        </View>
        <View style={{ paddingHorizontal: 22, marginTop: -6 }}>
          {!!props.niyyah && <Text maxFontSizeMultiplier={1.25} style={s.niyyah}>“{props.niyyah}”</Text>}
          <Title oneLine style={{ textAlign: 'center', fontSize: 27, lineHeight: 34 }}>Help for the hard days.</Title>
          {/* One freeze covers a whole missed day (see the freeze step in App.tsx). */}
          <Text maxFontSizeMultiplier={1.3} style={s.lead}>
            {PREMIUM_LIMITS.monthlyFreeFreezes} streak freezes every month, so one hard day won’t undo your streaks.
          </Text>
          <View style={s.gains}>
            {gains.map(([icon, text]) => (
              <View key={text} style={s.gain}>
                <MaterialCommunityIcons name={icon} size={18} color={O.peach} />
                <Text maxFontSizeMultiplier={1.2} style={s.gainText}>{text}</Text>
              </View>
            ))}
          </View>

          {terms.trial ? (
            <View style={{ marginTop: 18 }}>
              {steps.map((st, i) => (
                <View key={st.when} style={s.step} accessible accessibilityLabel={`${st.when}. ${st.what}`}>
                  <View style={{ width: 32, alignItems: 'center' }}>
                    {i < steps.length - 1 && <View style={s.rail} />}
                    <View style={[s.dot, i === 0 && { backgroundColor: O.gold }]}>
                      <MaterialCommunityIcons name={st.icon} size={17} color={i === 0 ? O.ink : O.peach} />
                    </View>
                  </View>
                  <View style={{ flex: 1, paddingBottom: 12 }}>
                    <Text maxFontSizeMultiplier={1.35} style={s.when}>{st.when}</Text>
                    <Text maxFontSizeMultiplier={1.35} style={s.what}>{st.what}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text maxFontSizeMultiplier={1.35} style={[s.what, { textAlign: 'center', marginTop: 18, marginBottom: 6, fontSize: 16, lineHeight: 23 }]}>
              Golden and Cedar trees to plant, and coins that go twice as far.
            </Text>
          )}

          <View accessibilityRole="radiogroup" style={s.plans}>
            <PlanCard name="Monthly" price={prices.monthly} per="a month" on={plan === 'monthly'} onPress={() => pick('monthly')} />
            <PlanCard
              name={prices.savings ? `Yearly, save ${prices.savings}` : 'Yearly'} price={prices.yearly} per={`${prices.yearlyPerMonth} a month`}
              on={plan === 'yearly'} onPress={() => pick('yearly')} wide
            />
          </View>
        </View>
      </ScrollView>
      <View style={[s.bottom, { paddingBottom: Math.max(insets.bottom - 8, 8) }]}>
        <Problem error={error} />
        <StartButton terms={terms} onStart={props.onStart} purchasing={props.purchasing} />
        {!terms.trial && <Text maxFontSizeMultiplier={1.35} style={s.terms}>Renews until you cancel, any time in your iPhone’s Settings.</Text>}
        <Tap onPress={onDecline} accessibilityRole="button" style={s.decline} pressedStyle={{ opacity: 0.6 }}>
          <Text maxFontSizeMultiplier={1.3} style={s.declineText}>Keep the free garden</Text>
        </Tap>
        <Legal {...props} />
      </View>
    </View>
  );
}

function PlanCard({ name, price, per, on, wide, onPress }: { name: string; price: string; per: string; on: boolean; wide?: boolean; onPress: () => void }) {
  return (
    <Tap
      onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on, checked: on }} accessibilityLabel={`${name}, ${price}, ${per}`}
      style={[s.plan, { flex: wide ? 1.25 : 1 }, on && s.planOn]} pressedStyle={{ opacity: 0.8 }}
    >
      <Text maxFontSizeMultiplier={1.25} style={[s.planName, on && { color: O.gold, fontWeight: '600' }]}>{name}</Text>
      <Text maxFontSizeMultiplier={1.25} style={s.planPrice}>{price}</Text>
      <Text maxFontSizeMultiplier={1.25} style={s.planPer}>{per}</Text>
      {on && (
        <View style={{ position: 'absolute', right: 10, bottom: 11 }}>
          <MaterialCommunityIcons name="check-circle" size={23} color={O.gold} />
        </View>
      )}
    </Tap>
  );
}

// ─── One last look ───────────────────────────────────────────────────────────

export const fullGrown = (type: string): PlantedPicture => ({ source: TREE_ART[type][3], size: 1.55, tree: stageNames(type)[3] });
const LAST_LOOK: Record<string, PlantedPicture> = {
  '0,1': fullGrown('Golden'), '1,3': fullGrown('Cedar'), '2,2': SAPLING_PICTURE, '3,1': fullGrown('Cedar'), '4,3': fullGrown('Golden'),
};
const allGreen = () => 'recovered' as const;

export function LastLookStep(props: OfferProps) {
  const glass = useGlass();
  const terms = useTerms(props);
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    track('paywall_viewed', { source: 'onboarding_second_ask' });
  }, []);
  const gains: [IconName, string][] = [
    ['snowflake', `${PREMIUM_LIMITS.monthlyFreeFreezes} streak freezes every month`],
    ['tree', 'Golden and Cedar trees'],
    ['hand-coin', 'Twice the coins for every prayer'],
  ];
  return (
    <Frame
      centered
      title="Your garden is yours, either way." sub="Premium is there for the harder days."
      garden={(area) => <GardenOn area={area} most={1.02} headroom={0.3} ground={allGreen} trees={LAST_LOOK} scatter={false} />}
      groundMin={130}
      footer={
        <>
          <Problem error={props.error} />
          <StartButton terms={terms} onStart={props.onStart} purchasing={props.purchasing} />
          <Button quiet label="Keep the free garden" onPress={props.onDecline} />
          <Legal {...props} />
        </>
      }
    >
      <View style={[s.card, glass]}>
        {gains.map(([icon, text]) => (
          <View key={text} style={s.line}>
            <MaterialCommunityIcons name={icon} size={21} color={O.peach} />
            <Text maxFontSizeMultiplier={1.35} style={s.lineText}>{text}</Text>
          </View>
        ))}
        {/* On the card, right above the button, where it reads clearly on any sky. */}
        <Text maxFontSizeMultiplier={1.35} style={s.cardTerms}>
          {terms.trial
            ? `Nothing to pay today. ${terms.price} from ${terms.chargedOn}, unless you cancel by ${terms.cancelBy}.`
            : 'Renews until you cancel, any time in your iPhone’s Settings.'}
        </Text>
      </View>
    </Frame>
  );
}

const s = StyleSheet.create({
  niyyah: { fontFamily: FONTS.display, color: O.gold, fontSize: 16, lineHeight: 22, textAlign: 'center', marginBottom: 2 },
  lead: { color: '#fff', fontSize: 16, lineHeight: 22, textAlign: 'center', marginTop: 6, paddingHorizontal: 6 },
  gains: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 11, rowGap: 6, marginTop: 12 },
  gain: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  gainText: { color: '#fff', fontSize: 13.5, fontWeight: '600', letterSpacing: -0.2 },
  step: { flexDirection: 'row', gap: 13 },
  rail: { position: 'absolute', top: 32, bottom: 0, width: 2, backgroundColor: 'rgba(232,168,124,0.45)' },
  dot: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#26304f', alignItems: 'center', justifyContent: 'center' },
  when: { color: '#fff', fontSize: 16, lineHeight: 20, fontWeight: '700' },
  what: { color: O.soft, fontSize: 14.5, lineHeight: 19 },
  plans: { flexDirection: 'row', gap: 10, marginTop: 8 },
  plan: { borderRadius: 17, borderWidth: 2, borderColor: '#3a4566', paddingHorizontal: 13, paddingVertical: 11 },
  planOn: { borderColor: O.gold, backgroundColor: 'rgba(243,196,113,0.1)' },
  planName: { color: O.soft, fontSize: 15, lineHeight: 20 },
  planPrice: { color: '#fff', fontSize: 19, lineHeight: 25, fontWeight: '700' },
  planPer: { color: O.soft, fontSize: 14, lineHeight: 18 },
  bottom: { paddingHorizontal: 22, paddingTop: 6 },
  decline: { minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  declineText: { color: '#fff', fontSize: 16.5, fontWeight: '600' },
  legal: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  legalLink: { minHeight: 44, paddingHorizontal: 9, justifyContent: 'center' },
  legalText: { color: '#dfe4ef', fontSize: 13.5 },
  terms: { color: O.soft, fontSize: 14, lineHeight: 19, textAlign: 'center', marginTop: 8 },
  cardTerms: { color: '#fff', fontSize: 14.5, lineHeight: 20, marginTop: 4, paddingTop: 9, paddingBottom: 5, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.18)' },
  error: { color: O.error, fontSize: 15, lineHeight: 20, textAlign: 'center', marginBottom: 8 },
  card: { marginHorizontal: 22, borderRadius: 22, paddingHorizontal: 18, paddingVertical: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 6 },
  lineText: { flex: 1, color: '#fff', fontSize: 16.5, lineHeight: 22 },
});
