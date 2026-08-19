import type { AppNotification, ApplicationQuestion, ApplicationStatus, ApplicationUpdate, ApplyOutcome, ApplyProvider, Job, JobSource, OnboardingAnswers, Profile, WorkMode } from '@/types'
import * as WebBrowser from 'expo-web-browser'
import { jobs as demoJobs } from '@/data/jobs'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { normalizeUniversalProfile } from '@/lib/universalProfile'

type JobRow = {
  id: string
  external_id: string | null
  source: string
  company: string
  title: string
  summary: string
  description: string
  location: string
  work_mode: string | null
  salary_min: number | null
  salary_max: number | null
  contract_type: string | null
  seniority: string | null
  industry: string | null
  apply_mode: string | null
  published_at: string | null
  metadata: Record<string, unknown> | null
  application_capability: string | null
  application_provider: string | null
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

async function ensureUser() {
  if (!supabase) return null
  const { data: sessionData } = await supabase.auth.getSession()
  if (sessionData.session?.user) return sessionData.session.user

  const { data, error } = await supabase.auth.signInAnonymously()
  if (error) throw error
  return data.user
}

function textArray(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function workMode(value: string | null): WorkMode {
  if (value === 'Remoto' || value === 'Híbrido' || value === 'Presencial') return value
  return 'Presencial'
}

function initials(company: string) {
  return company.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'ES'
}

function salary(row: JobRow) {
  if (row.salary_min && row.salary_max) return `${Math.round(row.salary_min / 1000)}k – ${Math.round(row.salary_max / 1000)}k €`
  if (row.salary_min) return `Desde ${Math.round(row.salary_min / 1000)}k €`
  return 'Salario no indicado'
}

function relativeDate(value: string | null) {
  if (!value) return 'Reciente'
  const days = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000))
  if (days === 0) return 'Hoy'
  if (days === 1) return 'Ayer'
  return `Hace ${days} días`
}

function mapJob(row: JobRow): Job {
  const metadata = row.metadata ?? {}
  const capability = row.application_capability === 'automatic' || row.application_capability === 'assisted'
    ? row.application_capability
    : 'external'
  const mode = capability === 'automatic' ? 'direct' : capability === 'assisted' ? 'questions' : 'external'
  const provider = row.application_provider || (typeof metadata.apply_provider === 'string' ? metadata.apply_provider : 'external')
  return {
    id: row.id,
    externalId: row.external_id ?? undefined,
    title: row.title,
    company: row.company,
    companyInitials: initials(row.company),
    logoColor: typeof metadata.logo_color === 'string' ? metadata.logo_color : '#245C40',
    location: row.location,
    workMode: workMode(row.work_mode),
    salary: salary(row),
    contract: row.contract_type || 'No indicado',
    experience: row.seniority || 'No indicada',
    description: row.summary || row.description,
    requirements: textArray(metadata.requirements),
    niceToHave: textArray(metadata.nice_to_have).length ? textArray(metadata.nice_to_have) : [row.industry || 'Otros'],
    source: (['InfoJobs', 'Adzuna', 'Jooble', 'Empresa'].includes(row.source) ? row.source : 'Empresa') as JobSource,
    applyMode: mode,
    applyCapability: capability,
    easyApply: capability === 'automatic',
    applyProvider: provider as ApplyProvider,
    applyUrl: typeof metadata.canonical_apply_url === 'string' ? metadata.canonical_apply_url : typeof metadata.source_url === 'string' ? metadata.source_url : undefined,
    posted: relativeDate(row.published_at),
    applicants: typeof metadata.applicants === 'number' ? metadata.applicants : 0,
    verified: row.source === 'InfoJobs' || row.source === 'Empresa',
    featured: Boolean(metadata.featured),
    applicationQuestions: Array.isArray(metadata.application_questions) ? metadata.application_questions as ApplicationQuestion[] : [],
  }
}

export async function loadJobCatalog(): Promise<Job[]> {
  if (!supabase) return demoJobs
  const { data, error } = await supabase
    .from('jobs')
    .select('id,external_id,source,company,title,summary,description,location,work_mode,salary_min,salary_max,contract_type,seniority,industry,apply_mode,published_at,metadata,application_capability,application_provider')
    .eq('status', 'active')
    .order('published_at', { ascending: false })
    .limit(200)

  if (error || !data?.length) return demoJobs
  return (data as JobRow[]).map(mapJob)
}

export async function syncProfile(profile: Profile) {
  if (!supabase) return false
  const user = await ensureUser()
  if (!user) return false

  let cvPath: string | null = null
  if (profile.resumeUri) {
    const response = await fetch(profile.resumeUri)
    const file = await response.arrayBuffer()
    const extension = profile.resumeName.toLowerCase().endsWith('.docx') ? 'docx' : profile.resumeName.toLowerCase().endsWith('.doc') ? 'doc' : 'pdf'
    const contentType = profile.resumeMimeType || (extension === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : extension === 'doc' ? 'application/msword' : 'application/pdf')
    cvPath = `${user.id}/cv.${extension}`
    const { error } = await supabase.storage.from('cvs').upload(cvPath, file, { contentType, upsert: true })
    if (error) throw error
  }

  let coverLetterPath: string | null = null
  if (profile.coverLetterUri && profile.coverLetterName) {
    const response = await fetch(profile.coverLetterUri)
    const file = await response.arrayBuffer()
    const extension = profile.coverLetterName.toLowerCase().endsWith('.docx') ? 'docx' : profile.coverLetterName.toLowerCase().endsWith('.doc') ? 'doc' : 'pdf'
    const contentType = profile.coverLetterMimeType || (extension === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : extension === 'doc' ? 'application/msword' : 'application/pdf')
    coverLetterPath = `${user.id}/cover-letter.${extension}`
    const { error } = await supabase.storage.from('cvs').upload(coverLetterPath, file, { contentType, upsert: true })
    if (error) throw error
  }

  const universalProfile = normalizeUniversalProfile(profile)
  const now = new Date().toISOString()

  const { error } = await supabase.from('profiles').upsert({
    id: user.id,
    full_name: profile.name,
    email: profile.email,
    role: profile.role,
    location: profile.location,
    phone: profile.phone,
    linkedin_url: profile.linkedinUrl || null,
    portfolio_url: profile.portfolioUrl || null,
    skills: profile.skills,
    work_modes: profile.workModes,
    min_salary: profile.minSalary,
    max_salary: profile.maxSalary ?? null,
    universal_profile: universalProfile,
    universal_profile_completed_at: universalProfile.privacyConsent && universalProfile.automaticApplicationConsent ? now : null,
    privacy_consent_at: universalProfile.privacyConsent ? now : null,
    automatic_application_consent_at: universalProfile.automaticApplicationConsent ? now : null,
    onboarding_answers: profile.onboardingAnswers ?? {},
    onboarding_completed_at: profile.onboardingAnswers ? now : null,
    ...(cvPath ? { cv_path: cvPath } : {}),
    ...(coverLetterPath ? { cover_letter_path: coverLetterPath } : {}),
    updated_at: now,
  })
  if (error) throw error
  return true
}

export async function loadOnboardedProfile(): Promise<Profile | null> {
  if (!supabase) return null
  const { data: sessionData } = await supabase.auth.getSession()
  const user = sessionData.session?.user
  if (!user || user.is_anonymous) return null
  const { data, error } = await supabase
    .from('profiles')
    .select('full_name,email,role,location,phone,linkedin_url,portfolio_url,skills,work_modes,min_salary,max_salary,cv_path,cover_letter_path,universal_profile,onboarding_answers,onboarding_completed_at')
    .eq('id', user.id)
    .maybeSingle()
  if (error || !data?.onboarding_completed_at) return null
  const modes = Array.isArray(data.work_modes) ? data.work_modes.filter((value): value is WorkMode => value === 'Remoto' || value === 'Híbrido' || value === 'Presencial') : []
  return {
    name: data.full_name || '',
    email: data.email || user.email || '',
    role: data.role || '',
    location: data.location || 'España',
    phone: data.phone || '',
    linkedinUrl: data.linkedin_url || undefined,
    portfolioUrl: data.portfolio_url || undefined,
    skills: Array.isArray(data.skills) ? data.skills : [],
    workModes: modes,
    minSalary: data.min_salary || 0,
    maxSalary: data.max_salary || undefined,
    resumeName: typeof data.cv_path === 'string' ? data.cv_path.split('/').pop() || 'CV' : '',
    coverLetterName: typeof data.cover_letter_path === 'string' ? data.cover_letter_path.split('/').pop() || 'Carta de presentación' : undefined,
    infoJobsConnected: false,
    onboardingAnswers: (data.onboarding_answers ?? {}) as OnboardingAnswers,
    universalProfile: (data.universal_profile ?? undefined) as Profile['universalProfile'],
  }
}

export async function recordSwipe(jobId: string, direction: 'left' | 'right' | 'save') {
  if (!supabase || !UUID_PATTERN.test(jobId)) return
  const user = await ensureUser()
  if (!user) return
  const { error } = await supabase.from('swipes').upsert({ user_id: user.id, job_id: jobId, direction }, { onConflict: 'user_id,job_id' })
  if (error) throw error
}

export async function submitJobApplication(job: Job, answers: Record<string, string>): Promise<ApplyOutcome> {
  if (!supabase || !UUID_PATTERN.test(job.id)) {
    return job.applyMode === 'external'
      ? { status: 'action_required', message: 'Continúa la candidatura en la web de la empresa.', actionUrl: job.applyUrl }
      : { status: 'sent', message: 'Candidatura de demostración enviada.' }
  }

  await ensureUser()
  const { data, error } = await supabase.functions.invoke('submit-application', { body: { jobId: job.id, answers } })
  if (error) throw error
  return data as ApplyOutcome
}

function applicationStatus(value: string): ApplicationStatus {
  if (value === 'sent') return 'Enviada'
  if (value === 'queued') return 'En cola'
  if (value === 'processing') return 'Aplicando'
  if (value === 'action_required') return 'Necesita tu acción'
  if (value === 'viewed') return 'Vista'
  if (value === 'interview') return 'Entrevista'
  return 'Error'
}

export async function loadApplicationNotifications(): Promise<AppNotification[]> {
  if (!supabase) return []
  const user = await ensureUser()
  if (!user) return []
  const { data: events, error } = await supabase
    .from('application_events')
    .select('id,application_id,event_type,message,created_at,read_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100)
  if (error) throw error
  if (!events?.length) return []

  const visibleEvents = events.filter((event) => !['processing', 'email_processing'].includes(event.event_type))
  if (!visibleEvents.length) return []
  const applicationIds = [...new Set(visibleEvents.map((event) => event.application_id))]
  const { data: applications } = await supabase
    .from('applications')
    .select('id,job_id,action_url')
    .in('id', applicationIds)
  const applicationById = new Map((applications ?? []).map((application) => [application.id, application]))
  const jobIds = [...new Set((applications ?? []).map((application) => application.job_id))]
  const { data: jobs } = jobIds.length
    ? await supabase.from('jobs').select('id,title,company').in('id', jobIds)
    : { data: [] }
  const jobById = new Map((jobs ?? []).map((job) => [job.id, job]))

  return visibleEvents.map((event) => {
    const application = applicationById.get(event.application_id)
    const job = application ? jobById.get(application.job_id) : undefined
    return {
      id: event.id,
      applicationId: event.application_id,
      eventType: event.event_type,
      message: event.message,
      createdAt: event.created_at,
      read: Boolean(event.read_at),
      jobTitle: job?.title,
      company: job?.company,
      actionUrl: application?.action_url || undefined,
    }
  })
}

export async function markApplicationNotificationsRead() {
  if (!supabase) return false
  const user = await ensureUser()
  if (!user) return false
  const { error } = await supabase
    .from('application_events')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .is('read_at', null)
  if (error) throw error
  return true
}

export async function confirmManualApplication(jobId: string) {
  if (!supabase || !UUID_PATTERN.test(jobId)) return false
  await ensureUser()
  const { data, error } = await supabase.rpc('confirm_manual_application', { target_job_id: jobId })
  if (error) throw error
  return data === true
}

export async function registerPushToken(token: string, platform: 'ios' | 'android', deviceName?: string) {
  if (!supabase) return false
  const user = await ensureUser()
  if (!user || user.is_anonymous) return false
  const now = new Date().toISOString()
  const { error } = await supabase.from('push_tokens').upsert({
    user_id: user.id,
    expo_push_token: token,
    platform,
    device_name: deviceName ?? null,
    enabled: true,
    last_seen_at: now,
    updated_at: now,
  }, { onConflict: 'user_id,expo_push_token' })
  if (error) throw error
  return true
}

function deliveryMessage(value: string | null) {
  if (value === 'accepted') return 'El proveedor de correo aceptó la candidatura.'
  if (value === 'sent') return 'La candidatura salió del sistema de correo.'
  if (value === 'delivered') return 'La candidatura llegó al servidor de correo de la empresa.'
  if (value === 'delayed') return 'La entrega está tardando más de lo habitual.'
  if (value === 'bounced') return 'La empresa rechazó el correo; usa la web oficial.'
  if (value === 'complained') return 'La empresa marcó el correo como spam.'
  if (value === 'suppressed') return 'El proveedor bloqueó la entrega a esta dirección.'
  return undefined
}

export async function loadApplicationUpdates(): Promise<ApplicationUpdate[]> {
  if (!supabase) return []
  const user = await ensureUser()
  if (!user) return []
  const { data, error } = await supabase
    .from('applications')
    .select('job_id,status,error_message,action_url,required_fields,delivery_status')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row) => {
    const fields = Array.isArray(row.required_fields) ? row.required_fields.filter((field): field is string => typeof field === 'string') : []
    return {
      jobId: row.job_id,
      status: applicationStatus(row.status),
      message: row.error_message || (fields.length ? `Necesitamos: ${fields.join(', ')}` : deliveryMessage(row.delivery_status)),
      actionUrl: row.action_url || undefined,
    }
  })
}

export const backendEnabled = isSupabaseConfigured

export async function connectInfoJobs() {
  if (!supabase) throw new Error('Configura Supabase antes de conectar InfoJobs.')
  await ensureUser()
  const { data, error } = await supabase.functions.invoke('infojobs-oauth', { body: {} })
  if (error) throw error
  if (!data?.authorizationUrl) throw new Error('No se pudo iniciar la conexión con InfoJobs.')
  const result = await WebBrowser.openAuthSessionAsync(data.authorizationUrl, 'sproutes://infojobs-connected')
  if (result.type !== 'success') return false
  const callback = new URL(result.url)
  return callback.searchParams.get('success') === '1'
}
