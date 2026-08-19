export type JobSource = 'InfoJobs' | 'Adzuna' | 'Jooble' | 'Empresa'
export type ApplyMode = 'direct' | 'questions' | 'external'
export type WorkMode = 'Remoto' | 'Híbrido' | 'Presencial'
export type ApplicationStatus = 'Preparando' | 'En cola' | 'Aplicando' | 'Enviada' | 'Vista' | 'Entrevista' | 'Necesita tu acción' | 'Pendiente' | 'Error'
export type ApplyProvider = 'greenhouse' | 'lever' | 'email' | 'infojobs' | 'external'
export type ApplyCapability = 'automatic' | 'assisted' | 'external'

export interface OnboardingAnswers {
  jobSearchStatus: string
  jobPriorities: string[]
  triedJobApps: string
  jobCategory: string
  jobSpecialties: string[]
  experienceLevel: string
  primaryGoal: string
  jobDeadline: string
  biggestBlocker: string
  desiredOutcome: string
  referralSource: string
}

export interface ApplicationQuestion {
  id: string
  label: string
  kind: 'choice' | 'text'
  options?: Array<{ id: string; label: string }>
}

export interface CandidateLanguage {
  language: string
  level: 'Básico' | 'Intermedio' | 'Avanzado' | 'Nativo'
}

export type VisaRequirement = 'No necesito visado' | 'Lo necesito ahora' | 'Podría necesitarlo en el futuro'
export type UniversityAgreement = 'Sí' | 'No' | 'No aplica'

export interface UniversalCandidateProfile {
  version: 1
  firstName: string
  lastName: string
  addressLine: string
  city: string
  country: string
  postalCode: string
  githubUrl: string
  websiteUrl: string
  salaryCurrency: string
  availability: string
  noticePeriod: string
  workAuthorizationCountries: string[]
  visaRequirement: VisaRequirement
  willingToRelocate: boolean
  languages: CandidateLanguage[]
  lastCompany: string
  lastTitle: string
  yearsExperience: number
  generalMotivation: string
  openToInternship: boolean
  universityAgreement: UniversityAgreement
  privacyConsent: boolean
  automaticApplicationConsent: boolean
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
  applyCapability?: ApplyCapability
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
  maxSalary?: number
  resumeName: string
  resumeSize?: string
  resumeUri?: string
  resumeMimeType?: string
  coverLetterName?: string
  coverLetterSize?: string
  coverLetterUri?: string
  coverLetterMimeType?: string
  infoJobsConnected: boolean
  onboardingAnswers?: OnboardingAnswers
  universalProfile?: UniversalCandidateProfile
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

export interface AppNotification {
  id: string
  applicationId: string
  eventType: string
  message: string
  createdAt: string
  read: boolean
  jobTitle?: string
  company?: string
  actionUrl?: string
}
