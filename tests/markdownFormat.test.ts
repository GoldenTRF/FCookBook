import { describe, expect, it } from 'vitest';
import { applyMarkdownAction, changedRange, continueList } from '../src/components/recipes/markdown-format';
import type { MarkdownAction, TextEdit } from '../src/components/recipes/markdown-format';

// Issue #55, requirements M-04 and M-05 (architect task). Text states are written with markers:
// «…» is the selection, ‸ is a collapsed caret. Neither character occurs in the test texts themselves.
function parse(marked: string): TextEdit {
    const caret = marked.indexOf('‸');
    if (caret >= 0) return { value: marked.replace('‸', ''), selectionStart: caret, selectionEnd: caret };
    const start = marked.indexOf('«');
    const end = marked.indexOf('»') - 1;
    return { value: marked.replace('«', '').replace('»', ''), selectionStart: start, selectionEnd: end };
}
function show(edit: TextEdit | null) {
    if (!edit) return null;
    const { value, selectionStart: start, selectionEnd: end } = edit;
    return start === end ? `${value.slice(0, start)}‸${value.slice(start)}`
        : `${value.slice(0, start)}«${value.slice(start, end)}»${value.slice(end)}`;
}
const apply = (action: MarkdownAction, marked: string, maxLength = 1000) => show(applyMarkdownAction(action, parse(marked), maxLength));

describe('M-04 bold and italic', () => {
    it.each([
        ['wraps the selection and keeps it selected', 'Паста «томатная» с базиликом', 'Паста **«томатная»** с базиликом'],
        ['inserts the markers with the caret between them', 'Соус ‸', 'Соус **‸**'],
        ['unwraps markers inside the selection', 'Паста «**томатная**»', 'Паста «томатная»'],
        ['unwraps markers immediately around the selection', 'Паста **«томатная»**', 'Паста «томатная»'],
        ['removes empty markers around the caret', 'Соус **‸**', 'Соус ‸'],
        ['keeps surrounding spaces outside the markers', '«томатная »паста', '**«томатная»** паста'],
        ['wraps a multi-line selection as a whole', '«мука\nсоль»', '**«мука\nсоль»**']
    ])('bold %s', (_name, before, after) => expect(apply('bold', before)).toBe(after));
    it.each([
        ['wraps the selection', 'Очень «вкусно»', 'Очень _«вкусно»_'],
        ['inserts the markers with the caret between them', '‸', '_‸_'],
        ['unwraps markers inside the selection', '«_вкусно_»', '«вкусно»'],
        ['unwraps markers immediately around the selection', '_«вкусно»_', '«вкусно»'],
        ['does not mistake bold markers for italic ones', '«**вкусно**»', '_«**вкусно**»_']
    ])('italic %s', (_name, before, after) => expect(apply('italic', before)).toBe(after));
});

describe('M-04 heading', () => {
    it.each([
        ['prefixes the current line when nothing is selected', 'Шаги\nМу‸ка', 'Шаги\n### Му‸ка'],
        ['starts a heading on an empty line', '‸', '### ‸'],
        ['removes the prefix from the current line', 'Шаги\n### Му‸ка', 'Шаги\nМу‸ка'],
        ['prefixes every selected line and selects them', 'x\nпер«вая\nвто»рая', 'x\n«### первая\n### вторая»'],
        ['adds the prefix only where it is missing', '«### первая\nвторая»', '«### первая\n### вторая»'],
        ['removes the prefix when every selected line has it', '«### первая\n### вторая»', '«первая\nвторая»'],
        ['replaces another heading level', '## Шаги‸', '### Шаги‸'],
        ['leaves blank lines inside a multi-line selection alone', '«первая\n\nвторая»', '«### первая\n\n### вторая»']
    ])('%s', (_name, before, after) => expect(apply('heading', before)).toBe(after));
});

describe('M-04 link', () => {
    it('wraps the selection as the link text and selects the url placeholder', () => {
        expect(apply('link', 'Рецепт «бабушки» тут')).toBe('Рецепт [бабушки](«url») тут');
    });
    it('inserts an empty link with the caret inside the brackets', () => {
        expect(apply('link', 'См. ‸')).toBe('См. [‸](url)');
    });
});

describe('M-04 lists', () => {
    it.each([
        ['bulletList', 'starts an item on an empty line', '‸', '- ‸'],
        ['numberedList', 'starts an item on an empty line', '‸', '1. ‸'],
        ['taskList', 'starts an item on an empty line', '‸', '- [ ] ‸'],
        ['bulletList', 'prefixes the current line when the caret is at its start', 'Шаги\n‸мука', 'Шаги\n- ‸мука'],
        ['bulletList', 'prefixes every selected line', '«мука\nсоль»', '«- мука\n- соль»'],
        ['numberedList', 'numbers the selected lines sequentially', '«мука\nсоль\nсахар»', '«1. мука\n2. соль\n3. сахар»'],
        ['taskList', 'prefixes every selected line', '«мука\nсоль»', '«- [ ] мука\n- [ ] соль»'],
        ['numberedList', 'skips blank lines in a multi-line selection', '«мука\n\nсоль»', '«1. мука\n\n2. соль»'],
        ['bulletList', 'ignores the line after a selection that ends at its start', '«мука\nсоль\n»сахар', '«- мука\n- соль»\nсахар']
    ] as const)('%s %s', (action, _name, before, after) => expect(apply(action, before)).toBe(after));

    it.each([
        ['bulletList', '«- мука\n- соль»', '«мука\nсоль»'],
        ['numberedList', '«1. мука\n2. соль»', '«мука\nсоль»'],
        ['taskList', '«- [ ] мука\n- [x] соль»', '«мука\nсоль»'],
        ['bulletList', '- мука‸', 'мука‸'],
        ['taskList', '- [ ] мука‸', 'мука‸'],
        ['numberedList', '1‸. мука', '‸мука']
    ] as const)('%s removes the prefix when every selected line has it: %s', (action, before, after) => {
        expect(apply(action, before)).toBe(after);
    });

    it.each([
        ['bulletList', 'adds the prefix only where it is missing', '«- мука\nсоль»', '«- мука\n- соль»'],
        ['bulletList', 'converts a numbered list', '«1. мука\n2. соль»', '«- мука\n- соль»'],
        ['numberedList', 'converts a task list', '«- [ ] мука\n- [ ] соль»', '«1. мука\n2. соль»'],
        ['bulletList', 'does not treat task items as bullet items', '«- [ ] мука»', '«- мука»'],
        ['taskList', 'converts a bullet list', '«- мука»', '«- [ ] мука»']
    ] as const)('%s %s', (action, _name, before, after) => expect(apply(action, before)).toBe(after));

    it.each([
        ['bulletList', 'Шаги:‸', 'Шаги:\n- ‸'],
        ['numberedList', 'Шаги: «мука\nсоль»', 'Шаги: \n«1. мука\n2. соль»'],
        ['taskList', 'Купить «муку» и соль', 'Купить \n«- [ ] муку и соль»']
    ] as const)('%s starts on a new line when the selection starts mid-line: %s', (action, before, after) => {
        expect(apply(action, before)).toBe(after);
    });
});

describe('M-04 line actions at the start of the text', () => {
    // Review finding C1: a caret or selection at offset 0 before a leading line break must not duplicate it.
    it.each([
        ['heading', 'caret before a leading empty line', '‸\n\nабв', '### ‸\n\nабв'],
        ['heading', 'selection of the leading line break', '«\n»абв', '«### »\nабв'],
        ['bulletList', 'caret before a leading empty line', '‸\nабв', '- ‸\nабв'],
        ['bulletList', 'selection of the leading line break', '«\n»абв', '«- »\nабв'],
        ['numberedList', 'caret at the start of the first line', '‸абв', '1. ‸абв']
    ] as const)('%s with a %s', (action, _name, before, after) => expect(apply(action, before)).toBe(after));
});

describe('M-05 description limit', () => {
    it('leaves the text unchanged when the result would exceed the limit', () => {
        expect(applyMarkdownAction('bold', parse('ab«c»'), 6)).toBeNull();
        expect(applyMarkdownAction('numberedList', parse('«a\nb»'), 8)).toBeNull();
    });
    it('applies a result of exactly the limit', () => {
        expect(show(applyMarkdownAction('bold', parse('ab«c»'), 7))).toBe('ab**«c»**');
    });
    it('still shortens a stored value that is over the limit', () => {
        expect(show(applyMarkdownAction('bold', parse('**«abc»**'), 2))).toBe('«abc»');
    });
});

// M-12 (native undo): a toolbar result is applied as one replacement of the smallest changed range.
describe('M-12 changed range', () => {
    it.each([
        ['an insertion only', 'Соус ', 'Соус ****', { start: 5, end: 5, replacement: '****' }],
        ['a deletion only', '- соль', 'соль', { start: 0, end: 2, replacement: '' }],
        ['a replacement inside common text', '1. мука', '- мука', { start: 0, end: 2, replacement: '-' }],
        ['a wrap of Cyrillic text', 'Паста соус', 'Паста **соус**', { start: 6, end: 10, replacement: '**соус**' }],
        ['identical values', 'мука', 'мука', { start: 4, end: 4, replacement: '' }],
        ['a prefix and suffix that would overlap', 'аа', 'ааа', { start: 2, end: 2, replacement: 'а' }],
        ['an empty old value', '', '### ', { start: 0, end: 0, replacement: '### ' }]
    ])('covers %s', (_name, before, after, expected) => {
        expect(changedRange(before, after)).toEqual(expected);
        const { start, end, replacement } = changedRange(before, after);
        expect(before.slice(0, start) + replacement + before.slice(end)).toBe(after);
    });
});

// M-14: Enter in a list item continues the list as on GitHub. null means "not intercepted": the browser inserts its own newline.
describe('M-14 Enter continues lists', () => {
    const enter = (marked: string, maxLength = 1000) => show(continueList(parse(marked), maxLength));
    it.each([
        ['a bullet item', '- мука‸', '- мука\n- ‸'],
        ['a bullet item with an asterisk', '* мука‸', '* мука\n* ‸'],
        ['a bullet item with a plus', '+ мука‸', '+ мука\n+ ‸'],
        ['a numbered item with the next number', '1. мука‸', '1. мука\n2. ‸'],
        ['a numbered item from 9 to 10', '9. мука‸', '9. мука\n10. ‸'],
        ['a numbered item with a parenthesis', '3) мука‸', '3) мука\n4) ‸'],
        ['an unchecked task item', '- [ ] мука‸', '- [ ] мука\n- [ ] ‸'],
        ['a checked task item as an unchecked one', '- [x] мука‸', '- [x] мука\n- [ ] ‸'],
        ['an upper-case checked task item with its bullet', '* [X] мука‸', '* [X] мука\n* [ ] ‸'],
        ['an indented item with the same indentation', '- мука\n  - соль‸', '- мука\n  - соль\n  - ‸'],
        ['a tab-indented numbered item', '\t2. соль‸', '\t2. соль\n\t3. ‸'],
        ['the middle line without renumbering later items', '1. мука‸\n2. соль', '1. мука\n2. ‸\n2. соль'],
        ['the first line of a longer text', '- мука‸\nШаги', '- мука\n- ‸\nШаги'],
        ['an item with a caret mid-text, moving the rest into the new item', '- му‸ка', '- му\n- ‸ка'],
        ['an item with the caret right after the marker and text after it', '- ‸мука', '- \n- ‸мука']
    ])('continues %s', (_name, before, after) => expect(enter(before)).toBe(after));

    it.each([
        ['an empty bullet item', '- мука\n- ‸', '- мука\n‸'],
        ['an empty numbered item', '1. мука\n2. ‸', '1. мука\n‸'],
        ['an empty task item', '- [ ] мука\n- [ ] ‸', '- [ ] мука\n‸'],
        ['an empty item with trailing spaces', '- мука\n-   ‸', '- мука\n‸'],
        ['an empty indented item', '- мука\n  - ‸', '- мука\n‸'],
        ['an empty item followed by more text', '- ‸\nШаги', '‸\nШаги'],
        ['an empty item at the start of the text', '- ‸', '‸']
    ])('leaves the list from %s by removing its marker', (_name, before, after) => expect(enter(before)).toBe(after));

    it.each([
        ['a plain line', 'Шаги‸'],
        ['an empty text', '‸'],
        ['an empty line after a list', '- мука\n‸'],
        ['a caret inside the marker', '-‸ мука'],
        ['a caret inside the indentation', ' ‸ - мука'],
        ['a caret inside a numbered marker', '1‸. мука'],
        ['a caret inside a task box', '- [‸ ] мука'],
        ['a dash without a space', '-мука‸'],
        ['a heading', '### Шаги‸'],
        ['a non-empty selection', '- «мука»']
    ])('does not intercept %s', (_name, before) => expect(enter(before)).toBeNull());

    it('does not intercept when the new item would exceed the limit', () => {
        expect(enter('- мука‸', 8)).toBeNull();
        expect(enter('- мука‸', 9)).toBe('- мука\n- ‸');
    });
    it('still leaves the list from an empty item of an over-limit text', () => {
        expect(enter('- мука\n- ‸', 3)).toBe('- мука\n‸');
    });
});
