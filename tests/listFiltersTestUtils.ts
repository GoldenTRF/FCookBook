import { screen, waitFor, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import { expect } from 'vitest';

// Page-level helpers for the recipe list Filters Panel (docs/ui-specs/recipe-filters-panel.md).
type User = ReturnType<typeof userEvent.setup>;
export type FilterSectionTitle = 'Тип блюда' | 'Группы' | 'Сложность' | 'Время приготовления';
const sectionIcon: Record<FilterSectionTitle, string> = { 'Тип блюда': 'lucide-utensils', 'Группы': 'lucide-folder', 'Сложность': 'lucide-flame',
    'Время приготовления': 'lucide-clock' };
const main = () => within(screen.getByRole('main', { hidden: true }));

export const filtersButton = () => main().getByRole('button', { name: /^Фильтры/, hidden: true });
export const queryFiltersButton = () => main().queryByRole('button', { name: /^Фильтры/, hidden: true });
export const findFiltersButton = () => main().findByRole('button', { name: /^Фильтры/, hidden: true });
export const filtersDialog = () => screen.getByRole('dialog', { name: 'Фильтры' });

/** The active-filter chips of one section (UI-008, UI-009): the number of its selected options. */
export function filterChips(section: FilterSectionTitle) {
    return main().queryAllByRole('button', { name: /^Убрать фильтр/, hidden: true }).filter(chip => chip.querySelector(`svg.${sectionIcon[section]}`));
}

/** Opens the panel (if closed) and expands the section (if collapsed). */
export async function openFilterSection(user: User, section: FilterSectionTitle) {
    if (!screen.queryByRole('dialog', { name: 'Фильтры' })) await user.click(await findFiltersButton());
    const header = within(filtersDialog()).getByRole('button', { name: new RegExp(`^${section}`) });
    if (header.getAttribute('aria-expanded') !== 'true') await user.click(header);
    return filtersDialog();
}

/** The section headers of the open panel in order (recipe-filters-difficulty-time UI-001): title, aria-expanded and icon. */
export const filterSectionHeaders = () => within(filtersDialog()).getAllByRole('button', { name: sectionTitle })
    .map(header => ({ title: sectionTitle.exec(header.textContent ?? '')?.[0], expanded: header.getAttribute('aria-expanded'),
        icon: header.querySelector('svg')?.getAttribute('class')?.split(/\s+/).find(name => /^lucide-(?!chevron)/.test(name)) }));
const sectionTitle = /^(Группы|Тип блюда|Сложность|Время приготовления)/;
/** The labels of the visible active-filter chips in order (UI-007). */
export const filterChipLabels = () => main().queryAllByRole('button', { name: /^Убрать фильтр/, hidden: true }).map(chip => chip.textContent);

export async function closeFilters(user: User) {
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Фильтры' })).toBeNull());
}

/** Ticks or unticks the named options of a section and leaves the panel open. */
export async function tickFilters(user: User, section: FilterSectionTitle, ...names: string[]) {
    const dialog = await openFilterSection(user, section);
    for (const name of names) await user.click(await within(dialog).findByRole('checkbox', { name }));
    return dialog;
}
export const filterOption = async (name: string) => within(filtersDialog()).findByRole<HTMLInputElement>('checkbox', { name });

/** Ticks or unticks the named options of a section, then closes the panel so the page is accessible again. */
export async function toggleFilters(user: User, section: FilterSectionTitle, ...names: string[]) {
    const dialog = await openFilterSection(user, section);
    for (const name of names) await user.click(await within(dialog).findByRole('checkbox', { name }));
    await closeFilters(user);
}

/** A panel option's accessible name (UI-026): its label text without the aria-hidden count and the hidden description. */
export function filterOptionName(checkbox: Element) {
    const label = checkbox.closest('label')?.cloneNode(true);
    if (!(label instanceof Element)) return null;
    label.querySelectorAll('[aria-hidden="true"], [hidden]').forEach(node => node.remove());
    return label.textContent;
}
/** The visible, aria-hidden recipe count after a «Группы» option name (UI-027); null without a count. */
export const filterOptionCount = (checkbox: Element) => checkbox.closest('label')?.querySelector('span[aria-hidden="true"]') ?? null;
/** The option's accessible description: the count in words (UI-027). */
export const filterOptionDescription = (checkbox: Element) => (checkbox.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
    .map(id => document.getElementById(id)?.textContent);
