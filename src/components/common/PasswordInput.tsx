import { useState } from 'react';
import type { ComponentProps } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** Auth password field with a field-height visibility toggle flush with its right edge (login-register UI-013). */
export function PasswordInput({ visibilityLabel = 'пароль', ...props }: Omit<ComponentProps<typeof Input>, 'variant'> & { visibilityLabel?: string }) {
    const [visible, setVisible] = useState(false);
    const Icon = visible ? EyeOff : Eye;
    return <div className="relative">
        <Input {...props} variant="auth" type={visible ? 'text' : 'password'} className="pr-11 sm:pr-10" />
        <Button type="button" variant="ghost" size="icon" disabled={props.disabled}
            aria-label={`${visible ? 'Скрыть' : 'Показать'} ${visibilityLabel}`} aria-pressed={visible}
            className="absolute top-0 right-0 size-11 rounded-(--radius-control) text-icon sm:size-10" onClick={() => setVisible(value => !value)}>
            <Icon aria-hidden="true" />
        </Button>
    </div>;
}
