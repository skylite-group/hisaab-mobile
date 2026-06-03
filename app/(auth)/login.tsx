import { useState } from 'react'
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, Alert
} from 'react-native'
import { useRouter } from 'expo-router'
import { supabase } from '@/lib/supabase'
import { colors } from '@/constants/theme'

type Mode = 'login' | 'signup' | 'forgot'

function PasswordStrength({ password }: { password: string }) {
  const checks = [
    { label: 'At least 8 characters', ok: password.length >= 8 },
    { label: 'One uppercase letter', ok: /[A-Z]/.test(password) },
    { label: 'One number', ok: /[0-9]/.test(password) },
    { label: 'One special character', ok: /[^A-Za-z0-9]/.test(password) },
  ]
  const score = checks.filter(c => c.ok).length
  const color = score <= 1 ? colors.red : score === 2 ? '#ffaa00' : score === 3 ? colors.accent : colors.green
  const label = score <= 1 ? 'Weak' : score === 2 ? 'Fair' : score === 3 ? 'Good' : 'Strong'
  if (!password) return null
  return (
    <View style={{ marginTop: 10 }}>
      <View style={{ flexDirection: 'row', gap: 4, marginBottom: 6 }}>
        {[1,2,3,4].map(i => (
          <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= score ? color : colors.border }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
        <Text style={{ color: colors.muted, fontSize: 12 }}>Password strength</Text>
        <Text style={{ color, fontSize: 12, fontWeight: '700' }}>{label}</Text>
      </View>
      {checks.map(c => (
        <View key={c.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 }}>
          <Text style={{ color: c.ok ? colors.green : colors.muted, fontSize: 13 }}>{c.ok ? '✓' : '○'}</Text>
          <Text style={{ color: c.ok ? colors.text : colors.muted, fontSize: 12 }}>{c.label}</Text>
        </View>
      ))}
    </View>
  )
}

export default function LoginScreen() {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')

  const passwordStrong = password.length >= 8 && /[A-Z]/.test(password) && /[0-9]/.test(password)
  const passwordsMatch = password === confirmPassword

  const handleSubmit = async () => {
    setError(''); setSuccess('')
    if (!email.trim() || (!password && mode !== 'forgot')) { setError('Please fill in all fields'); return }

    setLoading(true)
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) setError(error.message === 'Invalid login credentials' ? 'Incorrect email or password' : error.message)
    } else if (mode === 'signup') {
      if (!passwordStrong) { setError('Please choose a stronger password'); setLoading(false); return }
      if (!passwordsMatch) { setError('Passwords do not match'); setLoading(false); return }
      const { error } = await supabase.auth.signUp({ email: email.trim(), password })
      if (error) setError(error.message)
      else { setSuccess('Account created! Check your email to confirm.'); setMode('login') }
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: 'https://ourhisaab.app/auth/reset-password'
      })
      if (error) setError(error.message)
      else setSuccess('Reset email sent. Check your inbox.')
    }
    setLoading(false)
  }

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        {/* Logo */}
        <View style={s.logoWrap}>
          <Text style={s.arabic}>حساب</Text>
          <Text style={s.logoSub}>HISAAB</Text>
          <Text style={s.tagline}>
            {mode === 'login' ? 'Welcome back' : mode === 'signup' ? 'Create your account' : 'Reset your password'}
          </Text>
        </View>

        {success ? <View style={s.successBox}><Text style={{ color: colors.green, fontSize: 14, lineHeight: 20 }}>{success}</Text></View> : null}

        <View style={s.form}>
          <TextInput value={email} onChangeText={setEmail} placeholder="your@email.com"
            placeholderTextColor={colors.muted} keyboardType="email-address" autoCapitalize="none"
            style={s.input} />

          {mode !== 'forgot' && (
            <View>
              <View style={{ position: 'relative' }}>
                <TextInput value={password} onChangeText={setPassword} placeholder="Password"
                  placeholderTextColor={colors.muted} secureTextEntry={!showPassword}
                  style={s.input} />
                <TouchableOpacity onPress={() => setShowPassword(p => !p)} style={s.eyeBtn}>
                  <Text style={{ fontSize: 16 }}>{showPassword ? '🙈' : '👁'}</Text>
                </TouchableOpacity>
              </View>
              {mode === 'signup' && <PasswordStrength password={password} />}
            </View>
          )}

          {mode === 'signup' && (
            <View>
              <TextInput value={confirmPassword} onChangeText={setConfirmPassword}
                placeholder="Confirm password" placeholderTextColor={colors.muted}
                secureTextEntry style={[s.input, { borderColor: confirmPassword ? (passwordsMatch ? colors.green : colors.red) : colors.border }]} />
              {!!confirmPassword && (
                <Text style={{ color: passwordsMatch ? colors.green : colors.red, fontSize: 12, marginTop: 4, marginLeft: 4 }}>
                  {passwordsMatch ? '✓ Passwords match' : '✗ Passwords do not match'}
                </Text>
              )}
            </View>
          )}

          {error ? <View style={s.errorBox}><Text style={{ color: colors.red, fontSize: 13 }}>{error}</Text></View> : null}

          <TouchableOpacity onPress={handleSubmit} disabled={loading} style={[s.btn, { opacity: loading ? 0.7 : 1 }]}>
            <Text style={s.btnText}>
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : mode === 'signup' ? 'Create Account' : 'Send Reset Email'}
            </Text>
          </TouchableOpacity>

          {mode === 'login' && (
            <>
              <TouchableOpacity onPress={() => { setMode('forgot'); setError(''); setSuccess('') }}>
                <Text style={s.link}>Forgot password?</Text>
              </TouchableOpacity>
              <View style={s.switchRow}>
                <Text style={{ color: colors.muted, fontSize: 14 }}>No account? </Text>
                <TouchableOpacity onPress={() => { setMode('signup'); setError(''); setSuccess('') }}>
                  <Text style={[s.link, { color: colors.accent, fontWeight: '700' }]}>Sign up</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
          {mode === 'signup' && (
            <View style={s.switchRow}>
              <Text style={{ color: colors.muted, fontSize: 14 }}>Have an account? </Text>
              <TouchableOpacity onPress={() => { setMode('login'); setError(''); setSuccess('') }}>
                <Text style={[s.link, { color: colors.accent, fontWeight: '700' }]}>Sign in</Text>
              </TouchableOpacity>
            </View>
          )}
          {mode === 'forgot' && (
            <TouchableOpacity onPress={() => { setMode('login'); setError(''); setSuccess('') }}>
              <Text style={[s.link, { textAlign: 'center' }]}>← Back to sign in</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, padding: 24, justifyContent: 'center' },
  logoWrap: { alignItems: 'center', marginBottom: 36 },
  arabic: { fontSize: 64, fontWeight: '800', color: colors.accent, lineHeight: 72 },
  logoSub: { fontSize: 11, color: colors.muted, letterSpacing: 5, marginTop: 4 },
  tagline: { fontSize: 14, color: colors.muted, marginTop: 12 },
  form: { gap: 12 },
  input: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, color: colors.text, fontSize: 15 },
  eyeBtn: { position: 'absolute', right: 14, top: 14 },
  btn: { backgroundColor: colors.accent, borderRadius: 16, padding: 16, alignItems: 'center', marginTop: 4 },
  btnText: { color: '#0a0a0a', fontSize: 15, fontWeight: '700' },
  link: { color: colors.muted, fontSize: 13, textAlign: 'center', textDecorationLine: 'underline', paddingVertical: 6 },
  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  errorBox: { backgroundColor: 'rgba(255,90,90,0.1)', borderWidth: 1, borderColor: 'rgba(255,90,90,0.3)', borderRadius: 12, padding: 12 },
  successBox: { backgroundColor: 'rgba(90,255,154,0.1)', borderWidth: 1, borderColor: 'rgba(90,255,154,0.3)', borderRadius: 12, padding: 14, marginBottom: 16 },
})
