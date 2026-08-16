import { Ionicons } from '@expo/vector-icons'
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ScreenHeader } from '@/components/ScreenHeader'
import { useApp } from '@/context/AppContext'
import { colors, radius } from '@/theme'

export default function ApplicationsScreen() {
  const { applications } = useApp()
  const sent = applications.filter((item) => item.status === 'Enviada').length
  const pending = applications.filter((item) => item.status === 'Pendiente' || item.status === 'Preparando' || item.status === 'Aplicando').length
  const errors = applications.filter((item) => item.status === 'Error').length
  return <View style={styles.screen}><ScreenHeader title="Candidaturas" subtitle="Todo tu progreso, bajo control." /><ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}><View style={styles.stats}><Stat label="Enviadas" value={sent} /><Stat label="En proceso" value={applications.length - sent - pending - errors} /><Stat label="Pendientes" value={pending} /></View>{applications.length ? <View style={styles.list}>{applications.map((application) => { const waiting = application.status === 'Pendiente' || application.status === 'Preparando' || application.status === 'Aplicando'; return <Pressable style={styles.row} key={application.id} disabled={!application.actionUrl} onPress={() => application.actionUrl && Linking.openURL(application.actionUrl)}><View style={[styles.logo, { backgroundColor: application.job.logoColor }]}><Text style={styles.logoText}>{application.job.companyInitials}</Text></View><View style={styles.job}><Text style={styles.title}>{application.job.title}</Text><Text style={styles.meta}>{application.job.company} · {application.appliedAt}</Text><Text numberOfLines={2} style={styles.method}>{application.errorMessage || application.statusMessage || application.method}</Text></View><View style={[styles.status, waiting && styles.statusPending, application.status === 'Error' && styles.statusError]}><Text style={[styles.statusText, waiting && styles.statusPendingText, application.status === 'Error' && styles.statusErrorText]}>{application.status}</Text></View></Pressable> })}</View> : <Empty icon="briefcase-outline" title="Aún no hay candidaturas" text="Cuando deslices una oferta a la derecha, podrás seguirla desde aquí." />}</ScrollView></View>
}

function Stat({ label, value }: { label: string; value: number }) { return <View style={styles.stat}><Text style={styles.statLabel}>{label}</Text><Text style={styles.statValue}>{value}</Text><Text style={styles.statMeta}>Este mes</Text></View> }
export function Empty({ icon, title, text }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }) { return <View style={styles.empty}><View style={styles.emptyIcon}><Ionicons name={icon} size={30} color={colors.green} /></View><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyText}>{text}</Text></View> }

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 40 },
  stats: { flexDirection: 'row', gap: 8, marginBottom: 17 },
  stat: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: 13 },
  statLabel: { color: colors.textMuted, fontSize: 9, fontWeight: '700' },
  statValue: { color: colors.text, fontSize: 27, fontWeight: '900', marginTop: 6 },
  statMeta: { color: '#8A9A92', fontSize: 8, marginTop: 2 },
  list: { gap: 9 },
  row: { minHeight: 86, padding: 13, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, flexDirection: 'row', alignItems: 'center', gap: 11 },
  logo: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  logoText: { color: colors.white, fontWeight: '900', fontSize: 11 },
  job: { flex: 1 },
  title: { color: colors.text, fontSize: 12, fontWeight: '900' },
  meta: { color: colors.textMuted, fontSize: 9, marginTop: 3 },
  method: { color: colors.green, fontSize: 8, fontWeight: '800', marginTop: 5 },
  status: { backgroundColor: '#E9F3E5', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9 },
  statusPending: { backgroundColor: '#F7EDDA' },
  statusError: { backgroundColor: '#FBEDEC' },
  statusText: { color: colors.green, fontSize: 8, fontWeight: '900' },
  statusPendingText: { color: colors.warning },
  statusErrorText: { color: colors.danger },
  empty: { minHeight: 430, alignItems: 'center', justifyContent: 'center', padding: 35 },
  emptyIcon: { width: 66, height: 66, borderRadius: 20, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: colors.text, fontWeight: '900', fontSize: 22, marginTop: 18 },
  emptyText: { color: colors.textMuted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 7 },
})
