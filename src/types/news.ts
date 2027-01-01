import type { ContentItem } from './content';

/** One titled group of user-facing changes inside a News release. */
export interface NewsGroup { title: string; items: readonly ContentItem[] }
/** User-facing changelog entry for one released application version (plain X.Y.Z). */
export interface NewsRelease { version: string; groups: readonly NewsGroup[] }
