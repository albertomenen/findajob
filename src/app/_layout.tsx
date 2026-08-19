import 'react-native-gesture-handler'
import { router, Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AppProvider, useApp } from '@/context/AppContext'
import { addPushResponseListener, consumeInitialPushResponse } from '@/lib/pushNotifications'
import { colors } from '@/theme'

function Navigator() {
  const { hydrated } = useApp()
  useEffect(() => {
    const subscription = addPushResponseListener(() => router.push('/notifications'))
    void consumeInitialPushResponse().then((data) => {
      if (data) router.push('/notifications')
    })
    return () => subscription.remove()
  }, [])
  if (!hydrated) return <View style={styles.loading}><ActivityIndicator size="large" color={colors.green} /></View>

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="welcome" options={{ gestureEnabled: false }} />
        <Stack.Screen name="login" options={{ gestureEnabled: false }} />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
        <Stack.Screen name="apply/[id]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="notifications" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="universal-profile" options={{ animation: 'slide_from_right' }} />
      </Stack>
    </>
  )
}

export default function RootLayout() {
  return <SafeAreaProvider><AppProvider><Navigator /></AppProvider></SafeAreaProvider>
}

const styles = StyleSheet.create({ loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background } })
