import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { demoProfile, jobs as demoJobs } from '@/data/jobs'
import { backendEnabled, confirmManualApplication, loadApplicationNotifications, loadApplicationUpdates, loadJobCatalog, loadOnboardedProfile, markApplicationNotificationsRead, recordSwipe, registerPushToken, submitJobApplication, syncProfile } from '@/lib/backend'
import { getLandeoPushToken } from '@/lib/pushNotifications'
import type { AppNotification, Application, ApplyOutcome, Job, Profile } from '@/types'
import { formatShortDate } from '@/i18n'

interface StoredState {
  introSeen: boolean
  onboarded: boolean
  onboardingVersion: number
  profile: Profile
  seen: string[]
  saved: string[]
  applications: Application[]
  notifications: AppNotification[]
}

interface AppContextValue extends StoredState {
  hydrated: boolean
  catalog: Job[]
  backendEnabled: boolean
  completeIntro: () => void
  completeOnboarding: (profile: Profile) => Promise<void>
  restoreOnboarding: () => Promise<boolean>
  passJob: (jobId: string) => void
  toggleSaved: (jobId: string) => void
  applyToJob: (job: Job, answers?: Record<string, string>) => Promise<ApplyOutcome>
  updateProfile: (profile: Profile) => void
  saveProfile: (profile: Profile) => Promise<void>
  getJobById: (jobId?: string) => Job | undefined
  refreshJobs: () => Promise<void>
  resetFeed: () => void
  restartDemo: () => void
  unreadNotifications: number
  refreshNotifications: () => Promise<void>
  markNotificationsRead: () => Promise<void>
  confirmApplicationSent: (jobId: string) => Promise<boolean>
}

const STORAGE_KEY = 'sproutes:mobile-state:v2'
const initialState: StoredState = { introSeen: false, onboarded: false, onboardingVersion: 0, profile: demoProfile, seen: [], saved: [], applications: [], notifications: [] }
const AppContext = createContext<AppContextValue | null>(null)

function applicationMethod(job: Job) {
  if (job.applyCapability === 'automatic' && job.applyProvider) return `Envío automático · ${job.applyProvider === 'email' ? 'Email verificado' : 'InfoJobs'}`
  if (job.applyCapability === 'assisted' && job.applyProvider) return `Solicitud asistida · ${job.applyProvider === 'greenhouse' ? 'Greenhouse' : 'Lever'}`
  if (job.source === 'InfoJobs') return 'InfoJobs'
  if (job.applyMode === 'external') return 'Web de empresa'
  if (job.applyMode === 'questions') return 'Solicitud asistida'
  return 'Envío directo'
}

export function AppProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState(initialState)
  const [catalog, setCatalog] = useState<Job[]>(demoJobs)
  const [hydrated, setHydrated] = useState(false)

  const refreshJobs = useCallback(async () => {
    const nextJobs = await loadJobCatalog()
    setCatalog(nextJobs)
  }, [])

  const refreshNotifications = useCallback(async () => {
    if (!backendEnabled) return
    const notifications = await loadApplicationNotifications()
    setState((current) => ({ ...current, notifications }))
  }, [])

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(STORAGE_KEY).then((value) => value && setState({ ...initialState, ...JSON.parse(value) })),
      refreshJobs(),
    ]).finally(() => setHydrated(true))
  }, [refreshJobs])

  useEffect(() => {
    if (hydrated) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => undefined)
  }, [hydrated, state])

  useEffect(() => {
    if (!hydrated || !state.onboarded || !backendEnabled) return
    const refresh = () => Promise.all([loadApplicationUpdates(), loadApplicationNotifications()]).then(([updates, notifications]) => {
      const byJob = new Map(updates.map((update) => [update.jobId, update]))
      setState((current) => ({
        ...current,
        notifications,
        applications: current.applications.map((application) => {
          const update = byJob.get(application.jobId)
          return update ? {
            ...application,
            status: update.status,
            statusMessage: update.message,
            errorMessage: update.status === 'Error' ? update.message : undefined,
            actionUrl: update.actionUrl,
          } : application
        }),
      }))
    }).catch(() => undefined)
    refresh()
    const timer = setInterval(refresh, 15_000)
    return () => clearInterval(timer)
  }, [hydrated, state.onboarded])

  useEffect(() => {
    if (!hydrated || !state.onboarded || !backendEnabled) return
    getLandeoPushToken()
      .then((result) => result && registerPushToken(result.token, result.platform, result.deviceName))
      .catch(() => undefined)
  }, [hydrated, state.onboarded])

  const completeOnboarding = useCallback(async (profile: Profile) => {
    await syncProfile(profile)
    setState((current) => ({ ...current, onboarded: true, onboardingVersion: 1, profile }))
  }, [])

  const restoreOnboarding = useCallback(async () => {
    const profile = await loadOnboardedProfile()
    if (!profile) return false
    setState((current) => ({ ...current, onboarded: true, onboardingVersion: 1, profile }))
    return true
  }, [])

  const completeIntro = useCallback(() => {
    setState((current) => ({ ...current, introSeen: true }))
  }, [])

  const passJob = useCallback((jobId: string) => {
    setState((current) => ({ ...current, seen: current.seen.includes(jobId) ? current.seen : [...current.seen, jobId] }))
    recordSwipe(jobId, 'left').catch(() => undefined)
  }, [])

  const toggleSaved = useCallback((jobId: string) => {
    setState((current) => ({ ...current, saved: current.saved.includes(jobId) ? current.saved.filter((id) => id !== jobId) : [...current.saved, jobId] }))
    recordSwipe(jobId, 'save').catch(() => undefined)
  }, [])

  const applyToJob = useCallback(async (job: Job, answers: Record<string, string> = {}): Promise<ApplyOutcome> => {
    const localId = `application-${Date.now()}`
    const pending: Application = {
      id: localId,
      jobId: job.id,
      job,
      appliedAt: formatShortDate(new Date()),
      status: 'Preparando',
      method: applicationMethod(job),
    }

    setState((current) => {
      const exists = current.applications.some((application) => application.jobId === job.id)
      return {
        ...current,
        seen: current.seen.includes(job.id) ? current.seen : [...current.seen, job.id],
        applications: exists ? current.applications : [pending, ...current.applications],
      }
    })
    try {
      // El backend usa este swipe como consentimiento auditable antes de enviar.
      await recordSwipe(job.id, 'right')
      const outcome = await submitJobApplication(job, answers)
      setState((current) => ({
        ...current,
        applications: current.applications.map((application) => application.jobId === job.id ? {
          ...application,
          status: outcome.status === 'sent' ? 'Enviada' : outcome.status === 'queued' ? 'En cola' : outcome.status === 'failed' ? 'Error' : 'Necesita tu acción',
          actionUrl: outcome.actionUrl,
          statusMessage: outcome.message,
          errorMessage: outcome.status === 'failed' ? outcome.message : undefined,
        } : application),
      }))
      return outcome
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo procesar la candidatura.'
      setState((current) => ({ ...current, applications: current.applications.map((application) => application.jobId === job.id ? { ...application, status: 'Error', errorMessage: message } : application) }))
      return { status: 'failed', message }
    }
  }, [])

  const updateProfile = useCallback((profile: Profile) => {
    setState((current) => ({ ...current, profile }))
    syncProfile(profile).catch(() => undefined)
  }, [])

  const saveProfile = useCallback(async (profile: Profile) => {
    await syncProfile(profile)
    setState((current) => ({ ...current, profile }))
  }, [])

  const getJobById = useCallback((jobId?: string) => catalog.find((job) => job.id === jobId), [catalog])
  const resetFeed = useCallback(() => setState((current) => ({ ...current, seen: [] })), [])
  const restartDemo = useCallback(() => setState(initialState), [])
  const markNotificationsRead = useCallback(async () => {
    setState((current) => ({
      ...current,
      notifications: current.notifications.map((notification) => ({ ...notification, read: true })),
    }))
    await markApplicationNotificationsRead()
  }, [])
  const unreadNotifications = state.notifications.filter((notification) => !notification.read).length
  const confirmApplicationSent = useCallback(async (jobId: string) => {
    const confirmed = await confirmManualApplication(jobId)
    if (!confirmed) return false
    setState((current) => ({
      ...current,
      applications: current.applications.map((application) => application.jobId === jobId
        ? { ...application, status: 'Enviada', actionUrl: undefined, errorMessage: undefined, statusMessage: 'Candidatura completada en la web oficial.' }
        : application),
    }))
    await refreshNotifications()
    return true
  }, [refreshNotifications])

  const value = useMemo(() => ({ ...state, hydrated, catalog, backendEnabled, completeIntro, completeOnboarding, restoreOnboarding, passJob, toggleSaved, applyToJob, updateProfile, saveProfile, getJobById, refreshJobs, resetFeed, restartDemo, unreadNotifications, refreshNotifications, markNotificationsRead, confirmApplicationSent }), [state, hydrated, catalog, completeIntro, completeOnboarding, restoreOnboarding, passJob, toggleSaved, applyToJob, updateProfile, saveProfile, getJobById, refreshJobs, resetFeed, restartDemo, unreadNotifications, refreshNotifications, markNotificationsRead, confirmApplicationSent])
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}
