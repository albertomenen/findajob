import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useEffect } from 'react'
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useApp } from '@/context/AppContext'
import { locale, t } from '@/i18n'
import { colors, radius } from '@/theme'

const eventIcon = (eventType: string): keyof typeof Ionicons.glyphMap => {
  if (eventType.includes('delivered') || eventType === 'sent' || eventType === 'email_accepted') return 'checkmark-circle'
  if (eventType === 'action_required') return 'open-outline'
  if (eventType.includes('failed') || eventType.includes('bounced')) return 'alert-circle'
  if (eventType === 'queued') return 'time'
  return 'notifications'
}

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets()
  const { notifications, refreshNotifications, markNotificationsRead } = useApp()

  useEffect(() => {
    refreshNotifications().finally(() => markNotificationsRead()).catch(() => undefined)
  }, [markNotificationsRead, refreshNotifications])

  return <View style={styles.screen}>
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      <Pressable accessibilityLabel={t('Atrás')} style={styles.back} onPress={() => router.back()}><Ionicons name="chevron-back" size={25} color={colors.text} /></Pressable>
      <View style={styles.headerText}><Text style={styles.title}>{t('Notificaciones')}</Text><Text style={styles.subtitle}>{t('Actualizaciones de tus candidaturas')}</Text></View>
    </View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={false} onRefresh={() => refreshNotifications().catch(() => undefined)} tintColor={colors.green} />}>
      {notifications.length ? notifications.map((notification) => <Pressable key={notification.id} disabled={!notification.actionUrl} onPress={() => notification.actionUrl && Linking.openURL(notification.actionUrl)} style={[styles.card, !notification.read && styles.unread]}>
        <View style={styles.icon}><Ionicons name={eventIcon(notification.eventType)} size={22} color={colors.green} /></View>
        <View style={styles.body}>
          <View style={styles.line}><Text numberOfLines={1} style={styles.job}>{notification.jobTitle || t('Candidatura')}</Text>{!notification.read && <View style={styles.dot} />}</View>
          {notification.company && <Text style={styles.company}>{notification.company}</Text>}
          <Text style={styles.message}>{t(notification.message)}</Text>
          <Text style={styles.date}>{new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(notification.createdAt))}</Text>
          {notification.actionUrl && <Text style={styles.action}>{t('Abrir la oferta')}</Text>}
        </View>
      </Pressable>) : <View style={styles.empty}><Ionicons name="notifications-off-outline" size={35} color={colors.green} /><Text style={styles.emptyTitle}>{t('No tienes notificaciones')}</Text><Text style={styles.emptyText}>{t('Aquí aparecerán los cambios importantes de tus candidaturas.')}</Text></View>}
    </ScrollView>
  </View>
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 94, paddingHorizontal: 18, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: colors.line },
  back: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1 },
  title: { color: colors.text, fontSize: 25, fontWeight: '900', letterSpacing: -0.8 },
  subtitle: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  content: { padding: 16, paddingBottom: 42, gap: 10 },
  card: { padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, flexDirection: 'row', gap: 12 },
  unread: { borderColor: '#A8CDBF', backgroundColor: '#F4FBF7' },
  icon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint },
  body: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  job: { flex: 1, color: colors.text, fontSize: 13, fontWeight: '900' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
  company: { color: colors.textMuted, fontSize: 10, marginTop: 2 },
  message: { color: colors.text, fontSize: 11, lineHeight: 16, marginTop: 8 },
  date: { color: colors.textMuted, fontSize: 9, marginTop: 8 },
  action: { color: colors.green, fontSize: 11, fontWeight: '900', marginTop: 9 },
  empty: { minHeight: 500, alignItems: 'center', justifyContent: 'center', padding: 38 },
  emptyTitle: { color: colors.text, fontSize: 20, fontWeight: '900', marginTop: 18 },
  emptyText: { color: colors.textMuted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 7 },
})
