import React from 'react';
import {Pressable, Text, TextInput, View, type TextInputProps} from 'react-native';
import type { Palette } from './palette';

export { ink, paper } from './palette';
export type { Palette } from './palette';

export function Label({ children, colors, muted = false, strong = false, size = 15 }: { children: React.ReactNode; colors: Palette; muted?: boolean; strong?: boolean; size?: number }) {
  return <Text style={{ color: muted ? colors.muted : colors.text, fontSize: size, lineHeight: Math.round(size * 1.55), fontWeight: strong ? '700' : '400' }}>{children}</Text>;
}
export function Card({ children, colors }: { children: React.ReactNode; colors: Palette }) {
  return <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 16, gap: 10 }}>{children}</View>;
}
export function Button({ children, colors, onPress, disabled = false, primary = false, selected = false }: { children: string; colors: Palette; onPress: () => void; disabled?: boolean; primary?: boolean; selected?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: primary || selected ? colors.accent : colors.border, backgroundColor: primary ? colors.accent : colors.surface, opacity: disabled ? 0.5 : pressed ? 0.75 : 1 })}>
    <Text style={{ color: primary ? colors.onAccent : colors.text, fontWeight: primary || selected ? '700' : '500', fontSize: 14, textAlign: 'center' }}>{children}</Text>
  </Pressable>;
}
export function FieldInput({colors, style, ...props}: TextInputProps & {colors: Palette}) {
  return <TextInput {...props} style={[{ minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 8, color: colors.text, paddingHorizontal: 12, fontSize: 16 }, style]}/>;
}
export function Notice({ title, detail, colors, danger = false }: { title: string; detail?: string; colors: Palette; danger?: boolean }) {
  return <View accessibilityRole="alert" style={{ borderLeftWidth: 3, borderLeftColor: danger ? colors.danger : colors.accent, paddingLeft: 12, gap: 3 }}><Label colors={colors} strong>{title}</Label>{detail ? <Label colors={colors} muted size={13}>{detail}</Label> : null}</View>;
}
