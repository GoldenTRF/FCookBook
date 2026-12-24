import { CircleAlert, RefreshCw } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { Button } from '@/components/ui/button';

// Loading, load error and not-found states of the recipe page (recipe-page-0-5-0 UI-068..UI-070). The page renders the
// back link above each of them; the state title is the page h1, which takes focus on opening (recipe-page UI-012).

interface StateProps { headingRef: Ref<HTMLHeadingElement>; headingId: string }

function Skeleton({ className }: { className: string }) {
    return <div data-slot="skeleton" className={`rounded-(--radius-control) bg-muted ${className}`} />;
}

/** UI-068: a still skeleton of the page in a busy status region; the h1 is visually hidden. */
export function RecipeLoadingState({ headingRef, headingId }: StateProps) {
    return <>
        <h1 id={headingId} ref={headingRef} tabIndex={-1} className="sr-only">Загрузка рецепта</h1>
        <div role="status" aria-busy="true" className="mt-4">
            <span className="sr-only">Загрузка…</span>
            <div aria-hidden="true" className="flex flex-col gap-4">
                <Skeleton className="mx-auto aspect-[4/3] w-full rounded-lg lg:w-[720px]" />
                <Skeleton className="mx-auto h-8 w-2/3 max-w-[480px]" />
                <Skeleton className="mx-auto h-5 w-1/2 max-w-[320px]" />
                <div className="flex items-center gap-2">
                    <Skeleton className="size-8" />
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="ml-auto size-11 lg:size-9" />
                    <Skeleton className="size-11 lg:size-9" />
                </div>
                <div className="mt-4 flex flex-col gap-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-11/12" />
                    <Skeleton className="h-4 w-3/4" />
                </div>
            </div>
        </div>
    </>;
}

function CentredState({ children, alert = false }: { children: ReactNode; alert?: boolean }) {
    return <div role={alert ? 'alert' : undefined} className="mt-16 flex flex-col items-center text-center">{children}</div>;
}

/** UI-069: the load error with «Повторить», which reads the recipe again. */
export function RecipeLoadError({ headingRef, headingId, onRetry }: StateProps & { onRetry: () => void }) {
    return <CentredState alert>
        <CircleAlert aria-hidden="true" className="size-5 text-destructive" />
        <h1 id={headingId} ref={headingRef} tabIndex={-1} className="mt-2 text-base font-semibold text-foreground outline-none">Не удалось загрузить данные</h1>
        <p className="mt-1 text-sm text-muted-foreground">Попробуйте ещё раз.</p>
        <Button variant="outline" onClick={onRetry} className="mt-4"><RefreshCw aria-hidden="true" className="size-4" />Повторить</Button>
    </CentredState>;
}

/** UI-070: the recipe does not exist or may not be read; «К списку рецептов» leaves like the back link. */
export function RecipeNotFound({ headingRef, headingId, onBack }: StateProps & { onBack: () => void }) {
    return <CentredState>
        <h1 id={headingId} ref={headingRef} tabIndex={-1} className="text-base font-semibold text-foreground outline-none">Рецепт не найден</h1>
        <p className="mt-1 text-sm text-muted-foreground">Возможно, его удалили или ссылка устарела.</p>
        <Button onClick={onBack} className="mt-4">К списку рецептов</Button>
    </CentredState>;
}
