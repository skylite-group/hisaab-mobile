import { useEffect, useState, useCallback } from 'react'
import { View, Text, FlatList, TouchableOpacity, RefreshControl, StyleSheet, Alert } from 'react-native'
import { useRouter } from 'expo-router'
import { supabase } from '@/lib/supabase'
import { colors } from '@/constants/theme'
import type { Session } from '@supabase/supabase-js'

interface Group {
  id: string
  name: string
  currency: string
  updated_at: string
  member_count: number
}

export default function HomeScreen() {
  const router = useRouter()
  const [session, setSession] = useState<Session | null>(null)
  const [groups, setGroups] = useState<Group[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSession(session))
  }, [])

  const loadGroups = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    const { data } = await supabase
      .from('group_members')
      .select('group_id, groups(id, name, currency, updated_at, group_members(count))')
      .eq('user_id', session.user.id)
      .order('joined_at', { ascending: false })
    if (data) {
      setGroups(data.map((m: any) => ({
        ...m.groups,
        member_count: m.groups?.group_members?.[0]?.count || 1
      })).filter(Boolean))
    }
    setLoading(false)
  }, [])

  useEffect(() => { loadGroups() }, [loadGroups])

  const onRefresh = async () => { setRefreshing(true); await loadGroups(); setRefreshing(false) }

  const createGroup = async () => {
    Alert.prompt('New Hisaab', 'What are you tracking?', async (name) => {
      if (!name?.trim()) return
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return
      const { data: group } = await supabase.from('groups').insert({
        name: name.trim(), created_by: session.user.id, currency: 'GBP'
      }).select().single()
      if (group) {
        await supabase.from('group_members').insert({ group_id: group.id, user_id: session.user.id, role: 'owner' })
        router.push(`/(app)/group/${group.id}`)
      }
    })
  }

  return (
    <View style={s.container}>
      {/* Header */}
      <View style={s.header}>
        <Text style={s.logo}>حساب</Text>
        <TouchableOpacity onPress={createGroup} style={s.newBtn}>
          <Text style={s.newBtnText}>+ New</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={s.empty}>
          <Text style={{ color: colors.muted, fontSize: 14 }}>Loading...</Text>
        </View>
      ) : groups.length === 0 ? (
        <View style={s.empty}>
          <Text style={{ fontSize: 40, marginBottom: 16 }}>📋</Text>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: 8 }}>No hisaabs yet</Text>
          <Text style={{ color: colors.muted, fontSize: 14, textAlign: 'center', maxWidth: 240, lineHeight: 20 }}>
            Create your first hisaab to start tracking who owes who
          </Text>
          <TouchableOpacity onPress={createGroup} style={[s.newBtn, { marginTop: 24, paddingHorizontal: 28 }]}>
            <Text style={s.newBtnText}>+ Create Hisaab</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={groups}
          keyExtractor={g => g.id}
          contentContainerStyle={{ padding: 20, gap: 10 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
          renderItem={({ item }) => (
            <TouchableOpacity onPress={() => router.push(`/(app)/group/${item.id}`)} style={s.groupCard}>
              <View style={{ flex: 1 }}>
                <Text style={s.groupName}>{item.name}</Text>
                <Text style={s.groupMeta}>{item.member_count} {item.member_count === 1 ? 'person' : 'people'}</Text>
              </View>
              <Text style={{ color: colors.muted, fontSize: 20 }}>›</Text>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  )
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 60 },
  logo: { fontSize: 36, fontWeight: '800', color: colors.accent },
  newBtn: { backgroundColor: colors.accentDim, borderWidth: 1, borderColor: 'rgba(200,242,90,0.3)', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  newBtnText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  groupCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 18, flexDirection: 'row', alignItems: 'center' },
  groupName: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 4 },
  groupMeta: { fontSize: 12, color: colors.muted },
})
