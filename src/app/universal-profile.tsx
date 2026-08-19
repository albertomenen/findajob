import { useMemo, useState } from 'react'
import { router } from 'expo-router'
import * as DocumentPicker from 'expo-document-picker'
import * as Haptics from 'expo-haptics'
import { Ionicons } from '@expo/vector-icons'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { PrimaryButton } from '@/components/PrimaryButton'
import { useApp } from '@/context/AppContext'
import { t } from '@/i18n'
import { normalizeUniversalProfile, universalProfileCompletion } from '@/lib/universalProfile'
import { colors, radius } from '@/theme'
import type { CandidateLanguage, Profile, UniversityAgreement, VisaRequirement, WorkMode } from '@/types'

const workModes: WorkMode[] = ['Remoto', 'Híbrido', 'Presencial']
const visaOptions: VisaRequirement[] = ['No necesito visado', 'Lo necesito ahora', 'Podría necesitarlo en el futuro']
const agreementOptions: UniversityAgreement[] = ['Sí', 'No', 'No aplica']
const languageLevels: CandidateLanguage['level'][] = ['Básico', 'Intermedio', 'Avanzado', 'Nativo']
const documentTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']

export default function UniversalProfileScreen() {
  const insets = useSafeAreaInsets()
  const { profile, saveProfile } = useApp()
  const [draft, setDraft] = useState<Profile>({ ...profile, universalProfile: normalizeUniversalProfile(profile) })
  const [authorizationText, setAuthorizationText] = useState(normalizeUniversalProfile(profile).workAuthorizationCountries.join(', '))
  const [saving, setSaving] = useState(false)
  const universal = normalizeUniversalProfile(draft)
  const completion = useMemo(() => universalProfileCompletion(draft), [draft])

  const setUniversal = <K extends keyof typeof universal>(key: K, value: (typeof universal)[K]) => {
    setDraft((current) => ({ ...current, universalProfile: { ...normalizeUniversalProfile(current), [key]: value } }))
  }

  const pickDocument = async (kind: 'resume' | 'cover') => {
    const result = await DocumentPicker.getDocumentAsync({ type: documentTypes, copyToCacheDirectory: true })
    if (result.canceled) return
    const asset = result.assets[0]
    if (asset.size && asset.size > 10 * 1024 * 1024) return Alert.alert(t('El archivo es demasiado grande'), t('Selecciona un documento de 10 MB o menos.'))
    setDraft((current) => kind === 'resume' ? {
      ...current,
      resumeName: asset.name,
      resumeSize: asset.size ? `${Math.max(1, Math.round(asset.size / 1024))} KB` : t('Documento seleccionado'),
      resumeUri: asset.uri,
      resumeMimeType: asset.mimeType,
    } : {
      ...current,
      coverLetterName: asset.name,
      coverLetterSize: asset.size ? `${Math.max(1, Math.round(asset.size / 1024))} KB` : t('Documento seleccionado'),
      coverLetterUri: asset.uri,
      coverLetterMimeType: asset.mimeType,
    })
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  }

  const addLanguage = () => setUniversal('languages', [...universal.languages, { language: '', level: 'Intermedio' }])
  const updateLanguage = (index: number, values: Partial<CandidateLanguage>) => setUniversal('languages', universal.languages.map((language, position) => position === index ? { ...language, ...values } : language))
  const removeLanguage = (index: number) => setUniversal('languages', universal.languages.filter((_, position) => position !== index))

  const save = async () => {
    const countries = authorizationText.split(',').map((country) => country.trim()).filter(Boolean)
    const nextUniversal = { ...universal, workAuthorizationCountries: countries, languages: universal.languages.filter((item) => item.language.trim()) }
    const next = {
      ...draft,
      name: [nextUniversal.firstName, nextUniversal.lastName].filter(Boolean).join(' '),
      location: nextUniversal.city || draft.location,
      universalProfile: nextUniversal,
    }
    try {
      setSaving(true)
      await saveProfile(next)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      Alert.alert(t('Perfil universal guardado'), t(nextUniversal.privacyConsent && nextUniversal.automaticApplicationConsent ? 'Landeo ya puede reutilizar estos datos en candidaturas compatibles.' : 'Tu progreso se ha guardado. Activa los consentimientos para usar el envío automático.'), [{ text: t('Listo'), onPress: () => router.back() }])
    } catch (error) {
      Alert.alert(t('No se pudo guardar el perfil'), error instanceof Error ? error.message : t('Comprueba tu conexión y vuelve a intentarlo.'))
    } finally {
      setSaving(false)
    }
  }

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      <Pressable accessibilityLabel={t('Atrás')} onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={25} color={colors.greenDark} /></Pressable>
      <View style={styles.headerText}><Text style={styles.headerTitle}>{t('Perfil universal')}</Text><Text style={styles.headerSubtitle}>{t('Completa una vez. Aplica con un swipe.')}</Text></View>
      <View style={styles.percent}><Text style={styles.percentText}>{completion}%</Text></View>
    </View>
    <View style={styles.progress}><View style={[styles.progressFill, { width: `${completion}%` }]} /></View>

    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 34 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Notice />
      <Section icon="person-outline" title={t('Datos personales')} subtitle={t('Información que suelen pedir todos los portales')}>
        <Field label={t('Nombre')} value={universal.firstName} onChangeText={(value) => setUniversal('firstName', value)} />
        <Field label={t('Apellidos')} value={universal.lastName} onChangeText={(value) => setUniversal('lastName', value)} />
        <Field label={t('Email')} value={draft.email} autoCapitalize="none" keyboardType="email-address" onChangeText={(email) => setDraft({ ...draft, email })} />
        <Field label={t('Teléfono')} value={draft.phone} keyboardType="phone-pad" onChangeText={(phone) => setDraft({ ...draft, phone })} />
        <Field label={t('Dirección')} value={universal.addressLine} onChangeText={(value) => setUniversal('addressLine', value)} />
        <View style={styles.twoColumns}><Field containerStyle={styles.column} label={t('Ciudad')} value={universal.city} onChangeText={(value) => setUniversal('city', value)} /><Field containerStyle={styles.column} label={t('Código postal')} value={universal.postalCode} keyboardType="numbers-and-punctuation" onChangeText={(value) => setUniversal('postalCode', value)} /></View>
        <Field label={t('País')} value={universal.country} onChangeText={(value) => setUniversal('country', value)} />
      </Section>

      <Section icon="document-text-outline" title={t('Documentos')} subtitle={t('Archivos privados; solo se comparten al aplicar')}>
        <DocumentRow icon="document-text" title={draft.resumeName || t('Subir CV')} meta={draft.resumeSize || t('PDF, DOC o DOCX · máximo 10 MB')} required onPress={() => pickDocument('resume')} />
        <DocumentRow icon="mail-open-outline" title={draft.coverLetterName || t('Carta de presentación')} meta={draft.coverLetterSize || t('Opcional · PDF, DOC o DOCX')} onPress={() => pickDocument('cover')} />
      </Section>

      <Section icon="link-outline" title={t('Enlaces profesionales')}>
        <Field label="LinkedIn" value={draft.linkedinUrl ?? ''} autoCapitalize="none" keyboardType="url" onChangeText={(linkedinUrl) => setDraft({ ...draft, linkedinUrl })} />
        <Field label={t('Portfolio')} value={draft.portfolioUrl ?? ''} autoCapitalize="none" keyboardType="url" onChangeText={(portfolioUrl) => setDraft({ ...draft, portfolioUrl })} />
        <Field label="GitHub" value={universal.githubUrl} autoCapitalize="none" keyboardType="url" onChangeText={(value) => setUniversal('githubUrl', value)} />
        <Field label={t('Página personal')} value={universal.websiteUrl} autoCapitalize="none" keyboardType="url" onChangeText={(value) => setUniversal('websiteUrl', value)} />
      </Section>

      <Section icon="cash-outline" title={t('Salario y disponibilidad')}>
        <View style={styles.twoColumns}><Field containerStyle={styles.column} label={t('Salario mínimo anual')} value={String(draft.minSalary || '')} keyboardType="number-pad" onChangeText={(value) => setDraft({ ...draft, minSalary: Number(value.replace(/\D/g, '')) || 0 })} /><Field containerStyle={styles.column} label={t('Moneda')} value={universal.salaryCurrency} autoCapitalize="characters" onChangeText={(value) => setUniversal('salaryCurrency', value.toUpperCase().slice(0, 3))} /></View>
        <Field label={t('Disponibilidad para empezar')} placeholder={t('Ej. Inmediata o 1 de octubre')} value={universal.availability} onChangeText={(value) => setUniversal('availability', value)} />
        <Field label={t('Preaviso')} placeholder={t('Ej. 15 días')} value={universal.noticePeriod} onChangeText={(value) => setUniversal('noticePeriod', value)} />
      </Section>

      <Section icon="earth-outline" title={t('Permiso de trabajo y movilidad')}>
        <Field label={t('Países donde puedes trabajar')} helper={t('Sepáralos con comas')} value={authorizationText} onChangeText={setAuthorizationText} />
        <Text style={styles.label}>{t('Necesidad de visado')}</Text><ChoiceChips options={visaOptions} selected={[universal.visaRequirement]} onPress={(value) => setUniversal('visaRequirement', value as VisaRequirement)} />
        <ToggleRow label={t('Estoy disponible para mudarme')} value={universal.willingToRelocate} onValueChange={(value) => setUniversal('willingToRelocate', value)} />
        <Text style={styles.label}>{t('Modalidad preferida')}</Text><ChoiceChips options={workModes} selected={draft.workModes} onPress={(value) => setDraft({ ...draft, workModes: toggleValue(draft.workModes, value as WorkMode) })} />
      </Section>

      <Section icon="language-outline" title={t('Idiomas')} subtitle={t('Añade el nivel que usaríamos en los formularios')}>
        {universal.languages.map((language, index) => <View key={`${index}-${language.language}`} style={styles.languageCard}>
          <View style={styles.languageHeader}><TextInput style={styles.languageInput} placeholder={t('Idioma')} placeholderTextColor="#95A39B" value={language.language} onChangeText={(value) => updateLanguage(index, { language: value })} /><Pressable hitSlop={10} onPress={() => removeLanguage(index)}><Ionicons name="trash-outline" size={19} color={colors.danger} /></Pressable></View>
          <ChoiceChips compact options={languageLevels} selected={[language.level]} onPress={(value) => updateLanguage(index, { level: value as CandidateLanguage['level'] })} />
        </View>)}
        <Pressable style={styles.addButton} onPress={addLanguage}><Ionicons name="add" size={18} color={colors.greenDark} /><Text style={styles.addButtonText}>{t('Añadir idioma')}</Text></Pressable>
      </Section>

      <Section icon="briefcase-outline" title={t('Experiencia y motivación')}>
        <Field label={t('Última empresa')} value={universal.lastCompany} onChangeText={(value) => setUniversal('lastCompany', value)} />
        <Field label={t('Último cargo')} value={universal.lastTitle} onChangeText={(value) => setUniversal('lastTitle', value)} />
        <Field label={t('Años de experiencia')} value={String(universal.yearsExperience || '')} keyboardType="decimal-pad" onChangeText={(value) => setUniversal('yearsExperience', Math.max(0, Number(value.replace(',', '.')) || 0))} />
        <Field multiline label={t('Motivación profesional general')} helper={t('La adaptaremos al puesto cuando el formulario lo pida.')} value={universal.generalMotivation} onChangeText={(value) => setUniversal('generalMotivation', value)} />
      </Section>

      <Section icon="school-outline" title={t('Prácticas y convenio')}>
        <ToggleRow label={t('Acepto puestos de prácticas')} value={universal.openToInternship} onValueChange={(value) => setUniversal('openToInternship', value)} />
        <Text style={styles.label}>{t('¿Puedes firmar un convenio universitario?')}</Text><ChoiceChips options={agreementOptions} selected={[universal.universityAgreement]} onPress={(value) => setUniversal('universityAgreement', value as UniversityAgreement)} />
      </Section>

      <Section icon="shield-checkmark-outline" title={t('Privacidad y autorización')}>
        <ToggleRow label={t('Acepto el tratamiento de mis datos para gestionar candidaturas')} value={universal.privacyConsent} onValueChange={(value) => setUniversal('privacyConsent', value)} />
        <ToggleRow label={t('Autorizo a Landeo a completar y enviar candidaturas cuando deslizo a la derecha')} value={universal.automaticApplicationConsent} onValueChange={(value) => setUniversal('automaticApplicationConsent', value)} />
        <Text style={styles.privacy}>{t('Puedes retirar esta autorización en cualquier momento. Nunca se enviará una candidatura sin un swipe explícito.')}</Text>
      </Section>

      <PrimaryButton loading={saving} label={t('Guardar perfil universal')} icon="checkmark" onPress={save} />
    </ScrollView>
  </KeyboardAvoidingView>
}

function Notice() { return <View style={styles.notice}><View style={styles.noticeIcon}><Ionicons name="flash" size={18} color={colors.greenDark} /></View><View style={styles.noticeText}><Text style={styles.noticeTitle}>{t('Una sola vez')}</Text><Text style={styles.noticeBody}>{t('Landeo reutilizará estas respuestas para reducir los formularios que debes completar manualmente.')}</Text></View></View> }

function Section({ icon, title, subtitle, children }: { icon: keyof typeof Ionicons.glyphMap; title: string; subtitle?: string; children: React.ReactNode }) { return <View style={styles.section}><View style={styles.sectionHeading}><View style={styles.sectionIcon}><Ionicons name={icon} size={19} color={colors.greenDark} /></View><View style={styles.sectionTitleWrap}><Text style={styles.sectionTitle}>{title}</Text>{subtitle && <Text style={styles.sectionSubtitle}>{subtitle}</Text>}</View></View><View style={styles.sectionBody}>{children}</View></View> }

function Field({ label, helper, containerStyle, multiline, ...props }: { label: string; helper?: string; containerStyle?: object; multiline?: boolean } & React.ComponentProps<typeof TextInput>) { return <View style={containerStyle}><Text style={styles.label}>{label}</Text>{helper && <Text style={styles.helper}>{helper}</Text>}<TextInput {...props} multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'} placeholderTextColor="#95A39B" style={[styles.input, multiline && styles.textarea]} /></View> }

function DocumentRow({ icon, title, meta, required, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; meta: string; required?: boolean; onPress: () => void }) { return <Pressable style={styles.document} onPress={onPress}><View style={styles.documentIcon}><Ionicons name={icon} size={21} color={colors.greenDark} /></View><View style={styles.documentText}><Text numberOfLines={1} style={styles.documentTitle}>{title}{required ? ' *' : ''}</Text><Text style={styles.documentMeta}>{meta}</Text></View><Ionicons name="chevron-forward" size={18} color={colors.textMuted} /></Pressable> }

function ToggleRow({ label, value, onValueChange }: { label: string; value: boolean; onValueChange: (value: boolean) => void }) { return <View style={styles.toggleRow}><Text style={styles.toggleLabel}>{label}</Text><Switch value={value} onValueChange={onValueChange} trackColor={{ false: '#D7DED8', true: colors.mint }} thumbColor={value ? colors.greenDark : '#FFFFFF'} /></View> }

function ChoiceChips({ options, selected, onPress, compact = false }: { options: readonly string[]; selected: string[]; onPress: (value: string) => void; compact?: boolean }) { return <View style={styles.chips}>{options.map((option) => { const active = selected.includes(option); return <Pressable key={option} onPress={() => onPress(option)} style={[styles.chip, compact && styles.chipCompact, active && styles.chipActive]}><Text style={[styles.chipText, active && styles.chipTextActive]}>{t(option)}</Text></Pressable> })}</View> }

function toggleValue<T>(values: T[], value: T) { return values.includes(value) ? values.filter((item) => item !== value) : [...values, value] }

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { minHeight: 88, paddingHorizontal: 16, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1 },
  headerTitle: { color: colors.text, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  headerSubtitle: { color: colors.textMuted, fontSize: 10, marginTop: 2 },
  percent: { minWidth: 46, height: 34, borderRadius: 12, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  percentText: { color: colors.greenDark, fontWeight: '900', fontSize: 11 },
  progress: { height: 4, backgroundColor: '#E2E9E1' },
  progressFill: { height: '100%', backgroundColor: colors.greenDark },
  content: { padding: 16, gap: 14 },
  notice: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: radius.lg, backgroundColor: colors.mint },
  noticeIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  noticeText: { flex: 1 },
  noticeTitle: { color: colors.greenDark, fontWeight: '900', fontSize: 13 },
  noticeBody: { color: '#486557', fontSize: 10.5, lineHeight: 15, marginTop: 3 },
  section: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, overflow: 'hidden' },
  sectionHeading: { padding: 16, flexDirection: 'row', gap: 11, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.line },
  sectionIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  sectionTitleWrap: { flex: 1 },
  sectionTitle: { color: colors.text, fontWeight: '900', fontSize: 15 },
  sectionSubtitle: { color: colors.textMuted, fontSize: 9.5, marginTop: 2 },
  sectionBody: { padding: 16, gap: 14 },
  label: { color: '#40574C', fontSize: 11, fontWeight: '800', marginBottom: 7 },
  helper: { color: colors.textMuted, fontSize: 9, marginTop: -4, marginBottom: 7 },
  input: { minHeight: 48, paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: '#FAFCF9', color: colors.text, fontSize: 13 },
  textarea: { minHeight: 112, paddingTop: 13, lineHeight: 19 },
  twoColumns: { flexDirection: 'row', gap: 10 },
  column: { flex: 1 },
  document: { minHeight: 66, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: 11, flexDirection: 'row', alignItems: 'center', gap: 10 },
  documentIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  documentText: { flex: 1 },
  documentTitle: { color: colors.text, fontWeight: '800', fontSize: 11 },
  documentMeta: { color: colors.textMuted, fontSize: 8.5, marginTop: 3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { minHeight: 36, justifyContent: 'center', borderRadius: 11, borderWidth: 1, borderColor: colors.line, backgroundColor: '#FAFCF9', paddingHorizontal: 11, paddingVertical: 7 },
  chipCompact: { minHeight: 31, paddingHorizontal: 9, paddingVertical: 5 },
  chipActive: { borderColor: colors.greenDark, backgroundColor: colors.mint },
  chipText: { color: colors.textMuted, fontSize: 9.5, fontWeight: '700' },
  chipTextActive: { color: colors.greenDark, fontWeight: '900' },
  toggleRow: { minHeight: 50, borderRadius: 13, backgroundColor: '#FAFCF9', borderWidth: 1, borderColor: colors.line, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  toggleLabel: { flex: 1, color: colors.text, fontSize: 11, fontWeight: '700', lineHeight: 15 },
  languageCard: { gap: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, padding: 11 },
  languageHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  languageInput: { flex: 1, height: 42, borderRadius: 11, backgroundColor: '#FAFCF9', borderWidth: 1, borderColor: colors.line, color: colors.text, paddingHorizontal: 12, fontSize: 12 },
  addButton: { minHeight: 43, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  addButtonText: { color: colors.greenDark, fontWeight: '900', fontSize: 11 },
  privacy: { color: colors.textMuted, fontSize: 9.5, lineHeight: 14 },
})
