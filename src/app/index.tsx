import { Redirect } from 'expo-router'
import { useApp } from '@/context/AppContext'

export default function Index() {
  const { introSeen, onboarded, onboardingVersion } = useApp()
  if (onboarded && onboardingVersion >= 1) return <Redirect href="/(tabs)/discover" />
  return <Redirect href={introSeen ? '/login' : '/welcome'} />
}
