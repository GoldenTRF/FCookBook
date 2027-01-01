import { contentBlockClass, contentBlockTitleClass } from '@/components/common/content-block';
import type { GuideSection } from '@/types/guide';

const headingId = 'guide-contents-title';

/** The page navigation: one link per section, in page order. */
export function GuideContents({ sections }: { sections: readonly GuideSection[] }) {
    return <nav aria-labelledby={headingId} className={contentBlockClass}>
        <h2 id={headingId} className={contentBlockTitleClass}>Содержание</h2>
        <ul className="mt-3 flex flex-col">
            {sections.map(({ id, title }) => <li key={id}>
                <a href={`#${id}`} className="flex min-h-11 items-center rounded-sm text-sm font-medium text-primary outline-none wrap-anywhere hover:text-primary-hover hover:underline focus-visible:ring-2 focus-visible:ring-ring lg:min-h-9">{title}</a>
            </li>)}
        </ul>
    </nav>;
}
