import type { Profile, UniversalCandidateProfile } from '@/types'

function splitName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') }
}

export function defaultUniversalProfile(profile: Profile): UniversalCandidateProfile {
  const name = splitName(profile.name)
  return {
    version: 1,
    firstName: name.firstName,
    lastName: name.lastName,
    addressLine: '',
    city: profile.location || '',
    country: 'España',
    postalCode: '',
    githubUrl: '',
    websiteUrl: '',
    salaryCurrency: 'EUR',
    availability: '',
    noticePeriod: '',
    workAuthorizationCountries: ['España'],
    visaRequirement: 'No necesito visado',
    willingToRelocate: false,
    languages: [],
    lastCompany: '',
    lastTitle: '',
    yearsExperience: 0,
    generalMotivation: '',
    openToInternship: false,
    universityAgreement: 'No aplica',
    privacyConsent: false,
    automaticApplicationConsent: false,
  }
}

export function normalizeUniversalProfile(profile: Profile): UniversalCandidateProfile {
  return { ...defaultUniversalProfile(profile), ...(profile.universalProfile ?? {}), version: 1 }
}

export function universalProfileCompletion(profile: Profile) {
  const universal = normalizeUniversalProfile(profile)
  const checks = [
    universal.firstName,
    universal.lastName,
    profile.email,
    profile.phone,
    universal.city,
    universal.country,
    universal.postalCode,
    profile.resumeName,
    profile.linkedinUrl || profile.portfolioUrl || universal.githubUrl || universal.websiteUrl,
    profile.minSalary > 0,
    universal.availability,
    universal.workAuthorizationCountries.length > 0,
    profile.workModes.length > 0,
    universal.languages.length > 0,
    universal.lastTitle,
    universal.yearsExperience >= 0,
    universal.generalMotivation,
    universal.privacyConsent,
    universal.automaticApplicationConsent,
  ]
  return Math.round((checks.filter(Boolean).length / checks.length) * 100)
}

export function isUniversalProfileReady(profile: Profile) {
  const universal = normalizeUniversalProfile(profile)
  return Boolean(
    universal.firstName.trim()
      && universal.lastName.trim()
      && profile.email.trim()
      && profile.phone.trim()
      && universal.city.trim()
      && universal.country.trim()
      && profile.resumeName
      && universal.workAuthorizationCountries.length
      && universal.privacyConsent
      && universal.automaticApplicationConsent,
  )
}
