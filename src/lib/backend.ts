import type { ApplicationQuestion, ApplicationStatus, ApplicationUpdate, ApplyOutcome, ApplyProvider, Job, JobSource, Profile, WorkMode } from '@/types'
import * as WebBrowser from 'expo-web-browser'
import { jobs as demoJobs } from '@/data/jobs'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'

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
  const mode = row.apply_mode === 'questions' || row.apply_mode === 'external' ? row.apply_mode : 'direct'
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
    easyApply: metadata.easy_apply === true || row.source === 'InfoJobs' && mode !== 'external',
    applyProvider: typeof metadata.apply_provider === 'string' ? metadata.apply_provider as ApplyProvider : undefined,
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
    .select('id,external_id,source,company,title,summary,description,location,work_mode,salary_min,salary_max,contract_type,seniority,industry,apply_mode,published_at,metadata')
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
    ...(cvPath ? { cv_path: cvPath } : {}),
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
  return true
}

export async function recordSwipe(jobId: string, direction: 'left' | 'right' | 'save') {
  if (!supabase || !UUID_PATTERN.test(jobId)) return
  const user = await ensureUser()
  if (!user) return
  await supabase.from('swipes').upsert({ user_id: user.id, job_id: jobId, direction }, { onConflict: 'user_id,job_id' })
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
  if (value === 'processing' || value === 'queued') return 'Aplicando'
  if (value === 'action_required') return 'Pendiente'
  if (value === 'viewed') return 'Vista'
  if (value === 'interview') return 'Entrevista'
  return 'Error'
}

export async function loadApplicationUpdates(): Promise<ApplicationUpdate[]> {
  if (!supabase) return []
  const user = await ensureUser()
  if (!user) return []
  const { data, error } = await supabase
    .from('applications')
    .select('job_id,status,error_message,action_url,required_fields')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row) => {
    const fields = Array.isArray(row.required_fields) ? row.required_fields.filter((field): field is string => typeof field === 'string') : []
    return {
      jobId: row.job_id,
      status: applicationStatus(row.status),
      message: row.error_message || (fields.length ? `Necesitamos: ${fields.join(', ')}` : undefined),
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
