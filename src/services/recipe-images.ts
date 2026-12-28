// ADR 0015: recipe photo files in the private Supabase Storage bucket. Authorization is enforced by the
// storage.objects policies and set_recipe_image; this module only moves files and signs URLs.
import { supabase } from '../lib/supabase';
import type { ProcessedRecipeImage } from '../lib/recipe-image-processing';
import type { RecipeImagePaths } from '../types/recipes';

const BUCKET = 'recipe-images';
const SIGNED_URL_SECONDS = 3600;
/**
 * A cached URL is signed again this long before it expires, so a newly rendered image gets a URL with time left.
 * An image loaded later (lazy loading, a long-open page) can still outlive its URL; the UI then re-signs with
 * getThumbUrl(path, { refresh: true }).
 */
const REFRESH_MARGIN_MS = 5 * 60_000;
const SIGN_CHUNK = 100;

const signedUrls = new Map<string, { url: string; expiresAt: number }>();

/** Forgets every signed URL. Not called on sign-out: signed URLs carry no account data and expire on their own. */
export function clearRecipeImageUrlCache(): void {
    signedUrls.clear();
}

/** The number of cached signed URLs; a diagnostic for tests of cache pruning. */
export function recipeImageUrlCacheSize(): number {
    return signedUrls.size;
}

function cachedUrl(path: string, now: number): string | null {
    const entry = signedUrls.get(path);
    return entry && entry.expiresAt - REFRESH_MARGIN_MS > now ? entry.url : null;
}

/** Drops the URLs that can no longer be served from the cache, so the cache does not grow for the session. */
function pruneUnusable(now: number): void {
    for (const [path, entry] of signedUrls) {
        if (entry.expiresAt - REFRESH_MARGIN_MS <= now) signedUrls.delete(path);
    }
}

async function signChunk(paths: string[], expiresAt: number): Promise<void> {
    try {
        const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
        if (error || !Array.isArray(data)) return;
        for (const item of data) {
            if (!item.error && typeof item.path === 'string' && typeof item.signedUrl === 'string' && item.signedUrl) {
                signedUrls.set(item.path, { url: item.signedUrl, expiresAt });
            }
        }
    } catch {
        // A failed signing leaves the paths unsigned; cards fall back to the placeholder.
    }
}

/**
 * Signed URLs by path for the given thumbnail paths, from the cache or one request per 100 missing paths.
 * Never throws: a path that could not be signed is absent from the result.
 */
export async function signThumbUrls(paths: readonly (string | null)[]): Promise<Map<string, string>> {
    const unique = [...new Set(paths.filter((path): path is string => typeof path === 'string' && path !== ''))];
    const missing = unique.filter(path => !cachedUrl(path, Date.now()));
    if (missing.length > 0) {
        pruneUnusable(Date.now());
        const expiresAt = Date.now() + SIGNED_URL_SECONDS * 1000;
        const chunks = Array.from({ length: Math.ceil(missing.length / SIGN_CHUNK) },
            (_, index) => missing.slice(index * SIGN_CHUNK, (index + 1) * SIGN_CHUNK));
        await Promise.all(chunks.map(chunk => signChunk(chunk, expiresAt)));
    }
    const now = Date.now();
    const urls = new Map<string, string>();
    for (const path of unique) {
        const url = cachedUrl(path, now);
        if (url) urls.set(path, url);
    }
    return urls;
}

/**
 * A signed URL of one thumbnail from the shared cache; null without a path or when signing failed. With
 * `refresh` it ignores the cached URL and signs again, for an image that failed to load; a failed refresh
 * returns null rather than the old URL.
 */
export async function getThumbUrl(path: string | null, options: { refresh?: boolean } = {}): Promise<string | null> {
    if (!path) return null;
    if (options.refresh) signedUrls.delete(path);
    return (await signThumbUrls([path])).get(path) ?? null;
}

/** Removes files as best effort: a failure is ignored and leaves an orphan (TD-15). */
export async function removeRecipeImageFiles(paths: readonly (string | null)[]): Promise<void> {
    const names = paths.filter((path): path is string => typeof path === 'string' && path !== '');
    if (names.length === 0) return;
    try {
        await supabase.storage.from(BUCKET).remove(names);
    } catch {
        // Best effort.
    }
}

/**
 * The thumbnail copy of a ghost snapshot (ADR 0024): `snapshots/<recipe_id>/thumb.<ext>`, with the extension of the
 * source thumbnail. One fixed name per recipe, so a later cleanup finds it without a stored path.
 */
export function snapshotThumbPath(recipeId: string, sourceThumb: string): string {
    return `snapshots/${recipeId}/thumb.${sourceThumb.endsWith('.jpg') ? 'jpg' : 'webp'}`;
}

/** Every name a snapshot copy of the recipe can have, for the cleanup after republishing. */
export function snapshotThumbPaths(recipeId: string): string[] {
    return [`snapshots/${recipeId}/thumb.jpg`, `snapshots/${recipeId}/thumb.webp`];
}

/** Copies a file within the bucket; true when copied. Never throws: a failure means no copy (best effort). */
export async function copyRecipeImageFile(from: string, to: string): Promise<boolean> {
    try {
        const { error } = await supabase.storage.from(BUCKET).copy(from, to);
        return !error;
    } catch {
        return false;
    }
}

/**
 * Uploads the thumbnail and the full image under a new folder of the recipe and returns their paths. On any
 * failure it removes whatever was uploaded (best effort) and throws.
 */
export async function uploadRecipeImage(recipeId: string, image: ProcessedRecipeImage): Promise<RecipeImagePaths> {
    const folder = `${recipeId}/${crypto.randomUUID()}`;
    const files = [
        { path: `${folder}/thumb.${image.extension}`, body: image.thumb },
        { path: `${folder}/full.${image.extension}`, body: image.full }
    ];
    const results = await Promise.allSettled(files.map(async ({ path, body }) => {
        const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: image.contentType, upsert: false });
        if (error) throw error;
    }));
    const failure = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
    if (failure) {
        await removeRecipeImageFiles(files.map(({ path }) => path));
        throw failure.reason;
    }
    return { image_thumb_path: files[0].path, image_full_path: files[1].path };
}
