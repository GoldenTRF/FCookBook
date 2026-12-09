import { Fragment, useRef } from 'react';
import type { ComponentProps, KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { Tabs, Toolbar } from 'radix-ui';
import { Bold, Heading, Italic, Link as LinkIcon, List, ListOrdered, ListTodo } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { applyMarkdownAction, changedRange, continueList } from './markdown-format';
import type { MarkdownAction, TextEdit } from './markdown-format';
import { markdownFieldClass, textareaClass } from './recipe-field';
import { RecipeMarkdown } from './RecipeMarkdown';

export type MarkdownFieldTab = 'text' | 'preview';

const toolbarGroups: { action: MarkdownAction; label: string; Icon: LucideIcon }[][] = [[
    { action: 'heading', label: 'Заголовок', Icon: Heading },
    { action: 'bold', label: 'Жирный', Icon: Bold },
    { action: 'italic', label: 'Курсив', Icon: Italic },
    { action: 'link', label: 'Ссылка', Icon: LinkIcon }
], [
    { action: 'bulletList', label: 'Маркированный список', Icon: List },
    { action: 'numberedList', label: 'Нумерованный список', Icon: ListOrdered },
    { action: 'taskList', label: 'Чек-лист', Icon: ListTodo }
]];
// 32px targets (M-09); the focus outline is drawn inside so the scrolling toolbar does not clip it.
const controlClass = 'inline-flex h-8 shrink-0 items-center justify-center rounded-[5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:-outline-offset-2';
const tabClass = `${controlClass} px-3 text-sm/5 font-medium data-[state=active]:bg-background data-[state=active]:text-foreground`;

/**
 * Applies `next` as one native edit of the focused textarea so that Undo and Redo include it (M-12), as GitHub does. The
 * browser fires a native `input` event, so React's onChange runs the typing path. A pure deletion uses `delete`, which
 * removes the selection in all engines; `insertText` with an empty string is not reliably a deletion. Returns false when
 * the command is missing, throws, refuses or leaves another value (jsdom, Firefox before 89): the caller then sets the
 * controlled value instead, without undo.
 */
function insertNatively(element: HTMLTextAreaElement, next: string) {
    const { start, end, replacement } = changedRange(element.value, next);
    if (start === end && !replacement) return true;
    element.setSelectionRange(start, end);
    try {
        const applied = typeof document.execCommand === 'function'
            && (replacement ? document.execCommand('insertText', false, replacement) : document.execCommand('delete'));
        return applied && element.value === next;
    } catch {
        return false;
    }
}

function textEdit(element: HTMLTextAreaElement): TextEdit {
    return { value: element.value, selectionStart: element.selectionStart, selectionEnd: element.selectionEnd };
}

type TextareaProps = Omit<ComponentProps<'textarea'>, 'id' | 'ref' | 'value' | 'onChange' | 'onKeyDown' | 'maxLength' | 'className'>;

/**
 * Markdown description editor (issue #55): "Текст" and "Просмотр" tabs, a formatting toolbar and the textarea in one
 * field frame, after GitHub's comment field. Toolbar edits go through `onValueChange` like typing (M-05). The tab is
 * controlled so that the form can return to "Текст" when saving finds a description error (M-07).
 */
export function MarkdownField({ id, value, onValueChange, maxLength, tab, onTabChange, ...textarea }: TextareaProps & {
    id: string; value: string; onValueChange: (value: string) => void; maxLength: number;
    tab: MarkdownFieldTab; onTabChange: (tab: MarkdownFieldTab) => void;
}) {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const invalid = textarea['aria-invalid'] === true || textarea['aria-invalid'] === 'true';
    // Toolbar and Enter edits apply their result as one native edit, or set the controlled value without undo (M-12).
    function apply(element: HTMLTextAreaElement, result: TextEdit) {
        if (!insertNatively(element, result.value)) flushSync(() => onValueChange(result.value));
        element.setSelectionRange(result.selectionStart, result.selectionEnd);
    }
    // A blurred textarea keeps its selection, so a keyboard user's last selection is still there (M-06). The value is read
    // from the element too: it normalizes a stored CRLF to LF, and its selection offsets refer to that normalized value.
    function format(action: MarkdownAction) {
        const element = textareaRef.current;
        if (!element) return;
        const result = applyMarkdownAction(action, textEdit(element), maxLength);
        element.focus();
        if (result) apply(element, result);
    }
    // Plain Enter continues or leaves a list (M-14); modified Enter and IME composition keep the default newline.
    function continueOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
        if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey
            || event.nativeEvent.isComposing || event.keyCode === 229) return;
        const result = continueList(textEdit(event.currentTarget), maxLength);
        if (!result) return;
        event.preventDefault();
        apply(event.currentTarget, result);
    }
    return <Tabs.Root value={tab} onValueChange={next => onTabChange(next === 'preview' ? 'preview' : 'text')}
        data-slot="markdown-field" data-invalid={invalid || undefined} className={markdownFieldClass}>
        <div className="flex min-w-0 flex-col gap-1 border-b border-field-border p-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <Tabs.List className="flex items-center gap-1">
                <Tabs.Trigger value="text" className={tabClass}>Текст</Tabs.Trigger>
                <Tabs.Trigger value="preview" className={tabClass}>Просмотр</Tabs.Trigger>
            </Tabs.List>
            {tab === 'text' && <Toolbar.Root aria-label="Форматирование" aria-controls={id} className="flex min-w-0 items-center gap-0.5 overflow-x-auto">
                {toolbarGroups.map((group, index) => <Fragment key={index}>
                    {index > 0 && <Toolbar.Separator className="mx-1 h-5 w-px shrink-0 bg-border" />}
                    {group.map(({ action, label, Icon }) => <Toolbar.Button key={action} type="button" aria-label={label} title={label}
                        className={`${controlClass} size-8`} onMouseDown={event => event.preventDefault()} onClick={() => format(action)}>
                        <Icon aria-hidden="true" className="size-4" />
                    </Toolbar.Button>)}
                </Fragment>)}
            </Toolbar.Root>}
        </div>
        <Tabs.Content value="text" tabIndex={-1}>
            <textarea ref={textareaRef} id={id} value={value} maxLength={maxLength} className={textareaClass}
                onChange={event => onValueChange(event.target.value)} onKeyDown={continueOnEnter} {...textarea} />
        </Tabs.Content>
        <Tabs.Content value="preview" className="max-h-80 min-h-[118px] overflow-y-auto px-4 py-2.5 focus-visible:-outline-offset-2">
            {value.trim() ? <RecipeMarkdown>{value}</RecipeMarkdown> : <p className="text-sm/[22.75px] text-muted-foreground">Нечего показывать</p>}
        </Tabs.Content>
    </Tabs.Root>;
}
