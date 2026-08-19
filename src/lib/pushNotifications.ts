import Constants from 'expo-constants'
import { NativeModules, Platform } from 'react-native'

type NotificationsApi = typeof import('expo-notifications')
type NotificationSubscription = { remove: () => void }

let notificationsPromise: Promise<NotificationsApi | null> | null = null

function hasNativeNotifications() {
  const expoModules = (globalThis as typeof globalThis & {
    expo?: { modules?: Record<string, unknown> }
  }).expo?.modules
  const legacyConstants = NativeModules?.NativeUnimoduleProxy?.modulesConstants
  return Boolean(
    expoModules?.ExpoPushTokenManager ||
    legacyConstants?.ExpoPushTokenManager ||
    NativeModules?.ExpoPushTokenManager,
  )
}

function loadNotifications() {
  if (!hasNativeNotifications()) return Promise.resolve(null)
  if (!notificationsPromise) {
    notificationsPromise = import('expo-notifications')
      .then((notifications) => {
        notifications.setNotificationHandler({
          handleNotification: async () => ({
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: true,
          }),
        })
        return notifications
      })
      // Las instalaciones nativas anteriores a esta funcionalidad siguen
      // pudiendo usar el centro de notificaciones sincronizado con Supabase.
      .catch(() => null)
  }
  return notificationsPromise
}

export async function getLandeoPushToken() {
  if (Platform.OS === 'web') return null
  const Notifications = await loadNotifications()
  if (!Notifications) return null

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('applications', {
      name: 'Candidaturas',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 180, 250],
      lightColor: '#0D5C46',
    })
  }

  const current = await Notifications.getPermissionsAsync()
  const permission = current.status === 'granted' ? current : await Notifications.requestPermissionsAsync()
  if (permission.status !== 'granted') return null

  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId
  if (!projectId) return null

  const token = await Notifications.getExpoPushTokenAsync({ projectId })
  return {
    token: token.data,
    platform: Platform.OS as 'ios' | 'android',
    deviceName: undefined,
  }
}

export function addPushResponseListener(handler: (data: Record<string, unknown>) => void) {
  let active = true
  let subscription: NotificationSubscription | undefined
  void loadNotifications().then((Notifications) => {
    if (!Notifications || !active) return
    subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      handler(response.notification.request.content.data ?? {})
    })
  })
  return {
    remove: () => {
      active = false
      subscription?.remove()
    },
  }
}

export async function consumeInitialPushResponse() {
  const Notifications = await loadNotifications()
  if (!Notifications) return null
  const response = await Notifications.getLastNotificationResponseAsync()
  if (!response) return null

  await Notifications.clearLastNotificationResponseAsync()
  return response.notification.request.content.data ?? {}
}
