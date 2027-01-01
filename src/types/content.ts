/** A page named in the text; `label` is the visible link text and `to` an application path. */
export interface ContentLink { label: string; to: string }
/** One item of a «Новости» or «Инструкция» list: plain text, or its parts in reading order when it names pages. */
export type ContentItem = string | readonly (string | ContentLink)[];
