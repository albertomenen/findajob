import { Ionicons } from '@expo/vector-icons'
import { ActivityIndicator, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native'
import { colors } from '@/theme'

interface Props {
  label: string
  onPress: () => void
  icon?: keyof typeof Ionicons.glyphMap
  loading?: boolean
  disabled?: boolean
  secondary?: boolean
  style?: ViewStyle
}

export function PrimaryButton({ label, onPress, icon, loading, disabled, secondary, style }: Props) {
  return <Pressable disabled={disabled || loading} onPress={onPress} style={({ pressed }) => [styles.base, secondary ? styles.secondary : styles.primary, pressed && styles.pressed, (disabled || loading) && styles.disabled, style]}>{loading ? <ActivityIndicator color={secondary ? colors.green : colors.white} /> : <><Text style={[styles.label, secondary && styles.secondaryLabel]}>{label}</Text>{icon && <Ionicons name={icon} size={17} color={secondary ? colors.green : colors.white} />}</>}</Pressable>
}

const styles = StyleSheet.create({
  base: { minHeight: 52, borderRadius: 16, paddingHorizontal: 20, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.green },
  secondary: { backgroundColor: colors.surfaceMuted },
  label: { color: colors.white, fontWeight: '800', fontSize: 15 },
  secondaryLabel: { color: colors.greenDark },
  pressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },
  disabled: { opacity: 0.5 },
})
