import { useCallback, useMemo, useState } from 'react'
import { router } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { Ionicons } from '@expo/vector-icons'
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SwipeJobCard } from '@/components/SwipeJobCard'
import { PrimaryButton } from '@/components/PrimaryButton'
import { useApp } from '@/context/AppContext'
import { calculateMatch } from '@/data/jobs'
import { t } from '@/i18n'
import { colors, shadow } from '@/theme'
import { isUniversalProfileReady } from '@/lib/universalProfile'
import type { WorkMode } from '@/types'

type WorkModeFilter = WorkMode | 'all'
const workModeOptions: Array<{ id: WorkModeFilter; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { id: 'all', label: 'Cualquiera', icon: 'apps-outline' },
  { id: 'Remoto', label: 'Remoto', icon: 'home-outline' },
  { id: 'Híbrido', label: 'Híbrido', icon: 'git-compare-outline' },
  { id: 'Presencial', label: 'Presencial', icon: 'business-outline' },
]

export default function DiscoverScreen() {
  const insets = useSafeAreaInsets()
  const { profile, seen, catalog, passJob, applyToJob, resetFeed } = useApp()
  const [easyApplyOnly, setEasyApplyOnly] = useState(true)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [workMode, setWorkMode] = useState<WorkModeFilter>('all')
  const [city, setCity] = useState('all')
  const [cityQuery, setCityQuery] = useState('')
  const cities = useMemo(() => Array.from(new Set(catalog.map((job) => job.location).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es')), [catalog])
  const visibleCities = useMemo(() => cities.filter((item) => item.toLocaleLowerCase('es').includes(cityQuery.trim().toLocaleLowerCase('es'))), [cities, cityQuery])
  const available = useMemo(
    () => catalog
      .filter((job) => !seen.includes(job.id)
        && (!easyApplyOnly || (job.easyApply && job.applyMode === 'direct'))
        && (workMode === 'all' || job.workMode === workMode)
        && (city === 'all' || job.location === city))
      .sort((a, b) => Number(b.easyApply) - Number(a.easyApply) || calculateMatch(b, profile) - calculateMatch(a, profile)),
    [catalog, city, easyApplyOnly, profile, seen, workMode],
  )
  const activeJob = available[0]
  const activeFilterCount = Number(easyApplyOnly) + Number(workMode !== 'all') + Number(city !== 'all')
  const locationLabel = city === 'all' ? profile.location || t('España') : city
  const modeLabel = workMode === 'all' ? t('Cualquier modalidad') : t(workMode)
  const hasPlaceFilter = workMode !== 'all' || city !== 'all'

  const resetFilters = () => {
    setEasyApplyOnly(false)
    setWorkMode('all')
    setCity('all')
    setCityQuery('')
  }

  const onSwipe = useCallback((direction: 'left' | 'right') => {
    if (!activeJob) return
    Haptics.impactAsync(direction === 'right' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light)
    if (direction === 'left') passJob(activeJob.id)
    else if (activeJob.applyMode === 'direct' && !isUniversalProfileReady(profile)) Alert.alert(
      t('Completa tu perfil universal'),
      t('Necesitamos tus datos y autorización antes de poder enviar candidaturas automáticamente.'),
      [{ text: t('Ahora no'), style: 'cancel' }, { text: t('Completar perfil'), onPress: () => router.push('/universal-profile') }],
    )
    else if (activeJob.applyMode === 'direct') applyToJob(activeJob)
    else router.push({ pathname: '/apply/[id]', params: { id: activeJob.id } })
  }, [activeJob, applyToJob, passJob, profile])

  return <View style={styles.screen}>
    <View style={[styles.toolbar, { paddingTop: Math.max(insets.top, 10) + 6 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Abrir filtros')} onPress={() => setFiltersOpen(true)} style={styles.searchPill}>
        <Text numberOfLines={1} style={styles.searchTitle}>{profile.role || t('Puesto deseado')}</Text>
        <Text numberOfLines={1} style={styles.searchLocation}>{locationLabel} · {modeLabel}</Text>
      </Pressable>

      <View style={[styles.toolbarSide, styles.toolbarRight]}>
        <Pressable hitSlop={8}><Ionicons name="time-outline" size={28} color={colors.text} /></Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Abrir filtros')}
          hitSlop={8}
          style={[styles.filterButton, activeFilterCount > 0 && styles.filterButtonActive]}
          onPress={() => setFiltersOpen(true)}
        >
          <Ionicons name="filter-outline" size={27} color={colors.text} />
          {activeFilterCount > 0 && <View style={styles.filterBadge}><Text style={styles.filterBadgeText}>{activeFilterCount}</Text></View>}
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
        <Text style={styles.emptyTitle}>{t('¡Estás al día!')}</Text>
        <Text style={styles.emptyText}>{t(hasPlaceFilter ? 'No encontramos ofertas con estos filtros. Prueba otra ciudad o modalidad.' : easyApplyOnly ? 'No quedan ofertas con envío automático. Puedes mostrar también candidaturas asistidas y ofertas web.' : 'Has revisado toda esta selección. Recupera el feed para seguir probando.')}</Text>
        {hasPlaceFilter && <PrimaryButton label={t('Cambiar filtros')} icon="options-outline" onPress={() => setFiltersOpen(true)} style={styles.emptyAction} />}
        {!hasPlaceFilter && easyApplyOnly && <PrimaryButton label={t('Mostrar candidaturas asistidas')} icon="person-outline" onPress={() => setEasyApplyOnly(false)} style={styles.emptyAction} />}
        <PrimaryButton label={t('Recuperar ofertas')} icon="refresh" onPress={resetFeed} />
      </View>}
    </View>

    <Modal visible={filtersOpen} transparent animationType="slide" onRequestClose={() => setFiltersOpen(false)}>
      <View style={styles.modalRoot}>
        <Pressable accessibilityLabel={t('Cerrar filtros')} style={styles.backdrop} onPress={() => setFiltersOpen(false)} />
        <View style={[styles.filterSheet, { paddingBottom: Math.max(insets.bottom, 18) }]}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}><View><Text style={styles.sheetTitle}>{t('Filtros')}</Text><Text style={styles.sheetSubtitle}>{t('Elige dónde y cómo quieres trabajar.')}</Text></View><Pressable hitSlop={10} onPress={() => setFiltersOpen(false)} style={styles.closeButton}><Ionicons name="close" size={22} color={colors.text} /></Pressable></View>
          <ScrollView contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={styles.filterLabel}>{t('Modalidad')}</Text>
            <View style={styles.modeGrid}>{workModeOptions.map((option) => { const selected = workMode === option.id; return <Pressable key={option.id} onPress={() => setWorkMode(option.id)} style={[styles.modeOption, selected && styles.optionSelected]}><Ionicons name={option.icon} size={19} color={selected ? colors.greenDark : colors.textMuted} /><Text style={[styles.optionText, selected && styles.optionTextSelected]}>{t(option.label)}</Text>{selected && <Ionicons name="checkmark-circle" size={18} color={colors.green} />}</Pressable> })}</View>

            <Text style={styles.filterLabel}>{t('Ciudad')}</Text>
            <View style={styles.citySearch}><Ionicons name="search" size={18} color={colors.textMuted} /><TextInput value={cityQuery} onChangeText={setCityQuery} placeholder={t('Buscar ciudad')} placeholderTextColor="#929B95" style={styles.cityInput} /></View>
            <View style={styles.cityGrid}>
              {!cityQuery.trim() && <FilterChip label={t('Todas las ciudades')} selected={city === 'all'} onPress={() => setCity('all')} />}
              {visibleCities.map((item) => <FilterChip key={item} label={item} selected={city === item} onPress={() => setCity(item)} />)}
            </View>

            <Text style={styles.filterLabel}>{t('Tipo de candidatura')}</Text>
            <Pressable onPress={() => setEasyApplyOnly((current) => !current)} style={[styles.easyApplyOption, easyApplyOnly && styles.optionSelected]}><View style={styles.easyApplyCopy}><View style={[styles.easyApplyIcon, easyApplyOnly && styles.easyApplyIconActive]}><Ionicons name="send" size={18} color={easyApplyOnly ? colors.white : colors.greenDark} /></View><View><Text style={[styles.optionText, easyApplyOnly && styles.optionTextSelected]}>{t('Solo envío automático')}</Text><Text style={styles.optionCaption}>{t('Muestra únicamente candidaturas que Landeo puede enviar y confirmar sin salir de la app.')}</Text></View></View><Ionicons name={easyApplyOnly ? 'checkbox' : 'square-outline'} size={24} color={easyApplyOnly ? colors.green : colors.textMuted} /></Pressable>
          </ScrollView>
          <View style={styles.sheetFooter}><Pressable onPress={resetFilters} style={styles.resetButton}><Text style={styles.resetText}>{t('Restablecer')}</Text></Pressable><Pressable onPress={() => setFiltersOpen(false)} style={styles.showButton}><Text style={styles.showButtonText}>{t('Ver {count} ofertas', { count: available.length })}</Text></Pressable></View>
        </View>
      </View>
    </Modal>
  </View>
}

function FilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.cityChip, selected && styles.cityChipSelected]}><Ionicons name={selected ? 'checkmark' : 'location-outline'} size={15} color={selected ? colors.white : colors.greenDark} /><Text style={[styles.cityChipText, selected && styles.cityChipTextSelected]}>{label}</Text></Pressable>
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F4F4F4' },
  toolbar: { minHeight: 110, paddingHorizontal: 14, paddingBottom: 14, flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  toolbarSide: { height: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  toolbarRight: { width: 70 },
  searchPill: { flex: 1, minWidth: 0, height: 58, paddingHorizontal: 15, borderRadius: 30, backgroundColor: '#E4E5E3', alignItems: 'center', justifyContent: 'center' },
  searchTitle: { width: '100%', textAlign: 'center', color: '#222625', fontSize: 14, fontWeight: '700' },
  searchLocation: { width: '100%', textAlign: 'center', color: '#7E817F', fontSize: 11, marginTop: 3 },
  filterButton: { position: 'relative' },
  filterButtonActive: { opacity: 1 },
  filterBadge: { position: 'absolute', top: -12, right: -10, minWidth: 25, height: 25, paddingHorizontal: 6, borderRadius: 13, backgroundColor: colors.greenDark, alignItems: 'center', justifyContent: 'center' },
  filterBadgeText: { color: colors.white, fontWeight: '900', fontSize: 11 },
  deck: { flex: 1, minHeight: 480, marginHorizontal: 14, marginBottom: 10, position: 'relative' },
  empty: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: '#C8D5C6', borderRadius: 30, alignItems: 'center', justifyContent: 'center', padding: 30 },
  emptyIcon: { width: 66, height: 66, borderRadius: 20, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: colors.text, fontSize: 24, fontWeight: '900', marginTop: 18 },
  emptyText: { color: colors.textMuted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginVertical: 9, marginBottom: 20 },
  emptyAction: { marginBottom: 10 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(13, 25, 18, .46)' },
  filterSheet: { maxHeight: '88%', paddingTop: 9, backgroundColor: '#F8F9F7', borderTopLeftRadius: 30, borderTopRightRadius: 30, ...shadow },
  sheetHandle: { width: 42, height: 5, alignSelf: 'center', borderRadius: 3, backgroundColor: '#CCD2CE', marginBottom: 13 },
  sheetHeader: { paddingHorizontal: 22, paddingBottom: 17, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: colors.line },
  sheetTitle: { color: colors.text, fontSize: 27, lineHeight: 32, fontWeight: '900', letterSpacing: -.7 },
  sheetSubtitle: { color: colors.textMuted, fontSize: 12, marginTop: 3 },
  closeButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E8EBE8' },
  sheetContent: { paddingHorizontal: 22, paddingTop: 20, paddingBottom: 25 },
  filterLabel: { color: colors.text, fontSize: 13, fontWeight: '900', marginBottom: 11, marginTop: 4 },
  modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 24 },
  modeOption: { width: '48%', minHeight: 51, flexGrow: 1, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 8 },
  optionSelected: { borderColor: colors.green, backgroundColor: '#EDF5E9' },
  optionText: { flex: 1, color: colors.text, fontSize: 12, fontWeight: '800' },
  optionTextSelected: { color: colors.greenDark },
  citySearch: { height: 48, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 9 },
  cityInput: { flex: 1, height: '100%', color: colors.text, fontSize: 13 },
  cityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12, marginBottom: 25 },
  cityChip: { minHeight: 37, paddingHorizontal: 12, borderRadius: 19, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 6 },
  cityChipSelected: { borderColor: colors.greenDark, backgroundColor: colors.greenDark },
  cityChipText: { color: colors.text, fontSize: 11, fontWeight: '700' },
  cityChipTextSelected: { color: colors.white },
  easyApplyOption: { minHeight: 72, padding: 12, borderRadius: 17, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  easyApplyCopy: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 },
  easyApplyIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mint },
  easyApplyIconActive: { backgroundColor: colors.green },
  optionCaption: { maxWidth: 225, color: colors.textMuted, fontSize: 9, lineHeight: 13, marginTop: 3 },
  sheetFooter: { paddingHorizontal: 22, paddingTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: colors.line },
  resetButton: { height: 51, paddingHorizontal: 17, alignItems: 'center', justifyContent: 'center' },
  resetText: { color: colors.greenDark, fontSize: 12, fontWeight: '900', textDecorationLine: 'underline' },
  showButton: { flex: 1, height: 51, borderRadius: 26, backgroundColor: colors.greenDark, alignItems: 'center', justifyContent: 'center' },
  showButtonText: { color: colors.white, fontSize: 13, fontWeight: '900' },
})
