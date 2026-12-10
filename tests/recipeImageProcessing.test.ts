import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    processRecipeImage, RECIPE_IMAGE_ACCEPT, RecipeImageValidationError
} from '../src/lib/recipe-image-processing';

interface Encoded { width: number; height: number; type: string | undefined; quality: number | undefined }

// Browser boundaries: createImageBitmap decodes, the canvas draws and encodes. jsdom implements neither.
let encoded: Encoded[];
let drawn: { width: number; height: number }[];
let filled: string[];
let encodesWebp: boolean;
let outputBytes: number;
let blobIsNull: boolean;
let contextIsNull: boolean;
const close = vi.fn();
const createImageBitmap = vi.fn();

function file(type: string, size = 1024, name = 'photo') {
    const source = new File(['x'], name, { type });
    Object.defineProperty(source, 'size', { value: size });
    return source;
}
function bitmap(width: number, height: number) {
    createImageBitmap.mockResolvedValue({ width, height, close });
}

beforeEach(() => {
    encoded = []; drawn = []; filled = [];
    encodesWebp = true; outputBytes = 1000; blobIsNull = false; contextIsNull = false;
    close.mockReset(); createImageBitmap.mockReset();
    vi.stubGlobal('createImageBitmap', createImageBitmap);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
        if (contextIsNull) return null;
        const context = {
            fillStyle: '',
            fillRect: () => { filled.push(context.fillStyle); },
            drawImage: (_image: unknown, _x: number, _y: number, width: number, height: number) => { drawn.push({ width, height }); }
        };
        return context as unknown as CanvasRenderingContext2D;
    } as typeof HTMLCanvasElement.prototype.getContext);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
        this: HTMLCanvasElement, callback: BlobCallback, type?: string, quality?: number
    ) {
        encoded.push({ width: this.width, height: this.height, type, quality });
        // A browser without a WebP encoder falls back to PNG.
        const actual = type === 'image/webp' && !encodesWebp ? 'image/png' : type;
        callback(blobIsNull ? null : new Blob([new Uint8Array(outputBytes)], { type: actual }));
    });
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

async function rejection(promise: Promise<unknown>): Promise<RecipeImageValidationError> {
    const error = await promise.then(() => null, (cause: unknown) => cause);
    expect(error).toBeInstanceOf(RecipeImageValidationError);
    return error as RecipeImageValidationError;
}

describe('recipe photo processing', () => {
    it('decodes with EXIF orientation and encodes a 1600 px WebP and a 480 px WebP thumbnail on the long side', async () => {
        bitmap(4000, 3000);
        const source = file('image/jpeg');
        const result = await processRecipeImage(source);

        expect(createImageBitmap).toHaveBeenCalledWith(source, { imageOrientation: 'from-image' });
        expect(encoded).toEqual([
            { width: 1600, height: 1200, type: 'image/webp', quality: 0.8 },
            { width: 480, height: 360, type: 'image/webp', quality: 0.75 }
        ]);
        expect(drawn).toEqual([{ width: 1600, height: 1200 }, { width: 480, height: 360 }]);
        expect(result.extension).toBe('webp');
        expect(result.contentType).toBe('image/webp');
        expect(result.full.type).toBe('image/webp');
        expect(result.thumb.type).toBe('image/webp');
        expect(close).toHaveBeenCalledOnce();
    });
    it('scales a portrait photo by its height', async () => {
        bitmap(3000, 4000);
        await processRecipeImage(file('image/png'));
        expect(encoded.map(({ width, height }) => [width, height])).toEqual([[1200, 1600], [360, 480]]);
    });
    it('never upscales a small photo and keeps a photo exactly at the limit', async () => {
        bitmap(300, 200);
        await processRecipeImage(file('image/webp'));
        bitmap(1600, 900);
        await processRecipeImage(file('image/jpeg'));
        expect(encoded.map(({ width, height }) => [width, height])).toEqual([[300, 200], [300, 200], [1600, 900], [480, 270]]);
    });
    it('falls back to JPEG for both files on a white background when the browser cannot encode WebP', async () => {
        bitmap(2000, 1000);
        encodesWebp = false;
        const result = await processRecipeImage(file('image/png'));

        expect(result.extension).toBe('jpg');
        expect(result.contentType).toBe('image/jpeg');
        expect(result.full.type).toBe('image/jpeg');
        expect(result.thumb.type).toBe('image/jpeg');
        expect(encoded.filter(({ type }) => type === 'image/jpeg')).toEqual([
            { width: 1600, height: 800, type: 'image/jpeg', quality: 0.8 },
            { width: 480, height: 240, type: 'image/jpeg', quality: 0.75 }
        ]);
        expect(filled).toEqual(['#ffffff', '#ffffff']);
    });
    it.each(['image/gif', 'image/heic', 'image/svg+xml', ''])('rejects the type "%s" before decoding', async type => {
        const error = await rejection(processRecipeImage(file(type)));
        expect(error.reason).toBe('type');
        expect(error.message).toBe('Выберите фото в формате JPEG, PNG или WebP.');
        expect(createImageBitmap).not.toHaveBeenCalled();
    });
    it('accepts exactly 15 MB and rejects one byte more before decoding', async () => {
        bitmap(100, 100);
        await processRecipeImage(file('image/jpeg', 15 * 1024 * 1024));
        createImageBitmap.mockClear();
        const error = await rejection(processRecipeImage(file('image/jpeg', 15 * 1024 * 1024 + 1)));
        expect(error.reason).toBe('size');
        expect(error.message).toBe('Фото больше 15 МБ. Выберите файл поменьше.');
        expect(createImageBitmap).not.toHaveBeenCalled();
    });
    it('rejects an empty or undecodable file', async () => {
        const empty = await rejection(processRecipeImage(file('image/jpeg', 0)));
        expect(empty.reason).toBe('decode');
        createImageBitmap.mockRejectedValue(new DOMException('bad', 'InvalidStateError'));
        const error = await rejection(processRecipeImage(file('image/jpeg')));
        expect(error.reason).toBe('decode');
        expect(error.message).toBe('Не удалось открыть фото. Выберите другой файл.');
    });
    it.each([
        ['the canvas has no 2D context', () => { contextIsNull = true; }],
        ['the encoder returns no blob', () => { blobIsNull = true; }],
        ['an encoded file exceeds the 2 MB upload limit', () => { outputBytes = 2 * 1024 * 1024 + 1; }]
    ])('rejects when %s and releases the bitmap', async (_name, arrange) => {
        bitmap(1000, 1000);
        arrange();
        const error = await rejection(processRecipeImage(file('image/jpeg')));
        expect(error.reason).toBe('encode');
        expect(error.message).toBe('Не удалось подготовить фото. Выберите другой файл.');
        expect(close).toHaveBeenCalledOnce();
    });
    it('exposes the accepted input types for the file picker', () => {
        expect(RECIPE_IMAGE_ACCEPT).toBe('image/jpeg,image/png,image/webp');
    });
});
