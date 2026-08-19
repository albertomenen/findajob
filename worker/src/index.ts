import { createServer } from 'node:http'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { chromium, type Browser, type Locator, type Page } from 'playwright'

type Provider = 'greenhouse' | 'lever'

type ApplicationRow = {
  id: string
  user_id: string
  job_id: string
  cv_path: string
  answers: Record<string, unknown>
  attempt_count: number
}

type ProfileRow = {
  id: string
  full_name: string
  email: string | null
  phone: string | null
  linkedin_url: string | null
  portfolio_url: string | null
  min_salary: number | null
  cv_path: string | null
  cover_letter_path: string | null
  automatic_application_consent_at: string | null
  privacy_consent_at: string | null
  universal_profile: {
    addressLine?: string
    city?: string
    country?: string
    postalCode?: string
    githubUrl?: string
    websiteUrl?: string
    salaryCurrency?: string
    availability?: string
    noticePeriod?: string
    workAuthorizationCountries?: string[]
    visaRequirement?: string
    willingToRelocate?: boolean
    languages?: Array<{ language?: string; level?: string }>
    lastCompany?: string
    lastTitle?: string
    yearsExperience?: number
    generalMotivation?: string
    openToInternship?: boolean
    universityAgreement?: string
  } | null
}

type JobRow = { id: string; title: string; company: string }
type TargetRow = { job_id: string; mode: string; provider: Provider; apply_url: string }

const required = (name: string) => {
  const value = process.env[name]
  if (!value) throw new Error(`Falta ${name}`)
  return value
}

const supabase = createClient(required('SUPABASE_URL'), required('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
})
const workerId = process.env.WORKER_ID || `easy-apply-${randomUUID()}`
const dryRun = process.env.EASY_APPLY_DRY_RUN !== 'false'
const pollInterval = Math.max(1_000, Number(process.env.EASY_APPLY_POLL_INTERVAL_MS || 5_000))
const concurrency = Math.min(4, Math.max(1, Number(process.env.WORKER_CONCURRENCY || 2)))
const port = Number(process.env.PORT || 8_080)

const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds))

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/)
  return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') || parts[0] || '' }
}

function supportsHost(provider: Provider, rawUrl: string) {
  const url = new URL(rawUrl)
  if (!['https:', 'http:'].includes(url.protocol)) return false
  const host = url.hostname.toLowerCase()
  if (provider === 'greenhouse') return host === 'greenhouse.io' || host.endsWith('.greenhouse.io') || host === 'greenhouse.com' || host.endsWith('.greenhouse.com')
  return host === 'lever.co' || host.endsWith('.lever.co')
}

async function updateApplication(id: string, values: Record<string, unknown>) {
  const { error } = await supabase.from('applications').update({
    ...values,
    updated_at: new Date().toISOString(),
  }).eq('id', id)
  if (error) throw error
}

async function addEvent(application: ApplicationRow, eventType: string, message: string, metadata: Record<string, unknown> = {}) {
  const { error } = await supabase.from('application_events').insert({
    application_id: application.id,
    user_id: application.user_id,
    event_type: eventType,
    message,
    metadata,
  })
  if (error) throw error
  if (!['sent', 'action_required', 'failed'].includes(eventType)) return
  const { data: tokens } = await supabase.from('push_tokens').select('id,expo_push_token').eq('user_id', application.user_id).eq('enabled', true)
  if (!tokens?.length) return
  const title = eventType === 'sent' ? 'Candidatura enviada' : eventType === 'action_required' ? 'Necesitamos tu ayuda' : 'No pudimos completar una candidatura'
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Accept-Encoding': 'gzip, deflate', 'Content-Type': 'application/json' },
    body: JSON.stringify(tokens.map((token) => ({
      to: token.expo_push_token,
      sound: 'default',
      title,
      body: message,
      data: { applicationId: application.id, eventType, ...metadata },
      priority: 'high',
    }))),
  }).catch(() => null)
  if (!response?.ok) return
  const payload = await response.json().catch(() => null) as { data?: Array<{ status?: string; details?: { error?: string } }> } | null
  const disabledIds = (payload?.data ?? []).flatMap((ticket, index) => ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? [tokens[index]?.id] : []).filter(Boolean)
  if (disabledIds.length) await supabase.from('push_tokens').update({ enabled: false, updated_at: new Date().toISOString() }).in('id', disabledIds)
}

async function fillFirst(page: Page, selectors: string[], value: string | null) {
  if (!value) return false
  for (const selector of selectors) {
    const locator = page.locator(selector).first()
    if (await locator.count() && await locator.isVisible().catch(() => false)) {
      await locator.fill(value)
      return true
    }
  }
  return false
}

async function fillByLabel(page: Page, pattern: RegExp, value: string | null) {
  if (!value) return false
  const labels = page.locator('label')
  for (let index = 0; index < await labels.count(); index += 1) {
    const label = labels.nth(index)
    const text = (await label.innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
    if (!pattern.test(text)) continue
    const fieldId = await label.getAttribute('for')
    if (!fieldId) continue
    const field = page.locator(`[id=${JSON.stringify(fieldId)}]`).first()
    if (await field.count() && await field.isVisible().catch(() => false)) {
      const tagName = await field.evaluate((element) => element.tagName.toLowerCase())
      const inputType = (await field.getAttribute('type') || '').toLowerCase()
      if (tagName === 'select') {
        const options = await field.locator('option').evaluateAll((elements) => elements.map((element) => ({ value: (element as HTMLOptionElement).value, label: element.textContent?.trim() || '' })))
        const normalized = value.toLocaleLowerCase('es')
        const negative = /^(no|not|none)|no necesito|no aplica/i.test(value)
        const match = options.find((option) => option.label.toLocaleLowerCase('es') === normalized || option.value.toLocaleLowerCase('es') === normalized)
          ?? options.find((option) => option.label.toLocaleLowerCase('es').includes(normalized))
          ?? options.find((option) => negative ? /^(no|not|none)/i.test(option.label) : /^(sí|si|yes)/i.test(option.label))
        if (match) await field.selectOption(match.value)
      } else if (inputType === 'checkbox') {
        await field.setChecked(!/^(no|not|false)|no necesito|no aplica/i.test(value))
      } else if (inputType === 'radio') {
        const name = await field.getAttribute('name')
        const radios = name ? page.locator(`input[type="radio"][name=${JSON.stringify(name)}]`) : field
        const negative = /^(no|not|false)|no necesito|no aplica/i.test(value)
        let selected = false
        for (let radioIndex = 0; radioIndex < await radios.count(); radioIndex += 1) {
          const radio = radios.nth(radioIndex)
          const radioId = await radio.getAttribute('id')
          const radioLabel = radioId ? await page.locator(`label[for=${JSON.stringify(radioId)}]`).first().innerText().catch(() => '') : ''
          const radioValue = `${radioLabel} ${await radio.getAttribute('value') || ''}`.trim()
          if ((negative && /\b(no|not|false|none)\b/i.test(radioValue)) || (!negative && /\b(sí|si|yes|true)\b/i.test(radioValue)) || radioValue.toLocaleLowerCase('es').includes(value.toLocaleLowerCase('es'))) {
            await radio.check()
            selected = true
            break
          }
        }
        if (!selected) continue
      } else {
        await field.fill(value)
      }
      return true
    }
  }
  return false
}

async function uploadFirst(page: Page, selectors: string[], filePath: string) {
  for (const selector of selectors) {
    const locator = page.locator(selector).first()
    if (await locator.count()) {
      await locator.setInputFiles(filePath)
      return true
    }
  }
  return false
}

async function fillCommonFields(page: Page, provider: Provider, profile: ProfileRow, application: ApplicationRow, cvFile: string, coverLetterFile?: string) {
  const { firstName, lastName } = splitName(profile.full_name)
  const universal = profile.universal_profile ?? {}
  const motivation = String(application.answers?.motivation || universal.generalMotivation || '') || null
  const availability = String(application.answers?.availability || universal.availability || '') || null
  const languages = (universal.languages ?? []).map((language) => [language.language, language.level].filter(Boolean).join(' — ')).filter(Boolean).join(', ')
  const workAuthorization = (universal.workAuthorizationCountries ?? []).join(', ')
  if (provider === 'lever') {
    await fillFirst(page, ['input[name="name"]', 'input[autocomplete="name"]'], profile.full_name)
  }
  await fillFirst(page, ['#first_name', 'input[name="first_name"]', 'input[name="firstName"]', 'input[autocomplete="given-name"]'], firstName)
  await fillFirst(page, ['#last_name', 'input[name="last_name"]', 'input[name="lastName"]', 'input[autocomplete="family-name"]'], lastName)
  await fillFirst(page, ['#email', 'input[name="email"]', 'input[type="email"]', 'input[autocomplete="email"]'], profile.email)
  await fillFirst(page, ['#phone', 'input[name="phone"]', 'input[type="tel"]', 'input[autocomplete="tel"]'], profile.phone)
  await fillFirst(page, ['input[name="address"]', 'input[name*="address_line" i]', 'input[autocomplete="street-address"]'], universal.addressLine || null)
  await fillFirst(page, ['input[name="city"]', 'input[autocomplete="address-level2"]'], universal.city || null)
  await fillFirst(page, ['input[name*="postal" i]', 'input[name*="zip" i]', 'input[autocomplete="postal-code"]'], universal.postalCode || null)
  const country = page.locator('#country, select[name="country"], input[name="country"]').first()
  if (await country.count() && await country.isVisible().catch(() => false)) {
    const countryName = universal.country || 'España'
    if (await country.evaluate((element) => element.tagName === 'SELECT').catch(() => false)) {
      await country.selectOption({ label: countryName }).catch(() => country.selectOption({ label: countryName === 'España' ? 'Spain' : countryName }).catch(() => undefined))
    } else {
      await country.fill(countryName)
      await page.waitForTimeout(350)
      await country.press('ArrowDown').catch(() => undefined)
      await country.press('Enter').catch(() => undefined)
    }
  }
  await fillFirst(page, ['input[name*="linkedin" i]', 'input[id*="linkedin" i]'], profile.linkedin_url)
  await fillFirst(page, ['input[name*="portfolio" i]', 'input[id*="portfolio" i]', 'input[name*="website" i]'], profile.portfolio_url)
  await fillByLabel(page, /linkedin/i, profile.linkedin_url)
  await fillByLabel(page, /portfolio|sitio web|website/i, profile.portfolio_url)
  await fillByLabel(page, /github/i, universal.githubUrl || null)
  await fillByLabel(page, /página personal|personal (?:site|website)|website|sitio web/i, universal.websiteUrl || null)
  await fillByLabel(page, /salari|salary|remuneraci/i, profile.min_salary ? `${profile.min_salary} ${universal.salaryCurrency || 'EUR'}` : null)
  await fillByLabel(page, /disponibilidad|availability|start date|fecha de incorporación/i, availability)
  await fillByLabel(page, /preaviso|notice period/i, universal.noticePeriod || null)
  await fillByLabel(page, /autorizaci[oó]n.*trabaj|work authori[sz]ation|legally authorized/i, workAuthorization || null)
  await fillByLabel(page, /visado|visa|sponsor/i, universal.visaRequirement || null)
  await fillByLabel(page, /mudarte|reubica|relocat/i, universal.willingToRelocate ? 'Sí' : 'No')
  await fillByLabel(page, /idioma|language/i, languages || null)
  await fillByLabel(page, /última empresa|last company|current company/i, universal.lastCompany || null)
  await fillByLabel(page, /último cargo|last title|current title|job title/i, universal.lastTitle || null)
  await fillByLabel(page, /años.*experiencia|years.*experience/i, universal.yearsExperience != null ? String(universal.yearsExperience) : null)
  await fillByLabel(page, /prácticas|internship/i, universal.openToInternship ? 'Sí' : 'No')
  await fillByLabel(page, /convenio.*univers|university agreement/i, universal.universityAgreement || null)
  await fillByLabel(page, /por qué.*(?:puesto|interesa|fit)|why.*(?:role|company|fit)|motivaci[oó]n/i, motivation)
  await fillFirst(page, ['textarea[name*="cover" i]', 'textarea[id*="cover" i]'], motivation)
  if (coverLetterFile) await uploadFirst(page, ['input[name*="cover" i][type="file"]', 'input[id*="cover" i][type="file"]'], coverLetterFile)
  return uploadFirst(page, ['input[name="resume"]', 'input[name*="resume" i]', 'input[type="file"]:not([name*="cover" i])'], cvFile)
}

async function hasCaptcha(page: Page) {
  const frames = page.frames().map((frame) => frame.url()).join(' ')
  if (/recaptcha|hcaptcha|turnstile/i.test(frames)) return true
  return await page.locator('[class*="captcha" i], [id*="captcha" i], iframe[title*="captcha" i]').count() > 0
}

async function requiredFieldLabels(page: Page) {
  return await page.locator('input[required], textarea[required], select[required], input[aria-required="true"], textarea[aria-required="true"], select[aria-required="true"]').evaluateAll((elements) => {
    const missing = elements.flatMap((element) => {
      const input = element as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      if (input instanceof HTMLInputElement && ['hidden', 'submit', 'button'].includes(input.type)) return []
      if (input instanceof HTMLInputElement && input.type === 'radio') {
        const group = document.querySelectorAll(`input[type="radio"][name="${CSS.escape(input.name)}"]`)
        if ([...group].some((item) => (item as HTMLInputElement).checked)) return []
      } else if (input instanceof HTMLInputElement && input.type === 'checkbox') {
        if (input.checked) return []
      } else if (input instanceof HTMLInputElement && input.type === 'file') {
        if (input.files?.length) return []
      } else if (input.value?.trim()) return []

      const explicit = input.id ? document.querySelector(`label[for="${CSS.escape(input.id)}"]`)?.textContent : null
      const wrapping = input.closest('label')?.textContent
      const label = explicit || wrapping || input.getAttribute('aria-label') || input.getAttribute('placeholder') || input.getAttribute('name') || 'Campo obligatorio'
      return [label.replace(/\s+/g, ' ').replace(/\*/g, '').trim()]
    })
    return [...new Set(missing)].slice(0, 12)
  })
}

async function submitButton(page: Page, provider: Provider): Promise<Locator> {
  const selectors = provider === 'greenhouse'
    ? ['button[type="submit"]', '#submit_app', 'input[type="submit"]']
    : ['button[type="submit"]', '.postings-btn', 'input[type="submit"]']
  for (const selector of selectors) {
    const locator = page.locator(selector).last()
    if (await locator.count() && await locator.isVisible().catch(() => false)) return locator
  }
  throw new Error('No se encontró el botón de envío.')
}

async function uploadReceipt(page: Page, application: ApplicationRow) {
  const buffer = await page.screenshot({ fullPage: true, type: 'png' })
  const path = `${application.user_id}/${application.id}.png`
  const { error } = await supabase.storage.from('application-receipts').upload(path, buffer, {
    contentType: 'image/png',
    upsert: true,
  })
  if (error) throw error
  return path
}

async function requireManualCompletion(application: ApplicationRow, target: TargetRow, message: string, values: Record<string, unknown> = {}) {
  await updateApplication(application.id, {
    status: 'action_required',
    action_url: target.apply_url,
    error_message: message,
    ...values,
  })
  await addEvent(application, 'action_required', message, { actionUrl: target.apply_url })
}

async function processApplication(browser: Browser, applicationId: string) {
  const { data: application, error: applicationError } = await supabase.from('applications').select('*').eq('id', applicationId).single<ApplicationRow>()
  if (applicationError) throw applicationError
  const [{ data: profile }, { data: job }, { data: target }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', application.user_id).single<ProfileRow>(),
    supabase.from('jobs').select('id,title,company').eq('id', application.job_id).single<JobRow>(),
    supabase.from('job_application_targets').select('*').eq('job_id', application.job_id).single<TargetRow>(),
  ])
  if (!profile || !job || !target) throw new Error('Faltan datos para procesar la candidatura.')
  if (!profile.email || !profile.cv_path) throw new Error('El perfil necesita email y CV.')
  if (!profile.privacy_consent_at || !profile.automatic_application_consent_at) throw new Error('El perfil necesita los consentimientos de privacidad y envío automático.')
  if (!supportsHost(target.provider, target.apply_url)) {
    await requireManualCompletion(application, target, 'Este empleo utiliza una página externa. Ábrela para completar la candidatura.')
    return
  }

  const extension = profile.cv_path.split('.').pop()?.replace(/[^a-z0-9]/gi, '') || 'pdf'
  const cvFile = join(tmpdir(), `sproutes-${application.id}.${extension}`)
  const { data: cv, error: cvError } = await supabase.storage.from('cvs').download(profile.cv_path)
  if (cvError || !cv) throw cvError || new Error('No se pudo descargar el CV.')
  await fs.writeFile(cvFile, Buffer.from(await cv.arrayBuffer()))

  let coverLetterFile: string | undefined
  if (profile.cover_letter_path) {
    const coverExtension = profile.cover_letter_path.split('.').pop()?.replace(/[^a-z0-9]/gi, '') || 'pdf'
    const candidatePath = join(tmpdir(), `landeo-cover-${application.id}.${coverExtension}`)
    const { data: coverLetter } = await supabase.storage.from('cvs').download(profile.cover_letter_path)
    if (coverLetter) {
      await fs.writeFile(candidatePath, Buffer.from(await coverLetter.arrayBuffer()))
      coverLetterFile = candidatePath
    }
  }

  const context = await browser.newContext({ locale: 'es-ES' })
  const page = await context.newPage()
  try {
    await addEvent(application, 'processing', `Abriendo formulario de ${target.provider}.`)
    await page.goto(target.apply_url, { waitUntil: 'domcontentloaded', timeout: 45_000 })
    await page.waitForTimeout(1_200)
    if (!supportsHost(target.provider, page.url())) {
      const receiptPath = await uploadReceipt(page, application)
      await requireManualCompletion(application, target, 'La empresa redirige a una página externa. Ábrela para completar la candidatura.', { receipt_path: receiptPath })
      return
    }
    const uploaded = await fillCommonFields(page, target.provider, profile, application, cvFile, coverLetterFile)
    if (!uploaded) {
      const receiptPath = await uploadReceipt(page, application)
      await requireManualCompletion(application, target, 'No pudimos adjuntar el CV automáticamente. Abre la oferta para terminar la candidatura.', { receipt_path: receiptPath })
      return
    }

    if (await hasCaptcha(page)) {
      const receiptPath = await uploadReceipt(page, application)
      await requireManualCompletion(application, target, 'La empresa requiere un CAPTCHA. Abre la oferta y completa la candidatura directamente.', { action_url: page.url(), receipt_path: receiptPath })
      return
    }

    const missing = await requiredFieldLabels(page)
    if (missing.length) {
      const receiptPath = await uploadReceipt(page, application)
      await requireManualCompletion(application, target, `El formulario necesita ${missing.length} respuestas adicionales. Ábrelo para completarlas.`, { action_url: page.url(), required_fields: missing, receipt_path: receiptPath })
      return
    }

    if (dryRun) {
      const receiptPath = await uploadReceipt(page, application)
      await requireManualCompletion(application, target, 'Formulario preparado en modo de prueba. Ábrelo para revisar y enviar manualmente.', { action_url: page.url(), receipt_path: receiptPath })
      return
    }

    const beforeUrl = page.url()
    await (await submitButton(page, target.provider)).click()
    await page.waitForTimeout(2_000)
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined)
    const bodyText = await page.locator('body').innerText().catch(() => '')
    const confirmation = /thank you|application (?:has been )?submitted|we have received|gracias|candidatura (?:ha sido )?enviada/i.test(bodyText)
    const validationError = /required field|campo obligatorio|please complete|is required/i.test(bodyText)
    if (!confirmation && (validationError || page.url() === beforeUrl)) {
      const missingAfterSubmit = await requiredFieldLabels(page)
      const receiptPath = await uploadReceipt(page, application)
      await requireManualCompletion(application, target, 'El portal no confirmó el envío. Abre la oferta y revisa la candidatura.', { action_url: page.url(), required_fields: missingAfterSubmit, receipt_path: receiptPath })
      return
    }

    const receiptPath = await uploadReceipt(page, application)
    await updateApplication(application.id, {
      status: 'sent',
      action_url: null,
      required_fields: [],
      error_message: null,
      confirmation_url: page.url(),
      receipt_path: receiptPath,
    })
    await addEvent(application, 'sent', `Candidatura enviada a ${job.company}.`, { confirmationUrl: page.url() })
  } finally {
    await context.close()
    await fs.unlink(cvFile).catch(() => undefined)
    if (coverLetterFile) await fs.unlink(coverLetterFile).catch(() => undefined)
  }
}

async function recoverFailure(applicationId: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  const { data: application } = await supabase.from('applications').select('id,user_id,attempt_count').eq('id', applicationId).single<ApplicationRow>()
  if (!application) return
  const retry = application.attempt_count < 3
  await updateApplication(applicationId, retry ? {
    status: 'queued',
    next_attempt_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    error_message: message,
  } : {
    status: 'failed',
    error_message: message,
  })
  await addEvent(application, retry ? 'retry_scheduled' : 'failed', message, { attempt: application.attempt_count })
}

async function runLoop(browser: Browser) {
  for (;;) {
    const { data: applicationId, error } = await supabase.rpc('claim_next_easy_application', { claiming_worker: workerId })
    if (error) {
      process.stderr.write(`No se pudo consultar la cola: ${error.message}\n`)
      await sleep(pollInterval)
      continue
    }
    if (!applicationId) {
      await sleep(pollInterval)
      continue
    }
    await processApplication(browser, applicationId).catch((processingError) => recoverFailure(applicationId, processingError))
  }
}

async function run() {
  const browser = await chromium.launch({ headless: true })
  await Promise.all(Array.from({ length: concurrency }, () => runLoop(browser)))
}

createServer((_request, response) => {
  response.writeHead(200, { 'content-type': 'application/json' })
  response.end(JSON.stringify({ ok: true, workerId, dryRun, concurrency }))
}).listen(port)

run().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`)
  process.exitCode = 1
})
