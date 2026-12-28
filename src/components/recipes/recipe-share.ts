import type { ToastTone } from '@/components/common/useToasts';
import type { Recipe } from '@/types/recipes';

/**
 * «Поделиться» (recipe-page-0-5-0 UI-050, UI-052; v2 UI-083, UI-084): the system share sheet with the canonical
 * /recipes/:id URL when available; cancelling it does nothing. Without the system share, or when it is refused, the URL
 * is copied and «Ссылка скопирована» shown; a failed copy shows «Не удалось скопировать ссылку» (owner, 2026-12-24) as an
 * Error toast (toasts.md UI-026).
 * Not reachable from the UI while the menu items are disabled (owner, 2026-12-24); enabled by issue #154.
 */
export async function shareRecipe(recipe: Pick<Recipe, 'id' | 'title'>, onNotice: (message: string, tone: ToastTone) => void) {
    const url = `${window.location.origin}/recipes/${recipe.id}`;
    if (typeof navigator.share === 'function') {
        try {
            await navigator.share({ title: recipe.title, url });
            return;
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') return;
        }
    }
    try {
        // `navigator.clipboard` is missing outside secure contexts; the TypeError lands in the catch.
        await navigator.clipboard.writeText(url);
        onNotice('Ссылка скопирована', 'success');
    } catch {
        onNotice('Не удалось скопировать ссылку', 'error');
    }
}
