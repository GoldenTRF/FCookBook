/** A page named in the text; `label` is the visible link text and `to` an application path. */
export interface GuideLink { label: string; to: string }
/** One instruction: plain text, or its parts in reading order when it names pages. */
export type GuideItem = string | readonly (string | GuideLink)[];
/** A screenshot; `width` and `height` are the pixel size of the file, `alt` says what it shows. */
export interface GuideImage { src: string; alt: string; width: number; height: number }
/** One titled list of short instructions inside a guide section, with the screenshots shown under it. */
export interface GuideTopic { title: string; items: readonly GuideItem[]; images?: readonly GuideImage[] }
/** One block of the «Инструкция» page; `id` is its anchor in the page navigation (`/guide#<id>`). */
export interface GuideSection { id: string; title: string; topics: readonly GuideTopic[] }
