import { useState } from 'react'
import { router } from 'expo-router'
import * as DocumentPicker from 'expo-document-picker'
import * as Haptics from 'expo-haptics'
import { Ionicons } from '@expo/vector-icons'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { ScreenHeader } from '@/components/ScreenHeader'
import { PrimaryButton } from '@/components/PrimaryButton'
import { useApp } from '@/context/AppContext'
import { backendEnabled, connectInfoJobs } from '@/lib/backend'
import { colors, radius } from '@/theme'

export default function ProfileScreen() {
  const { profile, updateProfile, restartDemo } = useApp()
  const [draft, setDraft] = useState(profile)
  const [saved, setSaved] = useState(false)
  const [connectingInfoJobs, setConnectingInfoJobs] = useState(false)
  const initials = profile.name.split(' ').map((part) => part[0]).slice(0, 2).join('')

  const changeResume = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'] })
    if (!result.canceled) setDraft({ ...draft, resumeName: result.assets[0].name, resumeSize: result.assets[0].size ? `${Math.round(result.assets[0].size! / 1024)} KB` : 'Documento seleccionado', resumeUri: result.assets[0].uri, resumeMimeType: result.assets[0].mimeType })
  }

  const save = () => { updateProfile(draft); setSaved(true); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); setTimeout(() => setSaved(false), 1600) }
  const connect = async () => {
    if (draft.infoJobsConnected) return
    if (!backendEnabled) return Alert.alert('Backend pendiente', 'Configura las variables públicas de Supabase en .env.')
    try {
      setConnectingInfoJobs(true)
      if (await connectInfoJobs()) {
        const next = { ...draft, infoJobsConnected: true }
        setDraft(next)
        updateProfile(next)
      }
    } catch (error) {
      Alert.alert('No se pudo conectar', error instanceof Error ? error.message : 'Inténtalo de nuevo.')
    } finally {
      setConnectingInfoJobs(false)
    }
  }
  const restart = () => Alert.alert('Reiniciar SproutES', 'Se borrarán el perfil, los swipes y las candidaturas de demostración.', [{ text: 'Cancelar', style: 'cancel' }, { text: 'Reiniciar', style: 'destructive', onPress: () => { restartDemo(); router.replace('/onboarding') } }])

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScreenHeader title="Mi perfil" subtitle="Tu identidad profesional." /><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}><View style={styles.summary}><View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View><Text style={styles.name}>{profile.name}</Text><Text style={styles.role}>{profile.role}</Text><View style={styles.location}><Ionicons name="location-outline" size={14} color={colors.textMuted} /><Text style={styles.locationText}>{profile.location}</Text></View><View style={styles.completion}><View style={styles.completionRow}><Text style={styles.completionLabel}>Perfil completado</Text><Text style={styles.completionValue}>92%</Text></View><View style={styles.progress}><View style={styles.progressFill} /></View></View></View>
    <View style={styles.form}><View style={styles.formTitleRow}><Text style={styles.formTitle}>Información profesional</Text><Ionicons name="settings-outline" size={19} color={colors.textMuted} /></View><Field label="Nombre" value={draft.name} onChangeText={(value) => setDraft({ ...draft, name: value })} /><Field label="Puesto deseado" value={draft.role} onChangeText={(value) => setDraft({ ...draft, role: value })} /><Field label="Ciudad" value={draft.location} onChangeText={(value) => setDraft({ ...draft, location: value })} /><Field label="Email" value={draft.email} onChangeText={(value) => setDraft({ ...draft, email: value })} keyboardType="email-address" autoCapitalize="none" /><Field label="Teléfono" value={draft.phone} onChangeText={(value) => setDraft({ ...draft, phone: value })} keyboardType="phone-pad" /><Field label="LinkedIn (opcional)" value={draft.linkedinUrl ?? ''} onChangeText={(value) => setDraft({ ...draft, linkedinUrl: value })} autoCapitalize="none" /><Field label="Portfolio (opcional)" value={draft.portfolioUrl ?? ''} onChangeText={(value) => setDraft({ ...draft, portfolioUrl: value })} autoCapitalize="none" /><Text style={styles.label}>Habilidades</Text><View style={styles.chips}>{draft.skills.map((skill) => <Text key={skill} style={styles.chip}>{skill}</Text>)}</View><Pressable style={styles.integration} onPress={connect} disabled={connectingInfoJobs || draft.infoJobsConnected}><View style={styles.infoJobsLogo}><Text style={styles.infoJobsLogoText}>ij</Text></View><View style={styles.fileText}><Text style={styles.fileName}>Cuenta de InfoJobs</Text><Text style={styles.fileMeta}>Aplicación directa y seguimiento</Text></View><Text style={[styles.change, draft.infoJobsConnected && styles.connected]}>{draft.infoJobsConnected ? 'Conectada' : connectingInfoJobs ? 'Abriendo…' : 'Conectar'}</Text></Pressable><Pressable style={styles.resume} onPress={changeResume}><View style={styles.fileIcon}><Ionicons name="document-text" size={22} color={colors.green} /></View><View style={styles.fileText}><Text style={styles.fileName}>{draft.resumeName}</Text><Text style={styles.fileMeta}>{draft.resumeSize} · CV principal</Text></View><Text style={styles.change}>Cambiar</Text></Pressable><PrimaryButton label={saved ? 'Guardado' : 'Guardar cambios'} icon={saved ? 'checkmark' : undefined} onPress={save} /><Pressable style={styles.restart} onPress={restart}><Text style={styles.restartText}>Reiniciar datos de demostración</Text></Pressable></View></ScrollView></KeyboardAvoidingView>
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
  progressFill: { width: '92%', height: '100%', backgroundColor: colors.green },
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
