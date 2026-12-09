import type { NewsRelease } from '@/types/news';

/** One release of the user-facing changelog (docs/ui-specs/news-v2.md UI-007..UI-013, UI-015). */
export function NewsReleaseCard({ release, latest }: { release: NewsRelease; latest: boolean }) {
    return <section className="rounded-xl border border-border bg-card p-6 text-card-foreground">
        <h2 className="flex min-w-0 flex-wrap items-center gap-3 font-serif text-3xl leading-tight font-semibold tracking-[-0.75px] text-foreground wrap-anywhere">
            {release.version}
            {latest && <>{' '}<span className="inline-flex h-6 items-center rounded-full bg-sidebar-active-item px-2 py-1 font-sans text-xs leading-4 font-normal tracking-normal text-foreground">latest</span></>}
        </h2>
        <h3 className="mt-4 text-lg leading-6 font-semibold text-foreground">Список изменений</h3>
        <div className="mt-5 flex flex-col gap-5">
            {release.groups.map((group, groupIndex) => <div key={groupIndex} className="min-w-0">
                <h4 className="text-sm leading-5 font-medium text-foreground wrap-anywhere">{group.title}</h4>
                <ul className="mt-1 flex flex-col gap-1">
                    {group.items.map((item, itemIndex) => <li key={itemIndex} className="relative pl-4 text-sm leading-relaxed text-secondary-foreground wrap-anywhere">
                        <span aria-hidden="true" className="absolute top-[9.375px] left-0 size-1 rounded-full bg-muted-foreground" />
                        {item}
                    </li>)}
                </ul>
            </div>)}
        </div>
    </section>;
}
