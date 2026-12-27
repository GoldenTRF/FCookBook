import type { RefObject } from 'react';
import { Check, LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { RecipeReaction, RecipeReactionSummary } from '@/types/recipes';
import { formatReactionCount, hasReactions, nextReactionSummary, reactionOptions } from './recipe-reactions';
import type { ReactionOption } from './recipe-reactions';
import { reactionFillClass, reactionFocusClass, reactionStateClass } from './reaction-classes';

// docs/ui-specs/recipe-reactions.md: the summary rows of the card (display only) and of the recipe page (toggle chips).

/** What a summary row shows: the current summary and whether the viewer's change is being saved (UI-031). */
export interface ReactionView { summary: RecipeReactionSummary; pending: boolean }

const groupLabel = 'Реакции';
// UI-006: the Compact chip; UI-008: the own fill. Chips never shrink.
const chipClass = 'inline-flex shrink-0 items-center gap-1 rounded-(--radius-control)';
const compactClass = 'h-7 px-2 py-1';
// UI-013, UI-007: Touch below 1024px (32px visible, a 44px hit area by an invisible pseudo-element), Compact from 1024px.
const pageSizeClass = 'relative h-8 px-2.5 py-1.5 before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[""] lg:h-7 lg:px-2 lg:py-1 lg:before:hidden';

const shownOptions = (summary: RecipeReactionSummary) => reactionOptions.filter(({ code }) => summary.counts[code] > 0);
const chipLabel = (option: ReactionOption, summary: RecipeReactionSummary) => `${option.name}: ${summary.counts[option.code]}`;
// UI-031: a removal has no own chip to mark, so the group is busy instead.
const groupBusy = ({ summary, pending }: ReactionView) => pending && summary.own === null ? true : undefined;

/** Emoji, short count and the own mark (check, or the spinner while saving), all hidden from assistive technology. */
function ChipFace({ option, count, own, pending }: { option: ReactionOption; count: number; own: boolean; pending: boolean }) {
    return <>
        <span aria-hidden="true" className="text-sm/5 font-normal">{option.emoji}</span>
        <span aria-hidden="true" className={cn('text-xs', own ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground group-active/chip:text-foreground')}>
            {formatReactionCount(count)}
        </span>
        {own && (pending
            ? <LoaderCircle aria-hidden="true" strokeWidth={2} className="size-3 text-muted-foreground animate-spin motion-reduce:animate-none" />
            : <Check aria-hidden="true" strokeWidth={2} className="size-3 text-foreground" />)}
    </>;
}

/** The card row (UI-011, UI-012): last in the card body, display only. Nothing without reactions (UI-002). */
export function CardReactions(view: ReactionView) {
    const { summary, pending } = view;
    if (!hasReactions(summary)) return null;
    return <div role="group" aria-label={groupLabel} aria-busy={groupBusy(view)} data-slot="recipe-card-reactions" className="flex flex-wrap gap-1.5">
        {shownOptions(summary).map(option => {
            const own = summary.own === option.code;
            return <span key={option.code} aria-busy={own && pending ? true : undefined}
                className={cn(chipClass, compactClass, own ? reactionFillClass.own : reactionFillClass.other)}>
                <ChipFace option={option} count={summary.counts[option.code]} own={own} pending={pending} />
                <span className="sr-only">{chipLabel(option, summary)}{own && ', ваша реакция'}</span>
            </span>;
        })}
    </div>;
}

interface PageReactionsProps extends ReactionView {
    /** Starts saving the viewer's choice (null removes theirs); false when it was ignored because a save is pending. */
    onChoose: (reaction: RecipeReaction | null) => boolean;
    /** Takes focus when the activated chip disappears (UI-015): the page ⋯. */
    fallbackFocus: RefObject<HTMLElement | null>;
}

/** The page row (UI-013..UI-015): toggle chips in the «О рецепте» header. Nothing without reactions (UI-002). */
export function PageReactions({ summary, pending, onChoose, fallbackFocus }: PageReactionsProps) {
    if (!hasReactions(summary)) return null;
    function activate(code: RecipeReaction) {
        const reaction = summary.own === code ? null : code;
        if (onChoose(reaction) && nextReactionSummary(summary, reaction).counts[code] === 0) fallbackFocus.current?.focus();
    }
    return <div role="group" aria-label={groupLabel} aria-busy={groupBusy({ summary, pending })} data-slot="recipe-page-reactions"
        className="flex flex-wrap justify-center gap-x-1.5 gap-y-3 lg:gap-y-1.5">
        {shownOptions(summary).map(option => {
            const own = summary.own === option.code;
            return <button key={option.code} type="button" aria-pressed={own} aria-label={chipLabel(option, summary)}
                aria-busy={own && pending ? true : undefined} onClick={() => activate(option.code)}
                className={cn('group/chip', chipClass, pageSizeClass, own ? reactionFillClass.own : reactionFillClass.other, own ? reactionStateClass.own : reactionStateClass.other, reactionFocusClass)}>
                <ChipFace option={option} count={summary.counts[option.code]} own={own} pending={pending} />
            </button>;
        })}
    </div>;
}
