import { useCallback, useMemo } from 'react'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { Ionicons } from '@expo/vector-icons'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SwipeJobCard } from '@/components/SwipeJobCard'
import { PrimaryButton } from '@/components/PrimaryButton'
import { useApp } from '@/context/AppContext'
import { calculateMatch } from '@/data/jobs'
import { colors } from '@/theme'

export default function DiscoverScreen() {
  const insets = useSafeAreaInsets()
  const { profile, seen, catalog, passJob, applyToJob, resetFeed } = useApp()
  const available = useMemo(
    () => catalog.filter((job) => !seen.includes(job.id)).sort((a, b) => calculateMatch(b, profile) - calculateMatch(a, profile)),
    [catalog, profile, seen],
  )
  const activeJob = available[0]

  const onSwipe = useCallback((direction: 'left' | 'right') => {
    if (!activeJob) return
    Haptics.impactAsync(direction === 'right' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light)
    if (direction === 'left') passJob(activeJob.id)
    else if (activeJob.applyMode === 'direct') applyToJob(activeJob)
    else router.push({ pathname: '/apply/[id]', params: { id: activeJob.id } })
  }, [activeJob, applyToJob, passJob])

  return <View style={styles.screen}>
    <View style={[styles.toolbar, { paddingTop: Math.max(insets.top, 10) + 6 }]}>
      <View style={styles.toolbarSide}>
        <Ionicons name="flash-outline" size={28} color={colors.greenDark} />
        <Text style={styles.creditCount}>0</Text>
        <Ionicons name="link-outline" size={26} color={colors.text} />
      </View>

      <Pressable style={styles.searchPill}>
        <Text numberOfLines={1} style={styles.searchTitle}>{profile.role || 'Puesto deseado'}</Text>
        <Text numberOfLines={1} style={styles.searchLocation}>{profile.location || 'España'} · {profile.workModes[0] || 'Cualquier modalidad'}</Text>
      </Pressable>

      <View style={[styles.toolbarSide, styles.toolbarRight]}>
        <Pressable hitSlop={8}><Ionicons name="time-outline" size={28} color={colors.text} /></Pressable>
        <Pressable hitSlop={8} style={styles.filterButton}>
          <Ionicons name="filter-outline" size={27} color={colors.text} />
          <View style={styles.filterBadge}><Text style={styles.filterBadgeText}>1</Text></View>
        </Pressable>
      </View>
    </View>

    <View style={styles.deck}>
      {available.length ? available.slice(0, 2).reverse().map((job) => <SwipeJobCard
        key={job.id}
        job={job}
        active={job.id === activeJob.id}
        onSwipe={onSwipe}
        onDetails={() => router.push({ pathname: '/apply/[id]', params: { id: job.id } })}
      />) : <View style={styles.empty}>
        <View style={styles.emptyIcon}><Ionicons name="checkmark" size={31} color={colors.green} /></View>
        <Text style={styles.emptyTitle}>¡Estás al día!</Text>
        <Text style={styles.emptyText}>Has revisado toda esta selección. Recupera el feed para seguir probando.</Text>
        <PrimaryButton label="Recuperar ofertas" icon="refresh" onPress={resetFeed} />
      </View>}
    </View>
  </View>
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F4F4F4' },
  toolbar: { minHeight: 110, paddingHorizontal: 14, paddingBottom: 14, flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  toolbarSide: { width: 76, height: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  toolbarRight: { width: 70 },
  creditCount: { color: colors.text, fontSize: 16, fontWeight: '800', marginLeft: -5 },
  searchPill: { flex: 1, minWidth: 0, height: 58, paddingHorizontal: 15, borderRadius: 30, backgroundColor: '#E4E5E3', alignItems: 'center', justifyContent: 'center' },
  searchTitle: { width: '100%', textAlign: 'center', color: '#222625', fontSize: 14, fontWeight: '700' },
  searchLocation: { width: '100%', textAlign: 'center', color: '#7E817F', fontSize: 11, marginTop: 3 },
  filterButton: { position: 'relative' },
  filterBadge: { position: 'absolute', top: -12, right: -10, minWidth: 25, height: 25, paddingHorizontal: 6, borderRadius: 13, backgroundColor: colors.greenDark, alignItems: 'center', justifyContent: 'center' },
  filterBadgeText: { color: colors.white, fontWeight: '900', fontSize: 11 },
  deck: { flex: 1, minHeight: 480, marginHorizontal: 14, marginBottom: 10, position: 'relative' },
  empty: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: '#C8D5C6', borderRadius: 30, alignItems: 'center', justifyContent: 'center', padding: 30 },
  emptyIcon: { width: 66, height: 66, borderRadius: 20, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: colors.text, fontSize: 24, fontWeight: '900', marginTop: 18 },
  emptyText: { color: colors.textMuted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginVertical: 9, marginBottom: 20 },
})
