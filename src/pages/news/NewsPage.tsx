import { NewsReleaseCard } from '@/components/news/NewsReleaseCard';
import type { NewsRelease } from '@/types/news';

/** User-facing changelog; `releases` is newest first, so the first card is the latest release. */
export function NewsPage({ releases }: { releases: readonly NewsRelease[] }) {
    return <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 sm:gap-8">
        <h1 tabIndex={-1} className="font-serif outline-none text-3xl leading-tight font-semibold tracking-[-0.75px] text-foreground sm:text-4xl sm:font-normal sm:tracking-[-0.9px]">Новости</h1>
        {releases.length > 0 && <div className="flex flex-col gap-4">
            {releases.map((release, index) => <NewsReleaseCard key={release.version} release={release} latest={index === 0} />)}
        </div>}
    </div>;
}
