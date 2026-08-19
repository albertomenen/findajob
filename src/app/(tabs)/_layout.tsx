import { Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Platform } from 'react-native'
import { colors } from '@/theme'
import { t } from '@/i18n'

const icons: Record<string, keyof typeof Ionicons.glyphMap> = {
  discover: 'briefcase-outline',
  applications: 'grid-outline',
  emails: 'mail-outline',
  profile: 'person-outline',
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={({ route }) => ({
      headerShown: false,
      tabBarActiveTintColor: colors.greenDark,
      tabBarInactiveTintColor: '#898C8A',
      tabBarLabelStyle: { fontSize: 10, fontWeight: '800', paddingBottom: Platform.OS === 'android' ? 5 : 0 },
      tabBarStyle: { height: Platform.OS === 'ios' ? 88 : 70, paddingTop: 8, backgroundColor: '#F4F4F4', borderTopWidth: 0, elevation: 0 },
      tabBarIcon: ({ color, size, focused }) => {
        const icon = icons[route.name]
        const activeIcon = icon?.replace('-outline', '') as keyof typeof Ionicons.glyphMap
        return <Ionicons name={focused ? activeIcon : icon} size={Math.max(size, 25)} color={color} />
      },
    })}>
      <Tabs.Screen name="discover" options={{ title: t('Empleos') }} />
      <Tabs.Screen name="applications" options={{ title: t('Candidaturas') }} />
      <Tabs.Screen name="emails" options={{ title: t('Emails') }} />
      <Tabs.Screen name="profile" options={{ title: t('Perfil') }} />
      <Tabs.Screen name="saved" options={{ href: null }} />
    </Tabs>
  )
}
