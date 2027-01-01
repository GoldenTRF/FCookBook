import { Link } from 'react-router';
import type { ContentItem } from '@/types/content';

/** The text of one content item with its page links. The underline tells a link from the text without relying on colour. */
export function ContentText({ item }: { item: ContentItem }) {
    if (typeof item === 'string') return item;
    return item.map((part, index) => typeof part === 'string' ? part
        : <Link key={index} to={part.to} className="rounded-sm font-medium text-primary underline underline-offset-2 outline-none hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring">{part.label}</Link>);
}
