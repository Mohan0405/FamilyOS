import React from 'react';
import { Text } from 'react-native';
import { Tabs } from 'expo-router';
import { HapticTab } from '@/components/haptic-tab';
import { useTheme } from '@/context/ThemeContext';

function TabIcon({ em, locked }: { em: string; locked?: boolean }) {
  return (
    <Text style={{ fontSize: 20, lineHeight: 24 }}>
      {em}{locked ? ' 🔒' : ''}
    </Text>
  );
}

export default function TabLayout() {
  const { theme: t } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarStyle: {
          backgroundColor: t.surface1,
          borderTopColor: t.border2,
          borderTopWidth: 1,
          height: 80,
          paddingBottom: 20,
          paddingTop: 6,
        },
        tabBarActiveTintColor:   t.gold,
        tabBarInactiveTintColor: t.text3,
        tabBarLabelStyle: {
          fontSize:      8,
          letterSpacing: 1,
          textTransform: 'uppercase',
          fontWeight:    '700',
        },
      }}
    >
      <Tabs.Screen name="index"   options={{ title: 'Home',     tabBarIcon: () => <TabIcon em="🏠" /> }} />
      <Tabs.Screen name="finance" options={{ title: 'Finance',  tabBarIcon: () => <TabIcon em="💰" locked /> }} />
      <Tabs.Screen name="pantry"  options={{ title: 'Pantry',   tabBarIcon: () => <TabIcon em="🛒" /> }} />
      <Tabs.Screen name="vault"   options={{ title: 'Vault',    tabBarIcon: () => <TabIcon em="🗂️" locked /> }} />
      <Tabs.Screen name="health"  options={{ title: 'Health',   tabBarIcon: () => <TabIcon em="❤️" /> }} />
      <Tabs.Screen name="settings"options={{ title: 'Settings', tabBarIcon: () => <TabIcon em="⚙️" /> }} />
      <Tabs.Screen name="explore" options={{ href: null }} />
    </Tabs>
  );
}
