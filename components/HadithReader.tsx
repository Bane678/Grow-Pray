import React, { useMemo, useCallback, useRef, useState, useEffect } from 'react';
import { FlatList, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONTS } from '../theme/typography';
import { getHadiths, Hadith, HADITH_COLLECTION, gradeLabel, hadithHeading } from '../data/hadith';
import type { ReadingState } from '../hooks/useReading';
import { PageBar, SkyButton, themed, usePalette } from './pages/kit';
import { Bookmarks, GoOn, Paper, SizeControls, VerseButton, type ReadingSize } from './pages/Reading';

interface HadithReaderProps {
  isSaved: (id: string) => boolean;
  toggleSave: (id: string) => void;
  /** Open the annotation editor for an already-saved hadith. */
  onOpenAnnotate: (id: string) => void;
  onClose: () => void;
  /** Reading position + bookmarks. Both free; the heart stays premium. */
  reading: ReadingState;
  size: ReadingSize;
}

const HadithRow = React.memo(function HadithRow({ hadith, onPress, isResume, bookmarked }: {
  hadith: Hadith;
  onPress: (h: Hadith) => void;
  isResume: boolean;
  bookmarked: boolean;
}) {
  const s = useStyles();
  const notes = [isResume && 'Last read', bookmarked && 'Bookmarked'].filter(Boolean).join(', ');
  return (
    <TouchableOpacity style={s.row} onPress={() => onPress(hadith)} activeOpacity={0.7} accessibilityRole="button">
      <Text style={s.rowNumber}>{hadith.number}</Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        {/* The opening words are what people actually recognise a hadith by -
            far more than its number or its narrator. */}
        <Text style={s.rowName} numberOfLines={2}>{hadithHeading(hadith)}</Text>
        <Text style={s.rowNote}>{hadith.narrator}, {gradeLabel(hadith.grade)}</Text>
        {!!notes && <Text style={s.rowMark}>{notes}</Text>}
      </View>
    </TouchableOpacity>
  );
});

export function HadithReader({ isSaved, toggleSave, onOpenAnnotate, onClose, reading, size }: HadithReaderProps) {
  const s = useStyles();
  const p = usePalette();
  const { bottom } = useSafeAreaInsets();
  const hadiths = useMemo(() => getHadiths(), []);
  const [active, setActive] = useState<Hadith | null>(null);
  const [sizing, setSizing] = useState(false);

  // useReading hands back a fresh object every render, so its actions are
  // reached through refs - depending on `reading` directly would rebuild the
  // row renderer on every position write and defeat HadithRow's memo.
  const recordRef = useRef(reading.recordHadith);
  const toggleBookmarkRef = useRef(reading.toggleBookmark);
  useEffect(() => {
    recordRef.current = reading.recordHadith;
    toggleBookmarkRef.current = reading.toggleBookmark;
  }, [reading.recordHadith, reading.toggleBookmark]);

  // Membership computed during render, so a tap shows immediately.
  const bookmarkedIds = useMemo(
    () => new Set(reading.bookmarks.map((b) => b.id)),
    [reading.bookmarks],
  );

  const openHadith = useCallback((h: Hadith) => {
    Haptics.selectionAsync();
    setActive(h);
    // Opening IS the position change - same reasoning as the Qur'an reader,
    // where inferring it from scroll events left the position stale.
    recordRef.current(h.number);
  }, []);

  const backToIndex = useCallback(() => {
    Haptics.selectionAsync();
    setActive(null);
  }, []);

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
  const resume = reading.hadith;
  const resumeHadith = useMemo(
    () => (resume ? hadiths.find((h) => h.number === resume.number) ?? null : null),
    [resume, hadiths],
  );

  const hadithBookmarks = useMemo(
    () => hadiths.filter((h) => bookmarkedIds.has(h.id)),
    [bookmarkedIds, hadiths],
  );

  const renderRow = useCallback(
    ({ item }: { item: Hadith }) => (
      <HadithRow
        hadith={item}
        onPress={openHadith}
        isResume={resume?.number === item.number}
        bookmarked={bookmarkedIds.has(item.id)}
      />
    ),
    [openHadith, resume, bookmarkedIds],
  );

  // ── All the hadith ──
  if (!active) {
    return (
      <>
        <PageBar title="Hadith" onBack={onClose} backLabel="Back to Read" />
        <Paper>
          <FlatList
            data={hadiths}
            keyExtractor={(h) => h.id}
            renderItem={renderRow}
            extraData={[resume, bookmarkedIds]}
            showsVerticalScrollIndicator={false}
            initialNumToRender={12}
            windowSize={7}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24 }}
            ListHeaderComponent={
              <View style={{ paddingTop: 18, paddingBottom: 6 }}>
                <Text style={s.collection}>{HADITH_COLLECTION.title}</Text>
                <Text style={s.collectionNote}>{HADITH_COLLECTION.subtitle}, {hadiths.length} hadith</Text>
                {resumeHadith && (
                  <GoOn label="Continue reading" where={`Hadith ${resumeHadith.number}`} icon="chevron-right" onPress={() => openHadith(resumeHadith)} />
                )}
                <Bookmarks
                  items={hadithBookmarks.map((h) => ({ id: h.id, place: String(h.number), name: hadithHeading(h) }))}
                  onOpen={(id) => { const h = hadithBookmarks.find((x) => x.id === id); if (h) openHadith(h); }}
                  onRemove={onToggleBookmark}
                />
              </View>
            }
          />
        </Paper>
      </>
    );
  }

  // ── One hadith ──
  const pos = hadiths.findIndex((h) => h.id === active.id);
  const prev = pos > 0 ? hadiths[pos - 1] : null;
  const next = pos >= 0 && pos < hadiths.length - 1 ? hadiths[pos + 1] : null;
  const saved = isSaved(active.id);
  const bookmarked = bookmarkedIds.has(active.id);

  return (
    <>
      <PageBar title={`Hadith ${active.number}`} onBack={backToIndex} backLabel="All hadith">
        <SkyButton icon="format-size" label="Size of the words" selected={sizing} onPress={() => { Haptics.selectionAsync(); setSizing((v) => !v); }} />
        <SkyButton icon="skip-previous" label="Previous hadith" disabled={!prev} onPress={() => prev && openHadith(prev)} />
        <SkyButton icon="skip-next" label="Next hadith" disabled={!next} onPress={() => next && openHadith(next)} />
      </PageBar>
      <Paper>
        {sizing && <SizeControls size={size} />}
        {/* Keyed, so each hadith opens at its top. */}
        <ScrollView key={active.id} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 16, paddingBottom: bottom + 24 }}>
          <Text style={[s.arabic, { fontSize: 26 * size.scale, lineHeight: 51 * size.scale }]}>{active.arabic}</Text>
          <Text style={[s.english, { fontSize: 17 * size.scale, lineHeight: 26 * size.scale }]}>{active.translation}</Text>
          <View style={s.from}>
            <Text style={s.narrator}>{active.narrator}</Text>
            <Text style={s.source}>{active.source}</Text>
            <Text style={s.source}>{gradeLabel(active.grade)}</Text>
            {!!active.credit && <Text style={s.credit}>Text and translation: {active.credit}</Text>}
          </View>
          <View style={s.buttons}>
            {saved && <VerseButton icon="draw" label="Write on this hadith" on onPress={() => onOpenAnnotate(active.id)} />}
            {/* Bookmark means "come back here" - free, and deliberately distinct
                from the heart, which curates the premium Saved collection. */}
            <VerseButton icon={bookmarked ? 'bookmark' : 'bookmark-outline'} label="Bookmark this hadith" on={bookmarked} onPress={() => onToggleBookmark(active.id)} />
            <VerseButton icon={saved ? 'heart' : 'heart-outline'} label="Save this hadith" on={saved} colour={p.heart} onPress={() => onToggleSave(active.id)} />
          </View>
          {next && <GoOn label="Next hadith" where={`${next.number}. ${hadithHeading(next)}`} icon="arrow-right" onPress={() => openHadith(next)} />}
        </ScrollView>
      </Paper>
    </>
  );
}

const useStyles = themed((p) => StyleSheet.create({
  collection: { fontFamily: FONTS.display, fontSize: 21, lineHeight: 28, color: p.ink },
  collectionNote: { fontSize: 14.5, color: p.dim, marginTop: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 70, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: p.line },
  rowNumber: { width: 34, fontSize: 16, fontWeight: '700', color: p.accent, textAlign: 'center' },
  rowName: { fontSize: 16.5, lineHeight: 22, fontWeight: '600', color: p.ink },
  rowNote: { fontSize: 14.5, lineHeight: 20, color: p.dim, marginTop: 2 },
  rowMark: { fontSize: 14.5, fontWeight: '600', color: p.accent, marginTop: 2 },

  arabic: { fontFamily: FONTS.arabic, color: p.ink, textAlign: 'right', writingDirection: 'rtl' },
  english: { color: p.ink, marginTop: 14 },
  from: { marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: p.line },
  narrator: { fontSize: 15.5, lineHeight: 22, fontWeight: '600', color: p.ink },
  source: { fontSize: 15, lineHeight: 21, color: p.dim },
  credit: { fontSize: 13, lineHeight: 19, color: p.dim, marginTop: 6 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', marginRight: -12 },
}));
