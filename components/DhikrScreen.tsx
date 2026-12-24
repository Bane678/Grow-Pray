import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { playBead, playSound } from '../lib/sounds';
import { FONTS } from '../theme/typography';
import { useDhikr, TapResult } from '../hooks/useDhikr';
import { useReading } from '../hooks/useReading';
import { useReflections } from '../hooks/useReflections';
import { DHIKR_CATEGORIES, TASBIH_SEQUENCE, DhikrItem } from '../data/adhkar';
import { getSurah } from '../data/quran';
import { HADITH_COLLECTION } from '../data/hadith';
import { ReflectionsHub, type HubPage } from './ReflectionsHub';
import { useVerseShare } from './VerseShareCard';
import { Card, CardHeading, ON_GOLD, PageTitle, Ring, Segments, themed, PAGE_END, usePalette, type IconName } from './pages/kit';
import { VerseButton } from './pages/Reading';

interface ReadPageProps {
  isPremium?: boolean;
  onOpenPaywall?: (reason: 'dhikr_library' | 'reflection_archive') => void;
  reflectionReminderEnabled?: boolean;
  onToggleReflectionReminder?: (enabled: boolean) => void;
}

/** The page of things to read and say: the Qur'an, hadith, tasbih and adhkar. */
export const DhikrScreen = React.memo(function DhikrScreen({
  isPremium = false,
  onOpenPaywall,
  reflectionReminderEnabled = false,
  onToggleReflectionReminder,
}: ReadPageProps) {
  const s = useStyles();
  const p = usePalette();
  const reading = useReading();
  const { today, savedReflections, savedCount, isSaved, toggleSave, saveAnnotation } = useReflections();
  const { shareVerse, shareSurface } = useVerseShare();
  const [open, setOpen] = useState<HubPage | null>(null);

  const go = (page: HubPage) => { Haptics.selectionAsync(); setOpen(page); };
  const close = useCallback(() => setOpen(null), []);
  // iOS will not present the Premium page while the reading page is still up.
  const paywallAfterClosing = useCallback(
    (reason: 'reflection_archive') => { setOpen(null); setTimeout(() => onOpenPaywall?.(reason), 600); },
    [onOpenPaywall],
  );

  const surah = reading.quran ? getSurah(reading.quran.surah) : null;
  const doors: { page: HubPage; icon: IconName; name: string; note: string }[] = [
    { page: 'quran', icon: 'book-open-page-variant', name: 'Qur’an', note: surah ? `${surah.transliteration}, ayah ${reading.quran!.ayah}` : '114 surahs' },
    { page: 'hadith', icon: 'script-text-outline', name: 'Hadith', note: reading.hadith ? `Hadith ${reading.hadith.number}` : HADITH_COLLECTION.title },
  ];

  const onHeart = () => {
    if (!today) return;
    if (!isPremium) {
      Haptics.selectionAsync();
      onOpenPaywall?.('reflection_archive');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    toggleSave(today.id);
  };
  const hearted = !!today && isSaved(today.id);

  return (
    <View style={{ flex: 1 }}>
      <PageTitle>Read</PageTitle>
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ paddingBottom: PAGE_END }}>
        <View style={s.doors}>
          {doors.map((d) => (
            <TouchableOpacity key={d.page} onPress={() => go(d.page)} activeOpacity={0.8} style={s.door} accessibilityRole="button">
              <MaterialCommunityIcons name={d.icon} size={34} color={p.accent} />
              <View>
                <Text style={s.doorName}>{d.name}</Text>
                <Text style={s.doorNote} numberOfLines={2}>{d.note}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        <Tasbih isPremium={isPremium} onOpenPaywall={onOpenPaywall} />
        <Adhkar isPremium={isPremium} onOpenPaywall={onOpenPaywall} />

        {today && (
          <Card style={{ paddingBottom: 8 }}>
            <CardHeading>Reflection of the day</CardHeading>
            <View style={{ paddingHorizontal: 4 }}>
              {!!today.arabic && <Text style={s.arabic}>{today.arabic}</Text>}
              <Text style={s.english}>{today.translation}</Text>
              <View style={s.sourceRow}>
                <Text style={s.source}>{today.source}</Text>
                {/* Sharing is free for everyone - it's how the app spreads. */}
                <VerseButton icon="share-variant" label="Share" onPress={() => {
                  Haptics.selectionAsync();
                  shareVerse({ kind: today.kind, arabic: today.arabic, translation: today.translation, source: today.source });
                }} />
                <VerseButton icon={hearted ? 'heart' : 'heart-outline'} label="Save" on={hearted} colour={p.heart} onPress={onHeart} />
              </View>
            </View>
            {onToggleReflectionReminder && (
              <View style={[s.row, s.line]}>
                <MaterialCommunityIcons name="bell-outline" size={24} color={p.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={s.rowName}>Remind me each day</Text>
                  <Text style={s.rowNote}>At 9 in the morning</Text>
                </View>
                <Switch
                  value={reflectionReminderEnabled}
                  onValueChange={(on) => { Haptics.selectionAsync(); onToggleReflectionReminder(on); }}
                  trackColor={{ false: p.track, true: p.gold }}
                  ios_backgroundColor={p.track}
                  accessibilityLabel="Remind me of the reflection each day"
                />
              </View>
            )}
          </Card>
        )}

        <Card style={{ paddingVertical: 4 }}>
          <TouchableOpacity onPress={() => go('saved')} activeOpacity={0.7} style={s.row} accessibilityRole="button">
            <MaterialCommunityIcons name="heart-outline" size={24} color={p.accent} />
            <Text style={[s.rowName, { flex: 1 }]}>Saved</Text>
            {savedCount > 0 && <Text style={s.rowNote}>{savedCount}</Text>}
            <MaterialCommunityIcons name="chevron-right" size={24} color={p.dim} />
          </TouchableOpacity>
        </Card>
      </ScrollView>

      <ReflectionsHub
        page={open}
        onClose={close}
        savedReflections={savedReflections}
        isSaved={isSaved}
        toggleSave={toggleSave}
        saveAnnotation={saveAnnotation}
        reading={reading}
        isPremium={isPremium}
        onOpenPaywall={paywallAfterClosing}
      />
      {/* Off-screen render surface for the exported share image */}
      {shareSurface}
    </View>
  );
});

// ─── Tasbih ───────────────────────────────────────────────────────────────────

const MODES = [{ key: 'sequence', label: 'After salah' }, { key: 'custom', label: 'My own' }] as const;
const CUSTOM_QUICK = [33, 99, 100];
const RING = 132;

const Tasbih = React.memo(function Tasbih({ isPremium, onOpenPaywall }: { isPremium: boolean; onOpenPaywall?: (reason: 'dhikr_library') => void }) {
  const s = useStyles();
  const p = usePalette();
  const dhikr = useDhikr();

  // ── Directly-editable custom target ──
  const [targetText, setTargetText] = useState(String(dhikr.customTarget));
  const [editingTarget, setEditingTarget] = useState(false);

  // Keep the field in sync when the target changes elsewhere (+/- buttons, quick chips),
  // but don't clobber what the user is currently typing.
  useEffect(() => {
    if (!editingTarget) setTargetText(String(dhikr.customTarget));
  }, [dhikr.customTarget, editingTarget]);

  const commitTarget = useCallback(() => {
    setEditingTarget(false);
    const n = parseInt(targetText, 10);
    if (!Number.isNaN(n) && n > 0) {
      if (n !== dhikr.customTarget) {
        Haptics.selectionAsync();
        dhikr.updateCustomTarget(n);
      } else {
        setTargetText(String(dhikr.customTarget));
      }
    } else {
      // Invalid / empty - revert to the current target.
      setTargetText(String(dhikr.customTarget));
    }
  }, [targetText, dhikr]);

  // ── Tap feedback animation ──
  const tapScale = useRef(new Animated.Value(1)).current;
  const ripple = useRef(new Animated.Value(1)).current;

  const pulse = useCallback((strong: boolean) => {
    tapScale.stopAnimation();
    Animated.sequence([
      Animated.timing(tapScale, {
        toValue: strong ? 1.12 : 1.07,
        duration: 90,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(tapScale, {
        toValue: 1,
        friction: 4,
        tension: 120,
        useNativeDriver: true,
      }),
    ]).start();

    ripple.setValue(0);
    Animated.timing(ripple, {
      toValue: 1,
      duration: strong ? 520 : 420,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [tapScale, ripple]);

  const onTap = useCallback(() => {
    const isComplete = dhikr.mode === 'sequence' ? dhikr.sequenceComplete : dhikr.customComplete;
    if (isComplete) {
      Haptics.selectionAsync();
      dhikr.reset();
      pulse(false);
      return;
    }
    const result: TapResult = dhikr.increment();
    if (result === 'allComplete') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      playSound('tasbihRound');
      pulse(true);
      if (isPremium) dhikr.recordDhikrStreak();
    } else if (result === 'stepComplete') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      playSound('tasbihRound');
      pulse(true);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      playBead();
      pulse(false);
    }
  }, [dhikr, isPremium, pulse]);

  const onSwitchMode = useCallback(
    (m: 'sequence' | 'custom') => {
      if (m === 'custom' && !isPremium) {
        Haptics.selectionAsync();
        onOpenPaywall?.('dhikr_library');
        return;
      }
      Haptics.selectionAsync();
      dhikr.switchMode(m);
    },
    [dhikr, isPremium, onOpenPaywall],
  );

  const progress = dhikr.target > 0 ? dhikr.count / dhikr.target : 0;
  const complete = dhikr.mode === 'sequence' ? dhikr.sequenceComplete : dhikr.customComplete;

  const rippleScale = ripple.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1.25] });
  const rippleOpacity = ripple.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0] });

  const modes = MODES.map((m) => ({ ...m, locked: m.key === 'custom' && !isPremium }));
  const step = dhikr.currentStep;

  return (
    <Card>
      <View style={s.tasbih}>
        <Pressable
          onPress={onTap}
          accessibilityRole="button"
          accessibilityLabel={complete ? 'Complete. Begin again' : `Count. ${dhikr.count} of ${dhikr.target}`}
        >
          <Ring size={RING} stroke={8} progress={complete ? 1 : progress}>
            <Animated.View pointerEvents="none" style={[s.ripple, { opacity: rippleOpacity, transform: [{ scale: rippleScale }] }]} />
            <Animated.View style={{ alignItems: 'center', transform: [{ scale: tapScale }] }}>
              {complete ? (
                <MaterialCommunityIcons name="check" size={50} color={p.accent} />
              ) : (
                <>
                  <Text style={s.count} maxFontSizeMultiplier={1.2}>{dhikr.count}</Text>
                  <Text style={s.target} maxFontSizeMultiplier={1.2}>of {dhikr.target}</Text>
                </>
              )}
            </Animated.View>
          </Ring>
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          {complete ? (
            <Text style={s.phrase}>Complete</Text>
          ) : dhikr.mode === 'sequence' ? (
            <>
              <Text style={s.phraseArabic}>{step.arabic}</Text>
              <Text style={s.phrase}>{step.label}</Text>
            </>
          ) : (
            <Text style={s.phrase}>Your own dhikr</Text>
          )}
          <Text style={s.hint}>{complete ? 'Tap the ring to begin again' : 'Tap the ring to count'}</Text>
          {isPremium && dhikr.dhikrStreak > 0 && (
            <Text style={s.hint}>{dhikr.dhikrStreak} {dhikr.dhikrStreak === 1 ? 'day' : 'days'} in a row</Text>
          )}
          {(dhikr.count > 0 || dhikr.stepIndex > 0 || complete) && (
            <TouchableOpacity onPress={() => { Haptics.selectionAsync(); dhikr.reset(); }} hitSlop={10} activeOpacity={0.6} accessibilityRole="button">
              <Text style={s.again}>Start again</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {dhikr.mode === 'sequence' && (
        <View style={s.steps}>
          {TASBIH_SEQUENCE.map((x, i) => {
            const done = complete || i < dhikr.stepIndex;
            const now = !complete && i === dhikr.stepIndex;
            return (
              <View key={x.id} style={s.step}>
                <View style={[s.stepBar, (done || now) && { backgroundColor: p.gold }]} />
                <Text style={[s.stepName, now && { color: p.ink, fontWeight: '600' }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>{x.label}</Text>
              </View>
            );
          })}
        </View>
      )}

      {dhikr.mode === 'custom' && (
        <View style={s.custom}>
          <View style={s.stepper}>
            <TouchableOpacity onPress={() => { Haptics.selectionAsync(); dhikr.updateCustomTarget(dhikr.customTarget - 1); }} style={s.stepperButton} accessibilityRole="button" accessibilityLabel="One fewer">
              <MaterialCommunityIcons name="minus" size={22} color={p.ink} />
            </TouchableOpacity>
            <TextInput
              style={s.stepperText}
              value={targetText}
              onChangeText={(t) => setTargetText(t.replace(/[^0-9]/g, '').slice(0, 4))}
              onFocus={() => setEditingTarget(true)}
              onBlur={commitTarget}
              onSubmitEditing={commitTarget}
              keyboardType="number-pad"
              returnKeyType="done"
              maxLength={4}
              selectTextOnFocus
              textAlign="center"
              accessibilityLabel="How many to count to"
            />
            <TouchableOpacity onPress={() => { Haptics.selectionAsync(); dhikr.updateCustomTarget(dhikr.customTarget + 1); }} style={s.stepperButton} accessibilityRole="button" accessibilityLabel="One more">
              <MaterialCommunityIcons name="plus" size={22} color={p.ink} />
            </TouchableOpacity>
          </View>
          <View style={s.quick}>
            {CUSTOM_QUICK.map((q) => {
              const on = dhikr.customTarget === q;
              return (
                <TouchableOpacity key={q} onPress={() => { Haptics.selectionAsync(); dhikr.updateCustomTarget(q); }} activeOpacity={0.7} style={[s.quickOne, on && { backgroundColor: p.gold }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                  <Text style={[s.quickText, on && { color: ON_GOLD }]}>{q}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      <Segments items={modes} value={dhikr.mode} onChange={onSwitchMode} style={{ marginTop: 16 }} />
    </Card>
  );
});

// ─── Adhkar ───────────────────────────────────────────────────────────────────

const Adhkar = React.memo(function Adhkar({ isPremium, onOpenPaywall }: { isPremium: boolean; onOpenPaywall?: (reason: 'dhikr_library') => void }) {
  const s = useStyles();
  const p = usePalette();
  const [expanded, setExpanded] = useState<string | null>(null);
  // The one for this time of day comes first.
  const now = p.isDay ? 'morning' : 'evening';
  const list = [...DHIKR_CATEGORIES].sort((a, b) => Number(b.id === now) - Number(a.id === now));
  return (
    <Card style={{ paddingVertical: 6 }}>
      {list.map((cat, i) => {
        const locked = cat.premium && !isPremium;
        const isOpen = expanded === cat.id && !locked;
        return (
          <View key={cat.id} style={i > 0 && s.line}>
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync();
                if (locked) onOpenPaywall?.('dhikr_library');
                else setExpanded(isOpen ? null : cat.id);
              }}
              activeOpacity={0.7}
              style={s.row}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
            >
              <MaterialCommunityIcons name={cat.icon as IconName} size={26} color={p.accent} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.rowName}>{cat.title}</Text>
                <Text style={s.rowNote}>{cat.subtitle}</Text>
              </View>
              <MaterialCommunityIcons name={locked ? 'lock' : isOpen ? 'chevron-up' : 'chevron-down'} size={locked ? 18 : 24} color={p.dim} />
            </TouchableOpacity>
            {isOpen && cat.items.map((item) => <Dhikr key={item.id} item={item} />)}
          </View>
        );
      })}
    </Card>
  );
});

function Dhikr({ item }: { item: DhikrItem }) {
  const s = useStyles();
  return (
    <View style={[s.line, { paddingHorizontal: 4, paddingVertical: 14 }]}>
      <Text style={s.arabic}>{item.arabic}</Text>
      <Text style={s.translit}>{item.transliteration}</Text>
      <Text style={s.english}>{item.translation}</Text>
      <Text style={s.from}>
        <Text style={{ fontWeight: '600' }}>{item.repeat === 1 ? 'Say once' : `Say ${item.repeat} times`}</Text>
        {item.source ? `  ·  ${item.source}` : ''}
      </Text>
    </View>
  );
}

const useStyles = themed((p) => StyleSheet.create({
  doors: { flexDirection: 'row', gap: 12, marginHorizontal: 16, marginBottom: 12 },
  door: { flex: 1, minHeight: 140, borderRadius: 22, padding: 16, justifyContent: 'space-between', backgroundColor: p.card },
  doorName: { fontFamily: FONTS.display, fontSize: 23, lineHeight: 31, color: p.ink, marginTop: 14 },
  doorNote: { fontSize: 14.5, lineHeight: 20, color: p.dim },

  tasbih: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  ripple: { position: 'absolute', width: RING - 22, height: RING - 22, borderRadius: RING, backgroundColor: p.gold },
  count: { fontFamily: FONTS.display, fontSize: 38, lineHeight: 46, color: p.ink },
  target: { fontSize: 15, color: p.dim },
  phraseArabic: { fontFamily: FONTS.arabic, fontSize: 28, lineHeight: 52, color: p.ink, writingDirection: 'rtl', textAlign: 'left' },
  phrase: { fontSize: 17, fontWeight: '600', color: p.ink },
  hint: { fontSize: 14.5, lineHeight: 20, color: p.dim, marginTop: 2 },
  again: { fontSize: 14.5, fontWeight: '600', color: p.accent, marginTop: 8 },
  steps: { flexDirection: 'row', gap: 8, marginTop: 16 },
  step: { flex: 1 },
  stepBar: { height: 5, borderRadius: 3, backgroundColor: p.track },
  stepName: { fontSize: 13.5, color: p.dim, textAlign: 'center', marginTop: 5 },
  custom: { marginTop: 16, gap: 10 },
  stepper: { flexDirection: 'row', borderRadius: 15, backgroundColor: p.well },
  stepperButton: { width: 56, height: 50, alignItems: 'center', justifyContent: 'center' },
  stepperText: { flex: 1, minWidth: 0, height: 50, paddingVertical: 0, fontSize: 21, fontWeight: '700', color: p.ink },
  quick: { flexDirection: 'row', gap: 8 },
  quickOne: { flex: 1, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: p.well },
  quickText: { fontSize: 16, fontWeight: '600', color: p.ink },

  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58, paddingVertical: 8, paddingHorizontal: 4 },
  line: { borderTopWidth: 1, borderTopColor: p.line },
  rowName: { fontSize: 16.5, fontWeight: '600', color: p.ink },
  rowNote: { fontSize: 14.5, color: p.dim, marginTop: 1 },

  arabic: { fontFamily: FONTS.arabic, fontSize: 25, lineHeight: 48, color: p.ink, textAlign: 'right', writingDirection: 'rtl' },
  translit: { fontSize: 15.5, lineHeight: 23, fontStyle: 'italic', color: p.dim, marginTop: 6 },
  english: { fontSize: 16, lineHeight: 24, color: p.ink, marginTop: 6 },
  from: { fontSize: 14.5, lineHeight: 20, color: p.dim, marginTop: 8 },
  sourceRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginTop: 4, marginRight: -10 },
  source: { flex: 1, fontSize: 14.5, fontWeight: '600', color: p.accent },
}));
