import { BookOpen, type LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export function PlaceholderPage({ title, description, icon: Icon = BookOpen }: { title: string; description: string; icon?: LucideIcon }) {
    return <div className="space-y-8">
        <header className="max-w-2xl space-y-3">
            <p className="text-xs font-medium tracking-widest text-muted-foreground">FCookBook</p>
            <h1 tabIndex={-1} className="font-serif outline-none text-3xl leading-tight tracking-tight sm:text-4xl">{title}</h1>
            <p className="text-base leading-relaxed text-muted-foreground">{description}</p>
        </header>
        <Card className="py-0 shadow-none"><CardContent className="flex min-h-64 flex-col items-center justify-center gap-4 p-6 text-center sm:p-10">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-primary"><Icon aria-hidden="true" className="size-7" /></span>
            <p className="text-lg font-medium">Этот раздел пока в разработке.</p>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">Мы готовим удобное место для ваших любимых рецептов.</p>
        </CardContent></Card>
    </div>;
}
