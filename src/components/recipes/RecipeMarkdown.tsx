import Markdown, { defaultUrlTransform } from 'react-markdown';
import type { Components } from 'react-markdown';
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

/** Description Markdown (UI-047, UI-048): GFM without raw HTML (shown as text) and without images. */
export function RecipeMarkdown({ children }: { children: string }) {
    return <div data-slot="recipe-markdown" className={markdownClass}>
        <Markdown remarkPlugins={remarkPlugins} remarkRehypeOptions={remarkRehypeOptions} components={components} urlTransform={urlTransform} disallowedElements={disallowedElements}>
            {children}
        </Markdown>
    </div>;
}
