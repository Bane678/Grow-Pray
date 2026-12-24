import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Linking,
  PanResponder,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MenuView } from '@react-native-menu/menu';
import * as Haptics from 'expo-haptics';
import { setGardenSounds, setSoundEffects, useSoundSettings } from '../lib/sounds';
import { LinearGradient } from 'expo-linear-gradient';
import type { Madhab } from '../hooks/usePrayerTimes';
import { FONTS } from '../theme/typography';
import { LocationSheet, splitPlace, type CityResult } from './LocationSheet';
import { Group, Icon, Row, RowBody, SETTINGS, Tap } from './SettingsList';
import { SettingsTrees } from './SettingsTrees';
import { useTabVisible } from './TabVisibility';

// ─── Types ─────────────────────────────────────────────────────────────────────

interface SettingsModalProps {
  onClose: () => void;
  madhab: Madhab;
  onChangeMadhab: (m: Madhab) => void;
  manualCity: string;
  /** The app has no location to use and is showing London's times instead. */
  locationOff: boolean;
  /** The chosen city's clock differs from the phone's, so it is not being used. */
  cityOffClock: boolean;
  onManualCitySearch: (city: string) => Promise<CityResult[]>;
  /** Saves the city, or returns why it can't be used. */
  onManualCitySelect: (result: CityResult) => Promise<string | null>;
  onClearManualCity: () => void;
  notificationsEnabled: boolean;
  onToggleNotifications: (enabled: boolean) => void;
  isPremium: boolean;
  onOpenPaywall: () => void;
  onRestorePurchases: () => Promise<boolean>;
  onResetProgress: () => void;
  /** Opens Period Mode. Only given for sisters, which is what shows the row. */
  onRest?: () => void;
  isResting: boolean;
  /** 'female' | 'male', or null if never answered. Decides whether Period Mode is offered. */
  gender: 'female' | 'male' | null;
  onChangeGender: (value: 'female' | 'male') => void;
  onDebug?: () => void;
  onReplayTutorial: () => void;
}

const ALL_STORAGE_KEYS = [
  '@GrowPray:completedPrayers',
  '@GrowPray:streaks',
  '@GrowPray:xp',
  '@GrowPray:coins',
  '@GrowPray:restPeriod',
  '@GrowPray:restHistory',
  '@GrowPray:gardenState',
  '@GrowPray:treeInventory',
  '@GrowPray:freezeInventory',
  '@GrowPray:freezeResolvedDate',
  '@GrowPray:perfectDays',
  '@GrowPray:lastPerfectDate',
  '@GrowPray:weeklyChallenges',
  '@GrowPray:challenges_v2',
  '@GrowPray:boostInventory',
  '@GrowPray:activeBoost',
  '@GrowPray:notificationsEnabled',
  '@GrowPray:premiumStatus',
  '@GrowPray:prayerHistory',
  '@GrowPray:prayerTimingLog',
  '@GrowPray:fajrResetDate',
  '@GrowPray:madhab',
  '@GrowPray:calcMethod',
  '@GrowPray:lastAutoMethod',
];

const APP_VERSION = '1.0.1';
const SUPPORT_EMAIL = 'support@growpray.com';
// Point straight at the canonical HTTPS host. The old github.io URL 301s to
// http://growpray.com, downgrading the connection on the way.
const PRIVACY_URL = 'https://growpray.com/privacy-policy.html';
const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
// Opens the App Store straight on the "Write a Review" sheet.
const RATE_URL = 'https://apps.apple.com/app/id6762623534?action=write-review';

const AnimatedGradient = Animated.createAnimatedComponent(LinearGradient);

// How close to the left edge a swipe must start, and how far it must travel, to go back.
const EDGE = 28;
const BACK_DISTANCE = 80;

// ─── Component ─────────────────────────────────────────────────────────────────

export const SettingsModal = memo(function SettingsModal({
  onClose,
  madhab,
  onChangeMadhab,
  manualCity,
  locationOff,
  cityOffClock,
  onManualCitySearch,
  onManualCitySelect,
  onClearManualCity,
  notificationsEnabled,
  onToggleNotifications,
  isPremium,
  onOpenPaywall,
  onRestorePurchases,
  onResetProgress,
  onRest,
  isResting,
  gender,
  onChangeGender,
  onDebug,
  onReplayTutorial,
}: SettingsModalProps) {
  const { width } = useWindowDimensions();
  const sounds = useSoundSettings();
  const [restoringPurchases, setRestoringPurchases] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);

  const handleRestorePurchases = useCallback(async () => {
    setRestoringPurchases(true);
    try {
      const success = await onRestorePurchases();
      if (success) {
        Alert.alert('Restored!', 'Your premium subscription has been restored.');
      } else {
        Alert.alert('No Purchases Found', 'We couldn\'t find any previous purchases.');
      }
    } catch {
      Alert.alert('Error', 'Failed to restore purchases. Please try again.');
    } finally {
      setRestoringPurchases(false);
    }
  }, [onRestorePurchases]);

  const handleResetProgress = useCallback(() => {
    Alert.alert(
      'Reset All Progress',
      'This will permanently delete ALL your data including streaks, coins, XP, garden, and inventory. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset Everything',
          style: 'destructive',
          onPress: async () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            try {
              await AsyncStorage.multiRemove(ALL_STORAGE_KEYS);
              onResetProgress();
              onClose();
              Alert.alert('Progress Reset', 'All data has been cleared. Please restart the app.');
            } catch {
              Alert.alert('Error', 'Failed to reset progress.');
            }
          },
        },
      ]
    );
  }, [onResetProgress, onClose]);

  const handleContact = useCallback(() => {
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=Grow%20Pray%20Support`);
  }, []);

  const handleOpenLink = useCallback((url: string) => {
    Linking.openURL(url);
  }, []);

  // ── Scrolling: the small title takes over once the big one has gone under it
  const scrollY = useRef(new Animated.Value(0)).current;
  const onScroll = useRef(
    Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }),
  ).current;
  const barShade = scrollY.interpolate({ inputRange: [0, 24], outputRange: [0, 1], extrapolate: 'clamp' });
  const barTitle = scrollY.interpolate({ inputRange: [72, 100], outputRange: [0, 1], extrapolate: 'clamp' });

  // ── Swipe from the left edge to go back, as anywhere else on iPhone ────────
  const slide = useRef(new Animated.Value(0)).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const widthRef = useRef(width);
  widthRef.current = width;
  const edgeSwipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        g.moveX - g.dx < EDGE && g.dx > 8 && g.dx > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => slide.setValue(Math.max(0, g.dx)),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => {
        if (g.dx > BACK_DISTANCE || g.vx > 0.5) {
          Animated.timing(slide, { toValue: widthRef.current, duration: 160, useNativeDriver: true })
            .start(() => onCloseRef.current());
        } else {
          Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
      },
    }),
  ).current;

  // The navy page appears at once and its contents fade in over it. Everything
  // is put back once out of sight, so the next visit starts from clear navy.
  const tabVisible = useTabVisible();
  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!tabVisible) {
      slide.setValue(0);
      shown.setValue(0);
      return;
    }
    const fade = Animated.timing(shown, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true });
    fade.start();
    return () => fade.stop();
  }, [tabVisible, slide, shown]);

  // The trees share a line with the title. On a narrow phone they give way.
  const treeScale = Math.min(1, (width - 182) / 211);

  const location = manualCity
    ? { value: splitPlace(manualCity).city, color: cityOffClock ? SETTINGS.warning : undefined }
    : locationOff
      ? { value: 'Set your city', color: SETTINGS.warning }
      : { value: 'Current', color: undefined };

  const premiumText = (
    <View style={{ flex: 1 }}>
      <Text style={s.premiumTitle} maxFontSizeMultiplier={1.4}>Grow Pray Premium</Text>
      <Text style={s.premiumDetail} maxFontSizeMultiplier={1.4}>
        {isPremium ? 'Active. Every tree, no limits' : 'Every tree, no limits'}
      </Text>
    </View>
  );

  return (
    <View style={s.page} {...edgeSwipe.panHandlers}>
      <Animated.View style={{ flex: 1, opacity: shown, transform: [{ translateX: slide }] }}>
        <Animated.ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
        >
          <View style={s.hero} pointerEvents="none">
            <Text style={s.title} allowFontScaling={false} accessibilityRole="header">Settings</Text>
            <SettingsTrees scale={treeScale} />
          </View>

          {isPremium ? (
            <View style={s.premium} accessible>
              <Icon name="crown.fill" size={24} color={SETTINGS.gold} />
              {premiumText}
            </View>
          ) : (
            <Tap
              accessibilityRole="button"
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                onOpenPaywall();
              }}
              style={s.premium}
              pressedStyle={{ backgroundColor: '#232c46' }}
            >
              <Icon name="crown.fill" size={24} color={SETTINGS.gold} />
              {premiumText}
              <Icon name="chevron.right" size={13} color={SETTINGS.faint} weight="semibold" />
            </Tap>
          )}

          <Group heading="Prayer times">
            <Row
              icon="mappin.circle.fill"
              label="Location"
              value={location.value}
              valueColor={location.color}
              onPress={() => setLocationOpen(true)}
            />
            <MenuView
              themeVariant="dark"
              preferredMenuElementOrder="fixed"
              onPressAction={({ nativeEvent }) => {
                Haptics.selectionAsync();
                onChangeMadhab(nativeEvent.event === 'hanafi' ? 'hanafi' : 'standard');
              }}
              actions={[
                {
                  id: 'standard',
                  title: 'Standard',
                  subtitle: "Shafi'i, Maliki and Hanbali",
                  state: madhab === 'standard' ? 'on' : 'off',
                },
                {
                  id: 'hanafi',
                  title: 'Hanafi',
                  subtitle: 'A slightly later Asr time',
                  state: madhab === 'hanafi' ? 'on' : 'off',
                },
              ]}
            >
              <RowBody icon="sun.max.fill" label="Asr time" value={madhab === 'hanafi' ? 'Hanafi' : 'Standard'} end="menu" />
            </MenuView>
            <RowBody icon="bell.fill" label="Prayer reminders" end="none">
              <Switch
                value={notificationsEnabled}
                onValueChange={(on) => { Haptics.selectionAsync(); onToggleNotifications(on); }}
                trackColor={{ false: '#3a435c', true: '#d99a6c' }}
                // Only while off: it is drawn slightly wider than the switch, so
                // it shows as a dark edge beside the "on" colour.
                ios_backgroundColor={notificationsEnabled ? undefined : '#3a435c'}
                thumbColor="#ffffff"
                accessibilityLabel="Prayer reminders"
                // React Native pins switches to the top of the row otherwise.
                style={{ alignSelf: 'center' }}
              />
            </RowBody>
          </Group>

          <Group heading="Sound" footer="Both stay quiet when your phone is on silent.">
            <RowBody icon="speaker.wave.2.fill" label="Sound effects" end="none">
              <Switch
                value={sounds.effects}
                onValueChange={(on) => { Haptics.selectionAsync(); setSoundEffects(on); }}
                trackColor={{ false: '#3a435c', true: '#d99a6c' }}
                ios_backgroundColor={sounds.effects ? undefined : '#3a435c'}
                thumbColor="#ffffff"
                accessibilityLabel="Sound effects"
                style={{ alignSelf: 'center' }}
              />
            </RowBody>
            <RowBody icon="bird.fill" label="Garden sounds" end="none">
              <Switch
                value={sounds.garden}
                onValueChange={(on) => { Haptics.selectionAsync(); setGardenSounds(on); }}
                trackColor={{ false: '#3a435c', true: '#d99a6c' }}
                ios_backgroundColor={sounds.garden ? undefined : '#3a435c'}
                thumbColor="#ffffff"
                accessibilityLabel="Garden sounds"
                style={{ alignSelf: 'center' }}
              />
            </RowBody>
          </Group>

          <Group
            heading="About you"
            footer="Sisters get Period Mode, for the days they're not praying. We never see your answer."
          >
            <MenuView
              themeVariant="dark"
              preferredMenuElementOrder="fixed"
              onPressAction={({ nativeEvent }) => {
                Haptics.selectionAsync();
                onChangeGender(nativeEvent.event === 'female' ? 'female' : 'male');
              }}
              actions={[
                { id: 'female', title: 'Sister', state: gender === 'female' ? 'on' : 'off' },
                { id: 'male', title: 'Brother', state: gender === 'male' ? 'on' : 'off' },
              ]}
            >
              <RowBody
                icon="person.fill"
                label="I am a"
                value={gender === 'female' ? 'Sister' : gender === 'male' ? 'Brother' : 'Choose'}
                end="menu"
              />
            </MenuView>
            {onRest && (
              <Row icon="moon.fill" label="Period Mode" value={isResting ? 'On' : 'Off'} onPress={onRest} />
            )}
          </Group>

          <Group heading="Help">
            <Row icon="play.circle.fill" label="Replay tutorial" onPress={onReplayTutorial} />
            <Row icon="envelope.fill" label="Contact support" onPress={handleContact} />
            <Row icon="star.fill" label="Rate Grow Pray" onPress={() => handleOpenLink(RATE_URL)} />
          </Group>

          <Group heading="Purchases and privacy">
            <Row
              icon="arrow.clockwise.circle.fill"
              label="Restore purchases"
              onPress={handleRestorePurchases}
              disabled={restoringPurchases}
              end={restoringPurchases ? 'busy' : 'chevron'}
            />
            <Row icon="lock.fill" label="Privacy policy" onPress={() => handleOpenLink(PRIVACY_URL)} />
            <Row icon="doc.text.fill" label="Terms of service" onPress={() => handleOpenLink(TERMS_URL)} />
          </Group>

          <Group>
            <Row label="Reset all progress" destructive end="none" onPress={handleResetProgress} />
          </Group>

          <Text style={s.version}>Grow Pray {APP_VERSION}</Text>

          {/* Dev only, never in a production build. */}
          {__DEV__ && onDebug && (
            <TouchableOpacity onPress={onDebug} style={{ alignItems: 'center', paddingVertical: 16 }}>
              <Text style={{ color: SETTINGS.faint, fontSize: 11, fontWeight: '600' }}>Developer Tools</Text>
            </TouchableOpacity>
          )}
        </Animated.ScrollView>

        <View style={s.bar} pointerEvents="box-none">
          <AnimatedGradient
            pointerEvents="none"
            colors={[SETTINGS.bg, SETTINGS.bg, 'rgba(15,21,38,0)']}
            locations={[0, 0.7, 1]}
            style={[StyleSheet.absoluteFill, { opacity: barShade }]}
          />
          <Tap
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={s.back}
            pressedStyle={{ opacity: 0.6 }}
          >
            <Icon name="chevron.left" size={19} color="#ffffff" weight="semibold" />
          </Tap>
          <Animated.Text
            pointerEvents="none"
            allowFontScaling={false}
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={[s.barTitle, { opacity: barTitle }]}
          >
            Settings
          </Animated.Text>
        </View>
      </Animated.View>

      <LocationSheet
        visible={locationOpen}
        onClose={() => setLocationOpen(false)}
        manualCity={manualCity}
        locationOff={locationOff}
        cityOffClock={cityOffClock}
        onSearch={onManualCitySearch}
        onSelect={onManualCitySelect}
        onUseCurrent={onClearManualCity}
      />
    </View>
  );
});

// ─── Styles ────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: SETTINGS.bg, overflow: 'hidden' },
  content: { paddingHorizontal: 16, paddingTop: 70, paddingBottom: 28 },
  // Above the Premium row, so the roots and settled leaves sit in front of it.
  hero: { zIndex: 1, paddingBottom: 18 },
  title: {
    color: SETTINGS.title,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -0.3,
    paddingLeft: 4,
    fontFamily: FONTS.display,
  },
  premium: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 24,
    borderCurve: 'continuous',
    backgroundColor: SETTINGS.card,
  },
  premiumTitle: { color: SETTINGS.text, fontSize: 17, fontWeight: '600', letterSpacing: -0.2 },
  premiumDetail: { color: SETTINGS.heading, fontSize: 14, marginTop: 3 },
  version: { textAlign: 'center', color: '#737d94', fontSize: 13, marginTop: 22 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, height: 70, zIndex: 2 },
  back: {
    position: 'absolute',
    left: 16,
    top: 4,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1e2540',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  barTitle: {
    position: 'absolute',
    left: 70,
    right: 70,
    top: 12,
    textAlign: 'center',
    color: SETTINGS.title,
    fontSize: 20,
    lineHeight: 28,
    fontFamily: FONTS.display,
  },
});
