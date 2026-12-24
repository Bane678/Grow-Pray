import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { FlatList, Linking, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONTS } from '../theme/typography';
import {
  getSurahs,
  getSurah,
  QuranSurah,
  QuranVerse,
  ayahId,
  parseAyahId,
  BISMILLAH,
} from '../data/quran';
import type { ReadingState } from '../hooks/useReading';
import { PageBar, SkyButton, themed, usePalette } from './pages/kit';
import { Bookmarks, GoOn, Paper, SizeControls, VerseButton, type ReadingSize } from './pages/Reading';

const TOTAL_SURAHS = 114;

interface QuranReaderProps {
  isSaved: (id: string) => boolean;
  toggleSave: (id: string) => void;
  /** Open the annotation editor for an already-saved ayah. */
  onOpenAnnotate: (id: string) => void;
  onClose: () => void;
  /** Reading position + bookmarks. Both free; the heart stays premium. */
  reading: ReadingState;
  size: ReadingSize;
}

/** Letters and numbers only, so "al kahf", "Al-Kahf" and "kahf" all find it. */
const plain = (t: string) => t.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');

const SurahRow = React.memo(function SurahRow({ surah, onPress, resumeAyah, bookmarkCount }: {
  surah: QuranSurah;
  onPress: (s: QuranSurah, ayah?: number) => void;
  /** Set when this is the surah last read, and past its first ayah. */
  resumeAyah: number | null;
  bookmarkCount: number;
}) {
  const s = useStyles();
  const notes = [
    resumeAyah != null && `at ayah ${resumeAyah}`,
    bookmarkCount > 0 && `${bookmarkCount} bookmark${bookmarkCount === 1 ? '' : 's'}`,
  ].filter(Boolean).join(', ');
  return (
    <TouchableOpacity style={s.surah} onPress={() => onPress(surah)} activeOpacity={0.7} accessibilityRole="button">
      <Text style={s.surahNumber}>{surah.id}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.surahName}>{surah.transliteration}</Text>
        <Text style={s.surahNote}>{surah.translation}, {surah.total_verses} ayat</Text>
        {!!notes && <Text style={s.surahMark}>{notes[0].toUpperCase() + notes.slice(1)}</Text>}
      </View>
      <Text style={s.surahArabic}>{surah.name}</Text>
    </TouchableOpacity>
  );
});

const VerseRow = React.memo(function VerseRow({ verse, surahNum, scale, saved, bookmarked, onToggleSave, onToggleBookmark, onAnnotate }: {
  verse: QuranVerse;
  surahNum: number;
  scale: number;
  saved: boolean;
  bookmarked: boolean;
  onToggleSave: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onAnnotate: (id: string) => void;
}) {
  const s = useStyles();
  const p = usePalette();
  const id = ayahId(surahNum, verse.id);
  return (
    <View style={s.verse}>
      <Text style={[s.verseArabic, { fontSize: 28 * scale, lineHeight: 54 * scale }]}>{verse.text}</Text>
      <Text style={[s.verseEnglish, { fontSize: 16.5 * scale, lineHeight: 25 * scale }]}>
        <Text style={s.verseNumber}>{verse.id}</Text>{'  '}{verse.translation}
      </Text>
      <View style={s.verseButtons}>
        {saved && <VerseButton icon="draw" label={`Write on ayah ${verse.id}`} on onPress={() => onAnnotate(id)} />}
        {/* Bookmark means "come back here" - free, and deliberately distinct
            from the heart, which curates the premium Saved collection. */}
        <VerseButton icon={bookmarked ? 'bookmark' : 'bookmark-outline'} label={`Bookmark ayah ${verse.id}`} on={bookmarked} onPress={() => onToggleBookmark(id)} />
        <VerseButton icon={saved ? 'heart' : 'heart-outline'} label={`Save ayah ${verse.id}`} on={saved} colour={p.heart} onPress={() => onToggleSave(id)} />
      </View>
    </View>
  );
});

export function QuranReader({ isSaved, toggleSave, onOpenAnnotate, onClose, reading, size }: QuranReaderProps) {
  const s = useStyles();
  const p = usePalette();
  const { bottom } = useSafeAreaInsets();
  // Loads the bundled dataset on first render of the Qur'an tab (lazy).
  const surahs = useMemo(() => getSurahs(), []);
  const [active, setActive] = useState<QuranSurah | null>(null);
  const [search, setSearch] = useState('');
  const [sizing, setSizing] = useState(false);
  const listRef = useRef<FlatList<QuranVerse>>(null);

  // The ayah index the reader should land on once the list has mounted. Set
  // when opening a surah and consumed by the restore effect below.
  const pendingIndex = useRef(0);
  const scrollAttempts = useRef(0);

  // useReading hands back a fresh object every render, so the hook's actions
  // are reached through refs. Depending on `reading` directly would rebuild
  // renderVerse on every recorded scroll tick and break VerseRow's memo at
  // precisely the moment the list is being scrolled.
  const recordRef = useRef(reading.recordQuran);
  const toggleBookmarkRef = useRef(reading.toggleBookmark);
  useEffect(() => {
    recordRef.current = reading.recordQuran;
    toggleBookmarkRef.current = reading.toggleBookmark;
  }, [reading.recordQuran, reading.toggleBookmark]);

  const openSurah = useCallback((s: QuranSurah, ayah?: number) => {
    Haptics.selectionAsync();
    const target = ayah != null ? Math.min(Math.max(ayah, 1), s.total_verses) : 1;
    pendingIndex.current = target - 1;
    scrollAttempts.current = 0;
    setActive(s);
    // Record the move immediately instead of waiting for onViewableItemsChanged.
    // That event only fires when the set of viewable KEYS changes, so stepping
    // between two surahs while near the top of both (Al-Baqarah -> Ali 'Imran
    // at ayah 1, say) produced no event at all and left "Continue reading"
    // pointing at the surah just left. Opening a surah IS the position change,
    // so it should not be inferred from scrolling.
    recordRef.current(s.id, target);
  }, []);

  const backToIndex = useCallback(() => {
    Haptics.selectionAsync();
    setActive(null);
  }, []);

  // ── Position tracking ───────────────────────────────────────────────────────
  // FlatList refuses a changing onViewableItemsChanged identity, so the handler
  // is built once and reads everything it needs through refs.
  const activeRef = useRef<QuranSurah | null>(null);
  useEffect(() => { activeRef.current = active; }, [active]);

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 40 }).current;
  const onViewableItemsChanged = useRef((info: { viewableItems: Array<{ item?: QuranVerse }> }) => {
    const top = info.viewableItems[0]?.item;
    const surah = activeRef.current;
    if (surah && top) recordRef.current(surah.id, top.id);
  }).current;

  // ── Restore position on open ────────────────────────────────────────────────
  // Verse heights vary, so there is no getItemLayout and initialScrollIndex is
  // not available; scrollToIndex has to be issued after mount and retried until
  // enough rows have been measured.
  useEffect(() => {
    if (!active) return;
    const index = pendingIndex.current;
    const t = setTimeout(() => {
      // Belt and braces alongside the surah-scoped keyExtractor: the keys now
      // differ between chapters, but the underlying ScrollView can still hold
      // its contentOffset across a data swap. Stepping from ayah 200 of
      // Al-Baqarah into Ali 'Imran has to land at the top.
      if (index <= 0) {
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
        return;
      }
      try { listRef.current?.scrollToIndex({ index, animated: false }); } catch { /* retried below */ }
    }, 0);
    return () => clearTimeout(t);
  }, [active]);

  const onScrollToIndexFailed = useCallback(
    (info: { index: number; averageItemLength: number }) => {
      // Capped, so a bad index can never spin forever.
      if (scrollAttempts.current >= 8) { pendingIndex.current = 0; return; }
      scrollAttempts.current += 1;
      listRef.current?.scrollToOffset({
        offset: info.index * Math.max(info.averageItemLength, 1),
        animated: false,
      });
      setTimeout(() => {
        try { listRef.current?.scrollToIndex({ index: info.index, animated: false }); } catch { /* give up quietly */ }
      }, 80);
    },
    [],
  );

  const onToggleSave = useCallback(
    (id: string) => {
      Haptics.selectionAsync();
      toggleSave(id);
    },
    [toggleSave],
  );

  const onToggleBookmark = useCallback((id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    toggleBookmarkRef.current(id);
  }, []);

  // ── Index-level derived data ────────────────────────────────────────────────
  // Membership as a plain Set, so a row's `bookmarked` prop is a boolean the
  // memo can compare rather than a function call into the hook.
  const bookmarkedIds = useMemo(
    () => new Set(reading.bookmarks.map((b) => b.id)),
    [reading.bookmarks],
  );

  const bookmarkCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const b of reading.bookmarks) {
      const ref = parseAyahId(b.id);
      if (ref) counts.set(ref.surah, (counts.get(ref.surah) ?? 0) + 1);
    }
    return counts;
  }, [reading.bookmarks]);

  // Resolved and put back in mushaf order - insertion order is not how anyone
  // thinks about where an ayah sits.
  const quranBookmarks = useMemo(() => {
    const out: { id: string; surah: QuranSurah; ayah: number }[] = [];
    for (const b of reading.bookmarks) {
      const ref = parseAyahId(b.id);
      if (!ref) continue;                       // a hadith bookmark, not ours
      const surah = getSurah(ref.surah);
      if (surah) out.push({ id: b.id, surah, ayah: ref.ayah });
    }
    out.sort((a, z) => (a.surah.id - z.surah.id) || (a.ayah - z.ayah));
    return out;
  }, [reading.bookmarks]);

  const resume = reading.quran;
  const resumeSurah = resume ? getSurah(resume.surah) : null;

  const renderSurah = useCallback(
    ({ item }: { item: QuranSurah }) => (
      <SurahRow
        surah={item}
        onPress={openSurah}
        resumeAyah={resume && resume.surah === item.id && resume.ayah > 1 ? resume.ayah : null}
        bookmarkCount={bookmarkCounts.get(item.id) ?? 0}
      />
    ),
    [openSurah, resume, bookmarkCounts],
  );

  const renderVerse = useCallback(
    ({ item }: { item: QuranVerse }) => (
      <VerseRow
        verse={item}
        surahNum={active!.id}
        scale={size.scale}
        saved={isSaved(ayahId(active!.id, item.id))}
        bookmarked={bookmarkedIds.has(ayahId(active!.id, item.id))}
        onToggleSave={onToggleSave}
        onToggleBookmark={onToggleBookmark}
        onAnnotate={onOpenAnnotate}
      />
    ),
    [active, size.scale, isSaved, bookmarkedIds, onToggleSave, onToggleBookmark, onOpenAnnotate],
  );

  const wanted = plain(search);
  const found = useMemo(
    () => (wanted ? surahs.filter((x) => String(x.id) === wanted || plain(x.transliteration).includes(wanted) || plain(x.translation).includes(wanted)) : surahs),
    [wanted, surahs],
  );

  // ── All the surahs ──
  if (!active) {
    return (
      <>
        <PageBar title="Qur’an" onBack={onClose} backLabel="Back to Read" />
        <Paper>
          <FlatList
            data={found}
            keyExtractor={(x) => String(x.id)}
            renderItem={renderSurah}
            extraData={[resume, bookmarkCounts]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            initialNumToRender={14}
            windowSize={7}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24 }}
            ListHeaderComponent={
              <View style={{ paddingBottom: 6 }}>
                <View style={s.search}>
                  <MaterialCommunityIcons name="magnify" size={22} color={p.dim} />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Find a surah"
                    placeholderTextColor={p.dim}
                    style={s.searchText}
                    autoCorrect={false}
                    returnKeyType="search"
                    clearButtonMode="while-editing"
                    accessibilityLabel="Find a surah by name or number"
                  />
                </View>
                {!wanted && resumeSurah && resume && (
                  <GoOn
                    label="Continue reading"
                    where={`${resumeSurah.transliteration}, ayah ${resume.ayah} of ${resumeSurah.total_verses}`}
                    icon="chevron-right"
                    onPress={() => openSurah(resumeSurah, resume.ayah)}
                  />
                )}
                {!wanted && (
                  <Bookmarks
                    items={quranBookmarks.map((b) => ({ id: b.id, place: `${b.surah.id}:${b.ayah}`, name: b.surah.transliteration }))}
                    onOpen={(id) => { const b = quranBookmarks.find((x) => x.id === id); if (b) openSurah(b.surah, b.ayah); }}
                    onRemove={onToggleBookmark}
                  />
                )}
              </View>
            }
            ListEmptyComponent={<Text style={s.none}>No surah by that name. Try part of the name, or its number.</Text>}
            ListFooterComponent={<TextCredit />}
          />
        </Paper>
      </>
    );
  }

  // ── One surah ──
  const showBismillah = active.id !== 1 && active.id !== 9;
  const prevSurah = active.id > 1 ? surahs[active.id - 2] : null;
  const nextSurah = active.id < TOTAL_SURAHS ? surahs[active.id] : null;

  return (
    <>
      <PageBar title={active.transliteration} onBack={backToIndex} backLabel="All surahs">
        <SkyButton icon="format-size" label="Size of the words" selected={sizing} onPress={() => { Haptics.selectionAsync(); setSizing((v) => !v); }} />
        <SkyButton icon="skip-previous" label="Previous surah" disabled={!prevSurah} onPress={() => prevSurah && openSurah(prevSurah)} />
        <SkyButton icon="skip-next" label="Next surah" disabled={!nextSurah} onPress={() => nextSurah && openSurah(nextSurah)} />
      </PageBar>
      <Paper>
        {sizing && <SizeControls size={size} />}
        <FlatList
          ref={listRef}
          data={active.verses}
          // Scoped to the surah: ayah numbers restart at 1 in every chapter, so a
          // bare v.id made FlatList treat Ali 'Imran ayah 5 as the same row as
          // Al-Baqarah ayah 5 - no viewability change to report, and a retained
          // scroll offset to go with it.
          keyExtractor={(v) => `${active.id}:${v.id}`}
          renderItem={renderVerse}
          extraData={[isSaved, bookmarkedIds, size.scale]}
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={9}
          removeClippedSubviews
          contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: bottom + 24 }}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          onScrollToIndexFailed={onScrollToIndexFailed}
          ListHeaderComponent={
            <View>
              <Text style={s.about}>
                {active.translation}, {active.type === 'meccan' ? 'Meccan' : 'Medinan'}, {active.total_verses} ayat
              </Text>
              {showBismillah && <Text style={s.bismillah}>{BISMILLAH}</Text>}
            </View>
          }
          ListFooterComponent={
            <View>
              {nextSurah && (
                <GoOn label="Next surah" where={`${nextSurah.id}. ${nextSurah.transliteration}`} icon="arrow-right" onPress={() => openSurah(nextSurah)} />
              )}
              <TextCredit />
            </View>
          }
        />
      </Paper>
    </>
  );
}

// Shown at the foot of the index and of every surah. The Arabic is Tanzil's
// Uthmani text and the English is Yusuf Ali (1934), which is public domain -
// crediting both is what keeps that provenance visible to a reader. Tanzil's
// licence also requires the link to tanzil.net (notice in data/quran.ts).
const TANZIL_URL = 'https://tanzil.net';

function TextCredit() {
  const s = useStyles();
  return (
    <Text style={s.credit}>
      Arabic: Tanzil Project (Uthmani),{' '}
      <Text
        style={s.creditLink}
        onPress={() => { Linking.openURL(TANZIL_URL).catch(() => {}); }}
        accessibilityRole="link"
        accessibilityLabel="Open tanzil.net"
        suppressHighlighting
      >
        tanzil.net
      </Text>
      . English translation: Abdullah Yusuf Ali (1934), public domain
    </Text>
  );
}

const useStyles = themed((p) => StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, height: 48, borderRadius: 15, paddingHorizontal: 13, backgroundColor: p.well },
  searchText: { flex: 1, height: 48, fontSize: 17, color: p.ink, paddingVertical: 0 },
  none: { fontSize: 16, lineHeight: 23, color: p.dim, textAlign: 'center', paddingVertical: 32, paddingHorizontal: 20 },

  surah: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 70, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: p.line },
  surahNumber: { width: 34, fontSize: 16, fontWeight: '700', color: p.accent, textAlign: 'center' },
  surahName: { fontSize: 17, fontWeight: '600', color: p.ink },
  surahNote: { fontSize: 14.5, color: p.dim, marginTop: 1 },
  surahMark: { fontSize: 14.5, fontWeight: '600', color: p.accent, marginTop: 2 },
  surahArabic: { fontFamily: FONTS.arabic, fontSize: 22, lineHeight: 38, color: p.ink },

  about: { fontSize: 15, color: p.dim, textAlign: 'center', marginTop: 18 },
  bismillah: { fontFamily: FONTS.arabic, fontSize: 25, lineHeight: 50, color: p.ink, textAlign: 'center', marginTop: 6 },
  verse: { paddingTop: 14, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: p.line },
  verseArabic: { fontFamily: FONTS.arabic, color: p.ink, textAlign: 'right', writingDirection: 'rtl' },
  verseEnglish: { color: p.dim, marginTop: 8 },
  verseNumber: { fontWeight: '700', color: p.accent },
  verseButtons: { flexDirection: 'row', justifyContent: 'flex-end', marginRight: -12, marginTop: 2 },

  credit: { fontSize: 13, lineHeight: 19, color: p.dim, textAlign: 'center', paddingHorizontal: 12, paddingTop: 22 },
  creditLink: { color: p.accent, textDecorationLine: 'underline' },
}));
