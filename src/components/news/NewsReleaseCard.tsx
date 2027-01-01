import { contentBlockClass, contentBlockTitleClass } from '@/components/common/content-block';
import { ContentList } from '@/components/common/ContentList';
import { ContentText } from '@/components/common/ContentText';
import { cn } from '@/lib/utils';
import type { NewsRelease } from '@/types/news';

/** One release of the user-facing changelog (docs/ui-specs/news-v2.md UI-007..UI-013, UI-015). */
export function NewsReleaseCard({ release, latest }: { release: NewsRelease; latest: boolean }) {
    return <section className={contentBlockClass}>
        <h2 className={cn('flex min-w-0 flex-wrap items-center gap-3', contentBlockTitleClass)}>
            {release.version}
            {latest && <>{' '}<span className="inline-flex h-6 items-center rounded-full bg-sidebar-active-item px-2 py-1 font-sans text-xs leading-4 font-normal tracking-normal text-foreground">latest</span></>}
        </h2>
        <h3 className="mt-4 text-lg leading-6 font-semibold text-foreground">Список изменений</h3>
        <div className="mt-5 flex flex-col gap-5">
            {release.groups.map((group, index) => <ContentList key={index} heading="h4" title={group.title} items={group.items.map((item, itemIndex) => <ContentText key={itemIndex} item={item} />)} />)}
        </div>
    </section>;
}
