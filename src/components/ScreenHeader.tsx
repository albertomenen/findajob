import { Ionicons } from '@expo/vector-icons'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Brand } from './Brand'
import { colors } from '@/theme'

export function ScreenHeader({ title, subtitle, branded = false }: { title: string; subtitle?: string; branded?: boolean }) {
  const insets = useSafeAreaInsets()
  return <View style={[styles.wrap, { paddingTop: insets.top + 10 }]}><View>{branded ? <Brand /> : <><Text style={styles.title}>{title}</Text>{subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}</>}</View><Pressable style={styles.bell}><Ionicons name="notifications-outline" size={21} color={colors.text} /><View style={styles.dot} /></Pressable></View>
}

const styles = StyleSheet.create({
  wrap: { minHeight: 80, paddingHorizontal: 20, paddingBottom: 12, backgroundColor: colors.background, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 28, fontWeight: '900', color: colors.text, letterSpacing: -1 },
  subtitle: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  bell: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', right: 9, top: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.danger, borderWidth: 1, borderColor: colors.white },
})
