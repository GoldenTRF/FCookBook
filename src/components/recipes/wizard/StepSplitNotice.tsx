import { Info } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { pluralizeRu } from '@/lib/recipe-wizard-validation';

const buttonClass = 'h-11 rounded-(--radius-control) px-4 text-sm font-medium lg:h-10';

/** The paste-split offer under a step description (create-recipe-steps UI-024; «шаг» declined by count, owner decision 2026-12-29): Info notice, «Разбить» and «Оставить одним шагом». */
export function StepSplitNotice({ count, onSplit, onKeep }: { count: number; onSplit(): void; onKeep(): void }) {
    const title = `Разбить текст на ${count} ${pluralizeRu(count, { one: 'шаг', few: 'шага', many: 'шагов' })}?`;
    return <div className="flex min-w-0 flex-col gap-2">
        <Alert variant="info" role="status" aria-label={title}>
            <Info aria-hidden="true" className="size-5" />
            <AlertTitle className="text-sm font-semibold">{title}</AlertTitle>
            <AlertDescription className="text-sm">Каждый абзац станет отдельным шагом.</AlertDescription>
        </Alert>
        <div className="flex min-w-0 gap-2">
            <Button type="button" onClick={onSplit} className={buttonClass}>Разбить</Button>
            <Button type="button" variant="outline" onClick={onKeep}
                className={`${buttonClass} min-w-0 flex-1 border-input bg-card text-foreground`}>Оставить одним шагом</Button>
        </div>
    </div>;
}
