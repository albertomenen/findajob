import { useEffect, useMemo, useRef, useState } from 'react'
import { router } from 'expo-router'
import * as DocumentPicker from 'expo-document-picker'
import * as Haptics from 'expo-haptics'
import * as StoreReview from 'expo-store-review'
import { Ionicons } from '@expo/vector-icons'
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Confetti } from '@/components/Confetti'
import { PrimaryButton } from '@/components/PrimaryButton'
import { SalaryRangeSlider } from '@/components/SalaryRangeSlider'
import { useApp } from '@/context/AppContext'
import { formatCurrency, t } from '@/i18n'
import {
  blockers,
  categories,
  categoryLabel,
  deadlines,
  desiredOutcomes,
  experienceLabel,
  experienceLevels,
  initialAnswers,
  previousApps,
  primaryGoals,
  priorities,
  referralSources,
  searchStatuses,
  type ChoiceOption,
} from '@/onboarding/content'
import { supabase } from '@/lib/supabase'
import { colors, radius, shadow } from '@/theme'
import type { OnboardingAnswers, Profile } from '@/types'

const steps = [
  'search', 'priorities', 'apps', 'long-term', 'role', 'experience', 'contact', 'salary', 'goal',
  'interviews', 'deadline', 'feasibility', 'blocker', 'outcome', 'potential', 'source', 'resume', 'analysis', 'result',
] as const
type StepKey = typeof steps[number]

const blankProfile: Profile = {
  name: '', role: '', location: '', email: '', phone: '', skills: [], workModes: ['Remoto', 'Híbrido'],
  minSalary: 35_000, maxSalary: 55_000, resumeName: '', infoJobsConnected: false,
  onboardingAnswers: initialAnswers,
}

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets()
  const { completeOnboarding } = useApp()
  const [index, setIndex] = useState(0)
  const [profile, setProfile] = useState<Profile>(blankProfile)
  const [answers, setAnswers] = useState<OnboardingAnswers>(initialAnswers)
  const [finishing, setFinishing] = useState(false)
  const [analysisPhase, setAnalysisPhase] = useState(0)
  const requestedReview = useRef(false)
  const step = steps[index]

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getUser().then(({ data }) => {
      const user = data.user
      if (!user) return
      const metadata = user.user_metadata ?? {}
      const name = typeof metadata.full_name === 'string' ? metadata.full_name : typeof metadata.name === 'string' ? metadata.name : ''
      setProfile((current) => ({ ...current, name: current.name || name, email: current.email || user.email || '' }))
    }).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (step !== 'result' || requestedReview.current) return
    requestedReview.current = true
    const timer = setTimeout(async () => {
      if (await StoreReview.isAvailableAsync()) await StoreReview.requestReview()
    }, 1_100)
    return () => clearTimeout(timer)
  }, [step])

  useEffect(() => {
    if (step !== 'analysis') return
    setAnalysisPhase(0)
    const timers = [
      setTimeout(() => setAnalysisPhase(1), 1_000),
      setTimeout(() => setAnalysisPhase(2), 2_000),
      setTimeout(() => setIndex((current) => Math.min(steps.length - 1, current + 1)), 3_200),
    ]
    return () => timers.forEach(clearTimeout)
  }, [step])

  const updateAnswer = <K extends keyof OnboardingAnswers>(key: K, value: OnboardingAnswers[K]) => {
    setAnswers((current) => ({ ...current, [key]: value }))
  }
  const updateProfile = <K extends keyof Profile>(key: K, value: Profile[K]) => setProfile((current) => ({ ...current, [key]: value }))

  const chooseRole = (category: string) => {
    updateAnswer('jobCategory', category)
    updateAnswer('jobSpecialties', [])
    updateProfile('role', categoryLabel(category))
  }

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      copyToCacheDirectory: true,
    })
    if (result.canceled) return
    const asset = result.assets[0]
    if (asset.size && asset.size > 10 * 1024 * 1024) {
      Alert.alert(t('El archivo es demasiado grande'), t('Selecciona un CV de 10 MB o menos.'))
      return
    }
    setProfile((current) => ({
      ...current,
      resumeName: asset.name,
      resumeSize: asset.size ? `${Math.max(1, Math.round(asset.size / 1024))} KB` : t('Documento seleccionado'),
      resumeUri: asset.uri,
      resumeMimeType: asset.mimeType,
    }))
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  }

  const canContinue = useMemo(() => {
    if (step === 'search') return !!answers.jobSearchStatus
    if (step === 'priorities') return answers.jobPriorities.length > 0
    if (step === 'apps') return !!answers.triedJobApps
    if (step === 'role') return !!answers.jobCategory
    if (step === 'experience') return !!answers.experienceLevel
    if (step === 'contact') return !!profile.name.trim() && /^\S+@\S+\.\S+$/.test(profile.email.trim()) && !!profile.phone.trim() && !!profile.location.trim()
    if (step === 'goal') return !!answers.primaryGoal
    if (step === 'deadline') return !!answers.jobDeadline
    if (step === 'blocker') return !!answers.biggestBlocker
    if (step === 'outcome') return !!answers.desiredOutcome
    if (step === 'source') return !!answers.referralSource
    if (step === 'resume') return !!profile.resumeUri
    return true
  }, [answers, profile, step])

  const goNext = () => {
    if (!canContinue || step === 'result') return
    Haptics.selectionAsync()
    setIndex((current) => Math.min(steps.length - 1, current + 1))
  }

  const finish = async () => {
    try {
      setFinishing(true)
      const finalProfile: Profile = {
        ...profile,
        role: answers.jobSpecialties.join(', ') || categoryLabel(answers.jobCategory),
        skills: answers.jobSpecialties.length ? answers.jobSpecialties : [categoryLabel(answers.jobCategory)],
        onboardingAnswers: answers,
      }
      await completeOnboarding(finalProfile)
      router.replace('/(tabs)/discover')
    } catch (error) {
      Alert.alert(t('No se pudo guardar el perfil'), error instanceof Error ? error.message : t('Comprueba tu conexión y vuelve a intentarlo.'))
    } finally {
      setFinishing(false)
    }
  }

  const ambitious = isAmbitious(profile.maxSalary ?? profile.minSalary, answers.experienceLevel, answers.jobCategory)

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      <Pressable accessibilityLabel={t('Atrás')} hitSlop={12} onPress={() => index ? setIndex(index - 1) : router.back()} style={styles.backButton}><Ionicons name="chevron-back" size={27} color={colors.greenDark} /></Pressable>
      <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${((index + 1) / steps.length) * 100}%` }]} /></View>
      <Text style={styles.counter}>{index + 1}/{steps.length}</Text>
    </View>

    <ScrollView key={step} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 118 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <StepContent
        step={step}
        profile={profile}
        answers={answers}
        ambitious={ambitious}
        analysisPhase={analysisPhase}
        updateAnswer={updateAnswer}
        updateProfile={updateProfile}
        chooseRole={chooseRole}
        pickDocument={pickDocument}
      />
    </ScrollView>

    {step !== 'analysis' && <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
      <PrimaryButton
        disabled={!canContinue}
        loading={finishing}
        label={t(step === 'result' ? 'Encontrar mi próximo empleo' : step === 'resume' ? 'Subir y continuar' : 'Continuar')}
        icon={step === 'result' ? 'sparkles' : 'arrow-forward'}
        onPress={step === 'result' ? finish : goNext}
      />
    </View>}
  </KeyboardAvoidingView>
}

function StepContent({ step, profile, answers, ambitious, analysisPhase, updateAnswer, updateProfile, chooseRole, pickDocument }: {
  step: StepKey
  profile: Profile
  answers: OnboardingAnswers
  ambitious: boolean
  analysisPhase: number
  updateAnswer: <K extends keyof OnboardingAnswers>(key: K, value: OnboardingAnswers[K]) => void
  updateProfile: <K extends keyof Profile>(key: K, value: Profile[K]) => void
  chooseRole: (category: string) => void
  pickDocument: () => void
}) {
  if (step === 'search') return <Question title="¿Estás buscando un nuevo empleo?" subtitle="Cuéntanos en qué punto estás para adaptar tu experiencia."><ChoiceList options={searchStatuses} selected={[answers.jobSearchStatus]} onPress={(id) => updateAnswer('jobSearchStatus', id)} /></Question>
  if (step === 'priorities') return <Question title="¿Qué es lo más importante para ti en un nuevo empleo?" subtitle="Selecciona hasta tres prioridades."><ChoiceGrid options={priorities} selected={answers.jobPriorities} onPress={(id) => updateAnswer('jobPriorities', toggleLimited(answers.jobPriorities, id, 3))} /></Question>
  if (step === 'apps') return <Question title="¿Has probado otras apps para buscar empleo?" subtitle="No hay respuestas correctas. Esto nos ayuda a personalizar Landeo."><ChoiceList options={previousApps} selected={[answers.triedJobApps]} onPress={(id) => updateAnswer('triedJobApps', id)} /></Question>
  if (step === 'long-term') return <Reinforcement icon="trending-up" eyebrow="UN SISTEMA QUE APRENDE CONTIGO" title="Landeo crea resultados a largo plazo" text="Cada preferencia, swipe y candidatura mejora las recomendaciones siguientes."><GrowthChart /></Reinforcement>
  if (step === 'role') return <Question title="¿Qué tipo de empleo estás buscando?" subtitle="Elige el área que mejor encaje contigo. Podrás afinar tus preferencias más adelante."><ChoiceGrid options={categories} selected={[answers.jobCategory]} onPress={chooseRole} /></Question>
  if (step === 'experience') return <Question title="¿Cuánta experiencia tienes?" subtitle="Usaremos esta respuesta para evitar ofertas demasiado junior o senior."><ChoiceList options={experienceLevels} selected={[answers.experienceLevel]} onPress={(id) => updateAnswer('experienceLevel', id)} /></Question>
  if (step === 'contact') return <Question title="¿Dónde y cómo pueden encontrarte?" subtitle="Estos datos se usan para completar tus candidaturas."><View style={styles.form}><Field label="Nombre completo" value={profile.name} onChangeText={(value) => updateProfile('name', value)} /><Field label="Ciudad" icon="location-outline" value={profile.location} onChangeText={(value) => updateProfile('location', value)} /><Field label="Correo electrónico" icon="mail-outline" keyboardType="email-address" autoCapitalize="none" value={profile.email} onChangeText={(value) => updateProfile('email', value)} /><Field label="Teléfono" icon="call-outline" keyboardType="phone-pad" value={profile.phone} onChangeText={(value) => updateProfile('phone', value)} /></View></Question>
  if (step === 'salary') return <Question title="¿Qué rango salarial esperas?" subtitle="Establece tu rango bruto anual para encontrar empleos que encajen contigo."><SalaryRangeSlider minimum={profile.minSalary} maximum={profile.maxSalary ?? 55_000} onMinimumChange={(value) => updateProfile('minSalary', value)} onMaximumChange={(value) => updateProfile('maxSalary', value)} /></Question>
  if (step === 'goal') return <Question title="¿Cuál es tu objetivo principal?" subtitle="Landeo adaptará el ritmo y el tipo de oportunidades."><ChoiceList options={primaryGoals} selected={[answers.primaryGoal]} onPress={(id) => updateAnswer('primaryGoal', id)} /></Question>
  if (step === 'interviews') return <Reinforcement icon="chatbubbles" eyebrow="MÁS OPORTUNIDADES RELEVANTES" title="Con Landeo puedes conseguir hasta 3× más entrevistas" text="Concentramos tu esfuerzo en vacantes compatibles y reducimos el trabajo repetitivo."><InterviewChart /></Reinforcement>
  if (step === 'deadline') return <Question title="¿Cuándo necesitas un nuevo empleo?" subtitle="Esto nos permite priorizar las oportunidades adecuadas."><ChoiceList options={deadlines} selected={[answers.jobDeadline]} onPress={(id) => updateAnswer('jobDeadline', id)} /></Question>
  if (step === 'feasibility') return <Reinforcement icon={ambitious ? 'rocket' : 'checkmark-circle'} eyebrow={ambitious ? 'UN OBJETIVO AMBICIOSO' : 'UN OBJETIVO REALISTA'} title={ambitious ? 'Será un reto, pero vamos a ayudarte a acercarte' : 'Tu objetivo salarial parece alcanzable'} text={ambitious ? 'Afinaremos roles, seniority y empresas para aumentar tus posibilidades sin prometer resultados irreales.' : 'Tu rango encaja con trayectorias habituales para este perfil. Vamos a buscar oportunidades a esa altura.'}><SalarySummary profile={profile} answers={answers} /></Reinforcement>
  if (step === 'blocker') return <Question title="¿Qué te está frenando para alcanzar tu objetivo?" subtitle="Nos centraremos primero en eliminar ese obstáculo."><ChoiceList options={blockers} selected={[answers.biggestBlocker]} onPress={(id) => updateAnswer('biggestBlocker', id)} /></Question>
  if (step === 'outcome') return <Question title="¿Qué quieres conseguir realmente?" subtitle="Elige el resultado que tendría más impacto en tu vida."><ChoiceList options={desiredOutcomes} selected={[answers.desiredOutcome]} onPress={(id) => updateAnswer('desiredOutcome', id)} /></Question>
  if (step === 'potential') return <Reinforcement icon="trophy" eyebrow="TU PLAN ESTÁ CASI LISTO" title="Tienes un gran potencial para alcanzar tu objetivo" text="Tu perfil, tus preferencias y un proceso constante son una combinación poderosa."><View style={styles.potentialScore}><Text style={styles.potentialNumber}>92%</Text><Text style={styles.potentialLabel}>{t('perfil listo para empezar')}</Text></View></Reinforcement>
  if (step === 'source') return <Question title="¿Cómo conociste Landeo?" subtitle="Tu respuesta nos ayuda a llegar a más personas como tú."><ChoiceGrid options={referralSources} selected={[answers.referralSource]} onPress={(id) => updateAnswer('referralSource', id)} /></Question>
  if (step === 'resume') return <Question title="Sube tu CV" subtitle="Lo usaremos para construir tu perfil y preparar candidaturas compatibles."><ResumePreview profile={profile} answers={answers} onPress={pickDocument} /></Question>
  if (step === 'analysis') return <CVAnalysis phase={analysisPhase} />
  return <FinalResult profile={profile} answers={answers} ambitious={ambitious} />
}

function Question({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return <View><Text style={styles.title}>{t(title)}</Text><Text style={styles.subtitle}>{t(subtitle)}</Text><View style={styles.questionBody}>{children}</View></View>
}

function ChoiceList({ options, selected, onPress }: { options: ChoiceOption[]; selected: string[]; onPress: (id: string) => void }) {
  return <View style={styles.choiceList}>{options.map((option) => <Choice key={option.id} option={option} selected={selected.includes(option.id)} onPress={() => onPress(option.id)} />)}</View>
}

function ChoiceGrid({ options, selected, onPress }: { options: ChoiceOption[]; selected: string[]; onPress: (id: string) => void }) {
  return <View style={styles.choiceGrid}>{options.map((option) => <Choice key={option.id} option={option} selected={selected.includes(option.id)} compact onPress={() => onPress(option.id)} />)}</View>
}

function Choice({ option, selected, compact, onPress }: { option: ChoiceOption; selected: boolean; compact?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={({ pressed }) => [styles.choice, compact && styles.choiceCompact, selected && styles.choiceSelected, pressed && styles.pressed]}>
    <View style={[styles.choiceIcon, selected && styles.choiceIconSelected]}><Ionicons name={option.icon as keyof typeof Ionicons.glyphMap} size={compact ? 19 : 21} color={selected ? colors.white : colors.greenDark} /></View>
    <View style={styles.choiceCopy}><Text style={[styles.choiceLabel, selected && styles.choiceLabelSelected]}>{t(option.label)}</Text>{!!option.subtitle && <Text style={styles.choiceSubtitle}>{t(option.subtitle)}</Text>}</View>
    {!compact && <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={21} color={selected ? colors.green : '#C9D2CC'} />}
  </Pressable>
}

function Reinforcement({ icon, eyebrow, title, text, children }: { icon: keyof typeof Ionicons.glyphMap; eyebrow: string; title: string; text: string; children: React.ReactNode }) {
  return <View style={styles.reinforcement}><View style={styles.reinforcementIcon}><Ionicons name={icon} size={31} color={colors.green} /></View><Text style={styles.eyebrow}>{t(eyebrow)}</Text><Text style={[styles.title, styles.reinforcementTitle]}>{t(title)}</Text><Text style={[styles.subtitle, styles.reinforcementText]}>{t(text)}</Text><View style={styles.chartCard}>{children}</View></View>
}

function GrowthChart() {
  return <View><View style={styles.chartHeader}><Text style={styles.chartLabel}>{t('Afinidad de las oportunidades')}</Text><Text style={styles.chartGain}>+64%</Text></View><View style={styles.bars}>{[28, 41, 54, 69, 83, 96].map((height, index) => <View key={height} style={[styles.bar, { height }]}><View style={[styles.barFill, index === 5 && styles.barLatest]} /></View>)}</View><View style={styles.chartAxis}><Text style={styles.axisText}>{t('Primeras candidaturas')}</Text><Text style={styles.axisText}>{t('Con Landeo')}</Text></View></View>
}

function InterviewChart() {
  return <View style={styles.interviewChart}><View><Text style={styles.chartLabel}>{t('Entrevistas potenciales')}</Text><Text style={styles.threeX}>3×</Text><Text style={styles.threeXCaption}>{t('más oportunidades de conversación')}</Text></View><View style={styles.compareBars}><View style={styles.compareColumn}><View style={[styles.compareBar, { height: 42 }]} /><Text style={styles.compareLabel}>{t('Antes')}</Text></View><View style={styles.compareColumn}><View style={[styles.compareBar, styles.compareBarActive, { height: 118 }]} /><Text style={styles.compareLabel}>Landeo</Text></View></View></View>
}

function SalarySummary({ profile, answers }: { profile: Profile; answers: OnboardingAnswers }) {
  return <View style={styles.salarySummary}><View><Text style={styles.summaryLabel}>{t('Tu rango')}</Text><Text style={styles.summaryValue}>{formatCurrency(profile.minSalary)} – {formatCurrency(profile.maxSalary ?? profile.minSalary)}</Text></View><View style={styles.summaryDivider} /><View><Text style={styles.summaryLabel}>{t('Tu nivel')}</Text><Text style={styles.summaryValue}>{t(experienceLabel(answers.experienceLevel))}</Text></View></View>
}

function ResumePreview({ profile, answers, onPress }: { profile: Profile; answers: OnboardingAnswers; onPress: () => void }) {
  const targetAreas = answers.jobSpecialties.length ? answers.jobSpecialties : [categoryLabel(answers.jobCategory)]
  return <View><Pressable onPress={onPress} style={[styles.resumePaper, !!profile.resumeName && styles.resumePaperReady]}>
    {profile.resumeName ? <><View style={styles.resumeHeading}><View><Text style={styles.resumeName}>{profile.name}</Text><Text style={styles.resumeRole}>{targetAreas.map((item) => t(item)).join(' · ')}</Text><Text style={styles.resumeContact}>{profile.email} · {profile.location}</Text></View><Ionicons name="checkmark-circle" size={26} color={colors.green} /></View><View style={styles.resumeRule} /><Text style={styles.resumeSection}>{t('EXPERIENCIA')}</Text><Text style={styles.resumeItem}>{t(experienceLabel(answers.experienceLevel))}</Text><View style={styles.resumeLines}>{[.94, .83, .89, .66].map((width, index) => <View key={index} style={[styles.resumeLine, { width: `${width * 100}%` }]} />)}</View><Text style={styles.resumeSection}>{t('ÁREAS DE INTERÉS')}</Text><View style={styles.resumeTags}>{targetAreas.map((item) => <Text key={item} style={styles.resumeTag}>{t(item)}</Text>)}</View><View style={styles.fileBadge}><Ionicons name="document-text" size={15} color={colors.greenDark} /><Text numberOfLines={1} style={styles.fileBadgeText}>{profile.resumeName} · {profile.resumeSize}</Text></View></> : <View style={styles.emptyResume}><View style={styles.uploadCircle}><Ionicons name="cloud-upload-outline" size={31} color={colors.green} /></View><Text style={styles.uploadTitle}>{t('Selecciona tu CV')}</Text><Text style={styles.uploadText}>{t('PDF, DOC o DOCX · Máx. 10 MB')}</Text></View>}
  </Pressable><Pressable onPress={onPress}><Text style={styles.changeResume}>{t(profile.resumeName ? 'Cambiar archivo seleccionado' : 'Elegir un archivo')}</Text></Pressable></View>
}

function CVAnalysis({ phase }: { phase: number }) {
  const messages = [
    { icon: 'document-text-outline', label: 'Analizando tu CV' },
    { icon: 'sparkles-outline', label: 'Detectando tu experiencia y habilidades' },
    { icon: 'stats-chart-outline', label: 'Comparando tu perfil con empleos y salarios' },
  ] as const

  return <View style={styles.analysis}>
    <View style={styles.analysisVisual}>
      <View style={styles.analysisDocument}><Ionicons name="document-text" size={32} color={colors.greenDark} /></View>
      <View style={styles.analysisSpinner}><ActivityIndicator color={colors.green} size="small" /></View>
    </View>
    <Text style={[styles.title, styles.analysisTitle]}>{t('Estamos preparando tu resultado')}</Text>
    <Text style={[styles.subtitle, styles.analysisSubtitle]}>{t('Estamos revisando la información de tu CV para personalizar tu plan.')}</Text>
    <View style={styles.analysisCard}>{messages.map((message, messageIndex) => {
      const complete = messageIndex < phase
      const active = messageIndex === phase
      return <View key={message.label} style={styles.analysisRow}>
        <View style={[styles.analysisStatus, (complete || active) && styles.analysisStatusActive]}>
          {complete ? <Ionicons name="checkmark" size={16} color={colors.white} /> : active ? <ActivityIndicator color={colors.white} size="small" /> : <Ionicons name={message.icon} size={16} color={colors.textMuted} />}
        </View>
        <Text style={[styles.analysisMessage, (complete || active) && styles.analysisMessageActive]}>{t(message.label)}</Text>
      </View>
    })}</View>
    <Text style={styles.analysisHint}>{t('Solo tardaremos unos segundos')}</Text>
  </View>
}

function FinalResult({ profile, answers, ambitious }: { profile: Profile; answers: OnboardingAnswers; ambitious: boolean }) {
  const targetRoles = answers.jobSpecialties.length ? answers.jobSpecialties.slice(0, 3).map((item) => t(item)).join(' · ') : t(categoryLabel(answers.jobCategory))
  return <View style={styles.final}><Confetti /><View style={styles.finalCheck}><Ionicons name="checkmark" size={38} color={colors.white} /></View><Text style={styles.eyebrow}>{t('TU PLAN PERSONAL ESTÁ LISTO')}</Text><Text style={[styles.title, styles.finalTitle]}>{t('Puedes llegar a tu objetivo salarial')}</Text><Text style={styles.finalSalary}>{formatCurrency(profile.minSalary)} – {formatCurrency(profile.maxSalary ?? profile.minSalary)}</Text><Text style={[styles.subtitle, styles.finalText]}>{t(ambitious ? 'Es un objetivo ambicioso, pero Landeo te ayudará a priorizar las oportunidades con mayor potencial.' : 'Tu experiencia y el tipo de puesto que buscas encajan con este rango. Landeo te ayudará a encontrar las mejores oportunidades.')}</Text><View style={styles.resultCard}><View style={styles.resultRow}><Ionicons name="briefcase" size={20} color={colors.green} /><View><Text style={styles.resultLabel}>{t('Puestos objetivo')}</Text><Text style={styles.resultValue}>{targetRoles}</Text></View></View><View style={styles.resultRow}><Ionicons name="location" size={20} color={colors.green} /><View><Text style={styles.resultLabel}>{t('Ubicación')}</Text><Text style={styles.resultValue}>{profile.location}</Text></View></View><View style={styles.resultRow}><Ionicons name="document-text" size={20} color={colors.green} /><View><Text style={styles.resultLabel}>{t('CV listo')}</Text><Text numberOfLines={1} style={styles.resultValue}>{profile.resumeName}</Text></View></View></View><Text style={styles.reviewNote}>{t('Puede aparecer la valoración nativa de la tienda. Apple y Google deciden cuándo mostrarla.')}</Text></View>
}

function Field({ label, icon, ...props }: { label: string; icon?: keyof typeof Ionicons.glyphMap } & React.ComponentProps<typeof TextInput>) {
  return <View><Text style={styles.fieldLabel}>{t(label)}</Text><View style={styles.inputWrap}>{icon && <Ionicons name={icon} size={18} color={colors.textMuted} style={styles.inputIcon} />}<TextInput {...props} placeholderTextColor="#9AA8A0" style={[styles.input, !!icon && styles.inputWithIcon]} /></View></View>
}

function toggleLimited(items: string[], id: string, maximum: number) { return items.includes(id) ? items.filter((item) => item !== id) : items.length < maximum ? [...items, id] : [...items.slice(1), id] }

function isAmbitious(maxSalary: number, experience: string, category: string) {
  const ceilings: Record<string, number> = { internship: 35_000, entry: 45_000, junior: 60_000, mid: 85_000, senior: 125_000, expert: 180_000 }
  const multiplier = ['data', 'security', 'finance'].includes(category) ? 1.15 : 1
  return maxSalary > (ceilings[experience] ?? 70_000) * multiplier
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F8F6' },
  header: { minHeight: 76, paddingHorizontal: 18, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F7F8F6', zIndex: 2 },
  backButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { flex: 1, height: 7, borderRadius: 6, overflow: 'hidden', backgroundColor: '#E2E5E2' },
  progressFill: { height: '100%', borderRadius: 6, backgroundColor: colors.greenDark },
  counter: { width: 35, color: colors.textMuted, fontSize: 10, fontWeight: '800', textAlign: 'right' },
  content: { paddingHorizontal: 24, paddingTop: 25 },
  title: { color: '#111512', fontSize: 34, lineHeight: 39, letterSpacing: -1.35, fontWeight: '900' },
  subtitle: { color: '#788079', fontSize: 16, lineHeight: 24, marginTop: 12 },
  questionBody: { marginTop: 30 },
  choiceList: { gap: 11 },
  choiceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  choice: { minHeight: 70, padding: 12, borderWidth: 1.3, borderColor: '#DDE3DE', borderRadius: 17, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 12 },
  choiceCompact: { width: '48%', minHeight: 102, alignItems: 'flex-start', flexDirection: 'column', gap: 8, flexGrow: 1 },
  choiceSelected: { borderColor: colors.green, backgroundColor: '#EDF5E9' },
  pressed: { opacity: .86, transform: [{ scale: .99 }] },
  choiceIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  choiceIconSelected: { backgroundColor: colors.green },
  choiceCopy: { flex: 1 },
  choiceLabel: { color: colors.text, fontSize: 14, lineHeight: 18, fontWeight: '800' },
  choiceLabelSelected: { color: colors.greenDark },
  choiceSubtitle: { color: colors.textMuted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  specialtyBox: { marginTop: 22, padding: 16, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  specialtyTitle: { color: colors.text, fontSize: 14, fontWeight: '900', marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 9, paddingHorizontal: 11, borderRadius: 10, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.line },
  chipActive: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  chipTextActive: { color: colors.white },
  form: { gap: 16 },
  fieldLabel: { color: '#40574C', fontWeight: '800', fontSize: 12, marginBottom: 7 },
  inputWrap: { position: 'relative' },
  input: { height: 54, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, color: colors.text, borderRadius: 14, paddingHorizontal: 14, fontSize: 14 },
  inputWithIcon: { paddingLeft: 42 },
  inputIcon: { position: 'absolute', left: 14, top: 18, zIndex: 2 },
  reinforcement: { alignItems: 'center', paddingTop: 22 },
  reinforcementIcon: { width: 70, height: 70, borderRadius: 23, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  eyebrow: { color: colors.green, fontSize: 10, lineHeight: 14, letterSpacing: 1.2, fontWeight: '900', textAlign: 'center' },
  reinforcementTitle: { textAlign: 'center', marginTop: 10 },
  reinforcementText: { textAlign: 'center', maxWidth: 380 },
  chartCard: { width: '100%', marginTop: 30, padding: 20, borderRadius: 24, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, ...shadow },
  chartHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chartLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  chartGain: { color: colors.green, fontSize: 20, fontWeight: '900' },
  bars: { height: 110, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 18, borderBottomWidth: 1, borderBottomColor: colors.line },
  bar: { width: '12%', borderTopLeftRadius: 8, borderTopRightRadius: 8, overflow: 'hidden', backgroundColor: '#DDEDDD' },
  barFill: { flex: 1, backgroundColor: '#A7CBA8' },
  barLatest: { backgroundColor: colors.green },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  axisText: { color: colors.textMuted, fontSize: 9 },
  interviewChart: { minHeight: 150, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  threeX: { color: colors.greenDark, fontSize: 56, lineHeight: 61, fontWeight: '900', letterSpacing: -2 },
  threeXCaption: { width: 150, color: colors.textMuted, fontSize: 10, lineHeight: 15 },
  compareBars: { height: 145, flexDirection: 'row', alignItems: 'flex-end', gap: 16 },
  compareColumn: { alignItems: 'center', gap: 7 },
  compareBar: { width: 38, borderRadius: 10, backgroundColor: '#CED8D1' },
  compareBarActive: { backgroundColor: colors.green },
  compareLabel: { color: colors.textMuted, fontSize: 9 },
  salarySummary: { gap: 17 },
  summaryLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '700' },
  summaryValue: { color: colors.greenDark, fontSize: 20, fontWeight: '900', marginTop: 3 },
  summaryDivider: { height: 1, backgroundColor: colors.line },
  potentialScore: { alignItems: 'center', paddingVertical: 15 },
  potentialNumber: { color: colors.green, fontSize: 62, lineHeight: 68, fontWeight: '900', letterSpacing: -3 },
  potentialLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  resumePaper: { minHeight: 420, borderRadius: 24, backgroundColor: colors.white, padding: 26, borderWidth: 1, borderColor: '#E7EAE7', justifyContent: 'center', ...shadow },
  resumePaperReady: { justifyContent: 'flex-start' },
  resumeHeading: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  resumeName: { color: '#151915', fontSize: 22, fontWeight: '900' },
  resumeRole: { color: colors.text, fontSize: 10, fontWeight: '700', marginTop: 5 },
  resumeContact: { color: colors.textMuted, fontSize: 8, marginTop: 3 },
  resumeRule: { height: 2, backgroundColor: colors.greenDark, marginVertical: 19 },
  resumeSection: { color: '#151915', fontSize: 9, letterSpacing: .7, fontWeight: '900', marginTop: 10 },
  resumeItem: { color: colors.text, fontSize: 10, fontWeight: '800', marginTop: 7 },
  resumeLines: { gap: 7, marginTop: 10 },
  resumeLine: { height: 5, borderRadius: 3, backgroundColor: '#E4E8E5' },
  resumeTags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 9 },
  resumeTag: { color: colors.greenDark, fontSize: 8, fontWeight: '700', paddingVertical: 5, paddingHorizontal: 7, borderRadius: 6, backgroundColor: colors.mint },
  fileBadge: { marginTop: 'auto', padding: 10, borderRadius: 10, backgroundColor: '#F1F5F0', flexDirection: 'row', alignItems: 'center', gap: 7 },
  fileBadgeText: { flex: 1, color: colors.greenDark, fontSize: 9, fontWeight: '700' },
  emptyResume: { alignItems: 'center' },
  uploadCircle: { width: 68, height: 68, borderRadius: 22, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  uploadTitle: { color: colors.text, fontSize: 17, fontWeight: '900', marginTop: 15 },
  uploadText: { color: colors.textMuted, fontSize: 10, marginTop: 5 },
  changeResume: { color: colors.greenDark, fontSize: 13, fontWeight: '800', textAlign: 'center', textDecorationLine: 'underline', marginTop: 20 },
  analysis: { alignItems: 'center', paddingTop: 22 },
  analysisVisual: { width: 116, height: 116, borderRadius: 58, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8F3E7', borderWidth: 1, borderColor: '#D4E7D3' },
  analysisDocument: { position: 'absolute', width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, ...shadow },
  analysisSpinner: { position: 'absolute', right: 6, bottom: 6, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white, borderWidth: 1, borderColor: '#D4E7D3' },
  analysisTitle: { textAlign: 'center', marginTop: 28 },
  analysisSubtitle: { maxWidth: 350, textAlign: 'center' },
  analysisCard: { width: '100%', marginTop: 32, padding: 18, gap: 18, borderRadius: 22, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, ...shadow },
  analysisRow: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 13 },
  analysisStatus: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF1EE' },
  analysisStatusActive: { backgroundColor: colors.green },
  analysisMessage: { flex: 1, color: '#9AA29C', fontSize: 13, lineHeight: 18, fontWeight: '700' },
  analysisMessageActive: { color: colors.text },
  analysisHint: { color: colors.textMuted, fontSize: 11, fontWeight: '700', marginTop: 20 },
  final: { alignItems: 'center', paddingTop: 18 },
  finalCheck: { width: 78, height: 78, borderRadius: 39, backgroundColor: colors.green, borderWidth: 10, borderColor: colors.mint, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  finalTitle: { textAlign: 'center', marginTop: 11 },
  finalSalary: { color: colors.greenDark, fontSize: 25, fontWeight: '900', marginTop: 15 },
  finalText: { textAlign: 'center' },
  resultCard: { width: '100%', marginTop: 25, padding: 18, borderRadius: radius.lg, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, gap: 16 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  resultLabel: { color: colors.textMuted, fontSize: 9, fontWeight: '700' },
  resultValue: { maxWidth: 270, color: colors.text, fontSize: 11, fontWeight: '800', marginTop: 2 },
  reviewNote: { color: colors.textMuted, fontSize: 9, lineHeight: 14, textAlign: 'center', marginTop: 18, paddingHorizontal: 20 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 24, paddingTop: 12, backgroundColor: 'rgba(247,248,246,.97)', borderTopWidth: 1, borderTopColor: '#E9ECE9' },
})
