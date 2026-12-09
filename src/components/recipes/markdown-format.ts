// Pure Markdown toolbar transformations of the description editor (issue #55, M-04, M-05):
// value and selection in, value and selection out. GitHub's comment toolbar is the behavioral reference.
export type MarkdownAction = 'heading' | 'bold' | 'italic' | 'link' | 'bulletList' | 'numberedList' | 'taskList';
export interface TextEdit { value: string; selectionStart: number; selectionEnd: number }

interface LinePrefix {
    /** The prefix this action toggles; every touched line matching it means "remove". */
    has: RegExp;
    /** Any prefix replaced when the action adds its own (another heading level or list type). */
    replaces: RegExp;
    prefix: (position: number) => string;
    /** Lists start on a new line when the selection starts after text on its line. */
    breaksLine: boolean;
}

const anyListItem = /^(?:- \[[ xX]\] |- |\d+\. )/;
const linePrefixes: Record<'heading' | 'bulletList' | 'numberedList' | 'taskList', LinePrefix> = {
    heading: { has: /^### /, replaces: /^#{1,6} /, prefix: () => '### ', breaksLine: false },
    bulletList: { has: /^- (?!\[[ xX]\] )/, replaces: anyListItem, prefix: () => '- ', breaksLine: true },
    numberedList: { has: /^\d+\. /, replaces: anyListItem, prefix: position => `${position}. `, breaksLine: true },
    taskList: { has: /^- \[[ xX]\] /, replaces: anyListItem, prefix: () => '- [ ] ', breaksLine: true }
};
const transforms: Record<MarkdownAction, (input: TextEdit) => TextEdit> = {
    heading: input => toggleLinePrefix(input, linePrefixes.heading),
    bold: input => toggleWrap(input, '**'),
    italic: input => toggleWrap(input, '_'),
    link: insertLink,
    bulletList: input => toggleLinePrefix(input, linePrefixes.bulletList),
    numberedList: input => toggleLinePrefix(input, linePrefixes.numberedList),
    taskList: input => toggleLinePrefix(input, linePrefixes.taskList)
};

/**
 * Applies a toolbar action. Returns null when the result would make the text longer than `maxLength`
 * (the text stays unchanged, nothing is truncated); shortening a stored over-limit text stays allowed.
 */
export function applyMarkdownAction(action: MarkdownAction, input: TextEdit, maxLength: number): TextEdit | null {
    const result = transforms[action](input);
    return result.value.length > maxLength && result.value.length > input.value.length ? null : result;
}

// Indentation, then a task item with any bullet, a bullet, or a number with `.` or `)`, then at least one space.
const listMarker = /^([ \t]*)(?:([-*+]) \[[ xX]\]|([-*+])|(\d{1,9})([.)])) +/;

/**
 * Enter at a collapsed caret in a list item (M-14), as on GitHub. An item with text gets a new item after the caret: the
 * same indentation and marker, the next number, an unchecked box. An empty item loses its marker, so a second Enter
 * leaves the list. Returns null when Enter should keep its default newline: no list item, a selection, a caret inside the
 * marker, or a result that would make the text longer than `maxLength`.
 */
export function continueList({ value, selectionStart: caret, selectionEnd }: TextEdit, maxLength: number): TextEdit | null {
    if (caret !== selectionEnd) return null;
    const lineStart = caret === 0 ? 0 : value.lastIndexOf('\n', caret - 1) + 1;
    const found = value.indexOf('\n', caret);
    const lineEnd = found < 0 ? value.length : found;
    const line = value.slice(lineStart, lineEnd);
    const match = listMarker.exec(line);
    if (!match || caret - lineStart < match[0].length) return null;
    if (line.slice(match[0].length).trim() === '') return edit(value.slice(0, lineStart) + value.slice(lineEnd), lineStart, lineStart);
    const [, indent, taskBullet, bullet, number, delimiter] = match;
    const marker = taskBullet ? `${taskBullet} [ ] ` : bullet ? `${bullet} ` : `${Number(number) + 1}${delimiter} `;
    const insert = `\n${indent}${marker}`;
    const next = value.slice(0, caret) + insert + value.slice(caret);
    if (next.length > maxLength && next.length > value.length) return null;
    return edit(next, caret + insert.length, caret + insert.length);
}

function toggleWrap({ value, selectionStart, selectionEnd }: TextEdit, marker: string): TextEdit {
    // Surrounding spaces stay outside the markers ("**word** " instead of "**word **").
    const selected = value.slice(selectionStart, selectionEnd);
    let start = selectionStart + selected.length - selected.trimStart().length;
    let end = selectionEnd - (selected.length - selected.trimEnd().length);
    if (start > end) start = end = selectionEnd;
    const inner = value.slice(start, end);
    const size = marker.length;
    if (inner.length >= size * 2 && inner.startsWith(marker) && inner.endsWith(marker)) {
        return edit(value.slice(0, start) + inner.slice(size, -size) + value.slice(end), start, end - size * 2);
    }
    if (start >= size && value.slice(start - size, start) === marker && value.slice(end, end + size) === marker) {
        return edit(value.slice(0, start - size) + inner + value.slice(end + size), start - size, end - size);
    }
    return edit(value.slice(0, start) + marker + inner + marker + value.slice(end), start + size, end + size);
}

function insertLink({ value, selectionStart: start, selectionEnd: end }: TextEdit): TextEdit {
    const text = value.slice(start, end);
    const next = `${value.slice(0, start)}[${text}](url)${value.slice(end)}`;
    if (!text) return edit(next, start + 1, start + 1);
    const url = start + text.length + 3;
    return edit(next, url, url + 3);
}

function toggleLinePrefix({ value, selectionStart: start, selectionEnd: end }: TextEdit, rule: LinePrefix): TextEdit {
    const caret = start === end;
    // A selection ending right after a line break does not touch the next line.
    const last = !caret && value[end - 1] === '\n' ? end - 1 : end;
    // lastIndexOf clamps a negative position to 0 and would find a leading line break, so offset 0 is its own case.
    const lineStart = start === 0 ? 0 : value.lastIndexOf('\n', start - 1) + 1;
    const found = value.indexOf('\n', last);
    const lineEnd = found < 0 ? value.length : found;
    const touched = value.slice(lineStart, lineEnd).split('\n');
    const remove = targets(touched).every(index => rule.has.test(touched[index]));
    const breakLine = !remove && rule.breaksLine && value.slice(lineStart, start).trim() !== '';
    const blockStart = breakLine ? start : lineStart;
    const lines = value.slice(blockStart, lineEnd).split('\n');
    const changed = new Set(targets(lines));
    let position = 0;
    let caretOffset = 0;
    const block = lines.map((line, index) => {
        if (!changed.has(index)) return line;
        const stripped = (remove ? rule.has : rule.replaces).exec(line)?.[0].length ?? 0;
        const prefix = remove ? '' : rule.prefix(++position);
        if (index === 0) caretOffset = prefix.length + Math.max(0, start - blockStart - stripped);
        return prefix + line.slice(stripped);
    }).join('\n');
    const newStart = blockStart + (breakLine ? 1 : 0);
    const next = value.slice(0, blockStart) + (breakLine ? '\n' : '') + block + value.slice(lineEnd);
    return caret ? edit(next, newStart + caretOffset, newStart + caretOffset) : edit(next, newStart, newStart + block.length);
}

/** Lines to change: all of them, except blank lines inside a multi-line block. */
function targets(lines: string[]) {
    return lines.flatMap((line, index) => lines.length === 1 || line.trim() !== '' ? [index] : []);
}

function edit(value: string, selectionStart: number, selectionEnd: number): TextEdit {
    return { value, selectionStart, selectionEnd };
}

export interface ChangedRange { start: number; end: number; replacement: string }
/**
 * The smallest range of `before` that turns it into `after` (common prefix and suffix), so a toolbar result can be
 * applied as one native edit that the browser can undo (M-12). Offsets are UTF-16 code units like textarea selections;
 * toolbar edits only add or remove ASCII markers, so a range never splits a surrogate pair.
 */
export function changedRange(before: string, after: string): ChangedRange {
    const shorter = Math.min(before.length, after.length);
    let prefix = 0;
    while (prefix < shorter && before[prefix] === after[prefix]) prefix++;
    let suffix = 0;
    while (suffix < shorter - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++;
    return { start: prefix, end: before.length - suffix, replacement: after.slice(prefix, after.length - suffix) };
}
