import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Folder, Utensils } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { ActiveFilters, FilterButton, FilterSection, FiltersPanel, RecipeListFilters, activeFilterCount } from '@/components/recipes/filters';
import type { FilterChoice, FilterSectionConfig } from '@/components/recipes/filters';
import type { RecipeRead } from '@/components/recipes/recipe-state';

// docs/ui-specs/recipe-filters-panel.md UI-012…UI-029 (Filters Panel and Filter Section). jsdom has no layout, so placement,
// geometry and colours are asserted as class contracts. No jest-dom in this repository: plain DOM assertions.

const groups: FilterChoice[] = [{ id: 'g1', name: 'Любимые' }, { id: 'g2', name: 'Для детей' }];
const categories: FilterChoice[] = [{ id: 'c1', name: 'Супы' }, { id: 'c2', name: 'Завтраки' }, { id: 'c3', name: 'Десерты' }];

function read<T>(value: T, patch: Partial<RecipeRead<T>> = {}): RecipeRead<T> {
    return { loading: false, error: false, value, retry: vi.fn(), settled: true, ...patch };
}

const checked = (element: HTMLElement) => (element as HTMLInputElement).checked;

// `selectedIds` picks `selected` from the section's loaded options, in option order (as the list filter does on a first read).
type SectionPatch = Partial<FilterSectionConfig> & { selectedIds?: readonly string[] };
const pick = (options: FilterChoice[], ids: readonly string[] = []) => options.filter(option => ids.includes(option.id));
function groupSection({ selectedIds, ...patch }: SectionPatch = {}): FilterSectionConfig {
    const options = patch.options ?? read(groups);
    return { id: 'groups', title: 'Группы', icon: Folder, options, selected: pick(options.value ?? [], selectedIds), onToggle: vi.fn(),
        loadingText: 'Загрузка групп…', emptyText: 'Групп пока нет', countOf: id => ({ g1: 3, g2: 1 } as Record<string, number>)[id], ...patch };
}
function categorySection({ selectedIds, ...patch }: SectionPatch = {}): FilterSectionConfig {
    const options = patch.options ?? read(categories);
    return { id: 'categories', title: 'Тип блюда', icon: Utensils, options, selected: pick(options.value ?? [], selectedIds), onToggle: vi.fn(),
        loadingText: 'Загрузка типов блюд…', emptyText: 'Типов блюд пока нет', ...patch };
}

function SectionHarness({ section, initiallyExpanded = true }: { section: FilterSectionConfig; initiallyExpanded?: boolean }) {
    const [expanded, setExpanded] = useState(initiallyExpanded);
    return <FilterSection section={section} expanded={expanded} onExpandedChange={setExpanded} />;
}

function PanelHarness({ sections, resultCount = 6, onReset = vi.fn() }: { sections: FilterSectionConfig[]; resultCount?: number; onReset?: () => void }) {
    const [open, setOpen] = useState(false);
    return <>
        <FiltersPanel open={open} onOpenChange={setOpen} sections={sections} resultCount={resultCount} onReset={onReset}
            trigger={<button type="button">Фильтры</button>} />
        <button type="button">После</button>
    </>;
}
async function openPanel(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Фильтры' }));
    return screen.getByRole('dialog', { name: 'Фильтры' });
}

describe('FilterSection', () => {
    it('UI-023 header shows the title and a badge with the number selected in this section, none at 0', () => {
        const { rerender } = render(<SectionHarness section={groupSection({ selectedIds: ['g2'] })} />);
        const toggle = screen.getByRole('button', { name: /Группы/ });
        expect(within(toggle).getByText('1')).toBeTruthy();
        rerender(<SectionHarness section={groupSection({ selectedIds: [] })} />);
        expect(screen.getByRole('button', { name: 'Группы' })).toBeTruthy();
    });

    it('UI-023 the badge counts only selections among loaded options', () => {
        render(<SectionHarness section={categorySection({ selectedIds: ['c1'], options: read<FilterChoice[]>([], { loading: true, value: undefined }) })} />);
        expect(screen.getByRole('button', { name: 'Тип блюда' })).toBeTruthy();
    });

    it('UI-024 the toggle exposes aria-expanded and toggles with click, Enter and Space', async () => {
        const user = userEvent.setup();
        render(<SectionHarness section={categorySection()} initiallyExpanded={false} />);
        const toggle = screen.getByRole('button', { name: 'Тип блюда' });
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByRole('checkbox')).toBeNull();
        await user.click(toggle);
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        await user.keyboard('{Enter}');
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        await user.keyboard(' ');
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        expect(toggle.className).toContain('hover:bg-sidebar-hover');
        expect(toggle.className).toContain('focus-visible:outline-solid');
    });

    it('UI-026 lists every option in order as checkboxes named by the option, checked by the selection', () => {
        render(<SectionHarness section={categorySection({ selectedIds: ['c2'] })} />);
        const boxes = screen.getAllByRole('checkbox');
        expect(boxes.map(box => box.getAttribute('aria-label') ?? box.closest('label')?.textContent)).toEqual(['Супы', 'Завтраки', 'Десерты']);
        expect(checked(screen.getByRole('checkbox', { name: 'Завтраки' }))).toBe(true);
        expect(checked(screen.getByRole('checkbox', { name: 'Супы' }))).toBe(false);
    });

    it('UI-020 ticking and unticking an option calls onToggle with its id at once', async () => {
        const user = userEvent.setup();
        const onToggle = vi.fn();
        render(<SectionHarness section={categorySection({ selectedIds: ['c2'], onToggle })} />);
        await user.click(screen.getByRole('checkbox', { name: 'Супы' }));
        await user.click(screen.getByRole('checkbox', { name: 'Завтраки' }));
        expect(onToggle.mock.calls).toEqual([['c1'], ['c2']]);
    });

    it('UI-027 a group option shows its count after the name and is described by the count in words', () => {
        render(<SectionHarness section={groupSection()} />);
        const box = screen.getByRole('checkbox', { name: 'Любимые', description: '3 рецепта' });
        expect(screen.getByRole('checkbox', { name: 'Для детей', description: '1 рецепт' })).toBeTruthy();
        const count = within(box.closest('label') as HTMLElement).getByText('3');
        expect(count.getAttribute('aria-hidden')).toBe('true');
        expect(count.className).toContain('text-muted-foreground');
    });

    it('UI-027 options without a count have no count and no description', () => {
        render(<SectionHarness section={categorySection()} />);
        expect(screen.getByRole('checkbox', { name: 'Супы' }).hasAttribute('aria-describedby')).toBe(false);
    });

    it('UI-028 shows the loading status, the read error with retry and the empty text', async () => {
        const user = userEvent.setup();
        const loading = read<FilterChoice[]>([], { loading: true, value: undefined });
        const { rerender } = render(<SectionHarness section={groupSection({ options: loading })} />);
        expect(screen.getByRole('status').textContent).toContain('Загрузка групп…');
        const retry = vi.fn();
        rerender(<SectionHarness section={groupSection({ options: read<FilterChoice[]>([], { error: true, value: undefined, retry }) })} />);
        expect(screen.getByRole('alert')).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Повторить' }));
        expect(retry).toHaveBeenCalledOnce();
        rerender(<SectionHarness section={groupSection({ options: read<FilterChoice[]>([]) })} />);
        expect(screen.getByText('Групп пока нет').className).toContain('text-muted-foreground');
    });

    it('UI-025 a collapsed section shows only its header, even while loading', () => {
        render(<SectionHarness section={groupSection({ options: read<FilterChoice[]>([], { loading: true, value: undefined }) })} initiallyExpanded={false} />);
        expect(screen.queryByRole('status')).toBeNull();
    });
});

describe('FiltersPanel', () => {
    it('UI-022 UI-015 is a modal dialog named by its h2 «Фильтры» with a close button', async () => {
        const user = userEvent.setup();
        render(<PanelHarness sections={[categorySection()]} />);
        const dialog = await openPanel(user);
        expect(dialog.getAttribute('aria-modal')).toBe('true');
        expect(within(dialog).getByRole('heading', { level: 2, name: 'Фильтры' })).toBeTruthy();
        expect(within(dialog).getByRole('button', { name: 'Закрыть фильтры' })).toBeTruthy();
    });

    it('UI-021 moves focus into the panel, closes on the close button and returns focus to the trigger', async () => {
        const user = userEvent.setup();
        render(<PanelHarness sections={[categorySection()]} />);
        const dialog = await openPanel(user);
        expect(dialog.contains(document.activeElement)).toBe(true);
        await user.click(within(dialog).getByRole('button', { name: 'Закрыть фильтры' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Фильтры' }));
    });

    it('UI-021 Esc closes and returns focus to the trigger; Tab wraps inside the panel', async () => {
        const user = userEvent.setup();
        render(<PanelHarness sections={[categorySection()]} />);
        const dialog = await openPanel(user);
        within(dialog).getByRole('button', { name: /Показать/ }).focus();
        await user.tab();
        expect(dialog.contains(document.activeElement)).toBe(true);
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Фильтры' }));
    });

    it('UI-016 UI-024 renders the configured sections in order; tab order is close, headers with options, footer', async () => {
        const user = userEvent.setup();
        render(<PanelHarness sections={[groupSection(), categorySection()]} />);
        const dialog = await openPanel(user);
        const buttons = within(dialog).getAllByRole('button').map(button => button.textContent?.trim() || button.getAttribute('aria-label'));
        expect(buttons).toEqual(['Закрыть фильтры', 'Группы', 'Тип блюда', 'Сбросить', 'Показать 6 рецептов']);
        expect(within(dialog).queryByText('Сортировка')).toBeNull();
        expect(within(dialog).queryByText('Настроить')).toBeNull();
    });

    it('UI-016 a page with one section shows only «Тип блюда»', async () => {
        const user = userEvent.setup();
        render(<PanelHarness sections={[categorySection()]} />);
        const dialog = await openPanel(user);
        expect(within(dialog).queryByRole('button', { name: 'Группы' })).toBeNull();
        expect(within(dialog).getByRole('button', { name: 'Тип блюда' })).toBeTruthy();
    });

    it('UI-025 the first section is expanded and the others collapsed on every open', async () => {
        const user = userEvent.setup();
        render(<PanelHarness sections={[groupSection(), categorySection({ selectedIds: ['c2'] })]} />);
        let dialog = await openPanel(user);
        expect(within(dialog).getByRole('button', { name: 'Группы' }).getAttribute('aria-expanded')).toBe('true');
        const types = within(dialog).getByRole('button', { name: /Тип блюда/ });
        expect(types.getAttribute('aria-expanded')).toBe('false');
        await user.click(types);
        expect(checked(within(dialog).getByRole('checkbox', { name: 'Завтраки' }))).toBe(true);
        await user.keyboard('{Escape}');
        dialog = await openPanel(user);
        expect(within(dialog).getByRole('button', { name: /Тип блюда/ }).getAttribute('aria-expanded')).toBe('false');
        expect(within(dialog).queryByRole('checkbox', { name: 'Завтраки' })).toBeNull();
    });

    it('UI-018 «Показать N рецептов» uses the plural rules and only closes the panel', async () => {
        const user = userEvent.setup();
        const onReset = vi.fn();
        const { rerender } = render(<PanelHarness sections={[categorySection()]} resultCount={2} onReset={onReset} />);
        const dialog = await openPanel(user);
        expect(within(dialog).getByRole('button', { name: 'Показать 2 рецепта' })).toBeTruthy();
        rerender(<PanelHarness sections={[categorySection()]} resultCount={1} onReset={onReset} />);
        expect(within(dialog).getByRole('button', { name: 'Показать 1 рецепт' })).toBeTruthy();
        rerender(<PanelHarness sections={[categorySection()]} resultCount={0} onReset={onReset} />);
        await user.click(within(dialog).getByRole('button', { name: 'Показать 0 рецептов' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(onReset).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Фильтры' }));
    });

    it('UI-019 footer «Сбросить» calls onReset and keeps the panel open', async () => {
        const user = userEvent.setup();
        const onReset = vi.fn();
        render(<PanelHarness sections={[categorySection({ selectedIds: ['c1'] })]} onReset={onReset} />);
        const dialog = await openPanel(user);
        await user.click(within(dialog).getByRole('button', { name: 'Сбросить' }));
        expect(onReset).toHaveBeenCalledOnce();
        expect(screen.getByRole('dialog', { name: 'Фильтры' })).toBeTruthy();
    });

    it('UI-012 UI-013 UI-014 UI-017 UI-029 placement, scrolling body and footer use the semantic tokens', async () => {
        const user = userEvent.setup();
        render(<PanelHarness sections={[categorySection()]} />);
        const dialog = await openPanel(user);
        // Phone: full screen; from 768px: 400px on the right with the menu shadow; overlay and fill are tokens.
        expect(dialog.className).toMatch(/data-\[side=right\]:w-full/);
        expect(dialog.className).toMatch(/md:data-\[side=right\]:w-100/);
        expect(dialog.className).toContain('bg-popover');
        expect(dialog.className).toContain('shadow-(--shadow-menu)');
        const body = within(dialog).getByRole('button', { name: 'Тип блюда' }).closest('[data-slot="filters-body"]');
        expect(body?.className).toContain('overflow-y-auto');
        const reset = within(dialog).getByRole('button', { name: 'Сбросить' });
        expect(reset.className).toContain('flex-1');
        expect(reset.className).toContain('border-input');
        expect(reset.className).toContain('bg-card');
        expect(within(dialog).getByRole('button', { name: /Показать/ }).className).toContain('flex-1');
        expect(dialog.outerHTML).not.toMatch(/#[0-9a-f]{6}/i);
    });
});

describe('filter config helpers', () => {
    it('activeFilterCount totals the selections across sections and is 0 while any option read is pending (UI-005)', () => {
        expect(activeFilterCount([groupSection({ selectedIds: ['g1'] }), categorySection({ selectedIds: ['c2'] })])).toBe(2);
        expect(activeFilterCount([groupSection(), categorySection()])).toBe(0);
        const pending = categorySection({ selectedIds: ['c2'], options: read<FilterChoice[]>([], { loading: true, value: undefined }) });
        expect(activeFilterCount([groupSection({ selectedIds: ['g1'] }), pending])).toBe(0);
    });
});

// UI-001…UI-011: the «Фильтры» button, the active filters row and their page-level composition.
function ListFiltersHarness({ initialGroups = [], initialCategories = [], onReset }: { initialGroups?: string[]; initialCategories?: string[]; onReset?: () => void }) {
    const [groupIds, setGroupIds] = useState<string[]>(initialGroups);
    const [categoryIds, setCategoryIds] = useState<string[]>(initialCategories);
    const flip = (ids: string[], id: string) => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];
    const sections = [groupSection({ selectedIds: groupIds, onToggle: id => setGroupIds(ids => flip(ids, id)) }),
        categorySection({ selectedIds: categoryIds, onToggle: id => setCategoryIds(ids => flip(ids, id)) })];
    return <RecipeListFilters sections={sections} resultCount={4} onReset={() => { setGroupIds([]); setCategoryIds([]); onReset?.(); }} />;
}
const filtersButton = () => screen.getByRole('button', { name: /^Фильтры/ });
const chipNames = () => screen.queryAllByRole('button', { name: /^Убрать фильтр/ }).map(chip => chip.getAttribute('aria-label'));

describe('FilterButton', () => {
    it('UI-004 UI-006 shows the label with the sliders icon at every width, 44px below 768px and 40px from 768px, on the token states', () => {
        render(<FilterButton count={0} />);
        const button = screen.getByRole('button', { name: 'Фильтры' });
        expect(button.textContent).toBe('Фильтры');
        expect(button.querySelector('svg.lucide-sliders-horizontal')?.getAttribute('aria-hidden')).toBe('true');
        expect(button.className).toMatch(/(^| )h-11( |$)/);
        expect(button.className).toContain('md:h-10');
        for (const token of ['bg-card', 'border-input', 'text-foreground', 'rounded-(--radius-control)', 'hover:bg-sidebar-hover', 'active:bg-accent-pressed',
            'focus-visible:outline-2', 'focus-visible:outline-solid', 'focus-visible:outline-ring', 'focus-visible:border-input']) expect(button.className).toContain(token);
        expect(button.className).not.toMatch(/(^| )(hidden|sr-only)( |$)/);
    });

    it('UI-005 UI-007 a badge with the total follows the label and joins the accessible name; none at 0', () => {
        const { rerender } = render(<FilterButton count={2} />);
        const button = screen.getByRole('button', { name: 'Фильтры, выбрано: 2' });
        expect(button.querySelector('[data-slot="filter-count-badge"]')?.textContent).toBe('2');
        expect(button.className).toContain('pr-3');
        rerender(<FilterButton count={0} />);
        expect(screen.getByRole('button', { name: 'Фильтры' }).querySelector('[data-slot="filter-count-badge"]')).toBeNull();
    });
});

describe('ActiveFilters', () => {
    it('UI-008 UI-009 one chip per selection in section then option order, then «Сбросить»; nothing without a selection', () => {
        const { rerender, container } = render(<ActiveFilters onReset={vi.fn()} onRowGone={vi.fn()}
            sections={[groupSection({ selectedIds: ['g2'] }), categorySection({ selectedIds: ['c2', 'c1'] })]} />);
        const buttons = screen.getAllByRole('button');
        expect(buttons.map(button => button.getAttribute('aria-label') ?? button.textContent)).toEqual(
            ['Убрать фильтр «Для детей»', 'Убрать фильтр «Супы»', 'Убрать фильтр «Завтраки»', 'Сбросить']);
        const chip = buttons[0];
        expect(chip.textContent).toBe('Для детей');
        expect(chip.className).toContain('min-h-11');
        expect(chip.querySelector('svg.lucide-folder')?.getAttribute('aria-hidden')).toBe('true');
        expect(buttons[1].querySelector('svg.lucide-utensils')).toBeTruthy();
        expect(chip.querySelector('svg.lucide-x')?.getAttribute('class')).toContain('text-muted-foreground');
        const surface = chip.firstElementChild as HTMLElement;
        for (const token of ['h-9', 'bg-muted', 'pl-3', 'pr-2', 'gap-1', 'group-hover/chip:bg-secondary', 'group-active/chip:bg-accent-pressed', 'group-focus-visible/chip:outline-ring'])
            expect(surface.className).toContain(token);
        expect((chip.parentElement as HTMLElement).className).toContain('flex-wrap');
        expect((chip.parentElement as HTMLElement).className).toContain('gap-2');
        expect(buttons[3].className).toContain('text-primary-hover');
        expect(buttons[3].className).toContain('h-9');
        rerender(<ActiveFilters onReset={vi.fn()} onRowGone={vi.fn()} sections={[groupSection(), categorySection()]} />);
        expect(container.innerHTML).toBe('');
    });

    it('UI-010 a chip calls its section toggle with its option', async () => {
        const user = userEvent.setup();
        const onToggle = vi.fn();
        render(<ActiveFilters onReset={vi.fn()} onRowGone={vi.fn()} sections={[categorySection({ selectedIds: ['c2'], onToggle })]} />);
        await user.click(screen.getByRole('button', { name: 'Убрать фильтр «Завтраки»' }));
        expect(onToggle).toHaveBeenCalledWith('c2');
    });
});

describe('RecipeListFilters', () => {
    it('UI-001 UI-007 the button opens the panel as a dialog trigger, and the badge totals all sections', async () => {
        const user = userEvent.setup();
        render(<ListFiltersHarness initialGroups={['g1']} initialCategories={['c2']} />);
        const button = filtersButton();
        expect(button.getAttribute('aria-label')).toBe('Фильтры, выбрано: 2');
        expect(button.getAttribute('aria-haspopup')).toBe('dialog');
        expect(button.getAttribute('aria-expanded')).toBe('false');
        await user.click(button);
        expect(screen.getByRole('dialog', { name: 'Фильтры' })).toBeTruthy();
        expect(button.getAttribute('aria-expanded')).toBe('true');
    });

    it('UI-005 UI-008 ticking in the panel adds chips in section order, and the badge follows', async () => {
        const user = userEvent.setup();
        render(<ListFiltersHarness />);
        expect(chipNames()).toEqual([]);
        await user.click(filtersButton());
        const dialog = screen.getByRole('dialog', { name: 'Фильтры' });
        await user.click(within(dialog).getByRole('button', { name: 'Тип блюда' }));
        await user.click(within(dialog).getByRole('checkbox', { name: 'Завтраки' }));
        await user.click(within(dialog).getByRole('checkbox', { name: 'Для детей' }));
        await user.keyboard('{Escape}');
        expect(chipNames()).toEqual(['Убрать фильтр «Для детей»', 'Убрать фильтр «Завтраки»']);
        expect(filtersButton().getAttribute('aria-label')).toBe('Фильтры, выбрано: 2');
    });

    it('UI-010 removing a chip unticks it, lowers the badge and focuses the next chip, else «Сбросить»', async () => {
        const user = userEvent.setup();
        render(<ListFiltersHarness initialGroups={['g2']} initialCategories={['c2']} />);
        await user.click(screen.getByRole('button', { name: 'Убрать фильтр «Для детей»' }));
        expect(chipNames()).toEqual(['Убрать фильтр «Завтраки»']);
        expect(filtersButton().getAttribute('aria-label')).toBe('Фильтры, выбрано: 1');
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Убрать фильтр «Завтраки»' }));
        await user.click(screen.getByRole('button', { name: 'Убрать фильтр «Завтраки»' }));
        expect(chipNames()).toEqual([]);
        expect(screen.queryByRole('button', { name: 'Сбросить' })).toBeNull();
    });

    it('UI-010 removing the last chip of several moves focus to «Сбросить»', async () => {
        const user = userEvent.setup();
        render(<ListFiltersHarness initialCategories={['c1', 'c2']} />);
        await user.click(screen.getByRole('button', { name: 'Убрать фильтр «Завтраки»' }));
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Сбросить' }));
        await user.click(filtersButton());
        const dialog = screen.getByRole('dialog', { name: 'Фильтры' });
        await user.click(within(dialog).getByRole('button', { name: /^Тип блюда/ }));
        expect((within(dialog).getByRole('checkbox', { name: 'Завтраки' }) as HTMLInputElement).checked).toBe(false);
    });

    it('UI-011 «Сбросить» clears every selection, removes the row and focuses the «Фильтры» button', async () => {
        const user = userEvent.setup();
        const onReset = vi.fn();
        render(<ListFiltersHarness initialGroups={['g1']} initialCategories={['c1']} onReset={onReset} />);
        await user.click(screen.getByRole('button', { name: 'Сбросить' }));
        expect(onReset).toHaveBeenCalledTimes(1);
        expect(chipNames()).toEqual([]);
        expect(screen.queryByRole('button', { name: 'Сбросить' })).toBeNull();
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Фильтры' }));
    });
});
