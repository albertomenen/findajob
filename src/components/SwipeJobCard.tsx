import { useMemo, useRef } from 'react'
import { Animated, PanResponder, Pressable, Share, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import * as Haptics from 'expo-haptics'
import type { Job } from '@/types'
import { colors, radius, shadow } from '@/theme'
import { t } from '@/i18n'

interface Props {
  job: Job
  active?: boolean
  onSwipe: (direction: 'left' | 'right') => void
  onDetails: () => void
}

export function SwipeJobCard({ job, active = true, onSwipe, onDetails }: Props) {
  const position = useRef(new Animated.ValueXY()).current
  const rotate = position.x.interpolate({ inputRange: [-220, 0, 220], outputRange: ['-9deg', '0deg', '9deg'], extrapolate: 'clamp' })
  const likeOpacity = position.x.interpolate({ inputRange: [30, 115], outputRange: [0, 1], extrapolate: 'clamp' })
  const passOpacity = position.x.interpolate({ inputRange: [-115, -30], outputRange: [1, 0], extrapolate: 'clamp' })

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, gesture) => active && Math.abs(gesture.dx) > 7 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderMove: Animated.event([null, { dx: position.x, dy: position.y }], { useNativeDriver: false }),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx > 95) Animated.timing(position, { toValue: { x: 520, y: gesture.dy }, duration: 210, useNativeDriver: true }).start(() => onSwipe('right'))
      else if (gesture.dx < -95) Animated.timing(position, { toValue: { x: -520, y: gesture.dy }, duration: 210, useNativeDriver: true }).start(() => onSwipe('left'))
      else Animated.spring(position, { toValue: { x: 0, y: 0 }, friction: 6, tension: 48, useNativeDriver: true }).start()
    },
  }), [active, onSwipe, position])

  const share = () => Share.share({ message: `${job.title} · ${job.company} · ${job.location}` })
  const capability = job.applyCapability ?? (job.easyApply ? 'automatic' : job.applyMode === 'external' ? 'external' : 'assisted')
  const badge = capability === 'automatic'
    ? { icon: 'flash' as const, label: 'Auto Apply' }
    : capability === 'assisted'
      ? { icon: 'person-outline' as const, label: t('Asistida') }
      : { icon: 'open-outline' as const, label: t('Web') }

  return <Animated.View {...(active ? panResponder.panHandlers : {})} style={[styles.card, !active && styles.cardBehind, active && { transform: [...position.getTranslateTransform(), { rotate }] }]}>
    {active && <><Animated.View pointerEvents="none" style={[styles.stamp, styles.likeStamp, { opacity: likeOpacity }]}><Text style={[styles.stampText, styles.likeText]}>{t('ME INTERESA')}</Text></Animated.View><Animated.View pointerEvents="none" style={[styles.stamp, styles.passStamp, { opacity: passOpacity }]}><Text style={[styles.stampText, styles.passText]}>{t('PASAR')}</Text></Animated.View></>}

    <View style={styles.cardToolbar}>
      <View style={styles.cardToolsLeft}>
        <Pressable hitSlop={10} onPress={() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)}><Ionicons name="flag-outline" size={25} color={colors.greenDark} /></Pressable>
        <Pressable hitSlop={10} onPress={share}><Ionicons name="share-social-outline" size={25} color={colors.greenDark} /></Pressable>
      </View>
      <View style={[styles.creditPill, capability === 'assisted' && styles.assistedPill, capability === 'external' && styles.externalPill]}><Ionicons name={badge.icon} size={15} color={colors.white} /><Text style={styles.creditText}>{badge.label}</Text></View>
    </View>

    <View style={styles.centerContent}>
      <View style={[styles.logo, { backgroundColor: job.logoColor }]}><Text style={styles.logoText}>{job.companyInitials}</Text></View>
      <Text style={styles.company}>{job.company}</Text>
      <Text style={styles.summary} numberOfLines={3}>{t(job.description)}</Text>
      <Text style={styles.title}>{job.title}</Text>

      <View style={styles.detailRow}><Ionicons name="location-outline" size={19} color={colors.greenDark} /><Text style={styles.detailText}>{job.location} · {t(job.workMode)}</Text></View>
      <View style={styles.detailRow}><Ionicons name="calendar-outline" size={18} color={colors.greenDark} /><Text style={styles.detailText}>{t('Publicado {date}', { date: t(job.posted).toLocaleLowerCase() })}</Text></View>

      <View style={styles.tags}>
        <Tag icon="briefcase-outline" label={t(job.contract === 'Indefinido' ? 'Jornada completa' : job.contract)} />
        <Tag icon="stats-chart-outline" label={t(job.experience.includes('1+') ? 'Junior' : job.experience.includes('2+') || job.experience.includes('3+') ? 'Nivel medio' : 'Senior')} />
        <Tag icon="laptop-outline" label={t(job.workMode)} />
        <Tag icon="business-outline" label={t(job.niceToHave[0] || 'Tecnología')} wide />
      </View>
    </View>

    <View style={styles.cardFooter}>
      <View style={styles.footerBrand}><View style={styles.footerBrandMark}><Ionicons name="navigate" size={19} color={colors.white} /></View><Text style={styles.footerBrandText}>Land<Text style={styles.footerAccent}>eo</Text></Text></View>
      <Pressable style={styles.detailsButton} onPress={onDetails}><Text style={styles.detailsText}>{t('Ver detalles')}</Text><Ionicons name="information-circle-outline" size={20} color={colors.greenDark} /></Pressable>
    </View>
  </Animated.View>
}

function Tag({ icon, label, wide }: { icon: keyof typeof Ionicons.glyphMap; label: string; wide?: boolean }) {
  return <View style={[styles.tag, wide && styles.tagWide]}><Ionicons name={icon} size={14} color={colors.greenDark} /><Text style={styles.tagText} numberOfLines={1}>{label}</Text></View>
}

const styles = StyleSheet.create({
  card: { position: 'absolute', inset: 0, backgroundColor: colors.surface, borderRadius: 30, borderWidth: 1, borderColor: colors.line, padding: 20, ...shadow },
  cardBehind: { transform: [{ translateY: 9 }, { scale: .97 }], opacity: .48 },
  cardToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardToolsLeft: { flexDirection: 'row', alignItems: 'center', gap: 22 },
  creditPill: { minWidth: 65, height: 37, paddingHorizontal: 13, borderRadius: 20, backgroundColor: colors.greenDark, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  assistedPill: { backgroundColor: '#8A641A' },
  externalPill: { backgroundColor: '#6F7772' },
  creditText: { color: colors.white, fontWeight: '800', fontSize: 10 },
  centerContent: { flex: 1, alignItems: 'center', paddingHorizontal: 5, paddingTop: 4 },
  logo: { width: 70, height: 70, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginTop: 5 },
  logoText: { color: colors.white, fontSize: 19, fontWeight: '900' },
  company: { color: colors.text, fontSize: 21, fontWeight: '900', marginTop: 13 },
  summary: { color: '#7D847F', textAlign: 'center', fontSize: 12, lineHeight: 18, maxWidth: 330, marginTop: 10 },
  title: { color: colors.text, textAlign: 'center', fontSize: 24, lineHeight: 29, fontWeight: '900', letterSpacing: -.8, marginTop: 24 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14 },
  detailText: { color: '#858A87', fontSize: 12, fontWeight: '600' },
  tags: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 7, marginTop: 25 },
  tag: { maxWidth: '48%', minHeight: 34, paddingHorizontal: 12, borderRadius: 18, backgroundColor: '#EAECE9', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  tagWide: { maxWidth: '88%' },
  tagText: { color: colors.text, fontSize: 10.5, fontWeight: '700' },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12 },
  footerBrand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  footerBrandMark: { width: 34, height: 34, borderRadius: 9, borderBottomLeftRadius: 3, backgroundColor: colors.greenDark, alignItems: 'center', justifyContent: 'center' },
  footerBrandText: { color: colors.text, fontSize: 21, fontWeight: '900', letterSpacing: -1 },
  footerAccent: { color: colors.green },
  detailsButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7 },
  detailsText: { color: '#7B817D', fontSize: 11, fontWeight: '600' },
  stamp: { position: 'absolute', zIndex: 10, top: 132, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 3, borderRadius: 8 },
  likeStamp: { right: 26, borderColor: colors.green, transform: [{ rotate: '-9deg' }] },
  passStamp: { left: 26, borderColor: colors.danger, transform: [{ rotate: '9deg' }] },
  stampText: { fontWeight: '900', fontSize: 16 },
  likeText: { color: colors.green },
  passText: { color: colors.danger },
})
