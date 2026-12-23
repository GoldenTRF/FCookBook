import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorToast, SuccessToast } from '@/components/recipes/SuccessToast';

// docs/ui-specs/sidebar-desktop.md UI-048, UI-049 (owner decision C): the failed sign-out toast is the success toast's
// surface, position and motion with a destructive alert icon. jsdom has no animation engine: motion is a class contract.
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const message = 'Не удалось выполнить действие. Попробуйте позже.';

describe('ErrorToast component (sidebar-desktop)', () => {
    const onDismiss = vi.fn();
    beforeEach(() => { vi.useFakeTimers(); onDismiss.mockReset(); });
    afterEach(() => { vi.useRealTimers(); });

    it('UI-048 shares the success toast surface, region and enter animation', () => {
        const { container } = render(<>
            <SuccessToast notice={{ id: 1, message }} onDismiss={onDismiss} />
            <ErrorToast notice={{ id: 1, message }} onDismiss={onDismiss} />
        </>);
        const success = container.querySelector('[data-slot="success-toast"]');
        const error = screen.getByRole('alert');
        expect(classes(error)).toEqual(classes(success));
        expect(classes(error.parentElement)).toEqual(classes(success?.parentElement));
    });
    it('UI-049 announces the message as an alert with a 20px destructive circle-alert icon', () => {
        render(<ErrorToast notice={{ id: 1, message }} onDismiss={onDismiss} />);
        const alert = screen.getByRole('alert');
        expect(alert.textContent).toBe(message);
        const icon = alert.querySelector('svg.lucide-circle-alert');
        expect(alert.firstElementChild).toBe(icon);
        expect(icon?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(icon)).toEqual(expect.arrayContaining(['size-5', 'shrink-0', 'text-destructive']));
        // The region is never aria-hidden by an open Radix modal (hideOthers keeps `[aria-live]`).
        expect(alert.parentElement?.hasAttribute('aria-live')).toBe(true);
    });
    it('UI-049 renders no alert without a notice', () => {
        render(<ErrorToast notice={null} onDismiss={onDismiss} />);
        expect(screen.queryByRole('alert')).toBeNull();
    });
    it('UI-048 UI-049 leaves after 3 seconds with the exit animation, then reports dismissal', () => {
        render(<ErrorToast notice={{ id: 7, message }} onDismiss={onDismiss} />);
        act(() => { vi.advanceTimersByTime(2999); });
        expect(classes(screen.getByRole('alert'))).not.toContain('animate-out');
        act(() => { vi.advanceTimersByTime(1); });
        expect(classes(screen.getByRole('alert'))).toEqual(expect.arrayContaining(['animate-out', 'slide-out-to-top-[calc(100%+1rem)]']));
        expect(onDismiss).not.toHaveBeenCalled();
        act(() => { vi.advanceTimersByTime(200); });
        expect(onDismiss).toHaveBeenCalledExactlyOnceWith(7);
    });
    it('UI-049 leaves at once when clicked', () => {
        render(<ErrorToast notice={{ id: 3, message }} onDismiss={onDismiss} />);
        fireEvent.click(screen.getByRole('alert'));
        expect(classes(screen.getByRole('alert'))).toContain('animate-out');
        act(() => { vi.advanceTimersByTime(200); });
        expect(onDismiss).toHaveBeenCalledExactlyOnceWith(3);
    });
});
