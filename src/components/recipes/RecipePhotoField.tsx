import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { RECIPE_IMAGE_ACCEPT } from '@/lib/recipe-image-processing';
import type { RecipePhotoChange } from '@/types/recipes';
import { FieldError, FieldHeading } from './recipe-field';

interface RecipePhotoFieldProps {
    /** Whether the recipe has a stored photo. */
    stored: boolean;
    /** Signed URL of the stored thumbnail; null without a photo or when signing failed. */
    storedUrl: string | null;
    change: RecipePhotoChange;
    onChange: (change: RecipePhotoChange) => void;
    error?: string;
}

const errorId = 'recipe-photo-error';

/**
 * Minimal photo field of the recipe form (ADR 0015, owner decision 5; no UI specification). Shows the stored thumbnail
 * or the chosen file; the chosen file's object URL is revoked when it is replaced, cleared or the field unmounts.
 */
export function RecipePhotoField({ stored, storedUrl, change, onChange, error }: RecipePhotoFieldProps) {
    const input = useRef<HTMLInputElement>(null);
    const [selectedUrl, setSelectedUrl] = useState<string | null>(null);
    const selectedUrlRef = useRef<string | null>(null);
    useEffect(() => () => { if (selectedUrlRef.current) URL.revokeObjectURL(selectedUrlRef.current); }, []);
    const previewUrl = change.kind === 'replace' ? selectedUrl : change.kind === 'keep' ? storedUrl : null;
    // A preview that fails to load (for example an expired stored URL) is hidden; the photo actions stay.
    const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
    const shownUrl = previewUrl !== brokenUrl ? previewUrl : null;
    const hasPhoto = change.kind === 'replace' || (change.kind === 'keep' && stored);

    function select(url: string | null, next: RecipePhotoChange) {
        if (selectedUrlRef.current) URL.revokeObjectURL(selectedUrlRef.current);
        selectedUrlRef.current = url;
        setSelectedUrl(url);
        onChange(next);
    }
    function choose(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        // Lets the same file be chosen again after it was cleared.
        event.target.value = '';
        if (file) select(URL.createObjectURL(file), { kind: 'replace', file });
    }
    // A chosen file is only cleared; a stored photo is marked for removal.
    const remove = () => select(null, change.kind === 'replace' ? { kind: 'keep' } : { kind: 'remove' });

    return <div role="group" aria-labelledby="recipe-photo-label" className="flex flex-col gap-2">
        <FieldHeading id="recipe-photo-label">Фото</FieldHeading>
        {/* Owner, 2026-12-10: the preview, the buttons and the error are centered in the form; the heading stays aligned with the other labels. */}
        <div className="flex flex-col items-center gap-2 text-center">
            {shownUrl && <img src={shownUrl} alt="Фото блюда" className="aspect-4/3 w-full max-w-xs rounded-[5px] border object-cover"
                onError={() => setBrokenUrl(shownUrl)} />}
            <div className="flex flex-wrap justify-center gap-2">
                <Button type="button" variant="outline" className="min-h-11 sm:min-h-9" aria-describedby={error ? errorId : undefined}
                    onClick={() => input.current?.click()}>{hasPhoto ? 'Заменить фото' : 'Выбрать фото'}</Button>
                {hasPhoto && <Button type="button" variant="ghost" className="min-h-11 sm:min-h-9" onClick={remove}>Удалить фото</Button>}
            </div>
            <div aria-live="polite">{error && <FieldError id={errorId}>{error}</FieldError>}</div>
        </div>
        <input ref={input} type="file" accept={RECIPE_IMAGE_ACCEPT} tabIndex={-1} aria-hidden="true" className="sr-only" onChange={choose} />
    </div>;
}
