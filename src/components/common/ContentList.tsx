import type { ReactNode } from 'react';

/** The titled bullet list of a «Новости» or «Инструкция» block (news-v2 UI-012, UI-013); `heading` is its level in the page outline. */
export function ContentList({ heading: Heading, title, items }: { heading: 'h3' | 'h4'; title: string; items: readonly ReactNode[] }) {
    return <div className="min-w-0">
        <Heading className="text-sm leading-5 font-medium text-foreground wrap-anywhere">{title}</Heading>
        <ul className="mt-1 flex flex-col gap-1">
            {items.map((item, index) => <li key={index} className="relative pl-4 text-sm leading-relaxed text-secondary-foreground wrap-anywhere">
                <span aria-hidden="true" className="absolute top-[9.375px] left-0 size-1 rounded-full bg-muted-foreground" />
                {item}
            </li>)}
        </ul>
    </div>;
}
