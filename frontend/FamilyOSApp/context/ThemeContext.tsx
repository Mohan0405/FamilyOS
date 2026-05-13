import React, {
  createContext, useCallback, useContext, useEffect, useRef, useState,
} from 'react';
import { Animated, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import themes, { type Theme } from '@/constants/themes';
export type { Theme };

type ThemeMode = 'dark' | 'light';

interface ThemeContextValue {
  theme:       Theme;
  mode:        ThemeMode;
  toggleTheme: () => void;
  fadeAnim:    Animated.Value;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme:       themes.dark,
  mode:        'dark',
  toggleTheme: () => {},
  fadeAnim:    new Animated.Value(1),
});

const STORAGE_KEY = 'themeMode';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system     = (useColorScheme() ?? 'dark') as ThemeMode;
  const [mode, setMode] = useState<ThemeMode>(system);
  const fadeAnim   = useRef(new Animated.Value(1)).current;

  // Load saved preference on first mount
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then(saved => {
      if (saved === 'light' || saved === 'dark') setMode(saved);
    });
  }, []);

  const toggleTheme = useCallback(() => {
    // Fade out → switch → fade in
    Animated.timing(fadeAnim, {
      toValue:         0.65,
      duration:        130,
      useNativeDriver: true,
    }).start(() => {
      setMode(prev => {
        const next = prev === 'dark' ? 'light' : 'dark';
        AsyncStorage.setItem(STORAGE_KEY, next);
        return next;
      });
      Animated.timing(fadeAnim, {
        toValue:         1,
        duration:        200,
        useNativeDriver: true,
      }).start();
    });
  }, [fadeAnim]);

  return (
    <ThemeContext.Provider value={{ theme: themes[mode], mode, toggleTheme, fadeAnim }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
