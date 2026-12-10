// ADR 0015: recipe photos are resized and re-encoded in the browser (which also strips EXIF metadata).

export type RecipeImageProblem = 'type' | 'size' | 'decode' | 'encode';

const MESSAGES: Record<RecipeImageProblem, string> = {
    type: 'Выберите фото в формате JPEG, PNG или WebP.',
    size: 'Фото больше 15 МБ. Выберите файл поменьше.',
    decode: 'Не удалось открыть фото. Выберите другой файл.',
    encode: 'Не удалось подготовить фото. Выберите другой файл.'
};

/** The chosen file cannot become a recipe photo; `message` is safe Russian text for the user. Nothing was saved. */
export class RecipeImageValidationError extends Error {
    readonly reason: RecipeImageProblem;
    constructor(reason: RecipeImageProblem, cause?: unknown) {
        super(MESSAGES[reason], { cause });
        this.name = 'RecipeImageValidationError';
        this.reason = reason;
    }
}

export interface ProcessedRecipeImage {
    full: Blob; thumb: Blob; extension: 'webp' | 'jpg'; contentType: 'image/webp' | 'image/jpeg';
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/** The `accept` value for the photo file input. */
export const RECIPE_IMAGE_ACCEPT = ACCEPTED_TYPES.join(',');
export const RECIPE_IMAGE_MAX_SOURCE_BYTES = 15 * 1024 * 1024;
/** The bucket upload limit; a larger encoded file would be rejected by Storage. */
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const FULL = { maxSide: 1600, quality: 0.8 };
const THUMB = { maxSide: 480, quality: 0.75 };

function encode(image: ImageBitmap, { maxSide, quality }: typeof FULL, type: string): Promise<Blob> {
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return Promise.reject(new RecipeImageValidationError('encode'));
    if (type === 'image/jpeg') {
        // JPEG has no transparency; without a background transparent PNG areas turn black.
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => {
            if (blob && blob.size <= MAX_OUTPUT_BYTES) resolve(blob);
            else reject(new RecipeImageValidationError('encode'));
        }, type, quality);
    });
}

/** Validates the chosen file and encodes the full image and the thumbnail as WebP, or JPEG without WebP support. */
export async function processRecipeImage(file: File): Promise<ProcessedRecipeImage> {
    if (!ACCEPTED_TYPES.includes(file.type)) throw new RecipeImageValidationError('type');
    if (file.size > RECIPE_IMAGE_MAX_SOURCE_BYTES) throw new RecipeImageValidationError('size');
    if (file.size === 0) throw new RecipeImageValidationError('decode');
    let image: ImageBitmap;
    try {
        image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (cause) {
        throw new RecipeImageValidationError('decode', cause);
    }
    try {
        const webp = await encode(image, FULL, 'image/webp');
        if (webp.type === 'image/webp') {
            return { full: webp, thumb: await encode(image, THUMB, 'image/webp'), extension: 'webp', contentType: 'image/webp' };
        }
        return {
            full: await encode(image, FULL, 'image/jpeg'), thumb: await encode(image, THUMB, 'image/jpeg'),
            extension: 'jpg', contentType: 'image/jpeg'
        };
    } finally {
        image.close();
    }
}
