export type JobSource = 'InfoJobs' | 'Adzuna' | 'Jooble' | 'Empresa'
export type ApplyMode = 'direct' | 'questions' | 'external'
export type WorkMode = 'Remoto' | 'Híbrido' | 'Presencial'
export type ApplicationStatus = 'Preparando' | 'Aplicando' | 'Enviada' | 'Vista' | 'Entrevista' | 'Pendiente' | 'Error'
export type ApplyProvider = 'greenhouse' | 'lever' | 'email' | 'infojobs' | 'external'

export interface ApplicationQuestion {
  id: string
  label: string
  kind: 'choice' | 'text'
  options?: Array<{ id: string; label: string }>
}

export interface Job {
  id: string
  externalId?: string
  title: string
  company: string
  companyInitials: string
  logoColor: string
  location: string
  workMode: WorkMode
  salary: string
  contract: string
  experience: string
  description: string
  requirements: string[]
  niceToHave: string[]
  source: JobSource
  applyMode: ApplyMode
  easyApply?: boolean
  applyProvider?: ApplyProvider
  posted: string
  applicants: number
  verified: boolean
  featured?: boolean
  applyUrl?: string
  applicationQuestions?: ApplicationQuestion[]
}

export interface Profile {
  name: string
  role: string
  location: string
  email: string
  phone: string
  linkedinUrl?: string
  portfolioUrl?: string
  skills: string[]
  workModes: WorkMode[]
  minSalary: number
  resumeName: string
  resumeSize?: string
  resumeUri?: string
  resumeMimeType?: string
  infoJobsConnected: boolean
}

export interface Application {
  id: string
  jobId: string
  job: Job
  appliedAt: string
  status: ApplicationStatus
  method: string
  actionUrl?: string
  errorMessage?: string
  statusMessage?: string
}

export interface ApplyOutcome {
  status: 'queued' | 'sent' | 'action_required' | 'failed'
  message: string
  actionUrl?: string
  externalReference?: string
}

export interface ApplicationUpdate {
  jobId: string
  status: ApplicationStatus
  message?: string
  actionUrl?: string
}
