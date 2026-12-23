import { Monitor, Moon, Sun } from 'lucide-react';
import type { Theme } from '@/contexts/ThemeContext';

/** Theme choices in display order, shared by the theme switcher, the desktop account menu and the account page. */
export const themeOptions = [
    { value: 'light', label: 'Светлая', icon: Sun },
    { value: 'dark', label: 'Тёмная', icon: Moon },
    { value: 'system', label: 'Системная', icon: Monitor }
] as const satisfies readonly { value: Theme; label: string; icon: unknown }[];

export const isTheme = (value: string): value is Theme => themeOptions.some(option => option.value === value);
