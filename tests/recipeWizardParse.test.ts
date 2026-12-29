import { describe, expect, it } from 'vitest';
import {
    countPastedIngredients,
    formatGroupCount,
    formatIngredientCount,
    parseIngredientLine,
    parseIngredientList,
    splitStepText,
    WIZARD_UNITS,
    wizardUnitToDraft,
    type ParsedIngredient
} from '../src/lib/recipe-wizard-parse';

const parsed = (
    name: string, quantity: number | null = null, unit: string | null = null,
    extra: Partial<Pick<ParsedIngredient, 'is_to_taste' | 'check'>> = {}
): ParsedIngredient => ({ name, quantity, unit, is_to_taste: false, check: false, ...extra });

describe('wizard unit list (create-recipe-ingredients UI-012)', () => {
    it('lists the units in design order with «по вкусу» and «—» last', () => {
        expect(WIZARD_UNITS).toEqual(['г', 'шт.', 'ст. л.', 'ч. л.', 'мл', 'кг', 'л', 'щепотка', 'по вкусу', '—']);
    });

    it('saves «—» as unit null, «по вкусу» as the to-taste state and any other unit as its text', () => {
        expect(wizardUnitToDraft('—')).toEqual({ unit: null, is_to_taste: false });
        expect(wizardUnitToDraft('по вкусу')).toEqual({ unit: null, is_to_taste: true });
        expect(wizardUnitToDraft('ст. л.')).toEqual({ unit: 'ст. л.', is_to_taste: false });
    });
});

describe('parseIngredientLine: cleanup (UI-040)', () => {
    it('returns null for empty, whitespace-only and marker-only lines', () => {
        for (const text of ['', '   ', '\t', '-', ' • ', '*', '3.', '12)']) expect(parseIngredientLine(text), text).toBeNull();
    });

    it('removes a leading list marker followed by a space', () => {
        for (const text of ['- Мука 300 г', '• Мука 300 г', '* Мука 300 г', '1. Мука 300 г', '12) Мука 300 г', '  - Мука 300 г  ']) {
            expect(parseIngredientLine(text), text).toEqual(parsed('Мука', 300, 'г'));
        }
    });

    it('keeps a marker without a following space as part of the line', () => {
        expect(parseIngredientLine('-Мука')).toEqual(parsed('-Мука'));
    });
});

describe('parseIngredientLine: recognised formats (UI-041, UI-044)', () => {
    it.each([
        ['Мука 300 г', parsed('Мука', 300, 'г')],
        ['300 г муки', parsed('Муки', 300, 'г')],
        ['Яйцо — 2 шт', parsed('Яйцо', 2, 'шт.')],
        ['Яйцо - 2 шт', parsed('Яйцо', 2, 'шт.')],
        ['Мука, 300 г', parsed('Мука', 300, 'г')],
        ['Мука 300г', parsed('Мука', 300, 'г')],
        ['2 яйца', parsed('Яйца', 2, null)],
        ['Соль по вкусу', parsed('Соль', null, null, { is_to_taste: true })],
        ['Соль — по вкусу', parsed('Соль', null, null, { is_to_taste: true })],
        ['щепотка соли', parsed('Соли', null, 'щепотка')],
        ['Молоко 1,5 л', parsed('Молоко', 1.5, 'л')],
        ['Молоко 0.5 л', parsed('Молоко', 0.5, 'л')],
        ['Мука', parsed('Мука')],
        ['мёд', parsed('Мёд')],
        ['2 лимона', parsed('Лимона', 2, null)]
    ])('«%s»', (text, expected) => {
        expect(parseIngredientLine(text)).toEqual(expected);
    });

    it('takes the first of several amounts, keeps the rest in the name and marks the line «Проверьте»', () => {
        expect(parseIngredientLine('Яйцо 2 шт по 50 г')).toEqual(parsed('Яйцо по 50 г', 2, 'шт.', { check: true }));
    });

    it('keeps the grammatical case and does not trim names to the 50-character limit', () => {
        const name = 'Очень длинное название ингредиента, длиннее пятидесяти знаков';
        expect(parseIngredientLine(`${name} 300 г`)).toEqual(parsed(name, 300, 'г'));
    });
});

describe('parseIngredientLine: quantity (UI-010, UI-042, UI-045)', () => {
    it('accepts a quantity of up to 5 characters', () => {
        expect(parseIngredientLine('Мука 12345 г')).toEqual(parsed('Мука', 12345, 'г'));
        expect(parseIngredientLine('Мука 12,25 г')).toEqual(parsed('Мука', 12.25, 'г'));
    });

    it.each(['Мука 123456 г', 'Мука 1/2 стакана', 'Яйца 1-2 шт', 'Яйца 1 - 2 шт', 'Мука 0 г', 'Мука 1,2,3 г', '300 г'])(
        'marks «%s» as «Проверьте» with the whole line as the name',
        text => {
            expect(parseIngredientLine(text)).toEqual(parsed(text.charAt(0).toUpperCase() + text.slice(1), null, null, { check: true }));
        }
    );
});

describe('parseIngredientLine: unit synonyms (UI-043)', () => {
    it.each([
        ['г', ['г', 'г.', 'гр', 'гр.', 'грамм', 'грамма', 'граммов', 'Г', 'ГР', 'Грамм']],
        ['ст. л.', ['ст.л.', 'ст.л', 'ст л', 'ст. л.', 'ст. л', 'СТ.Л.', 'столовая ложка', 'столовые ложки', 'столовых ложек', 'столовой ложки', 'Столовую ложку']],
        ['ч. л.', ['ч.л.', 'ч.л', 'ч л', 'ч. л.', 'чайная ложка', 'чайные ложки', 'чайных ложек', 'чайной ложки', 'Чайную ложку']],
        ['шт.', ['шт', 'шт.', 'ШТ']],
        ['щепотка', ['щеп', 'щеп.', 'щепотка', 'щепотки']],
        ['мл', ['мл', 'мл.', 'МЛ']],
        ['л', ['л', 'л.', 'Л']],
        ['кг', ['кг', 'кг.', 'КГ']]
    ])('maps the synonyms of «%s»', (unit, synonyms) => {
        for (const synonym of synonyms) {
            expect(parseIngredientLine(`Сахар 2 ${synonym}`), synonym).toEqual(parsed('Сахар', 2, unit));
        }
    });

    it('recognises «по вкусу» case-insensitively', () => {
        expect(parseIngredientLine('Перец ПО ВКУСУ')).toEqual(parsed('Перец', null, null, { is_to_taste: true }));
    });

    it('does not take a unit from the start of a longer word', () => {
        expect(parseIngredientLine('2 гвоздики')).toEqual(parsed('Гвоздики', 2, null));
        expect(parseIngredientLine('Мука 2 штуки')).toEqual(parsed('Мука штуки', 2, null));
    });
});

describe('parseIngredientList (UI-046, UI-047, UI-051)', () => {
    it('returns one row per ingredient line with Windows line endings and skips empty lines', () => {
        expect(parseIngredientList('Мука 300 г\r\n\r\n- Соль по вкусу\r\n', { grouped: false })).toEqual([
            { kind: 'ingredient', ingredient: parsed('Мука', 300, 'г') },
            { kind: 'ingredient', ingredient: parsed('Соль', null, null, { is_to_taste: true }) }
        ]);
    });

    it('marks unrecognised lines as check and names over 50 characters as error, error winning over check', () => {
        const longName = 'А'.repeat(51);
        expect(parseIngredientList(`Мука 1/2 стакана\n${longName} 2 г\n${'Б'.repeat(50)}\n${longName} 1/2`, { grouped: false })).toEqual([
            { kind: 'check', ingredient: parsed('Мука 1/2 стакана', null, null, { check: true }) },
            { kind: 'error', ingredient: parsed(longName, 2, 'г') },
            { kind: 'ingredient', ingredient: parsed('Б'.repeat(50)) },
            { kind: 'error', ingredient: parsed(`${longName} 1/2`, null, null, { check: true }) }
        ]);
    });

    it('keeps duplicate lines', () => {
        expect(parseIngredientList('Соль\nсоль', { grouped: false })).toEqual([
            { kind: 'ingredient', ingredient: parsed('Соль') },
            { kind: 'ingredient', ingredient: parsed('Соль') }
        ]);
    });

    it('turns lines ending with «:» into groups when the list is ungrouped and skips empty headers', () => {
        expect(parseIngredientList('Вода 1 л\nТесто:\n- Мука 300 г\n :\n Крем : \nСливки 200 мл', { grouped: false })).toEqual([
            { kind: 'ingredient', ingredient: parsed('Вода', 1, 'л') },
            { kind: 'group', name: 'Тесто' },
            { kind: 'ingredient', ingredient: parsed('Мука', 300, 'г') },
            { kind: 'group', name: 'Крем' },
            { kind: 'ingredient', ingredient: parsed('Сливки', 200, 'мл') }
        ]);
    });

    it('skips header lines when the list is already grouped', () => {
        expect(parseIngredientList('Тесто:\nМука 300 г', { grouped: true })).toEqual([
            { kind: 'ingredient', ingredient: parsed('Мука', 300, 'г') }
        ]);
    });

    it('returns no rows for empty text', () => {
        expect(parseIngredientList(' \n\r\n ', { grouped: false })).toEqual([]);
    });
});

describe('parseIngredientLine: quick entry group-like lines (UI-019)', () => {
    it('keeps a line ending with «:» as an ingredient named by the whole line', () => {
        expect(parseIngredientLine('тесто:')).toEqual(parsed('Тесто:'));
    });
});

describe('preview counts (UI-050, UI-052)', () => {
    it('counts every ingredient, check and error row but not group rows', () => {
        const rows = parseIngredientList(`Тесто:\nМука 300 г\nМука 1/2\n${'А'.repeat(51)}`, { grouped: false });
        expect(countPastedIngredients(rows)).toBe(3);
        expect(countPastedIngredients(parseIngredientList('Тесто:\nКрем:', { grouped: false }))).toBe(0);
    });

    it.each([[0, '0 ингредиентов'], [1, '1 ингредиент'], [2, '2 ингредиента'], [5, '5 ингредиентов'], [11, '11 ингредиентов'], [21, '21 ингредиент'], [22, '22 ингредиента']])(
        'formats %i ingredients', (count, text) => expect(formatIngredientCount(count)).toBe(text)
    );

    it.each([[1, '1 группа'], [3, '3 группы'], [5, '5 групп'], [12, '12 групп'], [21, '21 группа']])(
        'formats %i groups', (count, text) => expect(formatGroupCount(count)).toBe(text)
    );
});

describe('splitStepText (create-recipe-steps UI-023, UI-025, UI-026)', () => {
    it('splits on one or more blank lines, keeps single line breaks and trims paragraphs', () => {
        expect(splitStepText('  Шаг один.\nещё строка  \n\n\nШаг два.\n \t \nШаг три.  ')).toEqual(['Шаг один.\nещё строка', 'Шаг два.', 'Шаг три.']);
    });

    it('handles Windows line endings', () => {
        expect(splitStepText('Раз.\r\n\r\nДва.\r\nещё')).toEqual(['Раз.', 'Два.\nещё']);
    });

    it('returns five paragraphs for the acceptance text and keeps numbering', () => {
        expect(splitStepText('1. Раз.\n\n2) Два.\n\nШаг 3: Три.\n\nЧетыре.\n\nПять.')).toEqual(['1. Раз.', '2) Два.', 'Шаг 3: Три.', 'Четыре.', 'Пять.']);
    });

    it('returns one paragraph for text without blank lines and none for blank text', () => {
        expect(splitStepText('1. Раз.\n2. Два.')).toEqual(['1. Раз.\n2. Два.']);
        expect(splitStepText(' \n\n \r\n')).toEqual([]);
    });

    it('never cuts long paragraphs', () => {
        const long = 'с'.repeat(200);
        expect(splitStepText(`${long}\n\nКороткий.`)).toEqual([long, 'Короткий.']);
    });
});
