import { useState } from 'react'
import { router, useLocalSearchParams } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { Ionicons } from '@expo/vector-icons'
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { PrimaryButton } from '@/components/PrimaryButton'
import { useApp } from '@/context/AppContext'
import { colors, radius } from '@/theme'
import { t } from '@/i18n'
import { normalizeUniversalProfile } from '@/lib/universalProfile'

export default function ApplyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const insets = useSafeAreaInsets()
  const { profile, applyToJob, getJobById } = useApp()
  const job = getJobById(id)
  const universal = normalizeUniversalProfile(profile)
  const [availability, setAvailability] = useState(universal.availability || 'En 2 semanas')
  const [motivation, setMotivation] = useState(universal.generalMotivation)
  const [questionAnswers, setQuestionAnswers] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [actionUrl, setActionUrl] = useState<string>()
  const [resultMessage, setResultMessage] = useState('')
  const [resultStatus, setResultStatus] = useState<'queued' | 'sent' | 'action_required'>('sent')
  const [errorMessage, setErrorMessage] = useState('')

  if (!job) return null
  const external = job.applyMode === 'external'
  const questions = job.applyMode === 'questions'
  const dynamicQuestions = job.applicationQuestions ?? []
  const questionsComplete = dynamicQuestions.every((question) => Boolean(questionAnswers[`question:${question.id}`]?.trim()))

  const submit = async () => {
    setLoading(true)
    setErrorMessage('')
    const outcome = await applyToJob(job, { availability, motivation, ...questionAnswers })
    setLoading(false)
    if (outcome.status === 'failed') {
      setErrorMessage(outcome.message)
    } else {
      setActionUrl(outcome.actionUrl)
      setResultMessage(outcome.message)
      setResultStatus(outcome.status)
      setDone(true)
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    }
  }

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={[styles.handleArea, { paddingTop: insets.top + 7 }]}><View style={styles.handle} /></View>
    <Pressable style={[styles.close, { top: insets.top + 13 }]} onPress={() => router.back()}><Ionicons name="close" size={21} color={colors.text} /></Pressable>
    {!done ? <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 28 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.jobRow}><View style={[styles.logo, { backgroundColor: job.logoColor }]}><Text style={styles.logoText}>{job.companyInitials}</Text></View><View><Text style={styles.company}>{job.company}</Text><Text style={styles.title}>{job.title}</Text></View></View>
      <View style={styles.hero}><View style={[styles.heroIcon, external && styles.heroIconExternal]}><Ionicons name={external ? 'open-outline' : questions ? 'chatbox-ellipses-outline' : 'send'} size={27} color={external ? colors.blue : colors.green} /></View><Text style={styles.heroTitle}>{t(external ? 'Esta oferta usa su propia web' : questions ? 'Dos respuestas y listo' : 'Todo listo para enviar')}</Text><Text style={styles.heroText}>{external ? t('Prepararemos tus datos y guardaremos la candidatura como pendiente para terminarla en la web de {company}.', { company: job.company }) : t(questions ? 'La empresa necesita esta información antes de recibir tu perfil.' : 'Usaremos tu perfil conectado y guardaremos el comprobante de la candidatura.')}</Text></View>

      {questions && dynamicQuestions.length === 0 && <View style={styles.questions}><Text style={styles.label}>{t('¿Cuándo podrías incorporarte?')}</Text><View style={styles.choices}>{['Inmediatamente', 'En 2 semanas', 'En 1 mes'].map((value) => <Pressable key={value} onPress={() => setAvailability(value)} style={[styles.choice, availability === value && styles.choiceActive]}><Text style={[styles.choiceText, availability === value && styles.choiceTextActive]}>{t(value)}</Text></Pressable>)}</View><Text style={styles.label}>{t('¿Por qué te interesa este puesto?')}</Text><TextInput style={styles.textarea} multiline value={motivation} onChangeText={setMotivation} placeholder={t('Respuesta opcional; podrás revisarla antes del envío real.')} placeholderTextColor="#95A39B" /></View>}

      {questions && dynamicQuestions.length > 0 && <View style={styles.questions}>{dynamicQuestions.map((question) => <View key={question.id} style={styles.questionBlock}><Text style={styles.label}>{t(question.label)}</Text>{question.kind === 'choice' ? <View style={styles.optionWrap}>{question.options?.map((option) => { const selected = questionAnswers[`question:${question.id}`] === option.id; return <Pressable key={option.id} onPress={() => setQuestionAnswers((current) => ({ ...current, [`question:${question.id}`]: option.id }))} style={[styles.option, selected && styles.choiceActive]}><Text style={[styles.optionText, selected && styles.choiceTextActive]}>{t(option.label)}</Text></Pressable> })}</View> : <TextInput style={styles.textarea} multiline value={questionAnswers[`question:${question.id}`] ?? ''} onChangeText={(value) => setQuestionAnswers((current) => ({ ...current, [`question:${question.id}`]: value }))} placeholder={t('Escribe tu respuesta')} placeholderTextColor="#95A39B" />}</View>)}</View>}

      <View style={styles.package}><View style={styles.fileIcon}><Ionicons name="document-text" size={22} color={colors.green} /></View><View style={styles.fileText}><Text style={styles.fileName}>{profile.resumeName}</Text><Text style={styles.fileMeta}>{profile.resumeSize} · {t('CV principal')}</Text></View><Ionicons name="checkmark-circle" size={21} color={colors.green} /></View>
      <View style={styles.privacy}><Ionicons name="lock-closed-outline" size={14} color={colors.textMuted} /><Text style={styles.privacyText}>{t('Solo compartiremos estos datos con {company} para esta vacante.', { company: job.company })}</Text></View>
      {!!errorMessage && <View style={styles.error}><Ionicons name="alert-circle-outline" size={17} color={colors.danger} /><Text style={styles.errorText}>{t(errorMessage)}</Text></View>}
      <PrimaryButton loading={loading} disabled={dynamicQuestions.length > 0 && !questionsComplete} label={t(external ? 'Preparar candidatura' : 'Enviar candidatura')} icon={external ? 'arrow-forward' : 'send'} onPress={submit} />
    </ScrollView> : <View style={[styles.success, { paddingBottom: insets.bottom + 20 }]}><View style={[styles.successIcon, resultStatus !== 'sent' && styles.pendingIcon]}><Ionicons name={resultStatus === 'action_required' ? 'arrow-forward' : resultStatus === 'queued' ? 'hourglass-outline' : 'checkmark'} size={34} color={colors.white} /></View><Text style={styles.successTitle}>{t(resultStatus === 'action_required' ? 'Falta un último paso' : resultStatus === 'queued' ? 'Landeo está aplicando' : '¡Candidatura enviada!')}</Text><Text style={styles.successText}>{resultMessage ? t(resultMessage) : (actionUrl ? t('Termina el proceso en la web de {company}.', { company: job.company }) : t('{company} ya tiene tu perfil.', { company: job.company }))}</Text>{actionUrl && <PrimaryButton label={t('Continuar en la web')} icon="open-outline" onPress={() => Linking.openURL(actionUrl)} style={styles.successButton} />}<PrimaryButton label={t('Seguir descubriendo')} secondary={resultStatus !== 'sent'} icon="arrow-forward" onPress={() => router.back()} style={styles.successButton} /></View>}
  </KeyboardAvoidingView>
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  handleArea: { alignItems: 'center', height: 42 },
  handle: { width: 42, height: 5, borderRadius: 3, backgroundColor: '#D2D9D2' },
  close: { position: 'absolute', right: 18, zIndex: 5, width: 38, height: 38, borderRadius: 12, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 22, paddingTop: 9 },
  jobRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 45 },
  logo: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  logoText: { color: colors.white, fontWeight: '900', fontSize: 13 },
  company: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  title: { color: colors.text, fontWeight: '900', fontSize: 18, marginTop: 2 },
  hero: { alignItems: 'center', paddingVertical: 29 },
  heroIcon: { width: 66, height: 66, borderRadius: 33, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center', borderWidth: 8, borderColor: '#F0F6ED' },
  heroIconExternal: { backgroundColor: '#E9EDFA', borderColor: '#F3F5FB' },
  heroTitle: { color: colors.text, fontWeight: '900', fontSize: 23, letterSpacing: -.7, marginTop: 17 },
  heroText: { maxWidth: 370, color: colors.textMuted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 7 },
  questions: { gap: 10, marginBottom: 18 },
  questionBlock: { gap: 8, marginBottom: 8 },
  label: { color: colors.text, fontWeight: '800', fontSize: 12, marginTop: 4 },
  choices: { flexDirection: 'row', gap: 6 },
  choice: { flex: 1, paddingVertical: 10, paddingHorizontal: 6, borderWidth: 1, borderColor: colors.line, borderRadius: 10, alignItems: 'center' },
  choiceActive: { borderColor: colors.green, backgroundColor: '#EDF5E9' },
  choiceText: { color: colors.textMuted, fontSize: 9, fontWeight: '700' },
  choiceTextActive: { color: colors.greenDark },
  optionWrap: { gap: 7 },
  option: { minHeight: 42, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 10, justifyContent: 'center' },
  optionText: { color: colors.textMuted, fontSize: 10, lineHeight: 15, fontWeight: '700' },
  textarea: { minHeight: 86, padding: 12, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: '#FAFCF9', color: colors.text, textAlignVertical: 'top', fontSize: 12 },
  package: { padding: 12, flexDirection: 'row', alignItems: 'center', gap: 11, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md },
  fileIcon: { width: 43, height: 43, borderRadius: 12, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  fileText: { flex: 1 },
  fileName: { color: colors.text, fontWeight: '800', fontSize: 11 },
  fileMeta: { color: colors.textMuted, fontSize: 9, marginTop: 2 },
  privacy: { flexDirection: 'row', gap: 6, alignItems: 'center', marginVertical: 15 },
  privacyText: { color: colors.textMuted, fontSize: 9.5, flex: 1 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 7, padding: 11, marginBottom: 12, borderRadius: 11, backgroundColor: '#FBEDEC' },
  errorText: { flex: 1, color: colors.danger, fontSize: 10, lineHeight: 15, fontWeight: '700' },
  success: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  successIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', borderWidth: 10, borderColor: colors.mint },
  pendingIcon: { backgroundColor: colors.warning, borderColor: '#F7EDDA' },
  successTitle: { color: colors.text, fontSize: 27, fontWeight: '900', letterSpacing: -1, marginTop: 26 },
  successText: { color: colors.textMuted, fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 8, maxWidth: 360 },
  successButton: { marginTop: 25, width: '100%' },
})
