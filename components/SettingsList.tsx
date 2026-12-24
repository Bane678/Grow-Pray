import React, { memo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { SymbolView, type SFSymbol } from 'expo-symbols';

// The building blocks of the Settings page and its sheets: one solid card per
// group, rows split by hairlines, one icon family in one colour.

export const SETTINGS = {
  /** Solid on purpose. The sky behind the tab pages changes between day and night. */
  bg: '#0f1526',
  sheet: '#141b2f',
  card: '#1a2238',
  field: '#232c45',
  line: 'rgba(255,255,255,0.075)',
  text: '#f1ede6',
  title: '#fbf6ee',
  muted: '#98a1b5',
  heading: '#a5adc0',
  faint: '#5d667c',
  accent: '#e8a87c',
  gold: '#f3c471',
  danger: '#ff7a70',
  warning: '#fbbf24',
} as const;

// Apple's symbols only exist on Apple devices. Anywhere else these stand in.
const FALLBACK: Partial<Record<SFSymbol, React.ComponentProps<typeof MaterialCommunityIcons>['name']>> = {
  'crown.fill': 'crown',
  'mappin.circle.fill': 'map-marker-circle',
  'location.fill': 'navigation-variant',
  'sun.max.fill': 'white-balance-sunny',
  'bell.fill': 'bell',
  'speaker.wave.2.fill': 'volume-high',
  'bird.fill': 'bird',
  'person.fill': 'account',
  'moon.fill': 'moon-waning-crescent',
  'play.circle.fill': 'play-circle',
  'envelope.fill': 'email',
  'star.fill': 'star',
  'arrow.clockwise.circle.fill': 'refresh-circle',
  'lock.fill': 'lock',
  'doc.text.fill': 'file-document',
  'chevron.left': 'chevron-left',
  'chevron.right': 'chevron-right',
  'chevron.up.chevron.down': 'unfold-more-horizontal',
  'magnifyingglass': 'magnify',
  'xmark': 'close',
  'xmark.circle.fill': 'close-circle',
  'checkmark': 'check',
};

export const Icon = memo(function Icon({
  name,
  size = 20,
  color = SETTINGS.accent,
  weight = 'regular',
}: {
  name: SFSymbol;
  size?: number;
  color?: string;
  weight?: 'regular' | 'medium' | 'semibold';
}) {
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color}
      weight={weight}
      fallback={<MaterialCommunityIcons name={FALLBACK[name] ?? 'circle-small'} size={size} color={color} />}
    />
  );
});

/**
 * Something to tap that changes while a finger is on it.
 *
 * Do not give Pressable a function for its `style` in this app:
 * NativeWind replaces a style function with an empty style on the phone, so the
 * whole look disappears, not just the pressed part.
 */
export function Tap({
  style,
  pressedStyle,
  ...props
}: Omit<PressableProps, 'style' | 'onPressIn' | 'onPressOut'> & {
  style?: StyleProp<ViewStyle>;
  pressedStyle: StyleProp<ViewStyle>;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      {...props}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[style, pressed && pressedStyle]}
    />
  );
}

export function Group({
  heading,
  footer,
  plain,
  children,
}: {
  heading?: string;
  footer?: string;
  /** The rows have no icons, so the lines between them start further left. */
  plain?: boolean;
  children: React.ReactNode;
}) {
  const rows = React.Children.toArray(children);
  return (
    <View style={s.group}>
      {!!heading && <Text style={s.heading} accessibilityRole="header">{heading}</Text>}
      <View style={s.card}>
        {rows.map((row, i) => (
          <View key={i}>
            {i > 0 && <View style={[s.line, plain && { left: 16 }]} />}
            {row}
          </View>
        ))}
      </View>
      {!!footer && <Text style={s.footer}>{footer}</Text>}
    </View>
  );
}

export interface RowProps {
  icon?: SFSymbol;
  label: string;
  detail?: string;
  value?: string;
  valueColor?: string;
  /** What sits at the far right: go somewhere, open a menu, chosen, working, or nothing. */
  end?: 'chevron' | 'menu' | 'check' | 'busy' | 'none';
  destructive?: boolean;
}

/** A row's contents with no touch handling, for rows something else makes tappable. */
export function RowBody({
  icon,
  label,
  detail,
  value,
  valueColor = SETTINGS.muted,
  end = 'chevron',
  destructive,
  children,
}: RowProps & { children?: React.ReactNode }) {
  return (
    <View style={s.row}>
      {icon && <View style={s.icon}><Icon name={icon} /></View>}
      <View style={s.labels}>
        <Text style={[s.label, destructive && { color: SETTINGS.danger }]} maxFontSizeMultiplier={1.4}>{label}</Text>
        {!!detail && <Text style={s.detail} maxFontSizeMultiplier={1.4} numberOfLines={2}>{detail}</Text>}
      </View>
      {!!value && (
        <Text style={[s.value, { color: valueColor }]} maxFontSizeMultiplier={1.4} numberOfLines={1}>{value}</Text>
      )}
      {children}
      {end === 'chevron' && <Icon name="chevron.right" size={13} color={SETTINGS.faint} weight="semibold" />}
      {end === 'menu' && <Icon name="chevron.up.chevron.down" size={14} color={SETTINGS.muted} weight="medium" />}
      {end === 'check' && <Icon name="checkmark" size={17} weight="semibold" />}
      {end === 'busy' && <ActivityIndicator size="small" color={SETTINGS.muted} />}
    </View>
  );
}

export function Row({
  onPress,
  disabled,
  selected,
  ...row
}: RowProps & { onPress: () => void; disabled?: boolean; selected?: boolean }) {
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={[row.label, row.detail, row.value].filter(Boolean).join(', ')}
      accessibilityState={{ disabled: !!disabled, busy: row.end === 'busy', selected }}
      pressedStyle={s.pressed}
    >
      <RowBody {...row} />
    </Tap>
  );
}

const s = StyleSheet.create({
  group: { marginTop: 24 },
  heading: {
    color: SETTINGS.heading,
    fontSize: 15,
    fontWeight: '600',
    marginLeft: 16,
    marginBottom: 9,
  },
  footer: {
    color: '#8d96ab',
    fontSize: 13,
    lineHeight: 18,
    marginTop: 9,
    marginHorizontal: 16,
  },
  card: {
    backgroundColor: SETTINGS.card,
    borderRadius: 24,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  line: {
    position: 'absolute',
    top: 0,
    // Level with the labels: row padding, icon, its margin and the gap.
    left: 55,
    right: 0,
    height: StyleSheet.hairlineWidth * 2,
    backgroundColor: SETTINGS.line,
    zIndex: 1,
  },
  pressed: { backgroundColor: 'rgba(255,255,255,0.06)' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 9,
    gap: 8,
  },
  icon: { width: 26, alignItems: 'center', marginRight: 5 },
  labels: { flexGrow: 1, flexShrink: 1 },
  label: { color: SETTINGS.text, fontSize: 17, letterSpacing: -0.2 },
  detail: { color: SETTINGS.muted, fontSize: 14, lineHeight: 19, marginTop: 2 },
  value: { fontSize: 17, letterSpacing: -0.2, flexShrink: 1, textAlign: 'right' },
});
