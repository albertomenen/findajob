import { Ionicons } from '@expo/vector-icons'
import { StyleSheet, Text, View } from 'react-native'
import { colors } from '@/theme'

export function Brand({ compact = false }: { compact?: boolean }) {
  return <View style={styles.row}><View style={styles.mark}><Ionicons name="navigate" size={21} color={colors.white} /></View>{!compact && <Text style={styles.name}>Land<Text style={styles.accent}>eo</Text></Text>}</View>
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 40, height: 40, borderRadius: 13, borderBottomLeftRadius: 4, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  name: { color: colors.text, fontSize: 21, fontWeight: '900', letterSpacing: -1 },
  accent: { color: colors.green },
})
