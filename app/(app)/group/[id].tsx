import { useEffect, useState, useRef, useCallback } from 'react'
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert
} from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { supabase } from '@/lib/supabase'
import { colors, CURRENCY_SYMBOLS, CURRENCIES } from '@/constants/theme'
import { getRatesForBase, convert } from '@/lib/fx'

const API_URL = 'https://ourhisaab.app'

interface Message { id: string; role: 'user' | 'assistant'; content: string }

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const [group, setGroup] = useState<any>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [transactions, setTransactions] = useState<any[]>([])
  const [settlements, setSettlements] = useState<any[]>([])
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const [tab, setTab] = useState<'chat' | 'ledger'>('chat')
  const [fxRates, setFxRates] = useState<Record<string, number>>({})
  const [displayCurrency, setDisplayCurrency] = useState('GBP')
  const [showCurrencyPicker, setShowCurrencyPicker] = useState(false)
  const [ratesLoaded, setRatesLoaded] = useState(false)
  const [profile, setProfile] = useState<any>(null)
  const flatListRef = useRef<FlatList>(null)

  useEffect(() => {
    loadData()
  }, [id])

  useEffect(() => {
    if (displayCurrency) {
      getRatesForBase(displayCurrency).then(r => { setFxRates(r); setRatesLoaded(true) })
    }
  }, [displayCurrency])

  const loadData = async () => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return

    const [{ data: profileData }, { data: groupData }, { data: txnData }, { data: settlData }, { data: msgData }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', session.user.id).single(),
      supabase.from('groups').select('*, group_members(user_id, role, profiles(id, full_name, email, avatar_url))').eq('id', id).single(),
      supabase.from('transactions').select('*, payer:profiles!transactions_payer_id_fkey(id, full_name, email)').eq('group_id', id).order('transaction_date', { ascending: false }),
      supabase.from('settlements').select('*').eq('group_id', id).order('created_at', { ascending: false }),
      supabase.from('messages').select('*').eq('group_id', id).order('created_at', { ascending: true }).limit(50),
    ])

    if (profileData) { setProfile(profileData); setDisplayCurrency(profileData.display_currency || 'GBP') }
    if (groupData) setGroup(groupData)
    if (txnData) setTransactions(txnData)
    if (settlData) setSettlements(settlData)
    if (msgData && msgData.length > 0) setMessages(msgData)
    else setMessages([{
      id: 'welcome', role: 'assistant',
      content: `Salaam! I'm keeping hisaab for ${groupData?.name}.\n\nJust tell me what happened — who paid what, who owes who.`
    }])
  }

  const convertToDisplay = useCallback((amount: number, fromCurrency: string) => {
    if (!amount || !ratesLoaded) return 0
    return convert(amount, fromCurrency, displayCurrency, fxRates)
  }, [fxRates, displayCurrency, ratesLoaded])

  const calculateBalance = useCallback(() => {
    if (!group || !ratesLoaded) return 0
    let balance = 0
    const userId = profile?.id
    const otherId = group.group_members?.find((m: any) => m.user_id !== userId)?.user_id
    transactions.forEach((t: any) => {
      const splits = t.splits || []
      const cur = t.currency || displayCurrency
      if (t.payer_id === userId) {
        splits.forEach((s: any) => { if (s.user_id !== userId) balance += convertToDisplay(parseFloat(s.share || 0), cur) })
      } else if (t.payer_id === otherId) {
        const myShare = splits.find((s: any) => s.user_id === userId)
        if (myShare) balance -= convertToDisplay(parseFloat(myShare.share || 0), cur)
      }
    })
    settlements.forEach((s: any) => {
      const cur = s.currency || displayCurrency
      if (s.payer_id === otherId && s.payee_id === userId) balance -= convertToDisplay(parseFloat(s.amount || 0), cur)
      else if (s.payer_id === userId && s.payee_id === otherId) balance += convertToDisplay(parseFloat(s.amount || 0), cur)
    })
    return balance
  }, [transactions, settlements, profile, group, convertToDisplay, displayCurrency, ratesLoaded])

  const balance = calculateBalance()
  const sym = CURRENCY_SYMBOLS[displayCurrency] || displayCurrency + ' '
  const otherMember = group?.group_members?.find((m: any) => m.user_id !== profile?.id)
  const otherName = otherMember?.profiles?.full_name || otherMember?.profiles?.email?.split('@')[0] || 'Them'

  const sendMessage = async () => {
    if (!input.trim() || typing || !profile) return
    const userMsg = input.trim()
    setInput('')
    setMessages(prev => [...prev, { id: Date.now().toString(), role: 'user', content: userMsg }])
    setTyping(true)
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session?.access_token}` },
        body: JSON.stringify({
          groupId: id,
          message: userMsg,
          history: messages.slice(-8).map(m => ({ role: m.role, content: m.content })),
          groupContext: {
            name: group?.name,
            members: group?.group_members?.map((m: any) => ({
              id: m.user_id,
              name: m.profiles?.full_name || m.profiles?.email?.split('@')[0] || 'Member',
              isCurrentUser: m.user_id === profile.id
            })),
            currentUserId: profile.id,
            currentUserName: profile.full_name || 'You',
            recentTransactions: transactions.slice(0, 5).map((t: any) => ({
              id: t.id, description: t.description, amount: t.amount,
              currency: t.currency, payer: t.payer?.full_name, date: t.transaction_date
            })),
          }
        })
      })
      const data = await res.json()
      setTyping(false)
      setMessages(prev => [...prev, { id: Date.now().toString() + '1', role: 'assistant', content: data.message || 'Something went wrong' }])
      if (data.transactions?.length) setTransactions(prev => [...data.transactions, ...prev])
      else if (data.transaction) setTransactions(prev => [data.transaction, ...prev])
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100)
    } catch {
      setTyping(false)
      setMessages(prev => [...prev, { id: Date.now().toString(), role: 'assistant', content: 'Sorry, something went wrong. Please try again.' }])
    }
  }

  const formatMD = (text: string) => text?.replace(/#{1,3}\s*/g, '').replace(/\*\*(.*?)\*\*/g, '$1') || ''

  if (!group) return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={colors.accent} />
    </View>
  )

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={{ color: colors.text, fontSize: 18 }}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.groupName}>{group.name}</Text>
          <Text style={s.groupMeta}>{group.group_members?.length || 1} people</Text>
        </View>
      </View>

      {/* Balance card */}
      <View style={[s.balanceCard, { borderColor: balance >= 0 ? 'rgba(90,255,154,0.2)' : 'rgba(255,90,90,0.2)', backgroundColor: balance >= 0 ? colors.greenDim : colors.redDim }]}>
        <Text style={[s.balanceLabel, { color: colors.muted }]}>
          {balance > 0 ? `${otherName} owes you` : balance < 0 ? 'You owe' : 'All settled ✓'}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 4 }}>
          <Text style={[s.balanceAmount, { color: balance >= 0 ? colors.green : colors.red }]}>
            {ratesLoaded ? `${sym}${Math.abs(balance).toFixed(2)}` : '...'}
          </Text>
          <TouchableOpacity onPress={() => setShowCurrencyPicker(p => !p)} style={s.currencyBtn}>
            <Text style={{ color: '#aaa', fontSize: 12, fontWeight: '700' }}>{displayCurrency} ▾</Text>
          </TouchableOpacity>
        </View>
        {showCurrencyPicker && (
          <View style={s.currencyPicker}>
            {CURRENCIES.map(c => (
              <TouchableOpacity key={c} onPress={async () => {
                setShowCurrencyPicker(false)
                setDisplayCurrency(c)
                await supabase.from('profiles').update({ display_currency: c }).eq('id', profile.id)
              }} style={[s.currencyOption, c === displayCurrency && { backgroundColor: colors.accentDim }]}>
                <Text style={{ color: c === displayCurrency ? colors.accent : colors.text, fontSize: 13, fontWeight: c === displayCurrency ? '700' : '400' }}>
                  {CURRENCY_SYMBOLS[c]}{c}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* Tabs */}
      <View style={s.tabs}>
        {(['chat', 'ledger'] as const).map(t => (
          <TouchableOpacity key={t} onPress={() => setTab(t)} style={[s.tab, tab === t && s.tabActive]}>
            <Text style={[s.tabText, tab === t && s.tabTextActive]}>
              {t === 'chat' ? '💬 AI Chat' : '📋 Ledger'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Chat */}
      {tab === 'chat' ? (
        <>
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={m => m.id}
            contentContainerStyle={{ padding: 16, gap: 10 }}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
            renderItem={({ item: m }) => (
              <View style={{ flexDirection: 'row', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start', alignItems: 'flex-end', gap: 8 }}>
                {m.role === 'assistant' && (
                  <View style={s.aiAvatar}><Text style={{ fontSize: 11, fontWeight: '800', color: '#0a0a0a' }}>ح</Text></View>
                )}
                <View style={[s.bubble, m.role === 'user' ? s.userBubble : s.aiBubble, { maxWidth: '78%' }]}>
                  <Text style={{ color: m.role === 'user' ? '#0a0a0a' : colors.text, fontSize: 13, lineHeight: 20 }}>
                    {formatMD(m.content)}
                  </Text>
                </View>
              </View>
            )}
            ListFooterComponent={typing ? (
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                <View style={s.aiAvatar}><Text style={{ fontSize: 11, fontWeight: '800', color: '#0a0a0a' }}>ح</Text></View>
                <View style={[s.bubble, s.aiBubble]}>
                  <ActivityIndicator size="small" color={colors.accent} />
                </View>
              </View>
            ) : null}
          />
          <View style={s.inputRow}>
            <TextInput value={input} onChangeText={setInput} placeholder="Tell me about the hisaab..."
              placeholderTextColor={colors.muted} style={s.chatInput}
              onSubmitEditing={sendMessage} returnKeyType="send" />
            <TouchableOpacity onPress={sendMessage} disabled={!input.trim() || typing}
              style={[s.sendBtn, { backgroundColor: input.trim() && !typing ? colors.accent : colors.border }]}>
              <Text style={{ color: input.trim() && !typing ? '#0a0a0a' : colors.muted, fontSize: 16 }}>↑</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <FlatList
          data={[...transactions.map(t => ({ ...t, _type: 'txn' })), ...settlements.map(s => ({ ...s, _type: 'settlement' }))].sort((a, b) => new Date(b.transaction_date || b.created_at).getTime() - new Date(a.transaction_date || a.created_at).getTime())}
          keyExtractor={item => item.id + item._type}
          contentContainerStyle={{ padding: 20, gap: 8 }}
          renderItem={({ item }) => {
            if (item._type === 'settlement') {
              const iPaid = item.payer_id === profile?.id
              const sym = CURRENCY_SYMBOLS[item.currency] || item.currency + ' '
              return (
                <View style={[s.ledgerItem, { backgroundColor: 'rgba(90,255,154,0.05)', borderColor: 'rgba(90,255,154,0.15)' }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.green, fontSize: 14, fontWeight: '600' }}>✓ {item.note || 'Settlement'}</Text>
                    <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{iPaid ? 'You paid' : 'They paid'}</Text>
                  </View>
                  <Text style={{ color: colors.green, fontSize: 14, fontWeight: '700' }}>{sym}{parseFloat(item.amount).toFixed(2)}</Text>
                </View>
              )
            }
            const iPaid = item.payer_id === profile?.id
            const sym = CURRENCY_SYMBOLS[item.currency] || item.currency + ' '
            const myShare = item.splits?.find((s: any) => s.user_id !== (iPaid ? profile?.id : item.payer_id))
            const shareAmt = iPaid
              ? (item.splits?.filter((s: any) => s.user_id !== profile?.id).reduce((sum: number, s: any) => sum + parseFloat(s.share || 0), 0) || parseFloat(item.amount))
              : (myShare ? parseFloat(myShare.share || 0) : parseFloat(item.amount))
            return (
              <View style={s.ledgerItem}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{item.description}</Text>
                  <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>
                    {item.payer?.full_name || 'Someone'} paid
                    {item.ai_parsed ? ' · AI' : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ color: iPaid ? colors.green : colors.red, fontSize: 14, fontWeight: '700' }}>
                    {iPaid ? '+' : '−'}{sym}{shareAmt.toFixed(2)}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 10 }}>{iPaid ? 'owed to you' : 'you owe'}</Text>
                </View>
              </View>
            )
          }}
        />
      )}
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', padding: 20, paddingTop: 60, gap: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  groupName: { fontSize: 16, fontWeight: '700', color: colors.text },
  groupMeta: { fontSize: 12, color: colors.muted, marginTop: 1 },
  balanceCard: { margin: 16, borderWidth: 1, borderRadius: 20, padding: 20 },
  balanceLabel: { fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, fontWeight: '600' },
  balanceAmount: { fontSize: 38, fontWeight: '800', letterSpacing: -1 },
  currencyBtn: { backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 6 },
  currencyPicker: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  currencyOption: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: 'rgba(255,255,255,0.05)' },
  tabs: { flexDirection: 'row', marginHorizontal: 16, backgroundColor: colors.card, borderRadius: 14, padding: 4, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, padding: 10, borderRadius: 10, alignItems: 'center' },
  tabActive: { backgroundColor: colors.accent },
  tabText: { fontSize: 13, fontWeight: '700', color: colors.muted },
  tabTextActive: { color: '#0a0a0a' },
  aiAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  bubble: { borderRadius: 18, padding: 10, paddingHorizontal: 14 },
  userBubble: { backgroundColor: colors.accent, borderBottomRightRadius: 4 },
  aiBubble: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 4 },
  inputRow: { flexDirection: 'row', padding: 12, paddingHorizontal: 16, gap: 8, alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.border },
  chatInput: { flex: 1, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 10, color: colors.text, fontSize: 14 },
  sendBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  ledgerItem: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
})
