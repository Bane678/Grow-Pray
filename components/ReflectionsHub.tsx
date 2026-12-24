import React, { useState, useCallback, useMemo } from 'react';
import { LayoutChangeEvent, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONTS } from '../theme/typography';
import { SavedReflectionEntry, Annotation } from '../hooks/useReflections';
import type { ReadingState } from '../hooks/useReading';
import { AnnotationEditor, AnnotationPreview, VersePaper } from './AnnotationEditor';
import { QuranReader } from './QuranReader';
import { HadithReader } from './HadithReader';
import { useVerseShare } from './VerseShareCard';
import { GoldButton, PageBar, Segments, themed, usePalette } from './pages/kit';
import { Paper, SkyPage, VerseButton, useReadingSize } from './pages/Reading';

export type HubPage = 'quran' | 'hadith' | 'saved';
type KindFilter = 'all' | 'ayah' | 'hadith';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'ayah', label: 'Qur’an' },
  { key: 'hadith', label: 'Hadith' },
] as const;

interface ReflectionsHubProps {
  /** Which page is open over the tabs, if any. */
  page: HubPage | null;
  onClose: () => void;
  savedReflections: SavedReflectionEntry[];
  isSaved: (id: string) => boolean;
  toggleSave: (id: string) => void;
  saveAnnotation: (id: string, note: string, annotation?: Annotation) => void;
  reading: ReadingState;
  /** Reading is free; saving + annotating are the premium features. */
  isPremium?: boolean;
  onOpenPaywall?: (reason: 'reflection_archive') => void;
}

/** One saved verse, with the user's own marks and note. */
function SavedEntry({ item, onOpen, onUnsave, onShare }: {
  item: SavedReflectionEntry; onOpen: () => void; onUnsave: () => void; onShare: () => void;
}) {
  const s = useStyles();
  const p = usePalette();
  const [pageW, setPageW] = useState(0);
  const note = item.note?.trim();
  const annotation = item.annotation;
  const onPageLayout = useCallback((e: LayoutChangeEvent) => setPageW(e.nativeEvent.layout.width), []);

  // When annotated, render a faithful scaled clone of the editor page (same
  // layout, uniformly scaled) so the strokes sit exactly where they were drawn.
  const marked = annotation && annotation.strokes.length > 0 ? annotation : null;
  const scale = marked && pageW > 0 ? pageW / marked.w : 1;

  return (
    <View style={s.saved}>
      <TouchableOpacity onPress={onOpen} activeOpacity={0.8} accessibilityRole="button" accessibilityHint="Opens it to write or draw on">
        <View onLayout={onPageLayout}>
          {marked ? pageW > 0 && (
            // The editor's own dark page: the ink colours are made for it.
            <View style={{ height: marked.h * scale, borderRadius: 20 * scale, overflow: 'hidden', backgroundColor: '#0f1526' }}>
              <VersePaper entry={item} scale={scale} forcedHeight={marked.h * scale} />
              <AnnotationPreview annotation={marked} width={pageW} />
            </View>
          ) : (
            <>
              {!!item.arabic && <Text style={s.arabic}>{item.arabic}</Text>}
              <Text style={s.english}>{item.translation}</Text>
              <Text style={s.source}>{item.source}</Text>
            </>
          )}
        </View>
        {!!note && (
          <View style={s.note}>
            <Text style={s.noteLabel}>My note</Text>
            <Text style={s.noteText} numberOfLines={3}>{note}</Text>
          </View>
        )}
      </TouchableOpacity>
      <View style={s.buttons}>
        <VerseButton icon="draw" label="Write or draw on it" onPress={onOpen} />
        <VerseButton icon="share-variant" label="Share" onPress={onShare} />
        <VerseButton icon="heart" label="Remove from Saved" on colour={p.heart} onPress={onUnsave} />
      </View>
    </View>
  );
}

export function ReflectionsHub({
  page,
  onClose,
  savedReflections,
  isSaved,
  toggleSave,
  saveAnnotation,
  reading,
  isPremium = false,
  onOpenPaywall,
}: ReflectionsHubProps) {
  const s = useStyles();
  const { bottom } = useSafeAreaInsets();
  const size = useReadingSize();
  const [filter, setFilter] = useState<KindFilter>('all');
  const [editorEntry, setEditorEntry] = useState<SavedReflectionEntry | null>(null);
  const { shareVerse, shareSurface } = useVerseShare();

  // Sharing is free for everyone - no premium gate. A shared card carries the
  // user's annotation, which is the part nobody else's app produces.
  const onShareEntry = useCallback(
    (entry: SavedReflectionEntry) => {
      Haptics.selectionAsync();
      shareVerse({
        kind: entry.kind,
        arabic: entry.arabic,
        translation: entry.translation,
        source: entry.source,
        annotation: entry.annotation,
      });
    },
    [shareVerse],
  );

  const filteredSaved = useMemo(
    () => (filter === 'all' ? savedReflections : savedReflections.filter((r) => r.kind === filter)),
    [filter, savedReflections],
  );

  // Saving is premium. Reading stays free, so the paywall fires here rather
  // than at the door.
  const onToggleSave = useCallback(
    (id: string) => {
      Haptics.selectionAsync();
      if (!isPremium) {
        onOpenPaywall?.('reflection_archive');
        return;
      }
      toggleSave(id);
    },
    [isPremium, onOpenPaywall, toggleSave],
  );

  // Annotating is premium too.
  const openEditor = useCallback(
    (entry: SavedReflectionEntry) => {
      Haptics.selectionAsync();
      if (!isPremium) {
        onOpenPaywall?.('reflection_archive');
        return;
      }
      setEditorEntry(entry);
    },
    [isPremium, onOpenPaywall],
  );

  // From the Qur'an reader: open the annotation editor for a saved ayah.
  const openAnnotateById = useCallback(
    (id: string) => {
      const entry = savedReflections.find((e) => e.id === id);
      if (!entry) return;
      Haptics.selectionAsync();
      if (!isPremium) {
        onOpenPaywall?.('reflection_archive');
        return;
      }
      setEditorEntry(entry);
    },
    [savedReflections, isPremium, onOpenPaywall],
  );

  const reader = { isSaved, toggleSave: onToggleSave, onOpenAnnotate: openAnnotateById, onClose, reading, size };
  const upsell = !isPremium && savedReflections.length === 0;

  return (
    <Modal visible={page !== null} animationType="slide" onRequestClose={onClose}>
      <SkyPage>
        {page === 'quran' ? <QuranReader {...reader} /> : page === 'hadith' ? <HadithReader {...reader} /> : (
          <>
            <PageBar title="Saved" onBack={onClose} backLabel="Back to Read" />
            <Paper>
              {savedReflections.length > 0 && (
                <Segments items={FILTERS} value={filter} onChange={setFilter} style={{ margin: 14, marginBottom: 0 }} />
              )}
              {filteredSaved.length === 0 ? (
                <View style={s.empty}>
                  <Text style={s.emptyTitle}>
                    {upsell ? 'Keep the verses that move you'
                      : savedReflections.length === 0 ? 'Nothing saved yet'
                      : `No ${filter === 'ayah' ? 'ayat' : 'hadith'} saved`}
                  </Text>
                  <Text style={s.emptyText}>
                    {upsell ? 'Reading is always free. Premium lets you save any ayah or hadith here, then draw, highlight and write your own notes on it.'
                      : savedReflections.length === 0 ? 'Tap the heart under any ayah or hadith to keep it here. Then you can draw, highlight and write on it.'
                      : 'Choose All to see the others you have saved.'}
                  </Text>
                  {upsell && <GoldButton onPress={() => { Haptics.selectionAsync(); onOpenPaywall?.('reflection_archive'); }}>See Premium</GoldButton>}
                </View>
              ) : (
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24 }}>
                  {filteredSaved.map((item) => (
                    <SavedEntry
                      key={item.id}
                      item={item}
                      onOpen={() => openEditor(item)}
                      onUnsave={() => onToggleSave(item.id)}
                      onShare={() => onShareEntry(item)}
                    />
                  ))}
                </ScrollView>
              )}
            </Paper>
          </>
        )}
      </SkyPage>

      {/* Off-screen render surface for the exported share image */}
      {shareSurface}

      {/* Full-screen annotation editor */}
      <AnnotationEditor
        visible={!!editorEntry}
        entry={editorEntry}
        onClose={() => setEditorEntry(null)}
        onSave={saveAnnotation}
      />
    </Modal>
  );
}

const useStyles = themed((p) => StyleSheet.create({
  saved: { paddingTop: 18, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: p.line },
  arabic: { fontFamily: FONTS.arabic, fontSize: 25, lineHeight: 48, color: p.ink, textAlign: 'right', writingDirection: 'rtl', marginBottom: 8 },
  english: { fontSize: 16.5, lineHeight: 25, color: p.ink },
  source: { fontSize: 14.5, fontWeight: '600', color: p.accent, marginTop: 8 },
  note: { marginTop: 12, borderRadius: 14, padding: 13, backgroundColor: p.well },
  noteLabel: { fontSize: 14, fontWeight: '600', color: p.dim },
  noteText: { fontSize: 15.5, lineHeight: 22, color: p.ink, marginTop: 2 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', marginRight: -12, marginTop: 2 },
  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: 26, paddingBottom: 90 },
  emptyTitle: { fontFamily: FONTS.display, fontSize: 24, lineHeight: 32, color: p.ink, textAlign: 'center' },
  emptyText: { fontSize: 16, lineHeight: 24, color: p.dim, textAlign: 'center', marginTop: 8, marginBottom: 22 },
}));
