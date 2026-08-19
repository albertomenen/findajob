const input = await new Promise((resolve) => {
  let value = ''
  process.stdin.on('data', (chunk) => { value += chunk })
  process.stdin.on('end', () => resolve(value))
})

const jobs = JSON.parse(input)
const forms = []
const failures = []

for (let index = 0; index < jobs.length; index += 10) {
  const rows = await Promise.all(jobs.slice(index, index + 10).map(async (job) => {
    const [, board, id] = job.external_id.split(':')
    try {
      const response = await fetch(
        `https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${id}?questions=true`,
        { signal: AbortSignal.timeout(8_000) },
      )
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return { job, ...await response.json() }
    } catch (error) {
      failures.push({ company: job.company, id, error: String(error) })
      return null
    }
  }))
  forms.push(...rows.filter(Boolean))
  await new Promise((resolve) => setTimeout(resolve, 150))
}

const categories = [
  ['name', /first name|last name|full name|preferred name|nombre|apellido/i],
  ['email', /e-?mail|correo/i],
  ['phone', /phone|tel[eé]fono|mobile/i],
  ['resume', /resume|cv|curr[ií]cul/i],
  ['location', /location|city|country|ubicaci[oó]n|ciudad|pa[ií]s|address/i],
  ['linkedin', /linkedin/i],
  ['portfolio', /portfolio|website|github|sitio web/i],
  ['salary', /salary|compensation|salario|remuneraci/i],
  ['work_authorization', /right to work|authorized to work|work authorization|eligible to work|permiso de trabajo/i],
  ['sponsorship', /sponsor|visa|visado/i],
  ['relocation', /relocat|reubica/i],
  ['office_mode', /hybrid|office|on.?site|presencial|oficina|remote/i],
  ['languages', /english|spanish|french|german|language|idioma|ingl[eé]s|espa[nñ]ol|franc[eé]s|alem[aá]n/i],
  ['experience', /years?.*experience|experience.*years?|a[nñ]os.*experiencia|experiencia.*a[nñ]os|previously worked/i],
  ['motivation', /why.*(?:role|company|join)|motivat|cover letter|por qu[eé]/i],
  ['availability', /start date|notice period|availability|disponibilidad|incorporaci[oó]n/i],
  ['referral', /hear about|referred|referral|source|c[oó]mo.*conoc/i],
  ['privacy_consent', /consent|privacy|gdpr|data protection|protecci[oó]n de datos/i],
]

const stats = Object.fromEntries(categories.map(([key]) => [key, { forms: 0, required: 0, questions: 0 }]))
const custom = new Map()
let totalQuestions = 0
let totalRequired = 0
let formsWithCompliance = 0

for (const form of forms) {
  const seen = new Set()
  for (const question of form.questions ?? []) {
    totalQuestions += 1
    if (question.required) totalRequired += 1
    const label = String(question.label ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    const match = categories.find(([, pattern]) => pattern.test(label))
    if (match) {
      const [key] = match
      stats[key].questions += 1
      if (question.required) stats[key].required += 1
      seen.add(key)
      continue
    }

    const normalized = label.toLowerCase().replace(/[?.!,;:()]/g, '').replace(/\s+/g, ' ').trim()
    const item = custom.get(normalized) ?? { label, count: 0, required: 0 }
    item.count += 1
    if (question.required) item.required += 1
    custom.set(normalized, item)
  }
  for (const key of seen) stats[key].forms += 1
  if ((form.data_compliance ?? []).some((item) =>
    item.requires_consent || item.requires_processing_consent || item.requires_retention_consent
  )) formsWithCompliance += 1
}

const topCustom = [...custom.values()]
  .sort((left, right) => right.required - left.required || right.count - left.count)
  .slice(0, 40)

process.stdout.write(JSON.stringify({
  requested: jobs.length,
  analyzed: forms.length,
  failures,
  totalQuestions,
  totalRequired,
  averageQuestions: Number((totalQuestions / forms.length).toFixed(1)),
  averageRequired: Number((totalRequired / forms.length).toFixed(1)),
  formsWithCompliance,
  stats,
  topCustom,
}, null, 2))

