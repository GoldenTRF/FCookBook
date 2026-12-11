import { useState } from 'react';
import type { MouseEventHandler } from 'react';
import { Link } from 'react-router';
import placeholderPhoto from '@/assets/recipe-placeholder.jpg';
import { getThumbUrl } from '@/services/recipe-images';
import type { RecipeListItem } from '@/types/recipes';
import { NamePills } from './recipe-ui';
import { recipeScopes } from './recipe-scope';
import type { RecipeScope } from './recipe-scope';
import { recipeEntryState } from './recipe-history';

export function RecipeCard({ recipe, onClick, scope = 'all' }: { recipe: RecipeListItem; onClick: MouseEventHandler<HTMLAnchorElement>; scope?: RecipeScope }) {
    const titleId = `recipe-card-${recipe.id}-title`;
    const categoryListId = recipe.categories.length ? `recipe-card-${recipe.id}-categories` : undefined;
    // ADR 0015: the signed thumbnail, or the local placeholder without a photo. Lazy cards may load after their URL
    // expired, so the first load error signs the path again once; a second error, no URL or the same URL shows the
    // placeholder. The state belongs to one list URL: a new URL (a re-signed list) starts over, a late result is ignored.
    const [retry, setRetry] = useState<{ listUrl: string; url: string | null; failed: boolean } | null>(null);
    const current = retry && retry.listUrl === recipe.thumb_url ? retry : null;
    const photoUrl = current?.failed ? null : current?.url ?? recipe.thumb_url;

    function handlePhotoError() {
        const listUrl = recipe.thumb_url;
        if (!listUrl || current?.failed) return;
        if (current) {
            // The fresh URL failed too, or the image failed again while signing: no further attempt.
            if (current.url) setRetry({ ...current, failed: true });
            return;
        }
        setRetry({ listUrl, url: null, failed: false });
        void getThumbUrl(recipe.image_thumb_path, { refresh: true }).then(url => {
            setRetry(previous => previous?.listUrl !== listUrl || previous.url || previous.failed ? previous
                : url && url !== listUrl ? { listUrl, url, failed: false } : { listUrl, url: null, failed: true });
        });
    }

    // The pushed recipe page entry is marked as opened from the list (recipe-page-v2 UI-017).
    return <Link to={`${recipeScopes[scope].path}/${recipe.id}`} state={recipeEntryState('list')} onClick={onClick} aria-labelledby={titleId} aria-describedby={categoryListId}
        className="group block min-w-0 overflow-hidden rounded-xl border bg-card text-card-foreground hover:border-primary hover:shadow-sm focus-visible:border-primary focus-visible:shadow-sm">
        <div aria-hidden="true" className="relative h-[214px] bg-muted">
            <img src={photoUrl ?? placeholderPhoto} alt="" loading="lazy" decoding="async" className="size-full object-cover"
                onError={photoUrl ? handlePhotoError : undefined} />
            {!photoUrl && <div className="absolute inset-0 grid place-items-center bg-black/70 text-white">
                <span className="rounded-md border border-current px-3 py-1.5 text-sm font-medium">Placeholder</span>
            </div>}
        </div>
        <div className="flex flex-col gap-3 p-4">
            {categoryListId && <NamePills id={categoryListId} items={recipe.categories} />}
            <h2 id={titleId} className="text-[22px]/[27px] font-bold wrap-anywhere transition-colors group-focus-visible:text-primary">{recipe.title}</h2>
        </div>
    </Link>;
}
