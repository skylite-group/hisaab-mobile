import { useState, useEffect } from 'react'
import { View, Text, TouchableOpacity, TextInput, StyleSheet, ScrollView, Alert } from 'react-native'
import { supabase } from '@/lib/supabase'
import { colors } from '@/constants/theme'
import { useRouter } from 'expo-router'

export default function ProfileScreen() {
  const router = useRouter()
  const [profile, setProfile] = useState<any>(null)
  const [fullName, setFullName] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return
      const { data } = await supabase.from('profiles').select('*').eq('id', session.user.id).single()
      if (data) { setProfile(data); setFullName(data.full_name || '') }
    })
  }, [])

  const handleSave = async () => {
    setSaving(true)
    await supabase.from('profiles').update({ full_name: fullName }).eq('id', profile.id)
    setSaving(false); setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const handleSignOut = async () => {
    Alert.alert('Sign Out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: async () => { await supabase.auth.signOut() } }
    ])
  }

  const initials = (fullName || profile?.email || 'U').charAt(0).toUpperCase()

  return (
    <ScrollView style={s.container} contentContainerStyle={{ padding: 24, paddingTop: 60 }}>
      {/* Avatar */}
      <View style={s.avatarWrap}>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{initials}</Text>
        </View>
        <Text style={s.name}>{profile?.full_name || 'Your Name'}</Text>
        <Text style={s.email}>{profile?.email}</Text>
        {profile?.username && <Text style={s.username}>@{profile.username}</Text>}
      </View>

      {/* Fields */}
      <View style={s.section}>
        <Text style={s.label}>DISPLAY NAME</Text>
        <TextInput value={fullName} onChangeText={setFullName} style={s.input}
          placeholder="Your name" placeholderTextColor={colors.muted} />
      </View>

      <View style={s.section}>
        <Text style={s.label}>EMAIL</Text>
        <View style={[s.input, { justifyContent: 'center' }]}>
          <Text style={{ color: colors.muted, fontSize: 15 }}>{profile?.email}</Text>
        </View>
      </View>

      {profile?.phone && (
        <View style={s.section}>
          <Text style={s.label}>PHONE</Text>
          <View style={[s.input, { justifyContent: 'center' }]}>
            <Text style={{ color: colors.muted, fontSize: 15 }}>{profile.phone}</Text>
          </View>
        </View>
      )}

      <TouchableOpacity onPress={handleSave} disabled={saving} style={s.saveBtn}>
        <Text style={s.saveBtnText}>{saving ? 'Saving...' : saved ? '✓ Saved!' : 'Save Changes'}</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={handleSignOut} style={s.signOutBtn}>
        <Text style={s.signOutText}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  )
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  avatarWrap: { alignItems: 'center', marginBottom: 32 },
  avatar: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  avatarText: { fontSize: 36, fontWeight: '800', color: '#0a0a0a' },
  name: { fontSize: 20, fontWeight: '700', color: colors.text },
  email: { fontSize: 14, color: colors.muted, marginTop: 4 },
  username: { fontSize: 13, color: colors.accent, marginTop: 4, fontWeight: '600' },
  section: { marginBottom: 16 },
  label: { fontSize: 11, color: colors.muted, fontWeight: '600', letterSpacing: 1, marginBottom: 8 },
  input: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, color: colors.text, fontSize: 15 },
  saveBtn: { backgroundColor: colors.accent, borderRadius: 16, padding: 16, alignItems: 'center', marginTop: 8 },
  saveBtnText: { color: '#0a0a0a', fontSize: 15, fontWeight: '700' },
  signOutBtn: { backgroundColor: colors.redDim, borderWidth: 1, borderColor: 'rgba(255,90,90,0.2)', borderRadius: 16, padding: 16, alignItems: 'center', marginTop: 12 },
  signOutText: { color: colors.red, fontSize: 15, fontWeight: '700' },
})
