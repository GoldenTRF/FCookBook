import { Link } from 'react-router';
import { contentBlockClass, contentBlockTitleClass } from '@/components/common/content-block';
import { ContentList } from '@/components/common/ContentList';
import { cn } from '@/lib/utils';
import type { GuideImage, GuideItem, GuideSection } from '@/types/guide';

// The underline tells a link from the surrounding text without relying on colour.
function GuideText({ item }: { item: GuideItem }) {
    if (typeof item === 'string') return item;
    return item.map((part, index) => typeof part === 'string' ? part
        : <Link key={index} to={part.to} className="rounded-sm font-medium text-primary underline underline-offset-2 outline-none hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring">{part.label}</Link>);
}

const maxImageHeight = 600;

// The size attributes reserve the place before a lazy image loads; the base styles shrink it on narrow screens.
function GuideScreenshot({ image: { src, alt, width, height } }: { image: GuideImage }) {
    const scale = Math.min(1, maxImageHeight / height);
    return <img src={src} alt={alt} width={Math.round(width * scale)} height={Math.round(height * scale)} loading="lazy" decoding="async" className="rounded-lg" />;
}

/** One logical group of the guide and the target of its contents link; the scroll margin clears the sticky top bar below `lg`. */
export function GuideSectionCard({ section: { id, title, topics } }: { section: GuideSection }) {
    const headingId = `${id}-title`;
    return <section id={id} aria-labelledby={headingId} className={cn('scroll-mt-18 lg:scroll-mt-8', contentBlockClass)}>
        <h2 id={headingId} className={contentBlockTitleClass}>{title}</h2>
        <div className="mt-5 flex flex-col gap-5">
            {topics.map(({ title: topicTitle, items, images }) => <div key={topicTitle} className="min-w-0">
                <ContentList heading="h3" title={topicTitle} items={items.map((item, index) => <GuideText key={index} item={item} />)} />
                {images && <div className="mt-4 flex flex-wrap items-start justify-center gap-4">
                    {images.map(image => <GuideScreenshot key={image.src} image={image} />)}
                </div>}
            </div>)}
        </div>
    </section>;
}
