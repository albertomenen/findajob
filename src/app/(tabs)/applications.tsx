import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ScreenHeader } from '@/components/ScreenHeader'
import { useApp } from '@/context/AppContext'
import { colors, radius } from '@/theme'
import { t } from '@/i18n'
import type { Application } from '@/types'

const needsAction = (application: Application) =>
  application.status === 'Necesita tu acción' || application.status === 'Pendiente'

export default function ApplicationsScreen() {
  const { applications } = useApp()
  const sent = applications.filter((item) => item.status === 'Enviada').length
  const processing = applications.filter((item) => ['Preparando', 'En cola', 'Aplicando'].includes(item.status)).length
  const actionRequired = applications.filter(needsAction).length

  return <View style={styles.screen}>
    <ScreenHeader title={t('Candidaturas')} subtitle={t('Todo tu progreso, bajo control.')} />
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.stats}>
        <Stat label={t('Enviadas')} value={sent} />
        <Stat label={t('En proceso')} value={processing} />
        <Stat label={t('Necesitan acción')} value={actionRequired} />
      </View>
      {applications.length
        ? <View style={styles.list}>{applications.map((application) => <ApplicationCard key={application.id} application={application} />)}</View>
        : <Empty icon="briefcase-outline" title={t('Aún no hay candidaturas')} text={t('Cuando deslices una oferta a la derecha, podrás seguirla desde aquí.')} />}
    </ScrollView>
  </View>
}

function ApplicationCard({ application }: { application: Application }) {
  const { confirmApplicationSent } = useApp()
  const [confirming, setConfirming] = useState(false)
  const action = needsAction(application)
  const waiting = ['Preparando', 'En cola', 'Aplicando'].includes(application.status)
  const failed = application.status === 'Error'
  const confirmSent = () => Alert.alert(
    t('¿Has terminado la candidatura?'),
    t('Confirma solo después de enviarla en la web oficial de la empresa.'),
    [
      { text: t('Cancelar'), style: 'cancel' },
      {
        text: t('Confirmar envío'),
        onPress: async () => {
          setConfirming(true)
          await confirmApplicationSent(application.jobId).catch(() => false)
          setConfirming(false)
        },
      },
    ],
  )

  return <View style={[styles.card, action && styles.cardAction]}>
    <View style={styles.row}>
      <View style={[styles.logo, { backgroundColor: application.job.logoColor }]}>
        <Text style={styles.logoText}>{application.job.companyInitials}</Text>
      </View>
      <View style={styles.job}>
        <Text style={styles.title}>{application.job.title}</Text>
        <Text style={styles.meta}>{application.job.company} · {application.appliedAt}</Text>
        <Text numberOfLines={3} style={[styles.method, action && styles.methodAction]}>
          {t(application.errorMessage || application.statusMessage || application.method)}
        </Text>
      </View>
      <View style={[styles.status, (waiting || action) && styles.statusPending, failed && styles.statusError]}>
        <Text style={[styles.statusText, (waiting || action) && styles.statusPendingText, failed && styles.statusErrorText]}>
          {t(action ? 'Necesita tu acción' : application.status)}
        </Text>
      </View>
    </View>
    {action && <View style={styles.actionPanel}>
      <Ionicons name="alert-circle" size={20} color={colors.warning} />
      <View style={styles.actionCopy}>
        <Text style={styles.actionTitle}>{t('La candidatura no se ha enviado todavía')}</Text>
        <Text style={styles.actionText}>{t('Completa el CAPTCHA o los campos pendientes en la web oficial.')}</Text>
      </View>
      <View style={styles.actionButtons}>
        <Pressable
          accessibilityRole="button"
          disabled={!application.actionUrl}
          onPress={() => application.actionUrl && Linking.openURL(application.actionUrl)}
          style={({ pressed }) => [styles.actionButton, pressed && styles.actionButtonPressed, !application.actionUrl && styles.actionButtonDisabled]}
        >
          <Ionicons name="open-outline" size={15} color={colors.white} />
          <Text style={styles.actionButtonText}>{t('Abrir y completar')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={confirming} onPress={confirmSent} style={styles.confirmButton}>
          <Text style={styles.confirmButtonText}>{t('Ya la he enviado')}</Text>
        </Pressable>
      </View>
    </View>}
  </View>
}

function Stat({ label, value }: { label: string; value: number }) {
  return <View style={styles.stat}><Text style={styles.statLabel}>{label}</Text><Text style={styles.statValue}>{value}</Text><Text style={styles.statMeta}>{t('Este mes')}</Text></View>
}

export function Empty({ icon, title, text }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }) {
  return <View style={styles.empty}><View style={styles.emptyIcon}><Ionicons name={icon} size={30} color={colors.green} /></View><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyText}>{text}</Text></View>
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingBottom: 40 },
  stats: { flexDirection: 'row', gap: 8, marginBottom: 17 },
  stat: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: 13 },
  statLabel: { color: colors.textMuted, fontSize: 9, fontWeight: '700' },
  statValue: { color: colors.text, fontSize: 27, fontWeight: '900', marginTop: 6 },
  statMeta: { color: '#8A9A92', fontSize: 8, marginTop: 2 },
  list: { gap: 10 },
  card: { padding: 13, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg },
  cardAction: { borderColor: '#E8C98D' },
  row: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 11 },
  logo: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  logoText: { color: colors.white, fontWeight: '900', fontSize: 11 },
  job: { flex: 1 },
  title: { color: colors.text, fontSize: 12, fontWeight: '900' },
  meta: { color: colors.textMuted, fontSize: 9, marginTop: 3 },
  method: { color: colors.green, fontSize: 9, lineHeight: 13, fontWeight: '700', marginTop: 5 },
  methodAction: { color: '#8A641A' },
  status: { maxWidth: 78, backgroundColor: '#E9F3E5', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 9 },
  statusPending: { backgroundColor: '#F7EDDA' },
  statusError: { backgroundColor: '#FBEDEC' },
  statusText: { color: colors.green, fontSize: 8, fontWeight: '900', textAlign: 'center' },
  statusPendingText: { color: colors.warning },
  statusErrorText: { color: colors.danger },
  actionPanel: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F0DFC0', flexDirection: 'row', alignItems: 'center', gap: 9 },
  actionCopy: { flex: 1 },
  actionTitle: { color: colors.text, fontSize: 10, fontWeight: '900' },
  actionText: { color: colors.textMuted, fontSize: 8.5, lineHeight: 12, marginTop: 2 },
  actionButtons: { gap: 7 },
  actionButton: { minHeight: 38, paddingHorizontal: 11, borderRadius: 11, backgroundColor: colors.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  actionButtonPressed: { opacity: 0.78 },
  actionButtonDisabled: { opacity: 0.45 },
  actionButtonText: { color: colors.white, fontSize: 9, fontWeight: '900' },
  confirmButton: { minHeight: 30, alignItems: 'center', justifyContent: 'center' },
  confirmButtonText: { color: colors.greenDark, fontSize: 8.5, fontWeight: '900', textDecorationLine: 'underline' },
  empty: { minHeight: 430, alignItems: 'center', justifyContent: 'center', padding: 35 },
  emptyIcon: { width: 66, height: 66, borderRadius: 20, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: colors.text, fontWeight: '900', fontSize: 22, marginTop: 18 },
  emptyText: { color: colors.textMuted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 7 },
})
