import type { OnboardingAnswers } from '@/types'

export type ChoiceOption = {
  id: string
  label: string
  subtitle?: string
  icon: string
}

export const initialAnswers: OnboardingAnswers = {
  jobSearchStatus: '',
  jobPriorities: [],
  triedJobApps: '',
  jobCategory: '',
  jobSpecialties: [],
  experienceLevel: '',
  primaryGoal: '',
  jobDeadline: '',
  biggestBlocker: '',
  desiredOutcome: '',
  referralSource: '',
}

export const searchStatuses: ChoiceOption[] = [
  { id: 'actively-looking', label: 'Sí, estoy buscando activamente', subtitle: 'Quiero encontrar algo mejor cuanto antes.', icon: 'search' },
  { id: 'open', label: 'Estoy abierto a oportunidades', subtitle: 'Cambiaría por la oferta adecuada.', icon: 'sparkles' },
  { id: 'exploring', label: 'Solo estoy explorando', subtitle: 'Quiero entender qué opciones tengo.', icon: 'compass' },
]

export const priorities: ChoiceOption[] = [
  { id: 'challenge', label: 'Un reto profesional', icon: 'rocket' },
  { id: 'salary', label: 'Un salario mejor', icon: 'cash' },
  { id: 'flexibility', label: 'Flexibilidad', icon: 'time' },
  { id: 'benefits', label: 'Beneficios atractivos', icon: 'gift' },
  { id: 'culture', label: 'Una gran cultura', icon: 'people' },
  { id: 'stability', label: 'Estabilidad', icon: 'shield-checkmark' },
]

export const previousApps: ChoiceOption[] = [
  { id: 'yes', label: 'Sí, he probado varias', subtitle: 'LinkedIn, InfoJobs u otras apps.', icon: 'phone-portrait' },
  { id: 'one', label: 'Solo una o dos', subtitle: 'Pero todavía no he encontrado lo que busco.', icon: 'briefcase' },
  { id: 'no', label: 'No, esta es la primera', subtitle: 'Quiero empezar con un proceso sencillo.', icon: 'leaf' },
]

export const categories: ChoiceOption[] = [
  { id: 'software', label: 'Software Engineering', icon: 'code-slash' },
  { id: 'design', label: 'Diseño', icon: 'color-palette' },
  { id: 'data', label: 'Datos e IA', icon: 'analytics' },
  { id: 'security', label: 'Ciberseguridad', icon: 'shield-checkmark' },
  { id: 'product', label: 'Producto', icon: 'cube' },
  { id: 'finance', label: 'Finanzas', icon: 'trending-up' },
  { id: 'consulting', label: 'Consultoría', icon: 'people' },
  { id: 'healthcare', label: 'Salud', icon: 'medkit' },
  { id: 'marketing', label: 'Marketing y ventas', icon: 'megaphone' },
  { id: 'operations', label: 'Operaciones', icon: 'settings' },
]

export const specialties: Record<string, string[]> = {
  software: ['Frontend', 'Backend', 'Full-stack', 'Mobile', 'DevOps / Cloud', 'QA Automation', 'Engineering Management'],
  design: ['Product Design', 'UX/UI', 'UX Research', 'Graphic Design', 'Motion Design', 'Design Systems'],
  data: ['Data Analyst', 'Data Scientist', 'Data Engineer', 'Machine Learning', 'Business Intelligence', 'AI Engineer'],
  security: ['Security Analyst', 'Cloud Security', 'Application Security', 'Pentesting', 'GRC', 'Security Engineering'],
  product: ['Product Manager', 'Product Owner', 'Growth Product', 'Technical Product Manager', 'Product Operations'],
  finance: ['Contabilidad', 'FP&A', 'Banca de inversión', 'Auditoría', 'Fintech', 'Risk & Compliance'],
  consulting: ['Estrategia', 'Tecnología', 'Operaciones', 'Transformación digital', 'People & Organization'],
  healthcare: ['Medicina', 'Enfermería', 'Biotecnología', 'Farmacia', 'HealthTech', 'Investigación clínica'],
  marketing: ['Growth', 'Performance Marketing', 'Content', 'Brand', 'Sales', 'Customer Success'],
  operations: ['Project Management', 'Supply Chain', 'People / HR', 'Legal', 'Customer Operations', 'Procurement'],
}

export const experienceLevels: ChoiceOption[] = [
  { id: 'internship', label: 'Prácticas', subtitle: 'Estoy empezando mi carrera.', icon: 'school' },
  { id: 'entry', label: 'Entry level', subtitle: 'Menos de 1 año.', icon: 'footsteps' },
  { id: 'junior', label: 'Junior', subtitle: '1–2 años de experiencia.', icon: 'trending-up' },
  { id: 'mid', label: 'Mid level', subtitle: '3–5 años de experiencia.', icon: 'bar-chart' },
  { id: 'senior', label: 'Senior', subtitle: '6–9 años de experiencia.', icon: 'ribbon' },
  { id: 'expert', label: 'Expert', subtitle: '10 años o más.', icon: 'trophy' },
]

export const primaryGoals: ChoiceOption[] = [
  { id: 'asap', label: 'Conseguir un empleo cuanto antes', icon: 'flash' },
  { id: 'money', label: 'Ganar más dinero', icon: 'cash' },
  { id: 'dream', label: 'Conseguir el trabajo de mis sueños', icon: 'star' },
]

export const deadlines: ChoiceOption[] = [
  { id: '1-month', label: 'En 1 mes', icon: 'flash' },
  { id: '3-months', label: 'En 3 meses', icon: 'calendar' },
  { id: '6-months', label: 'En 6 meses', icon: 'calendar-number' },
  { id: '12-months', label: 'En 12 meses', icon: 'hourglass' },
]

export const blockers: ChoiceOption[] = [
  { id: 'volume', label: 'No envío suficientes candidaturas', icon: 'send' },
  { id: 'interviews', label: 'No consigo entrevistas', icon: 'chatbubbles' },
  { id: 'not-ready', label: 'Todavía no me siento preparado', icon: 'hourglass' },
  { id: 'offers', label: 'No encuentro ofertas realmente buenas', icon: 'search' },
]

export const desiredOutcomes: ChoiceOption[] = [
  { id: 'money', label: 'Ganar bastante más dinero', icon: 'cash' },
  { id: 'family', label: 'Apoyar a mi familia', icon: 'heart' },
  { id: 'exciting', label: 'Encontrar un trabajo que me ilusione', icon: 'sparkles' },
  { id: 'time', label: 'Recuperar tiempo para mí', icon: 'time' },
]

export const referralSources: ChoiceOption[] = [
  { id: 'social', label: 'Redes sociales', icon: 'logo-instagram' },
  { id: 'influencer', label: 'Creador de contenido', icon: 'videocam' },
  { id: 'friend', label: 'Amigo o compañero', icon: 'people' },
  { id: 'search', label: 'Buscador', icon: 'search' },
  { id: 'advertisement', label: 'Anuncio', icon: 'megaphone' },
  { id: 'other', label: 'Otro', icon: 'ellipsis-horizontal' },
]

export const categoryLabel = (id: string) => categories.find((item) => item.id === id)?.label ?? ''
export const experienceLabel = (id: string) => experienceLevels.find((item) => item.id === id)?.label ?? ''
