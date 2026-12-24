import Markdown, { defaultUrlTransform } from 'react-markdown';
import type { Components } from 'react-markdown';
import { createContext, useContext } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

// Typography of the rendered description (create-dish-v2-v3 UI-049): body 14/22.75, 8px between blocks, token colors only.
// Paragraphs keep single newlines as line breaks (UI-047); long words break (`break-words` keeps the min-content width,
// so wide tables and code blocks scroll inside themselves instead of squeezing).
const markdownClass = [
    'flex min-w-0 flex-col gap-2 text-sm/[22.75px] text-foreground break-words [&_p]:whitespace-pre-line',
    '[&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5',
    '[&_blockquote]:flex [&_blockquote]:flex-col [&_blockquote]:gap-2 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground',
    '[&_code]:rounded-[5px] [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono',
    '[&_pre]:overflow-x-auto [&_pre]:rounded-[5px] [&_pre]:bg-muted [&_pre]:px-3 [&_pre]:py-2 [&_pre_code]:bg-transparent [&_pre_code]:p-0',
    '[&_hr]:border-border',
    '[&_table]:border-collapse [&_th]:border [&_th]:border-border [&_th]:px-2 [&_th]:py-1 [&_th]:font-medium',
    '[&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1'
].join(' ');

// Links: only http, https and mailto (UI-048). Anything else, including relative URLs, gets no href.
const linkProtocol = /^(?:https?|mailto):/i;
function urlTransform(url: string) {
    const safe = defaultUrlTransform(url);
    return linkProtocol.test(safe) ? safe : '';
}

// Keeps id and className so the generated footnote label stays screen-reader only.
function Heading({ id, className, children }: { id?: string; className?: string; children?: ReactNode }) {
    return <p id={id} className={cn('font-bold', className)}>{children}</p>;
}
function Link({ href, children }: ComponentProps<'a'>) {
    if (!href) return <span>{children}</span>;
    return <a href={href} target="_blank" rel="noopener noreferrer"
        className="text-primary underline underline-offset-2">{children}</a>;
}
function Table({ children }: ComponentProps<'table'>) {
    return <div className="max-w-full overflow-x-auto"><table>{children}</table></div>;
}
// Headings become bold paragraphs so the dialog keeps its heading outline (UI-047).
const components: Components = { h1: Heading, h2: Heading, h3: Heading, h4: Heading, h5: Heading, h6: Heading, a: Link, table: Table };
const remarkPlugins = [remarkGfm];
const disallowedElements = ['img'];
const remarkRehypeOptions = { footnoteLabel: 'Сноски' };

/** Ticks of the task-list items by their position in the document; an item without a tick shows its `[ ]` or `[x]`. */
export type TaskTicks = Readonly<Partial<Record<number, boolean>>>;
export interface TaskList { ticks: TaskTicks; onToggle: (index: number, checked: boolean) => void }

// Checkable task lists (M-15): a rehype step numbers the GFM task checkboxes in document order and names each one by
// the text of its own item (without nested lists); the checkbox component reads the ticks from context.
interface HastNode { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: HastNode[] }
function rehypeTaskItems() {
    return (tree: HastNode) => {
        let index = 0;
        const visit = (node: HastNode) => {
            const checkbox = node.tagName === 'li' ? taskCheckbox(node) : undefined;
            if (checkbox?.properties) {
                checkbox.properties.dataTaskIndex = index++;
                checkbox.properties.ariaLabel = itemText(node).replace(/\s+/g, ' ').trim();
            }
            node.children?.forEach(visit);
        };
        visit(tree);
    };
}
function taskCheckbox(item: HastNode) {
    // A loose list item wraps its content, checkbox included, in a paragraph.
    const first = item.children?.find(child => child.type === 'element');
    const candidate = first?.tagName === 'p' ? first.children?.find(child => child.type === 'element') : first;
    return candidate?.tagName === 'input' && candidate.properties?.type === 'checkbox' ? candidate : undefined;
}
function itemText(node: HastNode): string {
    if (node.type === 'text') return node.value ?? '';
    if (node.tagName === 'ul' || node.tagName === 'ol' || node.tagName === 'input') return '';
    return (node.children ?? []).map(itemText).join('');
}
const TaskListContext = createContext<TaskList | null>(null);
function TaskCheckbox({ type, checked = false, 'aria-label': label, 'data-task-index': position }: ComponentProps<'input'> & { 'data-task-index'?: number | string }) {
    const taskList = useContext(TaskListContext);
    const index = Number(position);
    if (!taskList || type !== 'checkbox' || !Number.isInteger(index)) return <input type={type} checked={checked} disabled />;
    return <input type="checkbox" aria-label={label} checked={taskList.ticks[index] ?? checked}
        onChange={event => taskList.onToggle(index, event.currentTarget.checked)} className="size-4 cursor-pointer align-middle accent-primary" />;
}
const checkableComponents: Components = { ...components, input: TaskCheckbox };
const checkableRehypePlugins = [rehypeTaskItems];

/**
 * Description Markdown (UI-047, UI-048): GFM without raw HTML (shown as text) and without images. Task-list checkboxes
 * are disabled unless `taskList` makes them checkable (M-15, recipe card only).
 */
export function RecipeMarkdown({ children, taskList, className }: { children: string; taskList?: TaskList; className?: string }) {
    return <div data-slot="recipe-markdown" className={cn(markdownClass, className)}>
        <TaskListContext value={taskList ?? null}>
            <Markdown remarkPlugins={remarkPlugins} remarkRehypeOptions={remarkRehypeOptions} urlTransform={urlTransform} disallowedElements={disallowedElements}
                components={taskList ? checkableComponents : components} rehypePlugins={taskList ? checkableRehypePlugins : undefined}>
                {children}
            </Markdown>
        </TaskListContext>
    </div>;
}
