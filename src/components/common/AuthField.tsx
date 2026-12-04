import type { PropsWithChildren } from 'react';
import { Label } from '@/components/ui/label';

export function AuthField({ id, label, error, children }: PropsWithChildren<{ id: string; label: string; error?: string }>) {
    return <div className="space-y-2">
        <Label htmlFor={id}>{label}</Label>
        {children}
        {error && <p id={`${id}-error`} role="alert" className="text-sm leading-relaxed text-destructive">{error}</p>}
    </div>;
}
