import Slider from '@react-native-community/slider'
import { StyleSheet, Text, View } from 'react-native'
import { formatCurrency, t } from '@/i18n'
import { colors } from '@/theme'

const FLOOR = 15_000
const CEILING = 250_000
const STEP = 5_000

export function SalaryRangeSlider({ minimum, maximum, onMinimumChange, onMaximumChange }: {
  minimum: number
  maximum: number
  onMinimumChange: (value: number) => void
  onMaximumChange: (value: number) => void
}) {
  return <View style={styles.root}>
    <SalaryControl
      label={t('Salario mínimo')}
      value={minimum}
      onChange={(value) => {
        onMinimumChange(value)
        if (value >= maximum) onMaximumChange(Math.min(CEILING, value + STEP))
      }}
    />
    <SalaryControl
      label={t('Salario máximo')}
      value={maximum}
      onChange={(value) => {
        onMaximumChange(value)
        if (value <= minimum) onMinimumChange(Math.max(FLOOR, value - STEP))
      }}
    />
    <Text style={styles.note}>{t('Salario bruto anual en euros. Podrás cambiarlo cuando quieras.')}</Text>
  </View>
}

function SalaryControl({ label, value, onChange }: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  return <View style={styles.control}>
    <Text style={styles.label}>{label}</Text>
    <Text style={styles.value}>{formatCurrency(value)}</Text>
    <Slider
      accessibilityLabel={label}
      minimumValue={FLOOR}
      maximumValue={CEILING}
      step={STEP}
      value={value}
      onValueChange={onChange}
      minimumTrackTintColor={colors.greenDark}
      maximumTrackTintColor="#DDE5E0"
      thumbTintColor={colors.greenDark}
    />
    <View style={styles.bounds}><Text style={styles.bound}>{formatCurrency(FLOOR)}</Text><Text style={styles.bound}>{formatCurrency(CEILING)}</Text></View>
  </View>
}

const styles = StyleSheet.create({
  root: { gap: 28, paddingTop: 18 },
  control: { gap: 8 },
  label: { color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  value: { color: colors.greenDark, fontSize: 31, lineHeight: 38, fontWeight: '900', textAlign: 'center', letterSpacing: -1 },
  bounds: { paddingHorizontal: 8, flexDirection: 'row', justifyContent: 'space-between' },
  bound: { color: colors.textMuted, fontSize: 11 },
  note: { color: colors.textMuted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
})
