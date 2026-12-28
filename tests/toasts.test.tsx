import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toasts } from '@/components/common/Toasts';
import { useToasts, type ToastTone } from '@/components/common/useToasts';

// docs/ui-specs/toasts.md UI-001..UI-024: one toast template, a stack of up to three per owner. jsdom has no layout or
// animation engine, so layout and motion are class contracts; the stack shift is checked through Element.animate with
// a stubbed offsetTop.
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];
const cards = () => Array.from(document.querySelectorAll<HTMLElement>('[data-slot$="-toast"]'));
const text = (card: Element) => card.textContent ?? '';
const card = (message: string) => {
    const found = cards().find(element => text(element) === message);
    if (!found) throw new Error(`No toast «${message}»`);
    return found;
};
const leaving = (element: Element) => classes(element).includes('animate-out');
const shownTexts = () => cards().filter(element => !leaving(element)).map(text);
const closeButton = (element: HTMLElement) => within(element).getByRole('button', { name: 'Закрыть уведомление' });
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

let show: (message: string, tone: ToastTone) => void = () => undefined;
function Harness() {
    const { show: next, toasts } = useToasts();
    useEffect(() => { show = next; });
    return <><button type="button">Кнопка страницы</button><Toasts {...toasts} /></>;
}
const add = (message: string, tone: ToastTone = 'success') => act(() => { show(message, tone); });
const pageButton = () => screen.getByRole('button', { name: 'Кнопка страницы' });

// jsdom 26 has no PointerEvent; React reads pointerType, pointerId and clientY from the native event.
class TestPointerEvent extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
        super(type, init);
        this.pointerId = init.pointerId ?? 0;
        this.pointerType = init.pointerType ?? '';
    }
}
const hadPointerEvent = 'PointerEvent' in window;
beforeAll(() => { if (!hadPointerEvent) vi.stubGlobal('PointerEvent', TestPointerEvent); });
afterAll(() => { vi.unstubAllGlobals(); });

beforeEach(() => { vi.useFakeTimers(); render(<Harness />); });
afterEach(() => { vi.useRealTimers(); });

describe('Toast card (toasts.md)', () => {
    it('UI-001 marks each tone only by its 20px decorative icon in the tone colour', () => {
        add('Успех'); add('Ошибка', 'error'); add('Инфо', 'info');
        const icons = [['Успех', 'circle-check', 'text-primary'], ['Ошибка', 'circle-alert', 'text-destructive'], ['Инфо', 'info', 'text-icon']] as const;
        for (const [message, icon, colour] of icons) {
            const svg = card(message).querySelector(`svg.lucide-${icon}`);
            expect(svg?.getAttribute('aria-hidden')).toBe('true');
            expect(classes(svg)).toEqual(expect.arrayContaining(['size-5', colour]));
        }
        expect(classes(card('Ошибка'))).toEqual(classes(card('Успех')));
        expect(classes(card('Инфо'))).toEqual(classes(card('Успех')));
    });
    it('UI-002 UI-003 UI-004 uses the popover surface, a top-aligned row with 16/8/12px spacing and left-aligned 14/20 text (class contract)', () => {
        add('Успех');
        const surface = classes(card('Успех'));
        for (const name of ['flex', 'items-start', 'gap-3', 'pt-2', 'pr-2', 'pb-2', 'pl-4', 'bg-popover', 'text-popover-foreground',
            'rounded-(--radius-control)', 'shadow-(--shadow-menu)']) expect(surface).toContain(name);
        expect(surface.filter(name => /^(border|text-center|flex-col|bg-card)/.test(name))).toEqual([]);
        expect(classes(card('Успех').querySelector('svg')?.parentElement)).toContain('pt-3');
        const message = classes(screen.getByText('Успех'));
        for (const name of ['min-w-0', 'flex-1', 'py-3', 'text-sm', 'font-normal', 'text-left', 'wrap-anywhere']) expect(message).toContain(name);
        expect(message.filter(name => /^(truncate|line-clamp|text-ellipsis)/.test(name))).toEqual([]);
    });
    it('UI-005 UI-006 ends every toast with the 44px ghost close button «Закрыть уведомление», its only control', () => {
        add('Успех'); add('Ошибка', 'error'); add('Инфо', 'info');
        for (const message of ['Успех', 'Ошибка', 'Инфо']) {
            const toast = card(message);
            const [button, ...rest] = within(toast).getAllByRole('button');
            expect(rest).toHaveLength(0);
            expect(button).toBe(closeButton(toast));
            expect(toast.lastElementChild).toBe(button);
            expect(classes(button)).toContain('size-11');
            expect(button.querySelector('svg.lucide-x')).not.toBeNull();
            expect(classes(button.querySelector('[data-slot="bar-button-face"]'))).toContain('text-sidebar-foreground');
            expect(toast.querySelector('a')).toBeNull();
        }
    });
    it('UI-007 UI-008 UI-009 stacks the toasts at the top centre, full width up to 420px below lg and hugging from lg (class contract)', () => {
        add('Успех');
        const region = classes(card('Успех').parentElement);
        for (const name of ['fixed', 'inset-x-0', 'top-4', 'z-50', 'flex', 'flex-col', 'items-center', 'gap-2', 'px-4', 'pointer-events-none']) expect(region).toContain(name);
        for (const name of ['pointer-events-auto', 'w-full', 'max-w-105', 'lg:w-auto']) expect(classes(card('Успех'))).toContain(name);
        expect(classes(screen.getByText('Успех'))).toContain('lg:flex-initial');
    });
});

describe('Toast stack (toasts.md)', () => {
    it('UI-010 shows a success and an error in one stack, the newest on top', () => {
        add('Сохранено'); add('Ошибка', 'error');
        expect(cards().map(text)).toEqual(['Ошибка', 'Сохранено']);
        expect(card('Ошибка').parentElement).toBe(card('Сохранено').parentElement);
    });
    it('UI-011 keeps at most three toasts: a fourth removes the oldest', () => {
        add('A'); add('B'); add('C'); add('D');
        expect(shownTexts()).toEqual(['D', 'C', 'B']);
        expect(leaving(card('A'))).toBe(true);
        tick(200);
        expect(cards().map(text)).toEqual(['D', 'C', 'B']);
    });
    it('UI-016 closes only the toast whose × is clicked, at once', () => {
        add('A'); add('B');
        fireEvent.click(closeButton(card('B')));
        expect(leaving(card('B'))).toBe(true);
        expect(leaving(card('A'))).toBe(false);
        tick(200);
        expect(cards().map(text)).toEqual(['A']);
    });
    it('UI-017 closes the toast on a click on its body', () => {
        add('Успех');
        fireEvent.click(screen.getByText('Успех'));
        expect(leaving(card('Успех'))).toBe(true);
    });
    it('UI-020 finishes the exit on its animation end but ignores the end of the enter animation', () => {
        add('Успех');
        fireEvent.animationEnd(card('Успех'));
        expect(leaving(card('Успех'))).toBe(false);
        fireEvent.click(closeButton(card('Успех')));
        fireEvent.animationEnd(card('Успех'));
        expect(cards()).toHaveLength(0);
    });
});

describe('Toast stack shift (toasts.md UI-012, UI-021)', () => {
    const offsetTop = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop');
    const animate = vi.fn();
    beforeEach(() => {
        animate.mockReset();
        Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true, writable: true });
        // Each toast is 60px high with an 8px gap: its top is its index in the stack times 68px.
        Object.defineProperty(HTMLElement.prototype, 'offsetTop', { configurable: true, get(this: HTMLElement) {
            return this.parentElement ? Array.from(this.parentElement.children).indexOf(this) * 68 : 0;
        } });
    });
    afterEach(() => {
        Reflect.deleteProperty(HTMLElement.prototype, 'animate');
        if (offsetTop) Object.defineProperty(HTMLElement.prototype, 'offsetTop', offsetTop);
    });

    it('UI-012 moves the lower toast up in 200ms ease-out after the middle one closed', () => {
        add('A'); add('B'); add('C');
        animate.mockClear();
        fireEvent.click(closeButton(card('B')));
        tick(200);
        expect(cards().map(text)).toEqual(['C', 'A']);
        const index = animate.mock.contexts.indexOf(card('A'));
        expect(index).toBeGreaterThanOrEqual(0);
        expect(animate.mock.calls[index]).toEqual([[{ translate: '0 68px' }, { translate: '0 0' }], { duration: 200, easing: 'ease-out' }]);
        expect(animate.mock.contexts).not.toContain(card('C'));
    });
    it('UI-021 moves the stack without animation under reduced motion', () => {
        vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)', media: query }));
        add('A'); add('B'); add('C');
        fireEvent.click(closeButton(card('B')));
        tick(200);
        expect(cards().map(text)).toEqual(['C', 'A']);
        expect(animate).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
        if (!hadPointerEvent) vi.stubGlobal('PointerEvent', TestPointerEvent);
    });
});

describe('Toast lifetime (toasts.md)', () => {
    it('UI-013 UI-014 closes Success and Info after 4s and Error after 6s, each on its own timer', () => {
        add('Успех');
        tick(1000);
        add('Инфо', 'info'); add('Ошибка', 'error');
        tick(2999);
        expect(shownTexts()).toEqual(['Ошибка', 'Инфо', 'Успех']);
        tick(1);
        expect(leaving(card('Успех'))).toBe(true);
        tick(200);
        expect(cards().map(text)).toEqual(['Ошибка', 'Инфо']);
        tick(799);
        expect(leaving(card('Инфо'))).toBe(false);
        tick(1);
        expect(leaving(card('Инфо'))).toBe(true);
        tick(1999);
        expect(leaving(card('Ошибка'))).toBe(false);
        tick(1);
        expect(leaving(card('Ошибка'))).toBe(true);
        tick(200);
        expect(cards()).toHaveLength(0);
    });
    it('UI-015 pauses while hovered and continues with the remaining time', () => {
        add('Успех');
        tick(1000);
        fireEvent.mouseEnter(card('Успех'));
        tick(9000);
        fireEvent.mouseLeave(card('Успех'));
        tick(2900);
        expect(leaving(card('Успех'))).toBe(false);
        tick(100);
        expect(leaving(card('Успех'))).toBe(true);
    });
    it('UI-015 pauses while keyboard focus is inside and continues with the remaining time', () => {
        add('Успех');
        tick(1000);
        act(() => { closeButton(card('Успех')).focus(); });
        tick(9000);
        act(() => { pageButton().focus(); });
        tick(2900);
        expect(leaving(card('Успех'))).toBe(false);
        tick(100);
        expect(leaving(card('Успех'))).toBe(true);
    });
});

describe('Toast swipe and motion (toasts.md)', () => {
    const touch = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', clientY: number) =>
        fireEvent[type](card('Успех'), { pointerId: 1, pointerType: 'touch', clientY });

    it('UI-018 follows an upward touch drag; less than 32px returns the toast and is not a tap', () => {
        add('Успех');
        touch('pointerDown', 100);
        touch('pointerMove', 80);
        expect(card('Успех').style.transform).toBe('translateY(-20px)');
        touch('pointerUp', 80);
        fireEvent.click(card('Успех'));
        expect(leaving(card('Успех'))).toBe(false);
        expect(card('Успех').style.transform).toBe('');
        expect(card('Успех').style.transition).toBe('transform 200ms ease-out');
    });
    it('UI-018 closes the toast after an upward touch drag of 32px or more', () => {
        add('Успех');
        touch('pointerDown', 100);
        touch('pointerMove', 68);
        touch('pointerUp', 68);
        expect(leaving(card('Успех'))).toBe(true);
    });
    it('UI-019 UI-020 UI-021 slides and fades in over 300ms, out over 200ms, without the slide under reduced motion (class contract)', () => {
        add('Успех');
        expect(classes(card('Успех'))).toEqual(expect.arrayContaining(['animate-in', 'fade-in', 'slide-in-from-top-[calc(100%+1rem)]',
            'duration-300', 'ease-out', 'motion-reduce:slide-in-from-top-0']));
        fireEvent.click(closeButton(card('Успех')));
        expect(classes(card('Успех'))).toEqual(expect.arrayContaining(['animate-out', 'fade-out', 'slide-out-to-top-[calc(100%+1rem)]',
            'duration-200', 'ease-in', 'fill-mode-forwards', 'motion-reduce:slide-out-to-top-0']));
        expect(classes(card('Успех'))).not.toContain('animate-in');
        tick(199);
        expect(cards()).toHaveLength(1);
        tick(1);
        expect(cards()).toHaveLength(0);
    });
});

describe('Toast accessibility (toasts.md)', () => {
    it('UI-022 announces Success and Info in the persistent polite status region and Error as an alert', () => {
        const region = screen.getByRole('status');
        expect(region.getAttribute('aria-live')).toBe('polite');
        // Not atomic: a new toast announces its own message, not the whole stack.
        expect(region.hasAttribute('aria-atomic')).toBe(false);
        expect(region.textContent).toBe('');
        expect(screen.queryByRole('alert')).toBeNull();
        add('Успех'); add('Инфо', 'info'); add('Ошибка', 'error');
        expect(screen.getByRole('status')).toBe(region);
        expect(within(region).getByText('Успех')).toBeTruthy();
        expect(within(region).getByText('Инфо')).toBeTruthy();
        expect(screen.getByRole('alert')).toBe(card('Ошибка'));
        expect(card('Успех').hasAttribute('role')).toBe(false);
    });
    it('UI-023 never moves focus when a toast appears', () => {
        act(() => { pageButton().focus(); });
        add('Успех'); add('Ошибка', 'error');
        expect(document.activeElement).toBe(pageButton());
    });
    it('UI-024 moves focus after a keyboard close to the × of the toast below, else above; none left keeps no focus target', async () => {
        // user-event drives the real keyboard path (Enter and Space click with `detail` 0); it needs real timers here.
        vi.useRealTimers();
        const user = userEvent.setup();
        add('A'); add('B'); add('C');
        act(() => { closeButton(card('C')).focus(); });
        await user.keyboard('{Enter}');
        expect(leaving(card('C'))).toBe(true);
        expect(document.activeElement).toBe(closeButton(card('B')));
        act(() => { closeButton(card('A')).focus(); });
        await user.keyboard(' ');
        expect(leaving(card('A'))).toBe(true);
        expect(document.activeElement).toBe(closeButton(card('B')));
        await user.keyboard('{Enter}');
        await waitFor(() => expect(cards()).toHaveLength(0));
    });
});
