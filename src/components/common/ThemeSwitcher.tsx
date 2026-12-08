import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';
import type { Theme } from '@/contexts/ThemeContext';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

const options = [
    { value: 'light', label: 'Светлая', icon: Sun },
    { value: 'dark', label: 'Тёмная', icon: Moon },
    { value: 'system', label: 'Системная', icon: Monitor }
] as const;

export function ThemeSwitcher({ labelled = false }: { labelled?: boolean }) {
    const { theme, setTheme } = useTheme();
    const Icon = options.find(option => option.value === theme)!.icon;
    const label = 'Выбрать тему';
    return <DropdownMenu>
        <DropdownMenuTrigger asChild>
            <Button variant="ghost" size={labelled ? 'default' : 'icon'}
                className={labelled ? 'w-full justify-start gap-3 px-3' : undefined}
                aria-label={labelled ? undefined : label}>
                <Icon aria-hidden="true" />{labelled && label}
            </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={labelled ? 'start' : 'end'} className="w-48">
            <DropdownMenuRadioGroup value={theme} onValueChange={value => setTheme(value as Theme)}>
                {options.map(option => <DropdownMenuRadioItem key={option.value} value={option.value} className="min-h-11 gap-2">
                    <option.icon aria-hidden="true" />{option.label}
                </DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
        </DropdownMenuContent>
    </DropdownMenu>;
}
