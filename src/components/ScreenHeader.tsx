import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Brand } from './Brand'
import { useApp } from '@/context/AppContext'
import { colors } from '@/theme'

export function ScreenHeader({ title, subtitle, branded = false }: { title: string; subtitle?: string; branded?: boolean }) {
  const insets = useSafeAreaInsets()
  const { unreadNotifications } = useApp()
  return <View style={[styles.wrap, { paddingTop: insets.top + 10 }]}><View>{branded ? <Brand /> : <><Text style={styles.title}>{title}</Text>{subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}</>}</View><Pressable accessibilityRole="button" accessibilityLabel="Notificaciones" style={styles.bell} onPress={() => router.push('/notifications') }><Ionicons name={unreadNotifications ? 'notifications' : 'notifications-outline'} size={21} color={colors.text} />{unreadNotifications > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{unreadNotifications > 99 ? '99+' : unreadNotifications}</Text></View>}</Pressable></View>
}

const styles = StyleSheet.create({
  wrap: { minHeight: 80, paddingHorizontal: 20, paddingBottom: 12, backgroundColor: colors.background, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 28, fontWeight: '900', color: colors.text, letterSpacing: -1 },
  subtitle: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  bell: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', right: -4, top: -5, minWidth: 19, height: 19, paddingHorizontal: 4, borderRadius: 10, backgroundColor: colors.danger, borderWidth: 2, borderColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: colors.white, fontSize: 9, fontWeight: '900' },
})
