import { render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { NewsPage } from '@/pages/news/NewsPage';
import type { NewsRelease } from '@/types/news';
import { memberAuth, renderWithAuth } from './renderWithAuth';

const releases: readonly NewsRelease[] = [
    { version: '9.1.0', groups: [
        { title: 'Группа А', items: ['Пункт А1', 'Пункт А2'] },
        { title: 'Группа Б', items: ['Пункт Б1'] }
    ] },
    { version: '9.0.1', groups: [{ title: 'Группа В', items: ['Пункт В1'] }] },
    { version: '9.0.0', groups: [{ title: 'Группа Г', items: ['Пункт Г1', 'Пункт Г2', 'Пункт Г3'] }] }
];

function cards() {
    return screen.getAllByRole('heading', { level: 2 }).map(heading => {
        const card = heading.closest('section');
        if (!card) throw new Error('release heading outside a section');
        return card;
    });
}

describe('News page', () => {
    // UI-001, UI-004, UI-006, UI-015: one h1 and one section per release, in data order.
    it('UI-001 UI-006 renders the title and one card per release in data order', () => {
        render(<NewsPage releases={releases} />);
        expect(screen.getAllByRole('heading', { level: 1 }).map(h => h.textContent)).toEqual(['Новости']);
        expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['9.1.0 latest', '9.0.1', '9.0.0']);
        expect(cards()).toHaveLength(3);
        expect(screen.queryByText('Этот раздел пока в разработке.')).toBeNull();
    });
    // UI-010, UI-015: the badge is inside the newest h2 only.
    it('UI-010 UI-015 shows latest only inside the first release heading', () => {
        render(<NewsPage releases={releases} />);
        expect(screen.getAllByText('latest')).toHaveLength(1);
        const [first, ...rest] = screen.getAllByRole('heading', { level: 2 });
        expect(within(first).getByText('latest')).toBeTruthy();
        expect(first.textContent).toContain('9.1.0');
        for (const heading of rest) expect(heading.textContent).not.toContain('latest');
    });
    // UI-008, UI-011, UI-012, UI-013, UI-015, UI-016: h3, then h4 per group followed by its ul.
    it('UI-011 UI-012 UI-013 renders the change list heading and each group with its items in order', () => {
        render(<NewsPage releases={releases} />);
        cards().forEach((card, index) => {
            const release = releases[index];
            const scope = within(card);
            expect(scope.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual(['Список изменений']);
            const groupHeadings = scope.getAllByRole('heading', { level: 4 });
            expect(groupHeadings.map(h => h.textContent)).toEqual(release.groups.map(group => group.title));
            groupHeadings.forEach((heading, groupIndex) => {
                const list = heading.nextElementSibling;
                expect(list?.tagName).toBe('UL');
                if (!(list instanceof HTMLElement)) throw new Error('missing list');
                expect(within(list).getAllByRole('listitem').map(item => item.textContent)).toEqual([...release.groups[groupIndex].items]);
            });
        });
    });
    it('links a page named in an item and opens it inside the app', async () => {
        const linked: readonly NewsRelease[] = [{ version: '9.2.0', groups: [{ title: 'Группа', items: [['Добавлена страница «', { label: 'Инструкция', to: '/guide' }, '».']] }] }];
        renderWithAuth(<NewsPage releases={linked} />, memberAuth(), '/news');
        const item = screen.getByRole('listitem');
        expect(item.textContent).toBe('Добавлена страница «Инструкция».');
        const link = within(item).getByRole('link', { name: 'Инструкция' });
        expect(link.getAttribute('href')).toBe('/guide');
        await userEvent.click(link);
        expect(screen.getByTestId('location').textContent).toBe('/guide');
    });
    // Spec scope: with zero entries the page shows only the title.
    it('renders only the title for an empty release list', () => {
        const { container } = render(<NewsPage releases={[]} />);
        expect(screen.getByRole('heading', { level: 1, name: 'Новости' })).toBeTruthy();
        expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
        expect(container.querySelectorAll('section')).toHaveLength(0);
        expect(screen.queryByText('Список изменений')).toBeNull();
    });
    // UI-007, UI-010, UI-013, UI-014: semantic tokens, no shared Card ring/shadow, decorative markers.
    it('UI-007 UI-010 UI-013 UI-014 uses semantic token surfaces and hides bullet markers', () => {
        render(<NewsPage releases={releases} />);
        for (const card of cards()) {
            expect(card.className).toEqual(expect.stringContaining('bg-card'));
            expect(card.className).toEqual(expect.stringContaining('border-border'));
            expect(card.className).not.toMatch(/(^|\s)ring-1(\s|$)|shadow-(sm|md|lg)/);
        }
        expect(screen.getByText('latest').className).toContain('bg-sidebar-active-item');
        for (const item of screen.getAllByRole('listitem')) {
            expect(item.textContent).not.toMatch(/[•·]/);
        }
        for (const file of ['src/pages/news/NewsPage.tsx', 'src/components/news/NewsReleaseCard.tsx']) {
            expect(readFileSync(file, 'utf8')).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(/);
        }
    });
});
