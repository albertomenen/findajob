import AsyncStorage from '@react-native-async-storage/async-storage'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { demoProfile, jobs as demoJobs } from '@/data/jobs'
import { backendEnabled, loadApplicationUpdates, loadJobCatalog, recordSwipe, submitJobApplication, syncProfile } from '@/lib/backend'
import type { Application, ApplyOutcome, Job, Profile } from '@/types'

interface StoredState {
  onboarded: boolean
  profile: Profile
  seen: string[]
  saved: string[]
  applications: Application[]
}

interface AppContextValue extends StoredState {
  hydrated: boolean
  catalog: Job[]
  backendEnabled: boolean
  completeOnboarding: (profile: Profile) => Promise<void>
  passJob: (jobId: string) => void
  toggleSaved: (jobId: string) => void
  applyToJob: (job: Job, answers?: Record<string, string>) => Promise<ApplyOutcome>
  updateProfile: (profile: Profile) => void
  getJobById: (jobId?: string) => Job | undefined
  refreshJobs: () => Promise<void>
  resetFeed: () => void
  restartDemo: () => void
}

const STORAGE_KEY = 'sproutes:mobile-state:v2'
const initialState: StoredState = { onboarded: false, profile: demoProfile, seen: [], saved: [], applications: [] }
const AppContext = createContext<AppContextValue | null>(null)

function applicationMethod(job: Job) {
  if (job.easyApply && job.applyProvider) return `Easy Apply · ${job.applyProvider === 'greenhouse' ? 'Greenhouse' : job.applyProvider === 'lever' ? 'Lever' : job.applyProvider}`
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
    const refresh = () => loadApplicationUpdates().then((updates) => {
      if (!updates.length) return
      const byJob = new Map(updates.map((update) => [update.jobId, update]))
      setState((current) => ({
        ...current,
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

  const completeOnboarding = useCallback(async (profile: Profile) => {
    await syncProfile(profile)
    setState((current) => ({ ...current, onboarded: true, profile }))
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
      appliedAt: new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(new Date()),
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
    recordSwipe(job.id, 'right').catch(() => undefined)

    try {
      const outcome = await submitJobApplication(job, answers)
      setState((current) => ({
        ...current,
        applications: current.applications.map((application) => application.jobId === job.id ? {
          ...application,
          status: outcome.status === 'sent' ? 'Enviada' : outcome.status === 'queued' ? 'Aplicando' : outcome.status === 'failed' ? 'Error' : 'Pendiente',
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

  const getJobById = useCallback((jobId?: string) => catalog.find((job) => job.id === jobId), [catalog])
  const resetFeed = useCallback(() => setState((current) => ({ ...current, seen: [] })), [])
  const restartDemo = useCallback(() => setState(initialState), [])

  const value = useMemo(() => ({ ...state, hydrated, catalog, backendEnabled, completeOnboarding, passJob, toggleSaved, applyToJob, updateProfile, getJobById, refreshJobs, resetFeed, restartDemo }), [state, hydrated, catalog, completeOnboarding, passJob, toggleSaved, applyToJob, updateProfile, getJobById, refreshJobs, resetFeed, restartDemo])
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}
