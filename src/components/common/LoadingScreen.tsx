import { LoaderCircle } from 'lucide-react';

export function LoadingScreen() {
    return <div role="status" className="flex min-h-[50svh] flex-col items-center justify-center gap-4 p-6 text-center text-muted-foreground">
        <LoaderCircle aria-hidden="true" className="size-7 animate-spin motion-reduce:animate-none" />
        <p>Проверяем сессию…</p>
    </div>;
}
