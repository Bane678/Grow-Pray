import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { FONTS } from '../theme/typography';
import { Group, Icon, Row, SETTINGS, Tap } from './SettingsList';

export interface CityResult {
  lat: number;
  lng: number;
  countryCode?: string;
  displayName: string;
}

/** "Leeds, West Yorkshire, England, United Kingdom" -> the city, and the rest. */
export function splitPlace(displayName: string): { city: string; region: string } {
  const [city, ...rest] = displayName.split(',').map((part) => part.trim()).filter(Boolean);
  return { city: city ?? displayName, region: rest.join(', ') };
}

/** Where prayer times are worked out for. Apple's own sheet: swipe down to close. */
export function LocationSheet({
  visible,
  onClose,
  manualCity,
  locationOff,
  cityOffClock,
  offNote = 'Location is off, so you are seeing London times. Search for your city above, or turn location on.',
  onSearch,
  onSelect,
  onUseCurrent,
}: {
  visible: boolean;
  onClose: () => void;
  manualCity: string;
  /** The app has no location to use, so it is showing London's times. */
  locationOff: boolean;
  /** The chosen city's clock differs from the phone's, so it is not being used. */
  cityOffClock: boolean;
  /** What to say while there is no location. */
  offNote?: string;
  onSearch: (city: string) => Promise<CityResult[]>;
  /** Saves the city, or returns why it can't be used. */
  onSelect: (result: CityResult) => Promise<string | null>;
  onUseCurrent: () => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CityResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [choosing, setChoosing] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Goes up whenever the sheet opens or the text changes, so a slow answer to
  // an old search can never land on top of a newer one.
  const request = useRef(0);

  useEffect(() => {
    if (!visible) return;
    request.current += 1;
    setQuery('');
    setResults(null);
    setSearching(false);
    setChoosing(null);
    setProblem(null);
  }, [visible]);

  const changeQuery = (text: string) => {
    request.current += 1;
    setQuery(text);
    setResults(null);
    setSearching(false);
    setChoosing(null);
    setProblem(null);
  };

  const search = async () => {
    const city = query.trim();
    if (!city) return;
    const mine = ++request.current;
    setSearching(true);
    const found = await onSearch(city);
    if (mine !== request.current) return;
    setResults(found);
    setSearching(false);
  };

  const choose = async (result: CityResult, index: number) => {
    Haptics.selectionAsync();
    const mine = ++request.current;
    setChoosing(index);
    setProblem(null);
    const reason = await onSelect(result);
    // Closed and reopened while it was saving: leave the new visit alone.
    if (mine !== request.current) return;
    if (reason) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setChoosing(null);
      setProblem(reason);
      return;
    }
    onClose();
  };

  const chosen = manualCity ? splitPlace(manualCity) : null;
  const usingLondon = locationOff && !chosen;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
      onRequestClose={onClose}
    >
      <View style={s.sheet}>
        <View style={s.grabber} />
        <View style={s.header}>
          <Tap
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={s.close}
            pressedStyle={{ opacity: 0.6 }}
          >
            <Icon name="xmark" size={16} color={SETTINGS.text} weight="semibold" />
          </Tap>
          <Text style={s.title} maxFontSizeMultiplier={1.2} accessibilityRole="header">Location</Text>
          <View style={s.closeSpace} />
        </View>

        <ScrollView
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
        >
          <View style={s.field}>
            <Icon name="magnifyingglass" size={18} color={SETTINGS.muted} />
            <TextInput
              value={query}
              onChangeText={changeQuery}
              onSubmitEditing={search}
              placeholder="Search for your city"
              placeholderTextColor={SETTINGS.muted}
              returnKeyType="search"
              enablesReturnKeyAutomatically
              keyboardAppearance="dark"
              autoCorrect={false}
              autoCapitalize="words"
              selectionColor={SETTINGS.accent}
              maxFontSizeMultiplier={1.4}
              accessibilityLabel="Search for your city"
              style={s.input}
            />
            {searching ? (
              <ActivityIndicator size="small" color={SETTINGS.muted} />
            ) : query.length > 0 ? (
              <Pressable onPress={() => changeQuery('')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear search">
                <Icon name="xmark.circle.fill" size={18} color={SETTINGS.muted} />
              </Pressable>
            ) : null}
          </View>

          {results === null ? (
            <>
              <View style={s.firstGroup}>
                <Group
                  footer={usingLondon ? offNote : undefined}
                >
                  {usingLondon ? (
                    <Row
                      icon="location.fill"
                      label="Turn on location"
                      onPress={() => { Linking.openSettings().catch(() => {}); }}
                    />
                  ) : (
                    <Row
                      icon="location.fill"
                      label="Use my current location"
                      end={chosen ? 'none' : 'check'}
                      selected={!chosen}
                      onPress={() => {
                        Haptics.selectionAsync();
                        if (chosen) onUseCurrent();
                        onClose();
                      }}
                    />
                  )}
                </Group>
              </View>
              {chosen && (
                <Group
                  heading="Chosen city"
                  footer={cityOffClock
                    ? "This city's clock doesn't match your phone's, so prayer times aren't using it. Choose a city in your own time zone, or use your current location."
                    : undefined}
                >
                  <Row
                    label={chosen.city}
                    detail={chosen.region}
                    end={cityOffClock ? 'none' : 'check'}
                    selected={!cityOffClock}
                    onPress={onClose}
                  />
                </Group>
              )}
            </>
          ) : results.length > 0 ? (
            <Group heading="Results" plain>
              {results.map((result, i) => {
                const place = splitPlace(result.displayName);
                return (
                  <Row
                    key={`${result.lat}:${result.lng}`}
                    label={place.city}
                    detail={place.region}
                    end={choosing === i ? 'busy' : result.displayName === manualCity ? 'check' : 'none'}
                    disabled={choosing !== null}
                    onPress={() => choose(result, i)}
                  />
                );
              })}
            </Group>
          ) : (
            <Text style={s.empty} accessibilityLiveRegion="polite">
              No city found. Check the spelling and your connection, or try a larger city nearby.
            </Text>
          )}

          {!!problem && (
            <Text style={s.problem} accessibilityLiveRegion="assertive" accessibilityRole="alert">{problem}</Text>
          )}

          <Text style={s.note}>Prayer times use the right calculation method for wherever you are.</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: SETTINGS.sheet },
  grabber: {
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#56607a',
    alignSelf: 'center',
    marginTop: 7,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 62,
    paddingHorizontal: 16,
  },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#252e48',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeSpace: { width: 40 },
  title: {
    flex: 1,
    textAlign: 'center',
    color: SETTINGS.title,
    fontSize: 22,
    fontFamily: FONTS.display,
  },
  content: { paddingHorizontal: 16, paddingBottom: 48 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    minHeight: 46,
    borderRadius: 23,
    paddingHorizontal: 15,
    backgroundColor: SETTINGS.field,
    marginTop: 4,
  },
  input: { flex: 1, color: SETTINGS.text, fontSize: 17, paddingVertical: 11 },
  firstGroup: { marginTop: -8 },
  empty: { color: SETTINGS.heading, fontSize: 15, lineHeight: 21, marginTop: 24, marginHorizontal: 16 },
  problem: { color: SETTINGS.warning, fontSize: 15, lineHeight: 21, marginTop: 14, marginHorizontal: 16 },
  note: { color: '#8d96ab', fontSize: 13, lineHeight: 18, marginTop: 16, marginHorizontal: 16 },
});
