import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProcessedRecipeImage } from '../src/lib/recipe-image-processing';
import type { RecipeDraft, RecipePhotoChange } from '../src/types/recipes';
import { ingredientId, makeDraft, makeRecipe, recipeId } from './recipeFixtures';

const sdk = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), storage: { from: vi.fn() } }));
const bucket = vi.hoisted(() => ({
    upload: vi.fn<(path: string, body: Blob, options: { contentType: string; upsert: boolean }) => Promise<unknown>>(),
    remove: vi.fn<(paths: string[]) => Promise<unknown>>(),
    copy: vi.fn<(from: string, to: string) => Promise<unknown>>(),
    createSignedUrls: vi.fn<(paths: string[], expiresIn: number) => Promise<unknown>>()
}));
const processing = vi.hoisted(() => ({ processRecipeImage: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));
// The browser decode/encode boundary has its own tests (recipeImageProcessing.test.ts); its error type stays real.
vi.mock('../src/lib/recipe-image-processing', async importActual => ({
    ...await importActual<typeof import('../src/lib/recipe-image-processing')>(), processRecipeImage: processing.processRecipeImage
}));
import { RecipeImageValidationError } from '../src/lib/recipe-image-processing';
import { clearRecipeImageUrlCache, getThumbUrl, recipeImageUrlCacheSize } from '../src/services/recipe-images';
import { RecipePhotoSaveError, recipeService, RecipeSavedReadError } from '../src/services/recipes';
// get_recipe always returns favorited_at (issue #158); a recipe fixture reads as not liked unless it sets the key.
const asDetail = (recipe: object) => ({ favorited_at: null, ...recipe });

const uploadId = '30000000-0000-4000-8000-00000000000f';
const newThumb = `${recipeId}/${uploadId}/thumb.webp`;
const newFull = `${recipeId}/${uploadId}/full.webp`;
const oldThumb = `${recipeId}/30000000-0000-4000-8000-0000000000aa/thumb.jpg`;
const oldFull = `${recipeId}/30000000-0000-4000-8000-0000000000aa/full.jpg`;
const photo = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
const processed: ProcessedRecipeImage = {
    full: new Blob(['full'], { type: 'image/webp' }), thumb: new Blob(['thumb'], { type: 'image/webp' }),
    extension: 'webp', contentType: 'image/webp'
};
const replace: RecipePhotoChange = { kind: 'replace', file: photo };
const now = new Date('2026-12-10T10:00:00Z').getTime();

function draft(overrides: Partial<RecipeDraft> = {}): RecipeDraft {
    return { ...makeDraft(), ingredients: [{ id: ingredientId, quantity: 250, unit: 'гр' }], ...overrides };
}
const previous = (thumb: string | null, full: string | null) => ({ image_thumb_path: thumb, image_full_path: full });
const signed = (path: string) => `https://storage.test/sign/${path}?token=t`;

/** RPC responses by name; get_recipe returns the recipe with the paths last stored by set_recipe_image. */
function backend({ save, setImage, read }: {
    save?: { data: unknown; error: unknown };
    setImage?: { data: unknown; error: unknown };
    read?: { data: unknown; error: unknown };
} = {}) {
    let stored = previous(null, null);
    sdk.rpc.mockImplementation((name: string, args: Record<string, unknown>) => {
        if (name === 'save_recipe') return Promise.resolve(save ?? { data: recipeId, error: null });
        if (name === 'set_recipe_image') {
            if (setImage) return Promise.resolve(setImage);
            const result = { data: stored, error: null };
            stored = previous(args.p_thumb_path as string | null, args.p_full_path as string | null);
            return Promise.resolve(result);
        }
        if (name === 'get_recipe') return Promise.resolve(read ?? { data: asDetail(makeRecipe(stored)), error: null });
        return Promise.reject(new Error(`unexpected rpc ${name}`));
    });
    return { setStored: (thumb: string | null, full: string | null) => { stored = previous(thumb, full); } };
}
function signAll() {
    bucket.createSignedUrls.mockImplementation((paths: string[]) => Promise.resolve({
        data: paths.map(path => ({ path, signedUrl: signed(path), signedURL: signed(path), error: null })), error: null
    }));
}
function queryRows(rows: unknown[]) {
    const query = {
        select: vi.fn(), eq: vi.fn(), order: vi.fn(), range: vi.fn(), overrideTypes: vi.fn(),
        then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: rows, count: rows.length, error: null }).then(resolve)
    };
    for (const method of ['select', 'eq', 'order', 'range', 'overrideTypes'] as const) query[method].mockReturnValue(query);
    sdk.from.mockReturnValue(query);
    return query;
}
const row = (id: string, thumb: string | null, full: string | null = thumb && `${thumb}-full`) => ({
    id, title: 'Пирог', description: '', created_by: 'member-1', created_at: '', updated_at: '', is_published: true,
    image_thumb_path: thumb, image_full_path: full, recipe_category_memberships: [], recipe_group_memberships: [],
    cooking_time_minutes: null, servings: 1, difficulty: 'medium', ingredient_count: 0,
    reactions: { counts: { like: 0, dislike: 0, love: 0, skull: 0, star: 0 }, own: null }, favorited_at: null
});
/** Storage call order across the bucket, for flow assertions. */
const storageCalls = () => [
    ...bucket.upload.mock.calls.map(([path]) => ['upload', path]),
    ...bucket.remove.mock.calls.map(([paths]) => ['remove', [...paths].sort()])
];

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    clearRecipeImageUrlCache();
    sdk.storage.from.mockReturnValue(bucket);
    bucket.upload.mockImplementation((path: string) => Promise.resolve({ data: { path }, error: null }));
    bucket.remove.mockResolvedValue({ data: [], error: null });
    signAll();
    processing.processRecipeImage.mockResolvedValue(processed);
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(uploadId);
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('recipe photo listing', () => {
    it('reads the paths and signs every loaded thumbnail in one request for about an hour', async () => {
        const query = queryRows([row('a', 'a/1/thumb.webp'), row('b', null), row('c', 'c/1/thumb.webp')]);
        const items = await recipeService.listRecipes();

        expect(query.select.mock.calls[0][0]).toContain('image_thumb_path,image_full_path');
        expect(sdk.storage.from).toHaveBeenCalledWith('recipe-images');
        expect(bucket.createSignedUrls.mock.calls).toEqual([[['a/1/thumb.webp', 'c/1/thumb.webp'], 3600]]);
        expect(items.map(({ id, image_thumb_path, image_full_path, thumb_url }) => ({ id, image_thumb_path, image_full_path, thumb_url }))).toEqual([
            { id: 'a', image_thumb_path: 'a/1/thumb.webp', image_full_path: 'a/1/thumb.webp-full', thumb_url: signed('a/1/thumb.webp') },
            { id: 'b', image_thumb_path: null, image_full_path: null, thumb_url: null },
            { id: 'c', image_thumb_path: 'c/1/thumb.webp', image_full_path: 'c/1/thumb.webp-full', thumb_url: signed('c/1/thumb.webp') }
        ]);
    });
    it('does not call Storage when no loaded recipe has a photo', async () => {
        queryRows([row('a', null)]);
        expect((await recipeService.listRecipes())[0].thumb_url).toBeNull();
        expect(bucket.createSignedUrls).not.toHaveBeenCalled();
    });
    it('signs many thumbnails in chunks of 100', async () => {
        queryRows(Array.from({ length: 201 }, (_, index) => row(`r${index}`, `r${index}/1/thumb.webp`)));
        const items = await recipeService.listRecipes();
        expect(bucket.createSignedUrls.mock.calls.map(([paths]) => paths.length)).toEqual([100, 100, 1]);
        expect(items.every(({ id, thumb_url }) => thumb_url === signed(`${id}/1/thumb.webp`))).toBe(true);
    });
    it('reuses signed URLs until five minutes before they expire', async () => {
        queryRows([row('a', 'a/1/thumb.webp')]);
        await recipeService.listRecipes();
        vi.setSystemTime(now + 55 * 60_000 - 1);
        expect((await recipeService.listRecipes())[0].thumb_url).toBe(signed('a/1/thumb.webp'));
        expect(bucket.createSignedUrls).toHaveBeenCalledOnce();
        vi.setSystemTime(now + 55 * 60_000);
        await recipeService.listRecipes();
        expect(bucket.createSignedUrls).toHaveBeenCalledTimes(2);
    });
    it.each([
        ['an error result', () => bucket.createSignedUrls.mockResolvedValue({ data: null, error: new Error('storage') })],
        ['a rejected request', () => bucket.createSignedUrls.mockRejectedValue(new Error('network'))],
        ['a per-path error', () => bucket.createSignedUrls.mockResolvedValue({
            data: [{ path: 'a/1/thumb.webp', signedUrl: null, signedURL: null, error: 'Object not found' }], error: null })],
        ['a malformed result', () => bucket.createSignedUrls.mockResolvedValue({ data: [{ path: 'a/1/thumb.webp' }], error: null })]
    ])('lists recipes with a null thumbnail after %s and retries signing on the next read', async (_name, fail) => {
        queryRows([row('a', 'a/1/thumb.webp')]);
        fail();
        expect((await recipeService.listRecipes())[0].thumb_url).toBeNull();
        signAll();
        expect((await recipeService.listRecipes())[0].thumb_url).toBe(signed('a/1/thumb.webp'));
    });
    it('adds signed thumbnails to the "My recipes" listing', async () => {
        queryRows([row('a', 'a/1/thumb.webp')]);
        const [item] = await recipeService.listRecipesByCreator('member-1');
        expect(item.thumb_url).toBe(signed('a/1/thumb.webp'));
        expect(item.group_ids).toEqual([]);
    });
    it('adds signed thumbnails to the recipes of a group (#173)', async () => {
        queryRows([row('a', 'a/1/thumb.webp'), row('b', null)]);
        const items = await recipeService.listGroupRecipes('40000000-0000-4000-8000-00000000000a');
        expect(items.map(item => item.thumb_url)).toEqual([signed('a/1/thumb.webp'), null]);
        expect(items.every(item => !('recipe_group_memberships' in item))).toBe(true);
    });
    it('signs a single thumbnail from the shared cache, and returns null without a path or on failure', async () => {
        expect(await getThumbUrl(null)).toBeNull();
        expect(bucket.createSignedUrls).not.toHaveBeenCalled();
        expect(await getThumbUrl(oldThumb)).toBe(signed(oldThumb));
        expect(await getThumbUrl(oldThumb)).toBe(signed(oldThumb));
        expect(bucket.createSignedUrls).toHaveBeenCalledOnce();
        bucket.createSignedUrls.mockRejectedValue(new Error('network'));
        expect(await getThumbUrl(newThumb)).toBeNull();
    });
    it('signs a single thumbnail again when its cached URL is within five minutes of expiry or expired', async () => {
        bucket.createSignedUrls.mockImplementation((paths: string[]) => Promise.resolve({
            data: paths.map(path => ({ path, signedUrl: `${signed(path)}&at=${Date.now()}`, error: null })), error: null
        }));
        const first = await getThumbUrl(oldThumb);
        vi.setSystemTime(now + 55 * 60_000);
        const second = await getThumbUrl(oldThumb);
        expect(second).not.toBe(first);
        vi.setSystemTime(now + 3 * 3600_000);
        const third = await getThumbUrl(oldThumb);
        expect(third).not.toBe(second);
        expect(bucket.createSignedUrls).toHaveBeenCalledTimes(3);
    });
    it('signs a single thumbnail again on refresh, even with a valid cached URL, and caches the new URL', async () => {
        bucket.createSignedUrls.mockImplementation((paths: string[]) => Promise.resolve({
            data: paths.map(path => ({ path, signedUrl: `${signed(path)}&n=${bucket.createSignedUrls.mock.calls.length}`, error: null })),
            error: null
        }));
        expect(await getThumbUrl(oldThumb)).toBe(`${signed(oldThumb)}&n=1`);
        expect(await getThumbUrl(oldThumb, { refresh: true })).toBe(`${signed(oldThumb)}&n=2`);
        expect(await getThumbUrl(oldThumb)).toBe(`${signed(oldThumb)}&n=2`);
        expect(bucket.createSignedUrls.mock.calls.map(([paths]) => paths)).toEqual([[oldThumb], [oldThumb]]);
    });
    it('returns null on a failed refresh instead of the stale cached URL', async () => {
        await getThumbUrl(oldThumb);
        bucket.createSignedUrls.mockRejectedValue(new Error('network'));
        expect(await getThumbUrl(oldThumb, { refresh: true })).toBeNull();
    });
    it('drops unusable cached URLs when it signs new ones', async () => {
        await getThumbUrl(oldThumb);
        await getThumbUrl(newThumb);
        expect(recipeImageUrlCacheSize()).toBe(2);
        vi.setSystemTime(now + 55 * 60_000);
        await getThumbUrl('other/1/thumb.webp');
        expect(recipeImageUrlCacheSize()).toBe(1);
        expect(await getThumbUrl(oldThumb)).toBe(signed(oldThumb));
        expect(recipeImageUrlCacheSize()).toBe(2);
    });
    it('returns the paths and a signed thumbnail with the detail read', async () => {
        backend().setStored(oldThumb, oldFull);
        const recipe = await recipeService.getRecipe(recipeId);
        expect(recipe).toMatchObject({ image_thumb_path: oldThumb, image_full_path: oldFull, thumb_url: signed(oldThumb) });
    });
    it('returns a detail without a photo with null paths and no signing', async () => {
        backend();
        expect(await recipeService.getRecipe(recipeId)).toMatchObject({ image_thumb_path: null, image_full_path: null, thumb_url: null });
        expect(bucket.createSignedUrls).not.toHaveBeenCalled();
    });
});

describe('recipe photo saving', () => {
    it.each(['create', 'update'] as const)('%s with a new photo saves, uploads both files, sets them and re-reads', async mode => {
        backend();
        const saved = mode === 'create'
            ? await recipeService.createRecipe(draft(), replace)
            : await recipeService.updateRecipe(recipeId, draft(), replace);

        expect(processing.processRecipeImage).toHaveBeenCalledWith(photo);
        expect(sdk.rpc.mock.calls.map(([name]) => name)).toEqual(['save_recipe', 'set_recipe_image', 'get_recipe']);
        expect(sdk.rpc.mock.calls[1]).toEqual(['set_recipe_image', { p_recipe_id: recipeId, p_thumb_path: newThumb, p_full_path: newFull }]);
        expect(bucket.upload.mock.calls.map(([path, body, options]) => [path, body, options]).sort()).toEqual([
            [newFull, processed.full, { contentType: 'image/webp', upsert: false }],
            [newThumb, processed.thumb, { contentType: 'image/webp', upsert: false }]
        ]);
        expect(bucket.remove).not.toHaveBeenCalled();
        expect(saved).toMatchObject({ id: recipeId, image_thumb_path: newThumb, image_full_path: newFull, thumb_url: signed(newThumb) });
    });
    it('names JPEG files with the jpg extension', async () => {
        backend();
        processing.processRecipeImage.mockResolvedValue({ ...processed, extension: 'jpg', contentType: 'image/jpeg' });
        await recipeService.createRecipe(draft(), replace);
        expect(bucket.upload.mock.calls.map(([path, , options]) => [path, options.contentType]).sort()).toEqual([
            [`${recipeId}/${uploadId}/full.jpg`, 'image/jpeg'], [`${recipeId}/${uploadId}/thumb.jpg`, 'image/jpeg']
        ]);
    });
    it('removes the previous files after the replacement and the re-read', async () => {
        backend().setStored(oldThumb, oldFull);
        const saved = await recipeService.updateRecipe(recipeId, draft(), replace);
        expect(storageCalls().at(-1)).toEqual(['remove', [oldFull, oldThumb]]);
        expect(sdk.rpc.mock.calls.at(-1)?.[0]).toBe('get_recipe');
        expect(bucket.remove.mock.invocationCallOrder[0]).toBeGreaterThan(sdk.rpc.mock.invocationCallOrder.at(-1) ?? Infinity);
        expect(saved.image_thumb_path).toBe(newThumb);
    });
    it('rejects an invalid photo before anything is saved', async () => {
        backend();
        processing.processRecipeImage.mockRejectedValue(new RecipeImageValidationError('size'));
        const error = await recipeService.createRecipe(draft(), replace).catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(RecipeImageValidationError);
        expect((error as Error).message).toBe('Фото больше 15 МБ. Выберите файл поменьше.');
        expect(sdk.rpc).not.toHaveBeenCalled();
        expect(bucket.upload).not.toHaveBeenCalled();
    });
    it('propagates a failed recipe save without uploading', async () => {
        const denied = { message: 'denied', code: '42501' };
        backend({ save: { data: null, error: denied } });
        await expect(recipeService.updateRecipe(recipeId, draft(), replace)).rejects.toBe(denied);
        expect(bucket.upload).not.toHaveBeenCalled();
    });
    it.each([
        ['the thumbnail upload returns an error', (path: string) => path.endsWith('thumb.webp')
            ? Promise.resolve({ data: null, error: new Error('quota') }) : Promise.resolve({ data: { path }, error: null })],
        ['the full image upload is rejected', (path: string) => path.endsWith('full.webp')
            ? Promise.reject(new Error('network')) : Promise.resolve({ data: { path }, error: null })]
    ])('reports a saved recipe without a photo when %s, and removes the uploaded files', async (_name, upload) => {
        backend().setStored(oldThumb, oldFull);
        bucket.upload.mockImplementation(upload);
        const error = await recipeService.updateRecipe(recipeId, draft(), replace).catch((cause: unknown) => cause);

        expect(error).toBeInstanceOf(RecipePhotoSaveError);
        expect((error as RecipePhotoSaveError).recipeId).toBe(recipeId);
        expect(sdk.rpc.mock.calls.map(([name]) => name)).toEqual(['save_recipe']);
        expect(bucket.remove.mock.calls.map(([paths]) => [...paths].sort())).toEqual([[newFull, newThumb]]);
    });
    it('reports a saved recipe without a photo when set_recipe_image fails, and removes the uploaded files', async () => {
        backend({ setImage: { data: null, error: { message: 'Invalid recipe image', code: '22023' } } });
        bucket.remove.mockRejectedValue(new Error('cleanup failed'));
        const error = await recipeService.createRecipe(draft(), replace).catch((cause: unknown) => cause);

        expect(error).toBeInstanceOf(RecipePhotoSaveError);
        expect((error as RecipePhotoSaveError).recipeId).toBe(recipeId);
        expect(bucket.remove.mock.calls.map(([paths]) => [...paths].sort())).toEqual([[newFull, newThumb]]);
        expect(sdk.rpc.mock.calls.map(([name]) => name)).toEqual(['save_recipe', 'set_recipe_image']);
    });
    it.each([
        ['a failed fetch', { message: 'TypeError: Failed to fetch', code: '' }],
        ['a gateway timeout without a SQLSTATE', { message: 'Gateway Timeout', code: '' }],
        ['an error without a code', { message: 'connection reset' }],
        ['a PostgREST error', { message: 'JWT expired', code: 'PGRST301' }]
    ])('reports a saved recipe without a photo after %s from set_recipe_image, and keeps the uploaded files', async (_name, failure) => {
        backend({ setImage: { data: null, error: failure } }).setStored(oldThumb, oldFull);
        const error = await recipeService.updateRecipe(recipeId, draft(), replace).catch((cause: unknown) => cause);

        expect(error).toBeInstanceOf(RecipePhotoSaveError);
        expect((error as RecipePhotoSaveError).recipeId).toBe(recipeId);
        expect(bucket.upload).toHaveBeenCalledTimes(2);
        expect(bucket.remove).not.toHaveBeenCalled();
    });
    it('keeps the uploaded files when set_recipe_image succeeded with an unreadable result', async () => {
        backend({ setImage: { data: 'unexpected', error: null } });
        const saved = await recipeService.updateRecipe(recipeId, draft(), replace);
        expect(saved.id).toBe(recipeId);
        expect(bucket.remove).not.toHaveBeenCalled();
    });
    it('removes the photo with NULL, NULL after the save, then re-reads and removes the files', async () => {
        backend().setStored(oldThumb, oldFull);
        const saved = await recipeService.updateRecipe(recipeId, draft(), { kind: 'remove' });

        expect(processing.processRecipeImage).not.toHaveBeenCalled();
        expect(bucket.upload).not.toHaveBeenCalled();
        expect(sdk.rpc.mock.calls.map(([name, args]) => name === 'set_recipe_image' ? [name, args] : [name])).toEqual([
            ['save_recipe'], ['set_recipe_image', { p_recipe_id: recipeId, p_thumb_path: null, p_full_path: null }], ['get_recipe']
        ]);
        expect(storageCalls()).toEqual([['remove', [oldFull, oldThumb]]]);
        expect(bucket.remove.mock.invocationCallOrder[0]).toBeGreaterThan(sdk.rpc.mock.invocationCallOrder.at(-1) ?? Infinity);
        expect(saved).toMatchObject({ image_thumb_path: null, image_full_path: null, thumb_url: null });
    });
    it('returns the saved recipe when removing old files fails', async () => {
        backend().setStored(oldThumb, oldFull);
        bucket.remove.mockResolvedValue({ data: null, error: new Error('denied') });
        expect((await recipeService.updateRecipe(recipeId, draft(), { kind: 'remove' })).image_thumb_path).toBeNull();
        bucket.remove.mockRejectedValue(new Error('network'));
        backend().setStored(oldThumb, oldFull);
        expect((await recipeService.updateRecipe(recipeId, draft(), replace)).image_thumb_path).toBe(newThumb);
    });
    it('reports a saved recipe whose photo removal failed and keeps the files', async () => {
        backend({ setImage: { data: null, error: { message: 'denied', code: '42501' } } });
        const error = await recipeService.updateRecipe(recipeId, draft(), { kind: 'remove' }).catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(RecipePhotoSaveError);
        expect(bucket.remove).not.toHaveBeenCalled();
    });
    it('reports a failed re-read after the photo change as a saved-read error and still removes the old files', async () => {
        backend({ read: { data: null, error: new Error('network') } }).setStored(oldThumb, oldFull);
        const error = await recipeService.updateRecipe(recipeId, draft(), replace).catch((cause: unknown) => cause);
        expect(error).toBeInstanceOf(RecipeSavedReadError);
        expect((error as RecipeSavedReadError).recipeId).toBe(recipeId);
        expect(storageCalls().at(-1)).toEqual(['remove', [oldFull, oldThumb]]);
    });
    it.each([
        ['an omitted change', undefined],
        ['keep', { kind: 'keep' } as const]
    ])('does not touch the photo for %s', async (_name, change) => {
        backend();
        await recipeService.updateRecipe(recipeId, draft(), change);
        await recipeService.createRecipe(draft(), change);
        expect(sdk.rpc.mock.calls.map(([name]) => name)).toEqual(['save_recipe', 'get_recipe', 'save_recipe', 'get_recipe']);
        expect(sdk.storage.from).not.toHaveBeenCalled();
    });
    it('ignores a removal for a new recipe, which has no photo', async () => {
        backend();
        await recipeService.createRecipe(draft(), { kind: 'remove' });
        expect(sdk.rpc.mock.calls.map(([name]) => name)).toEqual(['save_recipe', 'get_recipe']);
    });
});

describe('recipe photo deletion', () => {
    it('removes the known files after a confirmed delete', async () => {
        sdk.rpc.mockResolvedValue({ data: true, error: null });
        await recipeService.deleteRecipe(recipeId, previous(oldThumb, oldFull));
        expect(sdk.rpc).toHaveBeenCalledWith('delete_recipe', { p_recipe_id: recipeId });
        expect(storageCalls()).toEqual([['remove', [oldFull, oldThumb]]]);
        expect(bucket.remove.mock.invocationCallOrder[0]).toBeGreaterThan(sdk.rpc.mock.invocationCallOrder[0]);
    });
    it.each([
        ['an error result', () => bucket.remove.mockResolvedValue({ data: null, error: new Error('denied') })],
        ['a rejected request', () => bucket.remove.mockRejectedValue(new Error('network'))]
    ])('confirms the delete when removing the files fails with %s', async (_name, fail) => {
        sdk.rpc.mockResolvedValue({ data: true, error: null });
        fail();
        await expect(recipeService.deleteRecipe(recipeId, previous(oldThumb, oldFull))).resolves.toBeUndefined();
    });
    it('removes no files when the delete fails or the recipe has no photo', async () => {
        sdk.rpc.mockResolvedValue({ data: null, error: { code: '42501' } });
        await expect(recipeService.deleteRecipe(recipeId, previous(oldThumb, oldFull))).rejects.toEqual({ code: '42501' });
        sdk.rpc.mockResolvedValue({ data: true, error: null });
        await recipeService.deleteRecipe(recipeId, previous(null, null));
        await recipeService.deleteRecipe(recipeId);
        expect(bucket.remove).not.toHaveBeenCalled();
    });
});

describe('ghost snapshot photo (issue #202, ADR 0024)', () => {
    const snapshotJpg = `snapshots/${recipeId}/thumb.jpg`;
    const snapshotWebp = `snapshots/${recipeId}/thumb.webp`;
    type Reply = { data: unknown; error: unknown };
    /** RPC replies by name; any other name fails the test. */
    function rpcs(replies: Record<string, Reply | (() => Promise<Reply>)>) {
        sdk.rpc.mockImplementation((name: string) => {
            const reply = replies[name];
            if (!reply) return Promise.reject(new Error(`unexpected rpc ${name}`));
            return typeof reply === 'function' ? reply() : Promise.resolve(reply);
        });
    }
    const ok = (data: unknown): Reply => ({ data, error: null });
    const rpcNames = () => sdk.rpc.mock.calls.map(([name]) => name);
    const copied = () => bucket.copy.mockImplementation((_from: string, to: string) => Promise.resolve({ data: { path: to }, error: null }));
    // A block body: a function returned from beforeEach would run as its teardown.
    beforeEach(() => { copied(); });

    it('hiding copies the thumbnail into the snapshot folder and attaches it', async () => {
        rpcs({ set_recipe_published: ok(false), recipe_snapshot_pending_image: ok(oldThumb), set_recipe_snapshot_image: ok(true) });
        await expect(recipeService.setRecipePublished(recipeId, false)).resolves.toBe(false);
        expect(sdk.rpc.mock.calls).toEqual([
            ['set_recipe_published', { p_recipe_id: recipeId, p_is_published: false }],
            ['recipe_snapshot_pending_image', { p_recipe_id: recipeId }],
            ['set_recipe_snapshot_image', { p_recipe_id: recipeId, p_path: snapshotJpg }]
        ]);
        // Leftover files of an earlier snapshot are cleared first; the snapshot has no photo, so nothing references them.
        expect(storageCalls()).toEqual([['remove', [snapshotJpg, snapshotWebp]]]);
        expect(bucket.copy.mock.calls).toEqual([[oldThumb, snapshotJpg]]);
        expect(bucket.remove.mock.invocationCallOrder[0]).toBeLessThan(bucket.copy.mock.invocationCallOrder[0]);
        expect(bucket.copy.mock.invocationCallOrder[0]).toBeLessThan(sdk.rpc.mock.invocationCallOrder[2]);
    });
    it('hiding names a WebP copy after a WebP thumbnail', async () => {
        rpcs({ set_recipe_published: ok(false), recipe_snapshot_pending_image: ok(newThumb), set_recipe_snapshot_image: ok(true) });
        await recipeService.setRecipePublished(recipeId, false);
        expect(bucket.copy.mock.calls).toEqual([[newThumb, snapshotWebp]]);
    });
    it.each([
        ['no snapshot needs a photo', ok(null)],
        ['the check fails', { data: null, error: { code: '42501' } }],
        ['the check returns a malformed value', ok(1)]
    ])('hiding copies nothing when %s', async (_name, pending) => {
        rpcs({ set_recipe_published: ok(false), recipe_snapshot_pending_image: pending });
        await expect(recipeService.setRecipePublished(recipeId, false)).resolves.toBe(false);
        expect(rpcNames()).toEqual(['set_recipe_published', 'recipe_snapshot_pending_image']);
        expect(sdk.storage.from).not.toHaveBeenCalled();
    });
    it.each([
        ['an error result', () => bucket.copy.mockResolvedValue({ data: null, error: new Error('denied') })],
        ['a rejected request', () => bucket.copy.mockRejectedValue(new Error('network'))]
    ])('hiding does not attach when the copy fails with %s', async (_name, fail) => {
        fail();
        rpcs({ set_recipe_published: ok(false), recipe_snapshot_pending_image: ok(oldThumb) });
        await expect(recipeService.setRecipePublished(recipeId, false)).resolves.toBe(false);
        expect(rpcNames()).toEqual(['set_recipe_published', 'recipe_snapshot_pending_image']);
    });
    it.each([
        ['returns false', ok(false)],
        ['fails', { data: null, error: { code: '22023' } }]
    ])('hiding removes the copy when the attach %s', async (_name, attach) => {
        rpcs({ set_recipe_published: ok(false), recipe_snapshot_pending_image: ok(oldThumb), set_recipe_snapshot_image: attach });
        await expect(recipeService.setRecipePublished(recipeId, false)).resolves.toBe(false);
        expect(storageCalls()).toEqual([['remove', [snapshotJpg, snapshotWebp]], ['remove', [snapshotJpg]]]);
    });
    it('hiding stays confirmed when the copy cleanup fails', async () => {
        bucket.remove.mockRejectedValue(new Error('network'));
        rpcs({ set_recipe_published: ok(false), recipe_snapshot_pending_image: ok(oldThumb), set_recipe_snapshot_image: ok(false) });
        await expect(recipeService.setRecipePublished(recipeId, false)).resolves.toBe(false);
    });
    it('publishing removes the snapshot copy, best effort', async () => {
        rpcs({ set_recipe_published: ok(true) });
        await expect(recipeService.setRecipePublished(recipeId, true)).resolves.toBe(true);
        expect(rpcNames()).toEqual(['set_recipe_published']);
        expect(storageCalls()).toEqual([['remove', [snapshotJpg, snapshotWebp]]]);
        bucket.remove.mockRejectedValue(new Error('network'));
        await expect(recipeService.setRecipePublished(recipeId, true)).resolves.toBe(true);
    });
    it('a failed publication change touches no files', async () => {
        rpcs({ set_recipe_published: { data: null, error: { code: '42501' } } });
        await expect(recipeService.setRecipePublished(recipeId, false)).rejects.toEqual({ code: '42501' });
        expect(sdk.storage.from).not.toHaveBeenCalled();
    });

    // The copy source comes only from the database (recipe_snapshot_pending_image): the public photo of the snapshot, never
    // a photo added or replaced while the recipe was hidden.
    const deleting = (pending: Reply, rest: Record<string, Reply> = {}) =>
        rpcs({ recipe_snapshot_pending_image: pending, delete_recipe: ok(true), ...rest });
    it('deleting clears leftover copies, copies the source the database returns before the delete, attaches it after, then removes the originals', async () => {
        deleting(ok(oldThumb), { set_recipe_snapshot_image: ok(true) });
        await recipeService.deleteRecipe(recipeId, previous(oldThumb, oldFull));
        expect(sdk.rpc.mock.calls).toEqual([
            ['recipe_snapshot_pending_image', { p_recipe_id: recipeId }],
            ['delete_recipe', { p_recipe_id: recipeId }],
            ['set_recipe_snapshot_image', { p_recipe_id: recipeId, p_path: snapshotJpg }]
        ]);
        expect(storageCalls()).toEqual([['remove', [snapshotJpg, snapshotWebp]], ['remove', [oldFull, oldThumb]]]);
        expect(bucket.copy.mock.calls).toEqual([[oldThumb, snapshotJpg]]);
        expect(bucket.remove.mock.invocationCallOrder[0]).toBeLessThan(bucket.copy.mock.invocationCallOrder[0]);
        expect(bucket.copy.mock.invocationCallOrder[0]).toBeLessThan(sdk.rpc.mock.invocationCallOrder[1]);
        expect(bucket.remove.mock.invocationCallOrder[1]).toBeGreaterThan(sdk.rpc.mock.invocationCallOrder[2]);
    });
    it('deleting copies the source the database returns, not the photo the caller holds', async () => {
        deleting(ok(newThumb), { set_recipe_snapshot_image: ok(true) });
        await recipeService.deleteRecipe(recipeId, previous(oldThumb, oldFull));
        expect(bucket.copy.mock.calls).toEqual([[newThumb, snapshotWebp]]);
    });
    it.each([
        ['no source (no other like keeps a snapshot, a photo never public, or one replaced while hidden)', ok(null)],
        ['the check fails', { data: null, error: { code: '42501' } }],
        ['the check returns a malformed value', ok(1)]
    ])('deleting copies nothing when %s and still deletes', async (_name, pending) => {
        deleting(pending);
        await expect(recipeService.deleteRecipe(recipeId, previous(oldThumb, oldFull))).resolves.toBeUndefined();
        expect(rpcNames()).toEqual(['recipe_snapshot_pending_image', 'delete_recipe']);
        expect(bucket.copy).not.toHaveBeenCalled();
        expect(storageCalls()).toEqual([['remove', [oldFull, oldThumb]]]);
    });
    it('deleting still deletes when the source check rejects', async () => {
        rpcs({ recipe_snapshot_pending_image: () => Promise.reject(new Error('network')), delete_recipe: ok(true) });
        await expect(recipeService.deleteRecipe(recipeId, previous(oldThumb, oldFull))).resolves.toBeUndefined();
        expect(bucket.copy).not.toHaveBeenCalled();
    });
    it.each([
        ['returns false (no other liker)', ok(false)],
        ['fails', { data: null, error: { code: '42501' } }]
    ])('deleting removes the copy with the originals when the attach %s', async (_name, attach) => {
        deleting(ok(oldThumb), { set_recipe_snapshot_image: attach });
        await expect(recipeService.deleteRecipe(recipeId, previous(oldThumb, oldFull))).resolves.toBeUndefined();
        expect(storageCalls()).toEqual([['remove', [snapshotJpg, snapshotWebp]], ['remove', [snapshotJpg]], ['remove', [oldFull, oldThumb]]]);
    });
    it('a failed delete removes only the copy and keeps the originals', async () => {
        rpcs({ recipe_snapshot_pending_image: ok(oldThumb), delete_recipe: { data: null, error: { code: '42501' } } });
        await expect(recipeService.deleteRecipe(recipeId, previous(oldThumb, oldFull))).rejects.toEqual({ code: '42501' });
        expect(storageCalls()).toEqual([['remove', [snapshotJpg, snapshotWebp]], ['remove', [snapshotJpg]]]);
        expect(rpcNames()).toEqual(['recipe_snapshot_pending_image', 'delete_recipe']);
    });
    it('deleting does not attach when the copy fails, and deleting without a photo copies nothing', async () => {
        bucket.copy.mockResolvedValue({ data: null, error: new Error('exists') });
        deleting(ok(oldThumb));
        await recipeService.deleteRecipe(recipeId, previous(oldThumb, oldFull));
        expect(rpcNames()).toEqual(['recipe_snapshot_pending_image', 'delete_recipe']);
        expect(storageCalls()).toEqual([['remove', [snapshotJpg, snapshotWebp]], ['remove', [oldFull, oldThumb]]]);
        vi.clearAllMocks();
        deleting(ok(null));
        await recipeService.deleteRecipe(recipeId, previous(null, null));
        await recipeService.deleteRecipe(recipeId);
        expect(bucket.copy).not.toHaveBeenCalled();
        expect(sdk.storage.from).not.toHaveBeenCalled();
    });
});
