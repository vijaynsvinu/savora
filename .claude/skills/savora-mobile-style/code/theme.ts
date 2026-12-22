import * as React from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

export interface ITheme {
  colors: {
    background: string;
    surface: string;
    text: string;
    mutedText: string;
    primary: string;
    border: string;
    danger: string;
  };
  spacing: { xs: number; sm: number; md: number; lg: number };
  radius: { card: number; button: number };
}

// The only place colours are written as values. Everything else reads theme.colors.*
export const LIGHT_THEME: ITheme = {
  colors: {
    background: '#F5F6F8',
    surface: '#FFFFFF',
    text: '#1B1F24',
    mutedText: '#6B7280',
    primary: '#2F6FED',
    border: '#E3E6EA',
    danger: '#D93025',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24 },
  radius: { card: 12, button: 8 },
};

export const DARK_THEME: ITheme = {
  colors: {
    background: '#0F1115',
    surface: '#1A1D23',
    text: '#F2F4F7',
    mutedText: '#9AA3AF',
    primary: '#6B9BFF',
    border: '#2A2F37',
    danger: '#FF6B5E',
  },
  spacing: LIGHT_THEME.spacing,
  radius: LIGHT_THEME.radius,
};

export const useTheme = (): ITheme => {
  const colorScheme = useColorScheme();

  return colorScheme === 'dark' ? DARK_THEME : LIGHT_THEME;
};

// Builds the screen's styles once per theme change, not on every render
export const useThemedStyles = <T extends StyleSheet.NamedStyles<T>>(
  createStyles: (theme: ITheme) => T,
): T => {
  const theme = useTheme();

  return React.useMemo(() => createStyles(theme), [theme]);
};
