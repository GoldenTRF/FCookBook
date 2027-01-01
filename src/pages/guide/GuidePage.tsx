import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { GuideContents } from '@/components/guide/GuideContents';
import { GuideSectionCard } from '@/components/guide/GuideSectionCard';
import type { GuideSection } from '@/types/guide';

/** Static user guide in the layout of «Новости»: the contents block, then one block per section. */
export function GuidePage({ sections }: { sections: readonly GuideSection[] }) {
    const { hash } = useLocation();
    // The browser looks for the anchor before the app has rendered it, so a link straight to a section scrolls here.
    useEffect(() => {
        const target = sections.find(({ id }) => hash === `#${id}`);
        if (target) document.getElementById(target.id)?.scrollIntoView();
    }, [hash, sections]);
    return <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 sm:gap-8">
        <h1 tabIndex={-1} className="font-serif outline-none text-3xl leading-tight font-semibold tracking-[-0.75px] text-foreground sm:text-4xl sm:font-normal sm:tracking-[-0.9px]">Инструкция</h1>
        <div className="flex flex-col gap-4">
            <GuideContents sections={sections} />
            {sections.map(section => <GuideSectionCard key={section.id} section={section} />)}
        </div>
    </div>;
}
