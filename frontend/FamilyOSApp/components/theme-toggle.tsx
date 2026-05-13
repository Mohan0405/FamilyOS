import React from 'react';
import { Pressable, Text } from 'react-native';
import { useTheme } from '@/context/ThemeContext';

export function ThemeToggle() {
  const { mode, toggleTheme } = useTheme();
  return (
    <Pressable
      onPress={toggleTheme}
      style={({ pressed }) => ({ padding: 8, opacity: pressed ? 0.6 : 1 })}
      accessibilityLabel="Toggle light/dark mode"
    >
      <Text style={{ fontSize: 20 }}>{mode === 'dark' ? '☀️' : '🌙'}</Text>
    </Pressable>
  );
}
