import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Circle, Line } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { playSound } from '../lib/sounds';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONTS } from '../theme/typography';
import { useQibla } from '../hooks/useQibla';

const ACCENT = '#e8a87c';
const DIAL = 280;

interface QiblaScreenProps {
  manualCoords?: { lat: number; lng: number } | null;
  active?: boolean;
  onClose: () => void;
}

const CARDINALS = [
  { label: 'N', angle: 0 },
  { label: 'E', angle: 90 },
  { label: 'S', angle: 180 },
  { label: 'W', angle: 270 },
];

// The dial's rings + tick marks never change, so render the SVG exactly once.
// (Previously it was rebuilt on every heading update - ~60x/sec - which is the
// main cause of the choppiness.) It rotates via the parent's native transform.
const DialFace = React.memo(function DialFace() {
  return (
    <Svg width={DIAL} height={DIAL}>
      <Circle cx={DIAL / 2} cy={DIAL / 2} r={DIAL / 2 - 6} stroke="rgba(255,255,255,0.12)" strokeWidth={2} fill="none" />
      <Circle cx={DIAL / 2} cy={DIAL / 2} r={DIAL / 2 - 30} stroke="rgba(255,255,255,0.06)" strokeWidth={1} fill="none" />
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i * 30 * Math.PI) / 180;
        const r1 = DIAL / 2 - 6;
        const r2 = DIAL / 2 - 16;
        const cx = DIAL / 2;
        const cy = DIAL / 2;
        return (
          <Line
            key={i}
            x1={cx + r1 * Math.sin(a)}
            y1={cy - r1 * Math.cos(a)}
            x2={cx + r2 * Math.sin(a)}
            y2={cy - r2 * Math.cos(a)}
            stroke="rgba(255,255,255,0.18)"
            strokeWidth={i % 3 === 0 ? 2 : 1}
          />
        );
      })}
    </Svg>
  );
});

// The big centre degrees readout updates every animation frame. Isolating it in
// its own memo leaf means only this tiny Text re-renders per frame - not the
// whole screen (dial, markers, cardinals) as before.
const HeadingReadout = React.memo(function HeadingReadout({
  rotation,
  aligned,
}: {
  rotation: Animated.Value;
  aligned: boolean;
}) {
  const [displayHeading, setDisplayHeading] = useState(0);
  useEffect(() => {
    const id = rotation.addListener(({ value }) => {
      const deg = ((Math.round(-value) % 360) + 360) % 360;
      setDisplayHeading((prev) => (prev === deg ? prev : deg));
    });
    return () => rotation.removeListener(id);
  }, [rotation]);
  return (
    <View style={styles.center} pointerEvents="none">
      <Text style={[styles.centerValue, aligned && styles.centerValueAligned]}>
        {`${displayHeading}°`}
      </Text>
      <Text style={[styles.centerLabel, aligned && styles.centerLabelAligned]}>
        {aligned ? 'On Qibla' : 'Heading'}
      </Text>
    </View>
  );
});

export const QiblaScreen = React.memo(function QiblaScreen({
  manualCoords,
  active = true,
  onClose,
}: QiblaScreenProps) {
  const { bearing, heading, aligned, status, accuracy } = useQibla({ manualCoords, active });
  const insets = useSafeAreaInsets();
  const wasAligned = useRef(false);

  // The rose rotates via a CONTINUOUS per-frame chase (like Apple's Compass),
  // not a fresh animation per sensor sample. Sample-driven animation stops
  // between samples (snapping when slow) and restarts mid-flight (stutter when
  // fast); a frame-driven chase is always gliding a fraction toward the latest
  // reading, so motion is smooth regardless of how samples arrive.
  const rotation = useRef(new Animated.Value(-heading)).current;
  const currentRef = useRef(-heading); // where the dial is right now (unwrapped)
  const targetRef = useRef(-heading);  // where it wants to be (unwrapped)

  // A new heading only updates the TARGET (shortest arc, unwrapped so it never
  // spins the long way round the 0°/360° seam). The chase loop does the moving.
  useEffect(() => {
    const target = -heading;
    const delta = ((target - targetRef.current) % 360 + 540) % 360 - 180;
    targetRef.current += delta;
  }, [heading]);

  // Frame-driven chase: each frame move `current` toward `target` by a fraction
  // scaled to elapsed time, so it's frame-rate independent and never stalls.
  useEffect(() => {
    let raf: number;
    let last = Date.now();
    // Time constant (ms): lower = snappier, higher = smoother/more trailing.
    const TAU = 60;
    const tick = () => {
      const now = Date.now();
      const dt = Math.min(now - last, 64); // clamp big gaps (e.g. after a stall)
      last = now;
      const cur = currentRef.current;
      const diff = targetRef.current - cur;
      if (Math.abs(diff) < 0.02) {
        currentRef.current = targetRef.current;
      } else {
        // Exponential smoothing: alpha = 1 - e^(-dt/tau). Always in motion.
        const alpha = 1 - Math.exp(-dt / TAU);
        currentRef.current = cur + diff * alpha;
      }
      rotation.setValue(currentRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [rotation]);

  const roseRotate = rotation.interpolate({
    inputRange: [-360, 360],
    outputRange: ['-360deg', '360deg'],
  });

  // iOS reports heading accuracy in degrees of error; Android reports 0..3 (3=high).
  // Flag poor accuracy so we can prompt the figure-8 calibration wiggle.
  const lowAccuracy =
    accuracy >= 0 && ((accuracy > 20 && accuracy <= 360) || accuracy === 1 || accuracy === 0);

  // Light haptic when the device first lines up with the Qibla.
  useEffect(() => {
    if (aligned && !wasAligned.current) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      playSound('qibla');
    }
    wasAligned.current = aligned;
  }, [aligned]);

  const showCompass = status === 'ok' || (status === 'loading' && bearing != null);

  return (
    <View style={styles.root}>
      {/* The header owns its own top inset rather than relying on a
          SafeAreaView above it. This screen is presented inside a Modal, which
          is a separate native view hierarchy, so the SafeAreaView wrapping it
          resolved a top inset of zero - the title and the close button sat
          under the clock and battery, and the X was effectively unreachable.
          useSafeAreaInsets reads the provider through React context, which
          does cross the Modal boundary, and is seeded by initialWindowMetrics
          at startup. The floor keeps it off the edge on a device with no
          notch, where insets.top is legitimately 0. */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 4 }]}>
        <Text style={styles.headerTitle}>Qibla</Text>
        <TouchableOpacity
          onPress={onClose}
          style={styles.closeBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <MaterialCommunityIcons name="close" size={22} color="#e8e0d6" />
        </TouchableOpacity>
      </View>

      {status === 'no-location' && (
        <View style={styles.fallback}>
          <MaterialCommunityIcons name="map-marker-off" size={40} color={ACCENT} />
          <Text style={styles.fallbackTitle}>Location needed</Text>
          <Text style={styles.fallbackText}>
            Set your city in Settings or allow location so we can find the Qibla
            direction.
          </Text>
        </View>
      )}

      {status === 'no-sensor' && (
        <View style={styles.fallback}>
          <MaterialCommunityIcons name="compass-off" size={40} color={ACCENT} />
          <Text style={styles.fallbackTitle}>Compass unavailable</Text>
          <Text style={styles.fallbackText}>
            This device has no usable compass sensor.
          </Text>
          {bearing != null && (
            <Text style={styles.bearingBig}>{Math.round(bearing)}° from North</Text>
          )}
        </View>
      )}

      {showCompass && (
        <View style={styles.compassArea}>
          <Text style={[styles.alignHint, aligned && styles.alignHintActive]}>
            {aligned ? 'Facing the Qibla' : 'Turn until the marker reaches the top'}
          </Text>

          <View style={styles.dialWrap}>
            {/* Fixed top pointer = direction the device faces */}
            <View style={styles.topPointer}>
              <MaterialCommunityIcons
                name="triangle"
                size={18}
                color={aligned ? '#4ade80' : ACCENT}
              />
            </View>

            {/* Rotating rose - smoothly animated toward the latest heading */}
            <Animated.View style={[styles.rose, { transform: [{ rotate: roseRotate }] }]}>
              <DialFace />

              {/* Cardinal letters */}
              {CARDINALS.map((c) => (
                <View
                  key={c.label}
                  style={[styles.cardinalWrap, { transform: [{ rotate: `${c.angle}deg` }] }]}
                  pointerEvents="none"
                >
                  <Text style={[styles.cardinal, c.label === 'N' && styles.cardinalN]}>
                    {c.label}
                  </Text>
                </View>
              ))}

              {/* Kaaba marker at the Qibla bearing */}
              {bearing != null && (
                <View
                  style={[styles.markerWrap, { transform: [{ rotate: `${bearing}deg` }] }]}
                  pointerEvents="none"
                >
                  <View style={[styles.kaabaMarker, aligned && styles.kaabaMarkerActive]}>
                    <MaterialCommunityIcons name="cube" size={20} color={aligned ? '#1a1205' : '#e8e0d6'} />
                  </View>
                </View>
              )}
            </Animated.View>

            {/* Center readout - live heading, green when on the Qibla. Its own
                memo leaf so per-frame updates don't re-render the whole screen. */}
            <HeadingReadout rotation={rotation} aligned={aligned} />
          </View>

          <Text style={styles.headingText}>
            Qibla {bearing != null ? `${Math.round(bearing)}°` : '--'} from North
          </Text>

          {lowAccuracy && (
            <View style={styles.calibrateRow}>
              <MaterialCommunityIcons name="compass-outline" size={15} color={ACCENT} />
              <Text style={styles.calibrateText}>
                Low compass accuracy - wave your phone in a figure-8 to calibrate.
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // paddingTop is applied inline from the safe-area inset.
    paddingBottom: 10,
  },
  headerTitle: { fontSize: 24, fontWeight: '800', color: '#e8e0d6', fontFamily: FONTS.display },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 10 },
  fallbackTitle: { fontSize: 18, fontWeight: '800', color: '#e8e0d6', fontFamily: FONTS.display },
  fallbackText: { fontSize: 13, color: 'rgba(232,224,214,0.6)', textAlign: 'center', lineHeight: 19 },
  bearingBig: { fontSize: 22, fontWeight: '800', color: ACCENT, fontFamily: FONTS.display, marginTop: 10 },

  compassArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  alignHint: { fontSize: 13, color: 'rgba(232,224,214,0.5)', marginBottom: 24, fontWeight: '600' },
  alignHintActive: { color: '#4ade80', fontWeight: '800' },

  dialWrap: { width: DIAL, height: DIAL, alignItems: 'center', justifyContent: 'center' },
  topPointer: { position: 'absolute', top: -14, zIndex: 5 },
  rose: { width: DIAL, height: DIAL, alignItems: 'center', justifyContent: 'center', position: 'absolute' },

  cardinalWrap: { position: 'absolute', width: DIAL, height: DIAL, alignItems: 'center' },
  cardinal: { position: 'absolute', top: 16, fontSize: 15, fontWeight: '700', color: 'rgba(232,224,214,0.55)' },
  cardinalN: { color: ACCENT, fontWeight: '800' },

  markerWrap: { position: 'absolute', width: DIAL, height: DIAL, alignItems: 'center' },
  kaabaMarker: {
    position: 'absolute',
    top: 30,
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  kaabaMarkerActive: { backgroundColor: '#4ade80', borderColor: '#4ade80' },

  center: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  centerValue: { fontSize: 40, fontWeight: '800', color: '#e8e0d6', fontFamily: FONTS.display },
  centerValueAligned: { color: '#4ade80' },
  centerLabel: { fontSize: 12, color: 'rgba(232,224,214,0.45)', letterSpacing: 1, textTransform: 'uppercase' },
  centerLabelAligned: { color: '#4ade80', fontWeight: '800' },

  headingText: { fontSize: 13, color: 'rgba(232,224,214,0.5)', marginTop: 26, fontWeight: '600' },
  calibrateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 14,
    paddingHorizontal: 24,
  },
  calibrateText: {
    flex: 1,
    fontSize: 12,
    color: 'rgba(232,224,214,0.55)',
    lineHeight: 17,
  },
});
