import { useState } from 'react'
import { Ionicons } from '@expo/vector-icons'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { formatCurrency, t } from '@/i18n'
import { colors, radius, shadow } from '@/theme'

const salaryOptions = [0, 28000, 32000, 36000, 40000, 45000, 50000, 55000, 60000, 70000, 80000, 90000, 100000, 120000, 150000]

export function SalaryPicker({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [open, setOpen] = useState(false)
  const insets = useSafeAreaInsets()

  const choose = (amount: number) => {
    onChange(amount)
    setOpen(false)
  }

  return <>
    <View>
      <Text style={styles.label}>{t('Salario mínimo deseado')}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Seleccionar salario')} style={styles.select} onPress={() => setOpen(true)}>
        <View><Text style={styles.value}>{formatCurrency(value)}</Text><Text style={styles.hint}>{t('Salario bruto anual')}</Text></View>
        <Ionicons name="chevron-down" size={19} color={colors.greenDark} />
      </Pressable>
    </View>

    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
      <View style={styles.modalRoot}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 18) }]}>
          <View style={styles.handle} />
          <View style={styles.header}><View style={styles.headerCopy}><Text style={styles.title}>{t('Salario mínimo deseado')}</Text><Text style={styles.description}>{t('Elige el mínimo que quieres considerar. Podrás cambiarlo después desde tu perfil.')}</Text></View><Pressable accessibilityLabel={t('Cerrar')} hitSlop={10} onPress={() => setOpen(false)}><Ionicons name="close" size={22} color={colors.text} /></Pressable></View>
          <ScrollView style={styles.options} showsVerticalScrollIndicator={false}>
            {salaryOptions.map((amount) => {
              const selected = value === amount
              return <Pressable key={amount} onPress={() => choose(amount)} style={[styles.option, selected && styles.optionSelected]}><Text style={[styles.optionText, selected && styles.optionTextSelected]}>{formatCurrency(amount)}</Text>{selected && <Ionicons name="checkmark-circle" size={20} color={colors.green} />}</Pressable>
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>
}

const styles = StyleSheet.create({
  label: { color: '#40574C', fontWeight: '800', fontSize: 12, marginBottom: 7 },
  select: { minHeight: 58, paddingHorizontal: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: '#FAFCF9', borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { color: colors.text, fontSize: 15, fontWeight: '900' },
  hint: { color: colors.textMuted, fontSize: 9, marginTop: 2 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', inset: 0, backgroundColor: 'rgba(13, 24, 17, .42)' },
  sheet: { maxHeight: '76%', paddingHorizontal: 20, paddingTop: 10, backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, ...shadow },
  handle: { width: 42, height: 5, alignSelf: 'center', borderRadius: 3, backgroundColor: '#D2D9D2', marginBottom: 18 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingBottom: 15 },
  headerCopy: { flex: 1 },
  title: { color: colors.text, fontSize: 22, fontWeight: '900', letterSpacing: -.6 },
  description: { color: colors.textMuted, fontSize: 11, lineHeight: 17, marginTop: 5 },
  options: { borderTopWidth: 1, borderTopColor: colors.line },
  option: { minHeight: 51, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: colors.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  optionSelected: { backgroundColor: '#F0F7ED', borderRadius: radius.sm },
  optionText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  optionTextSelected: { color: colors.greenDark, fontWeight: '900' },
})
