import type { PropsWithChildren } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';

export function AuthCard({ title, description, children }: PropsWithChildren<{ title: string; description: string }>) {
    return <Card className="gap-0 overflow-hidden py-0 shadow-sm">
        <CardHeader className="gap-3 px-6 pt-8 pb-6 sm:px-8">
            <h1 className="font-serif text-3xl leading-tight tracking-tight sm:text-4xl">{title}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        </CardHeader>
        <CardContent className="px-6 pb-8 sm:px-8">{children}</CardContent>
    </Card>;
}
