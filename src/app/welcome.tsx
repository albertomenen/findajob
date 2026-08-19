import { useRef, useState } from 'react'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Brand } from '@/components/Brand'
import { PrimaryButton } from '@/components/PrimaryButton'
import { useApp } from '@/context/AppContext'
import { colors, radius, shadow } from '@/theme'
import { t } from '@/i18n'

const slides = [
  {
    eyebrow: 'BIENVENIDO A LANDEO',
    title: 'Tu próximo trabajo empieza con un swipe.',
    body: 'Descubre oportunidades que encajan contigo y decide en segundos cuáles merecen tu atención.',
    icon: 'sparkles' as const,
  },
  {
    eyebrow: 'HECHO CON EXPERTOS',
    title: 'Diseñado con personas que contratan.',
    body: 'Nuestro proceso se centra en lo que realmente miran los equipos de selección, sin pasos innecesarios.',
    icon: 'people' as const,
  },
  {
    eyebrow: 'TU PERFIL PROFESIONAL',
    title: 'Ocho respuestas. Mejores oportunidades.',
    body: 'Te haremos unas preguntas breves para entender tu experiencia, tus preferencias y el tipo de puesto que buscas.',
    icon: 'options' as const,
  },
  {
    eyebrow: 'EASY APPLY',
    title: 'Desliza. Nosotros hacemos el resto.',
    body: 'En las ofertas compatibles, revisamos tus datos y preparamos la candidatura con tu CV cuando deslizas a la derecha.',
    icon: 'paper-plane' as const,
  },
  {
    eyebrow: 'CADA VEZ MÁS PRECISO',
    title: 'Cada candidatura mejora la siguiente.',
    body: 'Aprendemos de tus swipes y resultados para ordenar mejor tu feed y acercarte a trabajos que sí encajan.',
    icon: 'analytics' as const,
  },
]

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const { completeIntro } = useApp()
  const scrollRef = useRef<ScrollView>(null)
  const [step, setStep] = useState(0)

  const finish = () => {
    completeIntro()
    router.replace('/login')
  }

  const next = () => {
    if (step === slides.length - 1) return finish()
    const nextStep = step + 1
    scrollRef.current?.scrollTo({ x: nextStep * width, animated: true })
    setStep(nextStep)
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 10 }]}> 
      <View style={styles.topbar}>
        <Brand />
        {step < slides.length - 1 && <Pressable onPress={finish} hitSlop={12}><Text style={styles.skip}>{t('Saltar')}</Text></Pressable>}
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(event) => setStep(Math.round(event.nativeEvent.contentOffset.x / width))}
      >
        {slides.map((slide, index) => (
          <View key={slide.eyebrow} style={[styles.slide, { width }]}> 
            <Illustration index={index} icon={slide.icon} />
            <View style={styles.copy}>
              <Text style={styles.eyebrow}>{t(slide.eyebrow)}</Text>
              <Text style={styles.title}>{t(slide.title)}</Text>
              <Text style={styles.body}>{t(slide.body)}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 18) }]}> 
        <View style={styles.dots}>
          {slides.map((slide, index) => <View key={slide.eyebrow} style={[styles.dot, index === step && styles.dotActive]} />)}
        </View>
        <PrimaryButton label={t(step === slides.length - 1 ? 'Empezar' : 'Continuar')} icon="arrow-forward" onPress={next} />
        <Text style={styles.counter}>{step + 1} de {slides.length}</Text>
      </View>
    </View>
  )
}

function Illustration({ index, icon }: { index: number; icon: keyof typeof Ionicons.glyphMap }) {
  if (index === 0) return (
    <View style={styles.visual}>
      <View style={[styles.orbit, styles.orbitLarge]} />
      <View style={[styles.orbit, styles.orbitSmall]} />
      <View style={styles.heroMark}><Ionicons name={icon} size={50} color={colors.white} /></View>
      <View style={[styles.floatingCard, styles.cardLeft]}><Ionicons name="close" size={20} color={colors.danger} /><Text style={styles.floatingText}>{t('Pasar')}</Text></View>
      <View style={[styles.floatingCard, styles.cardRight]}><Ionicons name="heart" size={20} color={colors.green} /><Text style={styles.floatingText}>{t('Aplicar')}</Text></View>
    </View>
  )

  if (index === 1) return (
    <View style={styles.visual}>
      <View style={styles.expertCard}>
        <View style={styles.avatarRow}>{['briefcase', 'person', 'checkmark'].map((item, itemIndex) => <View key={item} style={[styles.avatar, itemIndex === 1 && styles.avatarCenter]}><Ionicons name={item as keyof typeof Ionicons.glyphMap} size={25} color={itemIndex === 1 ? colors.white : colors.green} /></View>)}</View>
        <View style={styles.verified}><Ionicons name="shield-checkmark" size={18} color={colors.green} /><Text style={styles.verifiedText}>{t('Criterios reales de selección')}</Text></View>
      </View>
    </View>
  )

  if (index === 2) return (
    <View style={styles.visual}>
      <View style={styles.questionCard}>
        <View style={styles.questionTop}><Text style={styles.questionNumber}>03</Text><Text style={styles.questionTotal}>/ 08</Text></View>
        <Text style={styles.question}>{t('¿Cómo quieres trabajar?')}</Text>
        {['Remoto', 'Híbrido', 'Presencial'].map((label, itemIndex) => <View key={label} style={[styles.answer, itemIndex === 1 && styles.answerSelected]}><View style={[styles.radio, itemIndex === 1 && styles.radioSelected]} /> <Text style={[styles.answerText, itemIndex === 1 && styles.answerTextSelected]}>{t(label)}</Text></View>)}
      </View>
    </View>
  )

  if (index === 3) return (
    <View style={styles.visual}>
      <View style={[styles.jobMiniCard, styles.jobMiniBack]} />
      <View style={styles.jobMiniCard}>
        <View style={styles.companyMini}><Ionicons name="business" size={23} color={colors.green} /></View>
        <Text style={styles.jobCompany}>{t('Empresa verificada')}</Text>
        <Text style={styles.jobTitle}>Product Designer</Text>
        <View style={styles.easyBadge}><Ionicons name="flash" size={13} color={colors.greenDark} /><Text style={styles.easyText}>Easy Apply</Text></View>
      </View>
      <View style={styles.swipeAction}><Ionicons name={icon} size={27} color={colors.white} /></View>
    </View>
  )

  return (
    <View style={styles.visual}>
      <View style={styles.chartCard}>
        <View style={styles.chartHeader}><Ionicons name={icon} size={23} color={colors.green} /><Text style={styles.chartTitle}>{t('Mejorando tu feed')}</Text></View>
        <View style={styles.bars}>{[40, 64, 52, 82, 96].map((height, itemIndex) => <View key={height} style={[styles.bar, { height }, itemIndex === 4 && styles.barActive]} />)}</View>
        <View style={styles.matchPill}><Ionicons name="trending-up" size={16} color={colors.greenDark} /><Text style={styles.matchText}>{t('+28% de afinidad')}</Text></View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  topbar: { height: 54, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skip: { color: colors.greenDark, fontSize: 14, fontWeight: '800' },
  slide: { flex: 1, paddingHorizontal: 24, justifyContent: 'center' },
  visual: { height: 330, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  copy: { minHeight: 205 },
  eyebrow: { color: colors.green, fontSize: 11, fontWeight: '900', letterSpacing: 1.3 },
  title: { color: colors.text, fontSize: 38, lineHeight: 41, letterSpacing: -1.8, fontWeight: '900', marginTop: 12 },
  body: { color: colors.textMuted, fontSize: 15, lineHeight: 23, marginTop: 15, maxWidth: 365 },
  footer: { paddingHorizontal: 22, paddingTop: 8 },
  dots: { height: 22, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, marginBottom: 10 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#C9D4CA' },
  dotActive: { width: 27, backgroundColor: colors.green },
  counter: { color: colors.textMuted, fontSize: 10, fontWeight: '700', textAlign: 'center', marginTop: 8 },
  orbit: { position: 'absolute', borderWidth: 1, borderColor: '#D8E5D5', borderRadius: 999 },
  orbitLarge: { width: 280, height: 280 },
  orbitSmall: { width: 205, height: 205, backgroundColor: '#EAF3E6' },
  heroMark: { width: 116, height: 116, borderRadius: 38, borderBottomLeftRadius: 10, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', ...shadow },
  floatingCard: { position: 'absolute', height: 48, minWidth: 102, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 15, backgroundColor: colors.surface, ...shadow },
  cardLeft: { left: 10, bottom: 56, transform: [{ rotate: '-7deg' }] },
  cardRight: { right: 4, top: 48, transform: [{ rotate: '7deg' }] },
  floatingText: { color: colors.text, fontWeight: '800', fontSize: 12 },
  expertCard: { width: '90%', borderRadius: radius.xl, padding: 25, backgroundColor: colors.surface, alignItems: 'center', ...shadow },
  avatarRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 12 },
  avatar: { width: 64, height: 64, borderRadius: 24, backgroundColor: colors.mint, borderWidth: 4, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginHorizontal: -5 },
  avatarCenter: { width: 80, height: 80, borderRadius: 28, backgroundColor: colors.green, zIndex: 2 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 13, backgroundColor: '#EEF6EA' },
  verifiedText: { color: colors.greenDark, fontSize: 12, fontWeight: '800' },
  questionCard: { width: '92%', padding: 22, borderRadius: radius.xl, backgroundColor: colors.surface, ...shadow },
  questionTop: { flexDirection: 'row', alignItems: 'baseline' },
  questionNumber: { color: colors.green, fontSize: 25, fontWeight: '900' },
  questionTotal: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  question: { color: colors.text, fontSize: 20, fontWeight: '900', marginTop: 12, marginBottom: 15 },
  answer: { height: 44, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 13, marginTop: 8 },
  answerSelected: { borderColor: colors.green, backgroundColor: '#EEF6EA' },
  radio: { width: 17, height: 17, borderRadius: 9, borderWidth: 1.5, borderColor: '#A6B5A8' },
  radioSelected: { borderWidth: 5, borderColor: colors.green },
  answerText: { color: colors.textMuted, fontWeight: '700', fontSize: 13 },
  answerTextSelected: { color: colors.greenDark },
  jobMiniBack: { position: 'absolute', transform: [{ rotate: '-7deg' }], backgroundColor: '#E5EDE2' },
  jobMiniCard: { width: 240, height: 245, borderRadius: radius.xl, backgroundColor: colors.surface, padding: 22, alignItems: 'center', justifyContent: 'center', ...shadow },
  companyMini: { width: 54, height: 54, borderRadius: 17, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  jobCompany: { color: colors.textMuted, fontSize: 11, fontWeight: '700', marginTop: 14 },
  jobTitle: { color: colors.text, fontSize: 20, fontWeight: '900', marginTop: 6 },
  easyBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.lime, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, marginTop: 16 },
  easyText: { color: colors.greenDark, fontSize: 10, fontWeight: '900' },
  swipeAction: { position: 'absolute', right: 20, bottom: 30, width: 60, height: 60, borderRadius: 30, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', ...shadow },
  chartCard: { width: '92%', borderRadius: radius.xl, padding: 22, backgroundColor: colors.surface, ...shadow },
  chartHeader: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  chartTitle: { color: colors.text, fontSize: 16, fontWeight: '900' },
  bars: { height: 120, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 27, paddingHorizontal: 8 },
  bar: { width: 34, borderRadius: 10, backgroundColor: '#DCE8D9' },
  barActive: { backgroundColor: colors.green },
  matchPill: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.lime, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, marginTop: 16 },
  matchText: { color: colors.greenDark, fontWeight: '900', fontSize: 10 },
})
