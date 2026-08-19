import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ScreenHeader } from '@/components/ScreenHeader'
import { Empty } from './applications'
import { useApp } from '@/context/AppContext'
import { calculateMatch } from '@/data/jobs'
import { colors, radius } from '@/theme'
import { t } from '@/i18n'

export default function SavedScreen() {
  const { saved, profile, catalog, toggleSaved } = useApp()
  const savedJobs = catalog.filter((job) => saved.includes(job.id))
  return <View style={styles.screen}><ScreenHeader title={t('Guardados')} subtitle={t('{count} ofertas para mirar con calma.', { count: savedJobs.length })} /><ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>{savedJobs.length ? savedJobs.map((job) => <View style={styles.card} key={job.id}><View style={styles.top}><View style={[styles.logo, { backgroundColor: job.logoColor }]}><Text style={styles.logoText}>{job.companyInitials}</Text></View><View style={styles.match}><Text style={styles.matchText}>{calculateMatch(job, profile)}% match</Text></View><Pressable onPress={() => toggleSaved(job.id)}><Ionicons name="close" size={20} color={colors.textMuted} /></Pressable></View><Text style={styles.company}>{job.company} · {job.location}</Text><Text style={styles.title}>{job.title}</Text><Text style={styles.meta}>{t(job.workMode)} · {t(job.salary)}</Text><View style={styles.tags}>{job.requirements.slice(0, 3).map((tag) => <Text key={tag} style={styles.tag}>{t(tag)}</Text>)}</View><Pressable style={styles.apply} onPress={() => router.push({ pathname: '/apply/[id]', params: { id: job.id } })}><Text style={styles.applyText}>{t('Solicitar')}</Text><Ionicons name="send" size={15} color={colors.white} /></Pressable></View>) : <Empty icon="heart-outline" title={t('Tu lista está vacía')} text={t('Guarda las ofertas que quieras revisar con más calma.')} />}</ScrollView></View>
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: 18 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 50, height: 50, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  logoText: { color: colors.white, fontWeight: '900' },
  match: { marginLeft: 'auto', backgroundColor: '#EAF4E5', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9 },
  matchText: { color: colors.green, fontSize: 9, fontWeight: '900' },
  company: { color: colors.textMuted, fontSize: 10, fontWeight: '700', marginTop: 14 },
  title: { color: colors.text, fontWeight: '900', fontSize: 20, letterSpacing: -.5, marginTop: 3 },
  meta: { color: colors.textMuted, fontSize: 10, marginTop: 5 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 },
  tag: { color: colors.greenDark, fontSize: 8.5, fontWeight: '700', backgroundColor: '#EAF4E5', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, overflow: 'hidden' },
  apply: { alignSelf: 'flex-end', marginTop: 17, minHeight: 42, paddingHorizontal: 16, backgroundColor: colors.green, borderRadius: 13, flexDirection: 'row', alignItems: 'center', gap: 7 },
  applyText: { color: colors.white, fontWeight: '900', fontSize: 12 },
})
