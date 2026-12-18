// ─── Period Mode ────────────────────────────────────────────────────────────────
//
// For the days a woman is not praying. While it is on, streaks are held, prayer
// reminders go quiet and the garden does not fade (the mechanics live in
// useRestPeriod in App.tsx and lib/prayerRecord.ts; this file is only the look).
//
// Three pieces share one visual identity - a warm crescent in moonlight blue,
// the same moon that hangs in the app's night sky:
//   PeriodMoon        the crescent-and-halo emblem (also used in onboarding)
//   PeriodModeSheet   the sheet that starts it
//   PeriodModeBanner  what sits on the garden while it runs
//
// The banner deliberately says "Resting", not "Period Mode". It is on screen
// for days, on a phone other people may glance at.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, Modal, Text, TouchableOpacity, TouchableWithoutFeedback, View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { FONTS } from '../theme/typography';

// Moonlight blue is the app's existing rest colour; the cream is the crescent
// from the night sky. Nothing here is a new hue.
export const PERIOD = {
  moon: '#93a5dc',
  moonSoft: 'rgba(147,165,220,0.14)',
  moonLine: 'rgba(147,165,220,0.22)',
  crescent: '#f6e2b8',
  bg: '#0f1526',
  ink: '#0f1526',
  text: '#e8e0d6',
  textSoft: 'rgba(232,224,214,0.62)',
  textFaint: 'rgba(255,255,255,0.35)',
} as const;

export const PERIOD_MODE_MIN_DAYS = 1;
// The length is hers to choose. The ceiling is only there so a forgotten mode
// cannot hold streaks for ever; it is set high enough to cover post-natal
// bleeding as well as a period, and is not a suggestion.
export const PERIOD_MODE_MAX_DAYS = 60;
// Above this the banner shows a bar instead of one moon per day, which would
// no longer fit across the screen.
const MOON_DOTS_MAX_DAYS = 15;
export const PERIOD_MODE_DEFAULT_DAYS = 7;

const DAY_MS = 86_400_000;

// ─── Emblem ─────────────────────────────────────────────────────────────────────

const STARS: [number, number, number, number][] = [
  // x, y, radius, opacity - on a 120x120 field
  [18, 26, 1.6, 0.9], [96, 18, 1.2, 0.7], [104, 52, 1.8, 0.85], [14, 70, 1.1, 0.6],
  [30, 100, 1.5, 0.75], [92, 96, 1.1, 0.6], [58, 8, 1.0, 0.55], [108, 82, 0.9, 0.5],
];

/** A warm crescent inside a soft moonlight halo, with a few stars. */
export function PeriodMoon({ size = 120 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Defs>
        <RadialGradient id="periodHalo" cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor={PERIOD.moon} stopOpacity={0.34} />
          <Stop offset="55%" stopColor={PERIOD.moon} stopOpacity={0.12} />
          <Stop offset="100%" stopColor={PERIOD.moon} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={60} cy={60} r={58} fill="url(#periodHalo)" />
      <Circle cx={60} cy={60} r={36} fill="none" stroke={PERIOD.moon} strokeOpacity={0.28} strokeWidth={1} />
      {STARS.map(([x, y, r, o], i) => (
        <Circle key={i} cx={x} cy={y} r={r} fill="#ffffff" opacity={o} />
      ))}
      {/* Crescent: the outer arc bulges further left than the inner one. */}
      <Path
        d="M60 36 A24 24 0 1 0 60 84 A12 24 0 0 1 60 36 Z"
        fill={PERIOD.crescent}
        transform="rotate(-28 60 60)"
      />
    </Svg>
  );
}

// ─── Sheet ──────────────────────────────────────────────────────────────────────

function InfoRow({ icon, children }: { icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{
        width: 30, height: 30, borderRadius: 15,
        backgroundColor: PERIOD.moonSoft, alignItems: 'center', justifyContent: 'center',
      }}>
        <MaterialCommunityIcons name={icon} size={16} color={PERIOD.moon} />
      </View>
      <Text style={{ fontSize: 14, lineHeight: 19, color: PERIOD.textSoft, flex: 1 }}>{children}</Text>
    </View>
  );
}

export function PeriodModeSheet({
  visible,
  onClose,
  onConfirm,
  currentStreak,
}: {
  visible: boolean;
  onClose: () => void;
  onConfirm: (days: number) => void;
  currentStreak: number;
}) {
  const [days, setDays] = useState<number>(PERIOD_MODE_DEFAULT_DAYS);

  // Reset to the default each time it opens, so a cancelled pick doesn't
  // silently persist into the next visit.
  useEffect(() => {
    if (visible) setDays(PERIOD_MODE_DEFAULT_DAYS);
  }, [visible]);

  const step = (delta: number) => {
    setDays((d) => {
      const next = Math.min(PERIOD_MODE_MAX_DAYS, Math.max(PERIOD_MODE_MIN_DAYS, d + delta));
      if (next !== d) Haptics.selectionAsync();
      return next;
    });
  };

  // Hold a button to keep stepping. With a range of 1 to 60, reaching 40 one
  // tap at a time would be thirty-three taps.
  const repeatTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopRepeat = useCallback(() => {
    if (repeatTimer.current) clearInterval(repeatTimer.current);
    repeatTimer.current = null;
  }, []);
  const daysRef = useRef(days);
  daysRef.current = days;
  const startRepeat = (delta: number) => {
    stopRepeat();
    repeatTimer.current = setInterval(() => {
      // Stop at either end. The button disables itself there, and a disabled
      // button never reports the finger lifting.
      const d = daysRef.current;
      if ((delta > 0 && d >= PERIOD_MODE_MAX_DAYS) || (delta < 0 && d <= PERIOD_MODE_MIN_DAYS)) {
        stopRepeat();
        return;
      }
      step(delta);
    }, 90);
  };
  // Never leave a timer running behind a closed sheet.
  useEffect(() => {
    if (!visible) stopRepeat();
    return stopRepeat;
  }, [visible, stopRepeat]);

  // The actual date is what someone is really deciding about.
  const endLabel = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
  }, [days]);

  const atMin = days <= PERIOD_MODE_MIN_DAYS;
  const atMax = days >= PERIOD_MODE_MAX_DAYS;

  const stepButton = (delta: number, disabled: boolean, label: string) => (
    <TouchableOpacity
      onPress={() => step(delta)}
      // With onLongPress set, releasing after a hold does not also fire onPress.
      onLongPress={() => startRepeat(delta)}
      delayLongPress={350}
      onPressOut={stopRepeat}
      disabled={disabled}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      style={{
        width: 52, height: 52, borderRadius: 26,
        backgroundColor: disabled ? 'rgba(255,255,255,0.03)' : PERIOD.moonSoft,
        alignItems: 'center', justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <MaterialCommunityIcons name={delta < 0 ? 'minus' : 'plus'} size={24} color={disabled ? '#6b7280' : PERIOD.moon} />
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={{
          flex: 1, backgroundColor: 'rgba(0,0,0,0.7)',
          justifyContent: 'center', alignItems: 'center', padding: 24,
        }}>
          <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
            <View style={{
              backgroundColor: PERIOD.bg,
              borderRadius: 28,
              borderWidth: 1,
              borderColor: PERIOD.moonLine,
              width: '100%',
              maxWidth: 360,
              overflow: 'hidden',
            }}>
              {/* Night-sky wash behind the emblem, fading into the card. */}
              <LinearGradient
                colors={['rgba(147,165,220,0.20)', 'rgba(147,165,220,0.05)', 'rgba(15,21,38,0)']}
                style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 210 }}
              />

              <View style={{ paddingTop: 18, paddingBottom: 22, paddingHorizontal: 22 }}>
                <View style={{ alignItems: 'center', marginBottom: 20 }}>
                  <PeriodMoon size={112} />
                  <Text style={{
                    fontSize: 24, color: PERIOD.text, fontFamily: FONTS.display, marginTop: 2,
                  }}>
                    Period Mode
                  </Text>
                  <Text style={{
                    fontSize: 14, lineHeight: 20, color: PERIOD.textSoft,
                    textAlign: 'center', marginTop: 8, paddingHorizontal: 4,
                  }}>
                    For the days you're not praying.{'\n'}Everything waits for you.
                  </Text>
                </View>

                {/* Length */}
                <View style={{
                  flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
                  backgroundColor: 'rgba(255,255,255,0.03)',
                  borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
                  paddingVertical: 16, paddingHorizontal: 18,
                }}>
                  {stepButton(-1, atMin, 'One day fewer')}
                  <View style={{ alignItems: 'center', minWidth: 110 }}>
                    <Text style={{
                      fontSize: 46, lineHeight: 52, color: PERIOD.text, fontFamily: FONTS.display,
                    }}>
                      {days}
                    </Text>
                    <Text style={{ fontSize: 13, color: PERIOD.textFaint, marginTop: 2 }}>
                      {days === 1 ? 'day' : 'days'}
                    </Text>
                  </View>
                  {stepButton(1, atMax, 'One day more')}
                </View>

                <Text style={{
                  fontSize: 13.5, color: PERIOD.moon, textAlign: 'center', marginTop: 14, fontWeight: '600',
                }}>
                  Ends {endLabel}
                </Text>
                <Text style={{ fontSize: 12.5, color: PERIOD.textFaint, textAlign: 'center', marginTop: 4 }}>
                  End it sooner, or start it again, whenever you need.
                </Text>

                <View style={{ marginTop: 20, gap: 11 }}>
                  <InfoRow icon="shield-check">
                    {currentStreak > 0 ? `Your ${currentStreak}-day streak is held` : 'Your streaks are held'}
                  </InfoRow>
                  <InfoRow icon="bell-off-outline">Prayer reminders go quiet</InfoRow>
                  <InfoRow icon="sprout-outline">Your garden doesn't fade</InfoRow>
                  <InfoRow icon="star-crescent">Dhikr, du'a and your garden stay open</InfoRow>
                </View>

                <TouchableOpacity
                  onPress={() => { onConfirm(days); onClose(); }}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  style={{
                    marginTop: 24, paddingVertical: 16, borderRadius: 16, backgroundColor: PERIOD.moon,
                  }}
                >
                  <Text style={{ color: PERIOD.ink, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>
                    Start Period Mode
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={onClose}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  style={{ paddingVertical: 14, marginTop: 4 }}
                >
                  <Text style={{ color: '#6b7280', fontSize: 15, fontWeight: '600', textAlign: 'center' }}>
                    Not now
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

// ─── Banner ─────────────────────────────────────────────────────────────────────

/** Which day of the rest this is (1-based) and how many it runs for. */
export function periodModeProgress(startMs: number, endMs: number, nowMs: number): { day: number; total: number } {
  const total = Math.max(1, Math.round((endMs - startMs) / DAY_MS));
  const day = Math.min(total, Math.max(1, Math.floor((nowMs - startMs) / DAY_MS) + 1));
  return { day, total };
}

export function PeriodModeBanner({
  startDate,
  endDate,
  onEnd,
}: {
  startDate: string;
  endDate: string;
  onEnd: () => void;
}) {
  const { day, total } = periodModeProgress(Date.parse(startDate), Date.parse(endDate), Date.now());

  // Ending used to unmount the banner on the same tick as the tap, so it simply
  // blinked out under the finger. Let it settle and fade first, then tell the
  // parent - which is what actually removes it.
  const exitAnim = useRef(new Animated.Value(0)).current;
  const exitingRef = useRef(false);
  const handleEnd = useCallback(() => {
    if (exitingRef.current) return; // ignore a second tap mid-animation
    exitingRef.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.timing(exitAnim, {
      toValue: 1, duration: 190, easing: Easing.out(Easing.quad), useNativeDriver: true,
    }).start(() => onEnd());
  }, [exitAnim, onEnd]);

  // Today's moon breathes, slowly. Everything else is still.
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [glow]);

  return (
    <Animated.View style={{
      paddingHorizontal: 16,
      opacity: exitAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
      transform: [
        { scale: exitAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] }) },
        { translateY: exitAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 8] }) },
      ],
    }}>
      {/* Same liquid-glass treatment as the prayer bar it stands in for. */}
      <BlurView intensity={40} tint="dark" style={{ borderRadius: 22, overflow: 'hidden', width: '100%' }}>
        <LinearGradient
          // Darker than the old banner on purpose: it sits on the live sky, and
          // by day a pale tint washed the text out.
          colors={['rgba(24,32,58,0.86)', 'rgba(18,25,46,0.80)', 'rgba(30,38,70,0.86)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 22, borderWidth: 1, borderColor: PERIOD.moonLine,
            paddingVertical: 12, paddingHorizontal: 14,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ marginRight: 8, marginLeft: -4 }}>
              <PeriodMoon size={52} />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={{ color: PERIOD.text, fontSize: 17, fontFamily: FONTS.display }}>
                Resting
              </Text>
              <Text style={{ color: PERIOD.textSoft, fontSize: 12.5, marginTop: 2 }}>
                Day {day} of {total} · everything is held
              </Text>
            </View>

            <TouchableOpacity
              onPress={handleEnd}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="End Period Mode"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={{
                // Solid fill, dark text: guaranteed contrast whatever sky is
                // behind the glass.
                backgroundColor: PERIOD.moon,
                paddingHorizontal: 16, paddingVertical: 11, borderRadius: 13, marginLeft: 10,
              }}
            >
              <Text style={{ color: PERIOD.ink, fontSize: 13.5, fontWeight: '700' }}>End</Text>
            </TouchableOpacity>
          </View>

          {total <= MOON_DOTS_MAX_DAYS ? (
            <>
            {/* One small moon per day: full for days behind, breathing for today,
                an empty ring for the days still to come. */}
            <View
              accessible
              accessibilityLabel={`Day ${day} of ${total}`}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 10 }}
            >
              {Array.from({ length: total }, (_, i) => {
                const n = i + 1;
                if (n < day) {
                  return <View key={n} style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: PERIOD.moon }} />;
                }
                if (n === day) {
                  return (
                    <View key={n} style={{ width: 13, height: 13, alignItems: 'center', justifyContent: 'center' }}>
                      <Animated.View style={{
                        position: 'absolute', width: 13, height: 13, borderRadius: 6.5,
                        backgroundColor: PERIOD.crescent,
                        opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.5] }),
                        transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }],
                      }} />
                      <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: PERIOD.crescent }} />
                    </View>
                  );
                }
                return (
                  <View key={n} style={{
                    width: 9, height: 9, borderRadius: 4.5,
                    borderWidth: 1, borderColor: 'rgba(147,165,220,0.45)',
                  }} />
                );
              })}
            </View>
            </>
          ) : (
            // A long stay: one moon per day would not fit, so a single bar.
            <View
              accessible
              accessibilityLabel={`Day ${day} of ${total}`}
              style={{
                height: 4, borderRadius: 2, marginTop: 12, overflow: 'hidden',
                backgroundColor: 'rgba(147,165,220,0.20)',
              }}
            >
              <View style={{
                width: `${Math.min(100, (day / total) * 100)}%`,
                height: '100%', borderRadius: 2, backgroundColor: PERIOD.crescent,
              }} />
            </View>
          )}
        </LinearGradient>
      </BlurView>
    </Animated.View>
  );
}
