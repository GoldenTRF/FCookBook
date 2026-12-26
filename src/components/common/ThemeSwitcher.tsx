import { useTheme } from '@/hooks/useTheme';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { isTheme, themeOptions as options } from './theme-options';

/** Icon-only theme menu of the authentication layout. */
export function ThemeSwitcher() {
    const { theme, setTheme } = useTheme();
    const Icon = options.find(option => option.value === theme)!.icon;
    return <DropdownMenu>
        <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Выбрать тему" className="rounded-(--radius-control) text-foreground"><Icon aria-hidden="true" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuRadioGroup value={theme} onValueChange={value => { if (isTheme(value)) setTheme(value); }}>
                {options.map(option => <DropdownMenuRadioItem key={option.value} value={option.value} className="min-h-11 gap-2">
                    <option.icon aria-hidden="true" />{option.label}
                </DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
        </DropdownMenuContent>
    </DropdownMenu>;
}
