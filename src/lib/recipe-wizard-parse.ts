// Parsing rules of the create-recipe wizard (issue #188): Quick Entry ingredient lines
// (docs/ui-specs/create-recipe-ingredients.md UI-010…UI-012, UI-040…UI-045; «Вставить списком» is not implemented,
// owner decision 2026-12-29) and the split of pasted step text (docs/ui-specs/create-recipe-steps.md UI-023…UI-026). Pure functions, no I/O.
import type { RecipeDraftIngredient } from '../types/recipes';
import { parseIngredientQuantity } from './recipe-rules';

export const WIZARD_UNIT_TO_TASTE = 'по вкусу';
export const WIZARD_UNIT_NONE = '—';
/** The wizard's unit list in design order (UI-012). */
export const WIZARD_UNITS = ['г', 'шт.', 'ст. л.', 'ч. л.', 'мл', 'кг', 'л', 'щепотка', WIZARD_UNIT_TO_TASTE, WIZARD_UNIT_NONE] as const;
export type WizardUnit = (typeof WIZARD_UNITS)[number];

/** How a chosen unit is saved (UI-012): «—» is unit null, «по вкусу» is the to-taste state, any other unit its text. */
export function wizardUnitToDraft(unit: WizardUnit): Pick<RecipeDraftIngredient, 'unit' | 'is_to_taste'> {
    if (unit === WIZARD_UNIT_TO_TASTE) return { unit: null, is_to_taste: true };
    return { unit: unit === WIZARD_UNIT_NONE ? null : unit, is_to_taste: false };
}

/**
 * One parsed ingredient line. `unit` is a unit of `WIZARD_UNITS` other than «по вкусу» and «—», or null («—»);
 * `is_to_taste` has quantity and unit null. `check` marks a line whose amount was not fully recognised («Проверьте»,
 * UI-044, UI-045); such a row is still valid in the form.
 */
export interface ParsedIngredient extends Pick<RecipeDraftIngredient, 'name' | 'quantity' | 'unit' | 'is_to_taste'> {
    check: boolean;
}

// Units with their synonyms (UI-043); every form may end with a dot. Longer forms come first in each alternation.
const SPOON_CASES = String.raw`(?:ая|ой|ую|ые|ых|ыми|ым)\s+(?:ложк(?:а|и|е|у|ой|ам|ами|ах)|ложек)`;
const UNIT_SYNONYMS: ReadonlyArray<readonly [WizardUnit, string]> = [
    ['ст. л.', String.raw`столов${SPOON_CASES}|ст\.?\s*л`],
    ['ч. л.', String.raw`чайн${SPOON_CASES}|ч\.?\s*л`],
    ['г', 'граммов|грамма|грамм|гр|г'],
    ['кг', 'кг'],
    ['мл', 'мл'],
    ['л', 'л'],
    ['шт.', 'шт'],
    ['щепотка', 'щепотки|щепотка|щеп']
];
const unitPattern = (synonyms: string) => String.raw`(?:${synonyms})\.?(?!\p{L})`;
const ANY_UNIT = unitPattern(UNIT_SYNONYMS.map(([, synonyms]) => synonyms).join('|'));
const UNIT_MATCHERS = UNIT_SYNONYMS.map(([unit, synonyms]) => [unit, new RegExp(`^${unitPattern(synonyms)}$`, 'iu')] as const);
// A number candidate, validated later: fractions and ranges are taken whole so that they make the line «Проверьте».
const NUMBER = String.raw`\d[\d.,]*(?:\s*[/\-–]\s*\d[\d.,]*)?`;
const NUMBER_AMOUNT = new RegExp(String.raw`(?<![\p{L}\d.,])(${NUMBER})(?:\s*(${ANY_UNIT}))?`, 'giu');
const TO_TASTE = /(?<!\p{L})по\s+вкусу(?!\p{L})/giu;
const UNIT_AT_START = new RegExp(`^${ANY_UNIT}`, 'iu');
const UNIT_AT_END = new RegExp(String.raw`(?<=[\s,—–-])${ANY_UNIT}$`, 'iu');
const LIST_MARKER = /^(?:[-•*]|\d+[.)])(?:\s+|$)/u;
const SEPARATORS = /^[\s,—–-]+|[\s,—–-]+$/gu;

interface Amount { start: number; end: number; quantity: string | null; unit: string | null; toTaste: boolean }

function canonicalUnit(text: string): WizardUnit | null {
    return UNIT_MATCHERS.find(([, matcher]) => matcher.test(text.trim()))?.[0] ?? null;
}

function capitalize(text: string): string {
    return text.charAt(0).toLocaleUpperCase('ru') + text.slice(1);
}

/** UI-040: trims and removes a leading list marker; null for an empty or marker-only line. */
function cleanLine(text: string): string | null {
    const line = text.trim().replace(LIST_MARKER, '').trim();
    return line.length > 0 ? line : null;
}

/** Every amount of the line, in order: a number with an optional unit, «по вкусу», a unit alone at either end. */
function findAmounts(line: string): Amount[] {
    const amounts: Amount[] = [];
    for (const match of line.matchAll(NUMBER_AMOUNT)) {
        amounts.push({ start: match.index, end: match.index + match[0].length, quantity: match[1], unit: match[2] ?? null, toTaste: false });
    }
    for (const match of line.matchAll(TO_TASTE)) {
        amounts.push({ start: match.index, end: match.index + match[0].length, quantity: null, unit: null, toTaste: true });
    }
    const overlaps = (start: number) => amounts.some(amount => start >= amount.start && start < amount.end);
    for (const pattern of [UNIT_AT_START, UNIT_AT_END]) {
        const match = pattern.exec(line);
        if (match && !overlaps(match.index)) {
            amounts.push({ start: match.index, end: match.index + match[0].length, quantity: null, unit: match[0], toTaste: false });
        }
    }
    return amounts.sort((left, right) => left.start - right.start);
}

function parseCleanLine(line: string): ParsedIngredient {
    const unrecognised: ParsedIngredient = { name: capitalize(line), quantity: null, unit: null, is_to_taste: false, check: true };
    const amounts = findAmounts(line);
    const first = amounts[0];
    if (!first) return { ...unrecognised, check: false };
    const quantity = first.quantity === null ? null : parseIngredientQuantity(first.quantity);
    if (first.quantity !== null && quantity === null) return unrecognised;
    const name = `${line.slice(0, first.start)} ${line.slice(first.end)}`.replace(/\s+/gu, ' ').replace(SEPARATORS, '');
    if (name.length === 0) return unrecognised;
    return {
        name: capitalize(name),
        quantity,
        unit: first.unit === null ? null : canonicalUnit(first.unit),
        is_to_taste: first.toTaste,
        check: amounts.length > 1
    };
}

/**
 * Quick entry (UI-019, UI-040…UI-045): parses one typed line into an ingredient, or null when the line is empty or
 * only a list marker. A line ending with «:» stays an ingredient. Names are not cut at 50 characters (UI-008).
 */
export function parseIngredientLine(text: string): ParsedIngredient | null {
    const line = cleanLine(text);
    return line === null ? null : parseCleanLine(line);
}

/**
 * Paragraphs of pasted step text (steps UI-023, UI-026): separated by one or more blank (empty or whitespace-only)
 * lines; single line breaks stay (as «\n»); each paragraph trimmed, empty ones dropped, numbering kept, nothing cut.
 * The notice is offered for 2 or more paragraphs; «Разбить» (UI-025) keeps the first in the current step.
 */
export function splitStepText(text: string): string[] {
    return text
        .replace(/\r\n?/gu, '\n')
        .split(/\n[^\S\n]*\n(?:[^\S\n]*\n)*/u)
        .map(paragraph => paragraph.trim())
        .filter(paragraph => paragraph.length > 0);
}
