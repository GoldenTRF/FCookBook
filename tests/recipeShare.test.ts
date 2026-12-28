import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import type { ToastTone } from '@/components/common/useToasts';
import { shareRecipe } from '@/components/recipes/recipe-share';

// recipe-page-0-5-0 UI-050, UI-052 and v2 UI-083, UI-084; tones per toasts.md UI-026 (the copy failure is an Error).
// The menu items that call it are disabled for now (owner, 2026-12-24), so the behaviour is kept and checked here at the
// function level.
const recipe = { id: 'recipe-1', title: 'Пирог' };
const url = `${window.location.origin}/recipes/recipe-1`;
const setShare = (share: ((data: ShareData) => Promise<void>) | undefined) =>
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
const setClipboard = (clipboard: Pick<Clipboard, 'writeText'> | undefined) =>
    Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });

describe('shareRecipe', () => {
    let writeText: Mock<(data: string) => Promise<void>>;
    let onNotice: Mock<(message: string, tone: ToastTone) => void>;
    beforeEach(() => {
        writeText = vi.fn<(data: string) => Promise<void>>().mockResolvedValue(undefined);
        onNotice = vi.fn<(message: string, tone: ToastTone) => void>();
        setClipboard({ writeText });
        setShare(undefined);
    });
    afterEach(() => { setShare(undefined); setClipboard(undefined); });

    it('UI-050 opens the system share with the title and the canonical /recipes URL, without a notice', async () => {
        const share = vi.fn().mockResolvedValue(undefined);
        setShare(share);
        await shareRecipe(recipe, onNotice);
        expect(share).toHaveBeenCalledWith({ title: 'Пирог', url });
        expect(writeText).not.toHaveBeenCalled();
        expect(onNotice).not.toHaveBeenCalled();
    });
    it('UI-083 does nothing when the system share is cancelled', async () => {
        setShare(vi.fn().mockRejectedValue(new DOMException('cancelled', 'AbortError')));
        await shareRecipe(recipe, onNotice);
        expect(writeText).not.toHaveBeenCalled();
        expect(onNotice).not.toHaveBeenCalled();
    });
    it('UI-050 UI-052 copies the canonical URL without the system share and reports «Ссылка скопирована»', async () => {
        await shareRecipe(recipe, onNotice);
        expect(writeText).toHaveBeenCalledWith(url);
        expect(onNotice).toHaveBeenCalledWith('Ссылка скопирована', 'success');
    });
    it('UI-083 copies the URL when the system share is refused with another error', async () => {
        const share = vi.fn().mockRejectedValue(new DOMException('refused', 'NotAllowedError'));
        setShare(share);
        await shareRecipe(recipe, onNotice);
        expect(share).toHaveBeenCalled();
        expect(writeText).toHaveBeenCalledWith(url);
        expect(onNotice).toHaveBeenCalledWith('Ссылка скопирована', 'success');
    });
    it('UI-084 reports «Не удалось скопировать ссылку» when copying fails', async () => {
        writeText.mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
        await shareRecipe(recipe, onNotice);
        expect(onNotice).toHaveBeenCalledWith('Не удалось скопировать ссылку', 'error');
        expect(onNotice).toHaveBeenCalledTimes(1);
    });
    it('UI-084 reports «Не удалось скопировать ссылку» without a clipboard', async () => {
        setClipboard(undefined);
        await shareRecipe(recipe, onNotice);
        expect(onNotice).toHaveBeenCalledWith('Не удалось скопировать ссылку', 'error');
    });
});
