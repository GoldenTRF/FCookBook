import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from 'react';
import { Camera, ImageIcon, ImagePlus, Images, LoaderCircle, RefreshCw, Trash2, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RECIPE_IMAGE_ACCEPT, processRecipeImage } from '@/lib/recipe-image-processing';
import { cn } from '@/lib/utils';
import { WizardFieldMessage, WizardLabel } from './wizard-field';
import type { WizardPhoto } from './wizard-stage-props';
import type { WizardStoredPhoto } from './wizard-stored-photo';

export interface WizardPhotoFieldProps {
    photo: WizardPhoto | null;
    onPhotoChange(file: File | null): void;
    desktop: boolean;
    /** The save rejected the photo (UI-055): the file error shows as for a rejected choice. */
    rejectedBySave?: boolean;
    /**
     * Edit mode: the recipe's kept stored photo, shown Filled while no file is chosen (create-recipe-wizard-edit UI-009);
     * a placeholder stands in while its image cannot be shown.
     */
    storedPhoto?: WizardStoredPhoto | null;
}

const labelId = 'wizard-photo-label';
const errorId = 'wizard-photo-error';

/**
 * The optional «Фото» field of «Основное» (UI-041, UI-042): a 96 tile and its actions. A chosen file is checked and
 * prepared by `processRecipeImage` first (Processing); a rejected file leaves no photo and shows the file error.
 */
export function WizardPhotoField({ photo, onPhotoChange, desktop, rejectedBySave = false, storedPhoto = null }: WizardPhotoFieldProps) {
    const filled = photo !== null || storedPhoto !== null;
    const shownUrl = photo?.previewUrl ?? storedPhoto?.url ?? null;
    const camera = useRef<HTMLInputElement>(null);
    const picker = useRef<HTMLInputElement>(null);
    const [processing, setProcessing] = useState(false);
    const [rejectedChoice, setRejected] = useState(false);
    const rejected = rejectedChoice || rejectedBySave;
    const actionsRef = useRef<HTMLDivElement>(null);
    // The actions hide while a file is prepared; one of them had focus, so focus returns to the first visible action.
    const restoreFocus = useRef(false);
    useEffect(() => {
        if (processing || !restoreFocus.current) return;
        restoreFocus.current = false;
        actionsRef.current?.querySelector('button')?.focus();
    }, [processing]);

    async function select(file: File | undefined) {
        if (!file || processing) return;
        restoreFocus.current = actionsRef.current?.contains(document.activeElement) ?? false;
        setProcessing(true);
        setRejected(false);
        const accepted = await processRecipeImage(file).then(() => true, () => false);
        setProcessing(false);
        setRejected(!accepted);
        onPhotoChange(accepted ? file : null);
    }
    function choose(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        // Lets the same file be chosen again.
        event.target.value = '';
        void select(file);
    }
    // UI-041: on desktop an empty tile takes a dropped file; UI-052: not inside a disabled fieldset (saving).
    const dropTarget = desktop && !filled && !processing;
    function drop(event: DragEvent<HTMLDivElement>) {
        event.preventDefault();
        void select(event.dataTransfer.files[0]);
    }

    const describedBy = rejected ? errorId : undefined;
    const action = (Icon: LucideIcon, text: string, input: typeof picker, className: string) =>
        <Button type="button" variant="outline" aria-describedby={describedBy} className={className} onClick={() => input.current?.click()}>
            <Icon aria-hidden="true" />{text}
        </Button>;
    let actions: ReactNode;
    if (filled) actions = <>
        {action(RefreshCw, 'Заменить', picker, 'h-11 w-full lg:h-10 lg:w-fit')}
        <Button type="button" variant="outline" className="h-11 w-full lg:h-10 lg:w-fit" onClick={() => { setRejected(false); onPhotoChange(null); }}>
            <Trash2 aria-hidden="true" />Удалить
        </Button>
    </>;
    else if (desktop) actions = <div className="flex items-center gap-3">
        {action(ImagePlus, 'Выбрать фото', picker, 'h-10 shrink-0')}
        <p className="min-w-0 text-xs text-muted-foreground">или перетащите файл на плитку. JPG, PNG или WebP до 10 МБ</p>
    </div>;
    else actions = <>
        {action(Camera, 'Камера', camera, 'h-11 w-full')}
        {action(Images, 'Галерея', picker, 'h-11 w-full')}
    </>;

    return <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2">
        <WizardLabel id={labelId}>Фото</WizardLabel>
        <div className="flex items-start gap-4">
            <div data-slot="photo-tile" onDragOver={dropTarget ? event => event.preventDefault() : undefined} onDrop={dropTarget ? drop : undefined}
                className={cn('relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-(--radius-control) border border-input bg-card [fieldset:disabled_&]:pointer-events-none [fieldset:disabled_&]:opacity-50', rejected && 'border-destructive')}>
                {shownUrl !== null ? <img src={shownUrl} alt="" className="size-full object-cover" />
                    : filled ? <div data-slot="photo-placeholder" className="flex size-full items-center justify-center bg-muted">
                        <ImageIcon aria-hidden="true" className="size-6 text-muted-foreground" />
                    </div>
                    : <ImagePlus aria-hidden="true" className="size-6 text-icon" />}
                {processing && <div className="absolute inset-0 bg-overlay" />}
            </div>
            <div ref={actionsRef} className="flex min-w-0 flex-1 flex-col gap-2">
                <p aria-live="polite" className="flex items-center gap-2 text-sm text-foreground empty:hidden">
                    {processing && <><LoaderCircle aria-hidden="true" className="size-4 animate-spin" />Обработка фото…</>}
                </p>
                {!processing && actions}
            </div>
        </div>
        {rejected && <WizardFieldMessage id={errorId}>Файл не подходит: JPG, PNG или WebP до 10 МБ</WizardFieldMessage>}
        <input ref={camera} type="file" accept="image/*" capture="environment" tabIndex={-1} aria-hidden="true" className="sr-only" onChange={choose} />
        <input ref={picker} type="file" accept={RECIPE_IMAGE_ACCEPT} tabIndex={-1} aria-hidden="true" className="sr-only" onChange={choose} />
    </div>;
}
