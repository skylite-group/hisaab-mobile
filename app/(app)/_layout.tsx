import { Tabs } from 'expo-router'
import { colors } from '@/constants/theme'
import { Text } from 'react-native'

export default function AppLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, height: 60 },
      tabBarActiveTintColor: colors.accent,
      tabBarInactiveTintColor: colors.muted,
      tabBarLabelStyle: { fontSize: 10, fontWeight: '600', letterSpacing: 1 },
    }}>
      <Tabs.Screen name="home" options={{ title: 'HISAABS', tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>⊞</Text> }} />
      <Tabs.Screen name="profile" options={{ title: 'PROFILE', tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>◎</Text> }} />
    </Tabs>
  )
}
