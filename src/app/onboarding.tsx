import { useState } from 'react'
import { router } from 'expo-router'
import * as DocumentPicker from 'expo-document-picker'
import * as Haptics from 'expo-haptics'
import { Ionicons } from '@expo/vector-icons'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Brand } from '@/components/Brand'
import { PrimaryButton } from '@/components/PrimaryButton'
import { useApp } from '@/context/AppContext'
import { demoProfile } from '@/data/jobs'
import { backendEnabled, connectInfoJobs } from '@/lib/backend'
import { colors, radius, shadow } from '@/theme'
import type { Profile, WorkMode } from '@/types'

const suggestedSkills = ['Figma', 'UX Research', 'Design Systems', 'Prototipado', 'Producto digital', 'UI Design']

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets()
  const { completeOnboarding } = useApp()
  const [step, setStep] = useState(0)
  const [connectingInfoJobs, setConnectingInfoJobs] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [profile, setProfile] = useState<Profile>({ ...demoProfile, resumeName: '', infoJobsConnected: false })
  const update = <K extends keyof Profile>(key: K, value: Profile[K]) => setProfile((current) => ({ ...current, [key]: value }))

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], copyToCacheDirectory: true })
    if (!result.canceled) {
      const asset = result.assets[0]
      update('resumeName', asset.name)
      update('resumeSize', asset.size ? `${Math.max(1, Math.round(asset.size / 1024))} KB` : 'Documento seleccionado')
      update('resumeUri', asset.uri)
      update('resumeMimeType', asset.mimeType)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    }
  }

  const toggleMode = (mode: WorkMode) => update('workModes', profile.workModes.includes(mode) ? profile.workModes.filter((item) => item !== mode) : [...profile.workModes, mode])
  const connect = async () => {
    if (profile.infoJobsConnected) return
    if (!backendEnabled) {
      Alert.alert('Backend pendiente', 'Añade las credenciales públicas de Supabase al archivo .env para conectar InfoJobs.')
      return
    }
    try {
      setConnectingInfoJobs(true)
      const connected = await connectInfoJobs()
      if (connected) update('infoJobsConnected', true)
      else Alert.alert('Conexión cancelada', 'No se realizaron cambios en tu cuenta.')
    } catch (error) {
      Alert.alert('No se pudo conectar', error instanceof Error ? error.message : 'Vuelve a intentarlo más tarde.')
    } finally {
      setConnectingInfoJobs(false)
    }
  }
  const finish = async () => {
    if (!profile.name.trim() || !profile.email.trim() || !profile.phone.trim()) {
      Alert.alert('Completa tus datos', 'Necesitamos nombre, email y teléfono para rellenar las candidaturas.')
      setStep(0)
      return
    }
    if (!profile.resumeUri) {
      Alert.alert('Sube tu CV', 'Easy Apply necesita el archivo real de tu CV antes de empezar.')
      setStep(1)
      return
    }
    try {
      setFinishing(true)
      await completeOnboarding(profile)
      router.replace('/(tabs)/discover')
    } catch (error) {
      Alert.alert('No se pudo guardar el perfil', error instanceof Error ? error.message : 'Comprueba tu conexión y vuelve a intentarlo.')
    } finally {
      setFinishing(false)
    }
  }

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={[styles.top, { paddingTop: insets.top + 12 }]}><Brand /><Pressable onPress={() => completeOnboarding(demoProfile).then(() => router.replace('/(tabs)/discover')).catch(() => undefined)}><Text style={styles.demo}>Explorar demo <Ionicons name="arrow-forward" size={13} /></Text></Pressable></View>
    <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.hero}><View style={styles.eyebrow}><Ionicons name="sparkles" size={13} color={colors.green} /><Text style={styles.eyebrowText}>TU BÚSQUEDA, EN PILOTO AUTOMÁTICO</Text></View><Text style={styles.heroTitle}>{step === 0 ? 'Primero, cuéntanos quién eres.' : step === 1 ? 'Tu experiencia habla por ti.' : '¿Qué sería un buen siguiente paso?'}</Text><Text style={styles.heroText}>{step === 0 ? 'Usaremos tu perfil para mostrarte solo los trabajos que realmente encajan contigo.' : step === 1 ? 'Sube tu CV y confirma las habilidades que quieres destacar.' : 'Marca tus preferencias. Podrás cambiarlas cuando quieras.'}</Text><View style={styles.dots}>{[0, 1, 2].map((index) => <View key={index} style={[styles.progressDot, index <= step && styles.progressDotActive]} />)}</View></View>

      <View style={styles.card}>
        <View style={styles.cardHeading}><View style={styles.stepBadge}><Text style={styles.stepBadgeText}>0{step + 1}</Text></View><View><Text style={styles.cardTitle}>{step === 0 ? 'Tu perfil' : step === 1 ? 'CV y habilidades' : 'Tus preferencias'}</Text><Text style={styles.cardSubtitle}>{step === 0 ? 'Solo lo esencial para empezar.' : step === 1 ? 'Tu CV nunca se envía sin tu gesto.' : 'Afinaremos tu feed desde el primer swipe.'}</Text></View></View>

        {step === 0 && <View style={styles.form}><Field label="Nombre completo" value={profile.name} onChangeText={(value) => update('name', value)} /><Field label="Tu puesto ideal" value={profile.role} onChangeText={(value) => update('role', value)} /><Field label="Ciudad" value={profile.location} onChangeText={(value) => update('location', value)} icon="location-outline" /><Field label="Email" value={profile.email} onChangeText={(value) => update('email', value)} keyboardType="email-address" autoCapitalize="none" /><Field label="Teléfono" value={profile.phone} onChangeText={(value) => update('phone', value)} keyboardType="phone-pad" /></View>}

        {step === 1 && <View style={styles.form}><Pressable style={[styles.upload, !!profile.resumeName && styles.uploadReady]} onPress={pickDocument}><View style={styles.uploadIcon}><Ionicons name={profile.resumeName ? 'document-text' : 'cloud-upload-outline'} size={24} color={colors.green} /></View><View style={styles.uploadText}><Text style={styles.uploadTitle}>{profile.resumeName || 'Sube tu CV'}</Text><Text style={styles.uploadSubtitle}>{profile.resumeName ? `${profile.resumeSize} · Listo para usar` : 'PDF, DOC o DOCX · Máx. 10 MB'}</Text></View>{profile.resumeName && <Ionicons name="checkmark-circle" size={22} color={colors.green} />}</Pressable><Text style={styles.label}>Habilidades principales</Text><View style={styles.chips}>{suggestedSkills.map((skill) => { const selected = profile.skills.includes(skill); return <Pressable key={skill} style={[styles.chip, selected && styles.chipSelected]} onPress={() => update('skills', selected ? profile.skills.filter((item) => item !== skill) : [...profile.skills, skill])}><Text style={[styles.chipText, selected && styles.chipTextSelected]}>{selected ? '✓ ' : '+ '}{skill}</Text></Pressable> })}</View></View>}

        {step === 2 && <View style={styles.form}><Text style={styles.label}>Modalidad</Text><View style={styles.modeRow}>{(['Remoto', 'Híbrido', 'Presencial'] as WorkMode[]).map((mode) => <Pressable key={mode} style={[styles.mode, profile.workModes.includes(mode) && styles.modeSelected]} onPress={() => toggleMode(mode)}><Text style={[styles.modeText, profile.workModes.includes(mode) && styles.modeTextSelected]}>{mode}</Text>{profile.workModes.includes(mode) && <Ionicons name="checkmark" size={16} color={colors.green} />}</Pressable>)}</View><View style={styles.salaryRow}><Text style={styles.label}>Salario mínimo</Text><Text style={styles.salary}>{profile.minSalary.toLocaleString('es-ES')} €</Text></View><View style={styles.salaryChoices}>{[26000, 32000, 40000, 50000].map((amount) => <Pressable key={amount} style={[styles.salaryChoice, profile.minSalary === amount && styles.salaryChoiceActive]} onPress={() => update('minSalary', amount)}><Text style={[styles.salaryChoiceText, profile.minSalary === amount && styles.salaryChoiceTextActive]}>{amount / 1000}k</Text></Pressable>)}</View><Pressable style={styles.connect} onPress={connect} disabled={connectingInfoJobs}><View style={styles.infojobs}><Text style={styles.infojobsText}>ij</Text></View><View style={styles.connectText}><Text style={styles.connectTitle}>Conecta InfoJobs</Text><Text style={styles.connectSubtitle}>Solicita y sigue candidaturas desde SproutES.</Text></View><Text style={[styles.connectAction, profile.infoJobsConnected && styles.connected]}>{profile.infoJobsConnected ? 'Conectado' : connectingInfoJobs ? 'Abriendo…' : 'Conectar'}</Text></Pressable></View>}

        <View style={styles.actions}>{step > 0 && <PrimaryButton label="Atrás" secondary onPress={() => setStep(step - 1)} style={styles.back} />}<PrimaryButton loading={finishing} label={step === 2 ? 'Ver mis empleos' : 'Continuar'} icon="arrow-forward" onPress={() => step === 2 ? finish() : setStep(step + 1)} style={styles.next} /></View>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>
}

function Field({ label, icon, ...props }: { label: string; icon?: keyof typeof Ionicons.glyphMap } & React.ComponentProps<typeof TextInput>) {
  return <View><Text style={styles.label}>{label}</Text><View style={styles.inputWrap}>{icon && <Ionicons name={icon} size={18} color={colors.textMuted} style={styles.inputIcon} />}<TextInput {...props} placeholderTextColor="#9AA8A0" style={[styles.input, !!icon && styles.inputWithIcon]} /></View></View>
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  top: { paddingHorizontal: 20, paddingBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  demo: { color: colors.greenDark, fontWeight: '800', fontSize: 12 },
  scroll: { paddingHorizontal: 20 },
  hero: { paddingTop: 25, paddingBottom: 26 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrowText: { color: colors.green, fontSize: 10, letterSpacing: 1, fontWeight: '900' },
  heroTitle: { color: colors.text, fontSize: 38, lineHeight: 42, letterSpacing: -2, fontWeight: '900', marginTop: 12, maxWidth: 360 },
  heroText: { color: colors.textMuted, fontSize: 14, lineHeight: 21, marginTop: 12, maxWidth: 370 },
  dots: { flexDirection: 'row', gap: 7, marginTop: 20 },
  progressDot: { width: 23, height: 5, borderRadius: 3, backgroundColor: '#CAD5C9' },
  progressDotActive: { width: 39, backgroundColor: colors.green },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 22, borderWidth: 1, borderColor: colors.white, ...shadow },
  cardHeading: { flexDirection: 'row', gap: 13, alignItems: 'center', marginBottom: 22 },
  stepBadge: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  stepBadgeText: { color: colors.greenDark, fontWeight: '900', fontSize: 11 },
  cardTitle: { color: colors.text, fontWeight: '900', fontSize: 22, letterSpacing: -.6 },
  cardSubtitle: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  form: { gap: 16 },
  label: { color: '#40574C', fontWeight: '800', fontSize: 12, marginBottom: 7 },
  inputWrap: { position: 'relative' },
  input: { height: 50, borderWidth: 1, borderColor: colors.line, backgroundColor: '#FAFCF9', color: colors.text, borderRadius: 14, paddingHorizontal: 14, fontSize: 14 },
  inputWithIcon: { paddingLeft: 42 },
  inputIcon: { position: 'absolute', left: 14, top: 16, zIndex: 2 },
  upload: { minHeight: 88, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#BFCBBD', borderRadius: 16, backgroundColor: '#F7FAF5', padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  uploadReady: { borderColor: colors.green, backgroundColor: '#F2F8EF' },
  uploadIcon: { width: 46, height: 46, borderRadius: 13, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  uploadText: { flex: 1 },
  uploadTitle: { color: colors.text, fontWeight: '800', fontSize: 13 },
  uploadSubtitle: { color: colors.textMuted, fontSize: 10, marginTop: 3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 11, paddingVertical: 9, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.white },
  chipSelected: { backgroundColor: '#EDF5E9', borderColor: '#CFE3C9' },
  chipText: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  chipTextSelected: { color: colors.greenDark },
  modeRow: { gap: 8 },
  mode: { height: 47, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: '#FAFCF9', borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modeSelected: { borderColor: colors.green, backgroundColor: '#EDF5E9' },
  modeText: { color: colors.textMuted, fontWeight: '700', fontSize: 13 },
  modeTextSelected: { color: colors.greenDark },
  salaryRow: { marginTop: 4, flexDirection: 'row', justifyContent: 'space-between' },
  salary: { color: colors.green, fontWeight: '900', fontSize: 13 },
  salaryChoices: { flexDirection: 'row', gap: 7 },
  salaryChoice: { flex: 1, height: 42, borderRadius: 11, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  salaryChoiceActive: { backgroundColor: colors.green, borderColor: colors.green },
  salaryChoiceText: { color: colors.textMuted, fontWeight: '800', fontSize: 12 },
  salaryChoiceTextActive: { color: colors.white },
  connect: { marginTop: 5, padding: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 10 },
  infojobs: { width: 40, height: 40, borderRadius: 11, backgroundColor: '#EF4136', alignItems: 'center', justifyContent: 'center' },
  infojobsText: { color: colors.white, fontWeight: '900' },
  connectText: { flex: 1 },
  connectTitle: { color: colors.text, fontSize: 12, fontWeight: '800' },
  connectSubtitle: { color: colors.textMuted, fontSize: 9, marginTop: 2 },
  connectAction: { color: colors.green, fontSize: 10, fontWeight: '900', borderWidth: 1, borderColor: colors.green, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 6 },
  connected: { backgroundColor: colors.mint, borderColor: colors.mint },
  actions: { flexDirection: 'row', gap: 9, marginTop: 24 },
  back: { flex: .7 },
  next: { flex: 1 },
})
