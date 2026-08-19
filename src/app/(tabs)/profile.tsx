import { useEffect, useState } from 'react'
import { router } from 'expo-router'
import * as DocumentPicker from 'expo-document-picker'
import * as Haptics from 'expo-haptics'
import { Ionicons } from '@expo/vector-icons'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { ScreenHeader } from '@/components/ScreenHeader'
import { PrimaryButton } from '@/components/PrimaryButton'
import { SalaryPicker } from '@/components/SalaryPicker'
import { useApp } from '@/context/AppContext'
import { t } from '@/i18n'
import { backendEnabled, connectInfoJobs } from '@/lib/backend'
import { isUniversalProfileReady, universalProfileCompletion } from '@/lib/universalProfile'
import { colors, radius } from '@/theme'

export default function ProfileScreen() {
  const { profile, updateProfile, restartDemo } = useApp()
  const [draft, setDraft] = useState(profile)
  const [saved, setSaved] = useState(false)
  const [connectingInfoJobs, setConnectingInfoJobs] = useState(false)
  const initials = profile.name.split(' ').map((part) => part[0]).slice(0, 2).join('')
  const completion = universalProfileCompletion(profile)
  const universalReady = isUniversalProfileReady(profile)

  useEffect(() => setDraft(profile), [profile])

  const changeResume = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'] })
    if (!result.canceled) setDraft({ ...draft, resumeName: result.assets[0].name, resumeSize: result.assets[0].size ? `${Math.round(result.assets[0].size! / 1024)} KB` : t('Documento seleccionado'), resumeUri: result.assets[0].uri, resumeMimeType: result.assets[0].mimeType })
  }

  const save = () => { updateProfile(draft); setSaved(true); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); setTimeout(() => setSaved(false), 1600) }
  const connect = async () => {
    if (draft.infoJobsConnected) return
    if (!backendEnabled) return Alert.alert(t('Backend pendiente'), t('Configura las variables públicas de Supabase en .env.'))
    try {
      setConnectingInfoJobs(true)
      if (await connectInfoJobs()) {
        const next = { ...draft, infoJobsConnected: true }
        setDraft(next)
        updateProfile(next)
      }
    } catch (error) {
      Alert.alert(t('No se pudo conectar'), error instanceof Error ? error.message : t('Inténtalo de nuevo.'))
    } finally {
      setConnectingInfoJobs(false)
    }
  }
  const restart = () => Alert.alert(t('Reiniciar Landeo'), t('Se borrarán el perfil, los swipes y las candidaturas de demostración.'), [{ text: t('Cancelar'), style: 'cancel' }, { text: t('Reiniciar'), style: 'destructive', onPress: () => { restartDemo(); router.replace('/welcome') } }])

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScreenHeader title={t('Mi perfil')} subtitle={t('Tu identidad profesional.')} /><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}><View style={styles.summary}><View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View><Text style={styles.name}>{profile.name}</Text><Text style={styles.role}>{profile.role}</Text><View style={styles.location}><Ionicons name="location-outline" size={14} color={colors.textMuted} /><Text style={styles.locationText}>{profile.location}</Text></View><View style={styles.completion}><View style={styles.completionRow}><Text style={styles.completionLabel}>{t('Perfil completado')}</Text><Text style={styles.completionValue}>{completion}%</Text></View><View style={styles.progress}><View style={[styles.progressFill, { width: `${completion}%` }]} /></View></View></View>
    <Pressable style={styles.universalCard} onPress={() => router.push('/universal-profile')}><View style={styles.universalIcon}><Ionicons name="flash" size={22} color={colors.greenDark} /></View><View style={styles.universalText}><View style={styles.universalTitleRow}><Text style={styles.universalTitle}>{t('Perfil universal')}</Text><View style={[styles.status, universalReady && styles.statusReady]}><Text style={[styles.statusText, universalReady && styles.statusTextReady]}>{t(universalReady ? 'Listo para aplicar' : 'Completar')}</Text></View></View><Text style={styles.universalDescription}>{t('Guarda una vez las respuestas habituales para que Landeo complete candidaturas compatibles.')}</Text></View><Ionicons name="chevron-forward" size={20} color={colors.textMuted} /></Pressable>
    <View style={styles.form}><View style={styles.formTitleRow}><Text style={styles.formTitle}>{t('Información profesional')}</Text><Ionicons name="settings-outline" size={19} color={colors.textMuted} /></View><Field label={t('Nombre')} value={draft.name} onChangeText={(value) => setDraft({ ...draft, name: value })} /><Field label={t('Puesto deseado')} value={draft.role} onChangeText={(value) => setDraft({ ...draft, role: value })} /><Field label={t('Ciudad')} value={draft.location} onChangeText={(value) => setDraft({ ...draft, location: value })} /><Field label="Email" value={draft.email} onChangeText={(value) => setDraft({ ...draft, email: value })} keyboardType="email-address" autoCapitalize="none" /><Field label={t('Teléfono')} value={draft.phone} onChangeText={(value) => setDraft({ ...draft, phone: value })} keyboardType="phone-pad" /><Field label={t('LinkedIn (opcional)')} value={draft.linkedinUrl ?? ''} onChangeText={(value) => setDraft({ ...draft, linkedinUrl: value })} autoCapitalize="none" /><Field label={t('Portfolio (opcional)')} value={draft.portfolioUrl ?? ''} onChangeText={(value) => setDraft({ ...draft, portfolioUrl: value })} autoCapitalize="none" /><SalaryPicker value={draft.minSalary} onChange={(minSalary) => setDraft({ ...draft, minSalary })} /><Text style={styles.label}>{t('Habilidades')}</Text><View style={styles.chips}>{draft.skills.map((skill) => <Text key={skill} style={styles.chip}>{t(skill)}</Text>)}</View><Pressable style={styles.integration} onPress={connect} disabled={connectingInfoJobs || draft.infoJobsConnected}><View style={styles.infoJobsLogo}><Text style={styles.infoJobsLogoText}>ij</Text></View><View style={styles.fileText}><Text style={styles.fileName}>{t('Cuenta de InfoJobs')}</Text><Text style={styles.fileMeta}>{t('Aplicación directa y seguimiento')}</Text></View><Text style={[styles.change, draft.infoJobsConnected && styles.connected]}>{t(draft.infoJobsConnected ? 'Conectada' : connectingInfoJobs ? 'Abriendo…' : 'Conectar')}</Text></Pressable><Pressable style={styles.resume} onPress={changeResume}><View style={styles.fileIcon}><Ionicons name="document-text" size={22} color={colors.green} /></View><View style={styles.fileText}><Text style={styles.fileName}>{draft.resumeName}</Text><Text style={styles.fileMeta}>{draft.resumeSize} · {t('CV principal')}</Text></View><Text style={styles.change}>{t('Cambiar')}</Text></Pressable><PrimaryButton label={t(saved ? 'Guardado' : 'Guardar cambios')} icon={saved ? 'checkmark' : undefined} onPress={save} /><Pressable style={styles.restart} onPress={restart}><Text style={styles.restartText}>{t('Reiniciar datos de demostración')}</Text></Pressable></View></ScrollView></KeyboardAvoidingView>
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) { return <View><Text style={styles.label}>{label}</Text><TextInput {...props} style={styles.input} placeholderTextColor="#95A39B" /></View> }

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  summary: { alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: 24 },
  avatar: { width: 76, height: 76, borderRadius: 24, backgroundColor: colors.greenDark, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.white, fontSize: 21, fontWeight: '900' },
  name: { color: colors.text, fontSize: 20, fontWeight: '900', marginTop: 15 },
  role: { color: colors.green, fontSize: 12, fontWeight: '700', marginTop: 3 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 11 },
  locationText: { color: colors.textMuted, fontSize: 10 },
  completion: { width: '100%', borderTopWidth: 1, borderTopColor: colors.line, marginTop: 22, paddingTop: 17 },
  completionRow: { flexDirection: 'row', justifyContent: 'space-between' },
  completionLabel: { color: colors.textMuted, fontSize: 9 },
  completionValue: { color: colors.text, fontWeight: '900', fontSize: 10 },
  progress: { height: 5, borderRadius: 3, backgroundColor: '#E6EBE4', marginTop: 8, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.green },
  universalCard: { minHeight: 92, padding: 15, borderRadius: radius.lg, backgroundColor: colors.greenDark, flexDirection: 'row', alignItems: 'center', gap: 12 },
  universalIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  universalText: { flex: 1 },
  universalTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  universalTitle: { color: colors.white, fontSize: 15, fontWeight: '900' },
  universalDescription: { color: '#D8E5DC', fontSize: 9.5, lineHeight: 14, marginTop: 5 },
  status: { paddingHorizontal: 7, paddingVertical: 4, borderRadius: 8, backgroundColor: '#496F5C' },
  statusReady: { backgroundColor: colors.lime },
  statusText: { color: colors.white, fontSize: 7.5, fontWeight: '900' },
  statusTextReady: { color: colors.greenDark },
  form: { gap: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: 20 },
  formTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 15, borderBottomWidth: 1, borderBottomColor: colors.line },
  formTitle: { color: colors.text, fontSize: 17, fontWeight: '900' },
  label: { color: '#40574C', fontSize: 11, fontWeight: '800', marginBottom: 7 },
  input: { height: 48, paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: '#FAFCF9', color: colors.text, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { color: colors.greenDark, backgroundColor: '#EDF5E9', fontSize: 9, fontWeight: '700', paddingHorizontal: 9, paddingVertical: 7, borderRadius: 8, overflow: 'hidden' },
  resume: { minHeight: 67, padding: 11, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: 10 },
  integration: { minHeight: 61, padding: 10, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', gap: 10 },
  infoJobsLogo: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#EF4136', alignItems: 'center', justifyContent: 'center' },
  infoJobsLogoText: { color: colors.white, fontWeight: '900' },
  fileIcon: { width: 43, height: 43, borderRadius: 12, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  fileText: { flex: 1 },
  fileName: { color: colors.text, fontSize: 10, fontWeight: '800' },
  fileMeta: { color: colors.textMuted, fontSize: 8.5, marginTop: 3 },
  change: { color: colors.green, fontSize: 9, fontWeight: '900' },
  connected: { color: colors.greenDark, backgroundColor: colors.mint, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, overflow: 'hidden' },
  restart: { alignItems: 'center', paddingVertical: 8 },
  restartText: { color: colors.danger, fontSize: 10, fontWeight: '800' },
})
