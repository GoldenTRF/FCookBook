import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeWizard } from '@/components/recipes/wizard/RecipeWizard';
import { MainStage } from '@/components/recipes/wizard/MainStage';
import type { WizardLists, WizardPhoto } from '@/components/recipes/wizard/wizard-stage-props';
import { createInitialWizardState } from '@/lib/recipe-wizard-validation';
import type { WizardFieldError, WizardState } from '@/types/recipe-wizard';
import { memberAuth, renderWithAuth } from './renderWithAuth';
import { setViewport } from './viewport';

// docs/ui-specs/create-recipe-wizard.md, phase 2 of #189: stage «Основное», part 1 (UI-035…UI-042, UI-067…UI-069).

const processRecipeImage = vi.hoisted(() => vi.fn());
vi.mock('@/lib/recipe-image-processing', async importOriginal => ({
    ...await importOriginal<typeof import('@/lib/recipe-image-processing')>(),
    processRecipeImage
}));

// UI-030: «Сохранить» saves only a valid form; the Состав stage is a placeholder until #190, so the photo save tests force the check to pass.
const validation = vi.hoisted(() => ({ forceValid: false }));
vi.mock('@/lib/recipe-wizard-validation', async importOriginal => {
    const original = await importOriginal<typeof import('@/lib/recipe-wizard-validation')>();
    return { ...original, checkWizard: (state: Parameters<typeof original.checkWizard>[0]) =>
        validation.forceValid ? { errors: [], firstInvalidStage: null } : original.checkWizard(state) };
});
afterEach(() => { validation.forceValid = false; });

vi.mock('@/services/recipes', () => ({ recipeService: { listCategories: vi.fn(async () => []), listGroupSummaries: vi.fn(async () => []) } }));
const lists: WizardLists = {
    categories: { loading: false, error: false, value: [], retry: () => {}, settled: true },
    groups: { loading: false, error: false, value: [], retry: () => {}, settled: true }
};

// No jest-dom in this repository: plain DOM assertions.
function expectClasses(element: Element | null, ...classes: string[]) {
    expect(element).not.toBeNull();
    expect(classes.filter(name => !element?.classList.contains(name))).toEqual([]);
}

const titleError: WizardFieldError = { stage: 'main', field: 'title', message: 'Введите название рецепта', summary: 'Название — обязательное поле' };

function Harness({ errors = [], onState }: { errors?: readonly WizardFieldError[]; onState?: (state: WizardState) => void }) {
    const [state, setState] = useState(createInitialWizardState);
    const [photo, setPhoto] = useState<WizardPhoto | null>(null);
    onState?.(state);
    return <MainStage state={state} onStateChange={setState} errors={errors} photo={photo}
        onPhotoChange={file => setPhoto(file ? { file, previewUrl: `blob:${file.name}` } : null)} lists={lists} onFieldBlur={() => {}} recentUnits={[]} onUnitUsed={() => {}} hintGroupId={null} onHintGroupChange={() => {}} />;
}

function renderStage(width: number, props: Parameters<typeof Harness>[0] = {}) {
    setViewport(width);
    return render(<Harness {...props} />);
}

const title = () => screen.getByRole('textbox', { name: 'Название' });
const blocks = (container: HTMLElement) => Array.from(container.querySelectorAll('[data-slot="field-group"]'));

describe('MainStage: layout and «Название»', () => {
    it('UI-035: four Field Group blocks in order, «Название» and «Фото» in the first', () => {
        const { container } = renderStage(375);
        const groups = blocks(container);
        expect(groups).toHaveLength(4);
        for (const group of groups) expectClasses(group, 'flex', 'flex-col', 'gap-4', 'w-full', 'bg-sidebar', 'p-4', 'rounded-[calc(var(--radius)-2px)]');
        expect(within(groups[0] as HTMLElement).getByRole('textbox', { name: 'Название' })).toBeTruthy();
        expect(within(groups[0] as HTMLElement).getByText('Фото')).toBeTruthy();
    });

    it('UI-036, UI-037, UI-069: label with a destructive «*», token-only input 44 / 40 high', () => {
        renderStage(375);
        const input = title();
        expect(input.getAttribute('placeholder')).toBe('Например, Творожная запеканка');
        expect(input.hasAttribute('required') || input.getAttribute('aria-required') === 'true').toBe(true);
        expectClasses(input, 'w-full', 'h-11', 'lg:h-10', 'px-3', 'rounded-(--radius-control)', 'bg-card', 'border', 'border-input',
            'placeholder:text-muted-foreground', 'text-foreground', 'hover:border-muted-foreground', 'dark:hover:border-foreground',
            'focus-visible:border-ring', 'focus-visible:ring-2', 'focus-visible:ring-ring', 'aria-invalid:border-destructive', 'disabled:opacity-50');
        const label = screen.getByText('Название').closest('label');
        expectClasses(label, 'text-sm', 'font-medium', 'text-foreground');
        const star = label?.querySelector('[aria-hidden="true"]');
        expect(star?.textContent).toBe('*');
        expectClasses(star ?? null, 'text-destructive');
        expectClasses(label?.parentElement ?? null, 'gap-2');
    });

    it('UI-037: no counter under the title', async () => {
        renderStage(375);
        await userEvent.type(title(), 'Суп');
        expect(screen.queryByText(/символов|\/\s*50/)).toBeNull();
    });

    it('UI-038: typing at 50 characters adds nothing, and pasted text is cut at 50', async () => {
        renderStage(1280);
        fireEvent.change(title(), { target: { value: 'А'.repeat(60) } });
        expect((title() as HTMLInputElement).value).toBe('А'.repeat(50));
        await userEvent.type(title(), 'б');
        expect((title() as HTMLInputElement).value).toBe('А'.repeat(50));
    });

    it('UI-039: the first letter becomes a capital as it is typed; sentences autocapitalize below lg only', async () => {
        const onState = vi.fn();
        const view = renderStage(375, { onState });
        await userEvent.type(title(), 'творожная запеканка');
        expect((title() as HTMLInputElement).value).toBe('Творожная запеканка');
        expect(onState).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Творожная запеканка' }));
        expect(title().getAttribute('autocapitalize')).toBe('sentences');
        view.unmount();
        renderStage(1280);
        expect(title().getAttribute('autocapitalize')).toBeNull();
    });

    it('UI-039: pasted text gets a capital first letter, the rest unchanged', async () => {
        renderStage(375);
        title().focus();
        await userEvent.paste('  борщ ТЕСТ');
        expect((title() as HTMLInputElement).value).toBe('  Борщ ТЕСТ');
    });

    it('UI-040, UI-036: a title error shows the message with an icon and marks the field', () => {
        renderStage(375, { errors: [titleError] });
        const input = title();
        expect(input.getAttribute('aria-invalid')).toBe('true');
        const message = screen.getByText('Введите название рецепта');
        const row = message.closest('[id]');
        expect(input.getAttribute('aria-describedby')).toBe(row?.id);
        expectClasses(row, 'flex', 'gap-1', 'text-destructive');
        expect(row?.querySelector('svg[aria-hidden="true"]')?.classList.contains('size-3.5')).toBe(true);
    });

    it('UI-040: without an error the field is not invalid and has no message', () => {
        renderStage(375, { errors: [{ ...titleError, field: 'categories', message: 'Выберите хотя бы один тип блюда' }] });
        expect(title().getAttribute('aria-invalid')).toBeNull();
        expect(title().getAttribute('aria-describedby')).toBeNull();
        expect(screen.queryByText('Введите название рецепта')).toBeNull();
    });
});


const png = (name = 'dish.png') => new File(['x'], name, { type: 'image/png' });
const tile = (container: HTMLElement) => container.querySelector('[data-slot="photo-tile"]');
const fileInputs = (container: HTMLElement) => ({
    camera: container.querySelector<HTMLInputElement>('input[type="file"][capture]'),
    picker: container.querySelector<HTMLInputElement>('input[type="file"]:not([capture])')
});
const button = (name: string) => screen.getByRole('button', { name });
const FILE_ERROR = 'Файл не подходит: JPG, PNG или WebP до 10 МБ';

describe('WizardPhotoField', () => {
    beforeEach(() => {
        processRecipeImage.mockReset();
        processRecipeImage.mockResolvedValue({});
    });

    it('UI-041: empty below lg: a 96 tile with image-plus, stacked 44 high «Камера» and «Галерея»', async () => {
        const { container } = renderStage(375);
        expectClasses(tile(container), 'size-24', 'rounded-(--radius-control)', 'bg-card', 'border', 'border-input');
        expect(tile(container)?.querySelector('svg.lucide-image-plus.text-icon')).not.toBeNull();
        for (const name of ['Камера', 'Галерея']) expectClasses(button(name), 'h-11', 'w-full');
        expect(button('Камера').closest('.flex-col')).toBe(button('Галерея').closest('.flex-col'));
        expect(screen.queryByRole('button', { name: 'Выбрать фото' })).toBeNull();
        const { camera, picker } = fileInputs(container);
        expect(camera?.getAttribute('accept')).toBe('image/*');
        expect(camera?.getAttribute('capture')).toBe('environment');
        expect(picker?.getAttribute('accept')).toBe('image/jpeg,image/png,image/webp');
        const cameraClick = vi.spyOn(camera as HTMLInputElement, 'click');
        const pickerClick = vi.spyOn(picker as HTMLInputElement, 'click');
        await userEvent.click(button('Камера'));
        expect(cameraClick).toHaveBeenCalledOnce();
        await userEvent.click(button('Галерея'));
        expect(pickerClick).toHaveBeenCalledOnce();
    });

    it('UI-041: empty on desktop: «Выбрать фото» 40 high and the drop hint', async () => {
        const { container } = renderStage(1280);
        expectClasses(button('Выбрать фото'), 'h-10');
        expect(screen.queryByRole('button', { name: 'Камера' })).toBeNull();
        expectClasses(screen.getByText('или перетащите файл на плитку. JPG, PNG или WebP до 10 МБ'), 'text-xs', 'text-muted-foreground');
        const pickerClick = vi.spyOn(fileInputs(container).picker as HTMLInputElement, 'click');
        await userEvent.click(button('Выбрать фото'));
        expect(pickerClick).toHaveBeenCalledOnce();
    });

    it('UI-041: a chosen file fills the tile; «Заменить» and «Удалить» are stacked, and «Удалить» empties it', async () => {
        const { container } = renderStage(375);
        const file = png();
        await userEvent.upload(fileInputs(container).picker as HTMLInputElement, file);
        expect(processRecipeImage).toHaveBeenCalledWith(file);
        const image = await screen.findByRole('presentation');
        expect(image.getAttribute('src')).toBe('blob:dish.png');
        expect(image.getAttribute('alt')).toBe('');
        expectClasses(image, 'object-cover');
        for (const name of ['Заменить', 'Удалить']) expectClasses(button(name), 'h-11', 'lg:h-10');
        expect(screen.queryByRole('button', { name: 'Камера' })).toBeNull();
        await userEvent.click(button('Удалить'));
        expect(container.querySelector('img')).toBeNull();
        expect(button('Камера')).toBeTruthy();
    });

    it('UI-041: dropping an image file on the desktop tile selects it', async () => {
        const { container } = renderStage(1280);
        const file = png('dropped.png');
        fireEvent.drop(tile(container) as Element, { dataTransfer: { files: [file] } });
        expect(processRecipeImage).toHaveBeenCalledWith(file);
        expect((await screen.findByRole('presentation')).getAttribute('src')).toBe('blob:dropped.png');
    });

    it('UI-042: while the file is prepared, an overlay covers the tile, the actions hide and a polite status shows', async () => {
        let finish: (value: unknown) => void = () => {};
        processRecipeImage.mockReturnValue(new Promise(resolve => { finish = resolve; }));
        const { container } = renderStage(375);
        await userEvent.upload(fileInputs(container).picker as HTMLInputElement, png());
        expect(tile(container)?.querySelector('.bg-overlay')).not.toBeNull();
        expect(screen.queryByRole('button', { name: 'Камера' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Галерея' })).toBeNull();
        const status = screen.getByText('Обработка фото…').closest('[aria-live]');
        expect(status?.getAttribute('aria-live')).toBe('polite');
        expect(status?.querySelector('svg.size-4')).not.toBeNull();
        await act(async () => finish({}));
        expect(status?.textContent).toBe('');
        expect(button('Заменить')).toBeTruthy();
    });

    it('UI-042: a rejected file shows the file error, keeps no photo and shows the empty actions again', async () => {
        const { RecipeImageValidationError } = await import('@/lib/recipe-image-processing');
        processRecipeImage.mockResolvedValueOnce({}).mockRejectedValueOnce(new RecipeImageValidationError('type'));
        const { container } = renderStage(375);
        await userEvent.upload(fileInputs(container).picker as HTMLInputElement, png());
        await userEvent.upload(fileInputs(container).picker as HTMLInputElement, png('bad.png'));
        const message = await screen.findByText(FILE_ERROR);
        expect(container.querySelector('img')).toBeNull();
        expectClasses(tile(container), 'border-destructive');
        const id = message.closest('[id]')?.id;
        expect(id).toBeTruthy();
        expect(button('Камера').getAttribute('aria-describedby')).toBe(id);
        expect(button('Галерея').getAttribute('aria-describedby')).toBe(id);
        processRecipeImage.mockResolvedValueOnce({});
        await userEvent.upload(fileInputs(container).picker as HTMLInputElement, png('good.png'));
        expect((await screen.findByRole('presentation')).getAttribute('src')).toBe('blob:good.png');
        expect(screen.queryByText(FILE_ERROR)).toBeNull();
    });
});

describe('RecipeWizard: photo and body', () => {
    const createObjectURL = vi.fn((file: File) => `blob:${file.name}`);
    const revokeObjectURL = vi.fn();

    beforeEach(() => {
        processRecipeImage.mockReset();
        processRecipeImage.mockResolvedValue({});
        createObjectURL.mockClear();
        revokeObjectURL.mockClear();
        Object.assign(URL, { createObjectURL, revokeObjectURL });
        Element.prototype.scrollIntoView = vi.fn();
    });

    afterEach(() => {
        Object.assign(URL, { createObjectURL: undefined, revokeObjectURL: undefined });
    });

    function renderWizard(width: number) {
        setViewport(width);
        const props = { userId: 'user-1', draftStorage: null, onClose: vi.fn(), onOpenMyRecipes: vi.fn(), onSave: vi.fn() };
        const view = renderWithAuth(<RecipeWizard {...props} />, memberAuth());
        return { ...view, props };
    }
    const upload = async (container: HTMLElement, file: File) => userEvent.upload(fileInputs(container).picker as HTMLInputElement, file);

    it('UI-035: below lg the body has padding 16 16 24 and gap 16', () => {
        const { container } = renderWizard(375);
        const stage = container.querySelector('[data-slot="wizard-stage"]');
        expectClasses(stage?.parentElement ?? null, 'flex', 'flex-col', 'gap-4', 'pt-4', 'pb-6');
    });

    it('UI-041: «Сохранить» passes the original file and hasPhoto; after «Удалить» no photo', async () => {
        validation.forceValid = true;
        const { container, props } = renderWizard(375);
        const file = png();
        await upload(container, file);
        await screen.findByRole('presentation');
        await userEvent.click(button('Сохранить'));
        expect(props.onSave).toHaveBeenLastCalledWith(expect.objectContaining({ hasPhoto: true }), file);
        await userEvent.click(button('Удалить'));
        await userEvent.click(button('Сохранить'));
        expect(props.onSave).toHaveBeenLastCalledWith(expect.objectContaining({ hasPhoto: false }), null);
    });

    it('UI-041: a rejected file is never saved', async () => {
        validation.forceValid = true;
        const { RecipeImageValidationError } = await import('@/lib/recipe-image-processing');
        processRecipeImage.mockRejectedValue(new RecipeImageValidationError('size'));
        const { container, props } = renderWizard(375);
        await upload(container, png('big.png'));
        await screen.findByText(FILE_ERROR);
        await userEvent.click(button('Сохранить'));
        expect(props.onSave).toHaveBeenLastCalledWith(expect.objectContaining({ hasPhoto: false }), null);
        expect(createObjectURL).not.toHaveBeenCalled();
    });

    it('UI-041: the photo stays after a stage change; preview URLs are revoked on replace, remove and unmount', async () => {
        const { container, unmount } = renderWizard(375);
        await upload(container, png('one.png'));
        await screen.findByRole('presentation');
        await userEvent.click(button('Состав'));
        await userEvent.click(button('Основное'));
        expect(screen.getByRole('presentation').getAttribute('src')).toBe('blob:one.png');
        await upload(container, png('two.png'));
        await vi.waitFor(() => expect(screen.getByRole('presentation').getAttribute('src')).toBe('blob:two.png'));
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:one.png');
        await userEvent.click(button('Удалить'));
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:two.png');
        await upload(container, png('three.png'));
        await screen.findByRole('presentation');
        unmount();
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:three.png');
    });
});
