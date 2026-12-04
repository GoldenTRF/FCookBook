import { useState } from 'react';
import type { ComponentProps } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function PasswordInput({ visibilityLabel = 'пароль', ...props }: ComponentProps<typeof Input> & { visibilityLabel?: string }) {
    const [visible, setVisible] = useState(false);
    const Icon = visible ? EyeOff : Eye;
    return <div className="relative">
        <Input {...props} type={visible ? 'text' : 'password'} className="pr-12" />
        <Button type="button" variant="ghost" size="icon" disabled={props.disabled}
            aria-label={`${visible ? 'Скрыть' : 'Показать'} ${visibilityLabel}`} aria-pressed={visible}
            className="absolute top-0 right-0 size-11 text-muted-foreground" onClick={() => setVisible(value => !value)}>
            <Icon aria-hidden="true" />
        </Button>
    </div>;
}
