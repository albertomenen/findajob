import { useEffect, useState } from 'react'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import * as AppleAuthentication from 'expo-apple-authentication'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Brand } from '@/components/Brand'
import { PrimaryButton } from '@/components/PrimaryButton'
import { colors, shadow } from '@/theme'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { t } from '@/i18n'
import { useApp } from '@/context/AppContext'

WebBrowser.maybeCompleteAuthSession()

type AuthMethod = 'email' | 'google' | 'apple' | null

export default function LoginScreen() {
  const insets = useSafeAreaInsets()
  const { restoreOnboarding } = useApp()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [loading, setLoading] = useState<AuthMethod>(null)

  const finishLogin = async () => {
    const completed = await restoreOnboarding()
    router.replace(completed ? '/(tabs)/discover' : '/onboarding')
  }

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user && !data.session.user.is_anonymous) finishLogin().catch(showError)
    })

    const handleUrl = ({ url }: { url: string }) => completeAuthUrl(url).then((completed) => { if (completed) return finishLogin() }).catch(showError)
    const subscription = Linking.addEventListener('url', handleUrl)
    Linking.getInitialURL().then((url) => {
      if (url) completeAuthUrl(url).then((completed) => { if (completed) return finishLogin() }).catch(showError)
    })
    return () => subscription.remove()
  }, [])

  const requireBackend = () => {
    if (supabase) return true
    Alert.alert(t('Falta conectar Supabase'), t('Añade EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_KEY al archivo .env.'))
    return false
  }

  const sendCode = async () => {
    if (!requireBackend()) return
    const cleanEmail = email.trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      Alert.alert(t('Revisa tu email'), t('Introduce una dirección de correo válida.'))
      return
    }
    try {
      setLoading('email')
      const { error } = await supabase!.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: true, emailRedirectTo: Linking.createURL('auth/callback') },
      })
      if (error) throw error
      setCodeSent(true)
      Alert.alert(t('Revisa tu correo'), t('Te hemos enviado un código o enlace seguro para entrar.'))
    } catch (error) {
      showError(error)
    } finally {
      setLoading(null)
    }
  }

  const verifyCode = async () => {
    if (!supabase || code.trim().length < 6) {
      Alert.alert(t('Código incompleto'), t('Introduce el código que aparece en el correo.'))
      return
    }
    try {
      setLoading('email')
      const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' })
      if (error) throw error
      await finishLogin()
    } catch (error) {
      showError(error)
    } finally {
      setLoading(null)
    }
  }

  const signInWithGoogle = async () => {
    if (!requireBackend()) return
    try {
      setLoading('google')
      const redirectTo = Linking.createURL('auth/callback')
      const { data, error } = await supabase!.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true },
      })
      if (error) throw error
      if (!data.url) throw new Error(t('Supabase no devolvió la URL de acceso de Google.'))
      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo)
      if (result.type === 'success' && await completeAuthUrl(result.url)) await finishLogin()
    } catch (error) {
      showError(error)
    } finally {
      setLoading(null)
    }
  }

  const signInWithApple = async () => {
    if (!requireBackend()) return
    try {
      setLoading('apple')
      const available = await AppleAuthentication.isAvailableAsync()
      if (!available) throw new Error(t('Iniciar sesión con Apple solo está disponible en un dispositivo Apple compatible.'))
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      })
      if (!credential.identityToken) throw new Error(t('Apple no devolvió una identidad válida.'))
      const { error } = await supabase!.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken })
      if (error) throw error

      const fullName = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ')
      if (fullName) await supabase!.auth.updateUser({ data: { full_name: fullName } })
      await finishLogin()
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ERR_REQUEST_CANCELED') return
      showError(error)
    } finally {
      setLoading(null)
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 18, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Brand />
        <View style={styles.hero}>
          <View style={styles.icon}><Ionicons name="person-add" size={30} color={colors.green} /></View>
          <Text style={styles.title}>{t('Guarda tu progreso y empieza a aplicar.')}</Text>
          <Text style={styles.subtitle}>{t('Crea tu cuenta para conservar tu CV, tus preferencias y el historial de candidaturas en todos tus dispositivos.')}</Text>
        </View>

        <View style={styles.card}>
          {Platform.OS === 'ios' && <SocialButton icon="logo-apple" label={t('Continuar con Apple')} loading={loading === 'apple'} disabled={!!loading} onPress={signInWithApple} dark />}
          <SocialButton icon="logo-google" label={t('Continuar con Google')} loading={loading === 'google'} disabled={!!loading} onPress={signInWithGoogle} />

          <View style={styles.separator}><View style={styles.line} /><Text style={styles.or}>{t('o usa tu correo')}</Text><View style={styles.line} /></View>

          <Text style={styles.label}>{t('Correo electrónico')}</Text>
          <View style={styles.inputWrap}><Ionicons name="mail-outline" size={18} color={colors.textMuted} /><TextInput value={email} onChangeText={setEmail} editable={!codeSent} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder={t('nombre@correo.com')} placeholderTextColor="#9AA8A0" style={styles.input} /></View>

          {codeSent && <>
            <Text style={[styles.label, styles.codeLabel]}>{t('Código de acceso')}</Text>
            <TextInput value={code} onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 8))} keyboardType="number-pad" textContentType="oneTimeCode" autoFocus placeholder="000000" placeholderTextColor="#AAB5AC" style={styles.codeInput} />
          </>}

          <PrimaryButton label={t(codeSent ? 'Confirmar y continuar' : 'Recibir código seguro')} icon={codeSent ? 'checkmark' : 'arrow-forward'} loading={loading === 'email'} disabled={!!loading && loading !== 'email'} onPress={codeSent ? verifyCode : sendCode} style={styles.emailButton} />
          {codeSent && <Pressable onPress={() => { setCodeSent(false); setCode('') }}><Text style={styles.changeEmail}>{t('Usar otro correo')}</Text></Pressable>}
        </View>

        <Pressable style={styles.guest} onPress={() => router.replace('/onboarding')}><Text style={styles.guestText}>{t('Probar sin crear una cuenta')}</Text><Ionicons name="arrow-forward" size={15} color={colors.greenDark} /></Pressable>
        <Text style={styles.legal}>{t('Al continuar aceptas los Términos de uso y la Política de privacidad de Landeo.')}</Text>
        {!isSupabaseConfigured && <Text style={styles.warning}>{t('Modo local: configura Supabase para activar el acceso.')}</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

async function completeAuthUrl(url: string) {
  if (!supabase || !url.includes('auth/callback')) return false
  const parsed = new URL(url)
  const query = parsed.searchParams
  const hash = new URLSearchParams(parsed.hash.replace(/^#/, ''))
  const errorMessage = query.get('error_description') || hash.get('error_description')
  if (errorMessage) throw new Error(errorMessage)

  const code = query.get('code')
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) throw error
  } else {
    const accessToken = hash.get('access_token') || query.get('access_token')
    const refreshToken = hash.get('refresh_token') || query.get('refresh_token')
    if (!accessToken || !refreshToken) return false
    const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
    if (error) throw error
  }
  return true
}

function showError(error: unknown) {
  Alert.alert(t('No se pudo iniciar sesión'), error instanceof Error ? error.message : t('Vuelve a intentarlo dentro de unos minutos.'))
}

function SocialButton({ icon, label, onPress, loading, disabled, dark = false }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; loading: boolean; disabled: boolean; dark?: boolean }) {
  return <Pressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.social, dark && styles.socialDark, pressed && styles.pressed, disabled && styles.disabled]}><Ionicons name={loading ? 'ellipsis-horizontal' : icon} size={21} color={dark ? colors.white : colors.text} /><Text style={[styles.socialText, dark && styles.socialTextDark]}>{loading ? t('Conectando…') : label}</Text></Pressable>
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1, paddingHorizontal: 22 },
  hero: { marginTop: 35, marginBottom: 28 },
  icon: { width: 58, height: 58, borderRadius: 19, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  title: { color: colors.text, fontSize: 36, lineHeight: 39, letterSpacing: -1.7, fontWeight: '900', maxWidth: 370 },
  subtitle: { color: colors.textMuted, fontSize: 14, lineHeight: 21, marginTop: 14, maxWidth: 380 },
  card: { backgroundColor: colors.surface, borderRadius: 26, padding: 18, borderWidth: 1, borderColor: colors.white, ...shadow },
  social: { height: 54, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 11, marginBottom: 10 },
  socialDark: { backgroundColor: '#101511', borderColor: '#101511' },
  socialText: { color: colors.text, fontWeight: '800', fontSize: 14 },
  socialTextDark: { color: colors.white },
  pressed: { opacity: .86, transform: [{ scale: .99 }] },
  disabled: { opacity: .55 },
  separator: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 15 },
  line: { height: 1, backgroundColor: colors.line, flex: 1 },
  or: { color: colors.textMuted, fontSize: 10, fontWeight: '700' },
  label: { color: '#40574C', fontWeight: '800', fontSize: 12, marginBottom: 7 },
  codeLabel: { marginTop: 15 },
  inputWrap: { height: 52, borderRadius: 15, borderWidth: 1, borderColor: colors.line, backgroundColor: '#FAFCF9', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 9 },
  input: { flex: 1, color: colors.text, fontSize: 14 },
  codeInput: { height: 56, borderRadius: 15, borderWidth: 1, borderColor: colors.green, backgroundColor: '#F3F8F0', color: colors.text, fontSize: 23, fontWeight: '900', letterSpacing: 8, textAlign: 'center' },
  emailButton: { marginTop: 16 },
  changeEmail: { color: colors.greenDark, fontSize: 11, fontWeight: '800', textAlign: 'center', marginTop: 13 },
  guest: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 25, padding: 8 },
  guestText: { color: colors.greenDark, fontWeight: '800', fontSize: 13 },
  legal: { color: colors.textMuted, fontSize: 9, lineHeight: 14, textAlign: 'center', paddingHorizontal: 28, marginTop: 12 },
  warning: { color: colors.warning, fontSize: 10, fontWeight: '700', textAlign: 'center', marginTop: 10 },
})
