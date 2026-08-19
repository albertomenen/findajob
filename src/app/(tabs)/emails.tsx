import { Ionicons } from '@expo/vector-icons'
import { StyleSheet, Text, View } from 'react-native'
import { ScreenHeader } from '@/components/ScreenHeader'
import { useApp } from '@/context/AppContext'
import { colors } from '@/theme'
import { t } from '@/i18n'

export default function EmailsScreen() {
  const { applications } = useApp()

  return <View style={styles.screen}>
    <ScreenHeader title={t('Emails')} subtitle={t('Respuestas y novedades de tus candidaturas.')} />
    <View style={styles.content}>
      <View style={styles.emptyIcon}><Ionicons name="mail-unread-outline" size={31} color={colors.green} /></View>
      <Text style={styles.title}>{t(applications.length ? 'Todavía no hay respuestas' : 'Tu bandeja está vacía')}</Text>
      <Text style={styles.text}>{t(applications.length
        ? 'Las respuestas de las empresas aparecerán aquí cuando conectemos el backend de correo.'
        : 'Cuando envíes tu primera candidatura, podrás centralizar aquí los mensajes de las empresas.')}</Text>
    </View>
  </View>
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 42, paddingBottom: 90 },
  emptyIcon: { width: 68, height: 68, borderRadius: 22, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 22, fontWeight: '900', textAlign: 'center', marginTop: 18 },
  text: { color: colors.textMuted, fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 8 },
})
