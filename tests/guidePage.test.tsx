import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { guideSections } from '@/content/guide';
import { GuidePage } from '@/pages/guide/GuidePage';
import type { ContentItem } from '@/types/content';
import type { GuideSection } from '@/types/guide';
import { memberAuth, renderWithAuth } from './renderWithAuth';

const sections: readonly GuideSection[] = [
    { id: 'first', title: 'Первый раздел', topics: [
        { title: 'Тема А', items: ['Пункт А1', 'Пункт А2'] },
        { title: 'Тема Б', items: ['Пункт Б1'], images: [
            { src: '/tall.webp', alt: 'Высокий снимок', width: 600, height: 1200 },
            { src: '/small.webp', alt: 'Маленький снимок', width: 300, height: 200 }
        ] }
    ] },
    { id: 'second', title: 'Второй раздел', topics: [{ title: 'Тема В', items: [['Откройте «', { label: 'Группы', to: '/groups' }, '» и выберите нужную.']] }] }
];
const textOf = (item: ContentItem) => typeof item === 'string' ? item : item.map(part => typeof part === 'string' ? part : part.label).join('');
const renderGuide = (path = '/guide') => renderWithAuth(<GuidePage sections={sections} />, memberAuth(), path);
const block = (name: string) => screen.getByRole('region', { name });

describe('Guide page', () => {
    afterEach(() => { Reflect.deleteProperty(Element.prototype, 'scrollIntoView'); });

    it('shows one title, then the contents and one block per section in data order', () => {
        renderGuide();
        expect(screen.getAllByRole('heading', { level: 1 }).map(h => h.textContent)).toEqual(['Инструкция']);
        expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Содержание', 'Первый раздел', 'Второй раздел']);
        expect(screen.getAllByRole('region')).toHaveLength(sections.length);
    });
    it('renders every topic with its items inside its own block', () => {
        renderGuide();
        for (const section of sections) {
            const scope = within(block(section.title));
            const headings = scope.getAllByRole('heading', { level: 3 });
            expect(headings.map(h => h.textContent)).toEqual(section.topics.map(topic => topic.title));
            const lists = scope.getAllByRole('list');
            expect(lists.map(list => within(list).getAllByRole('listitem').map(item => item.textContent)))
                .toEqual(section.topics.map(topic => topic.items.map(textOf)));
        }
    });
    it('links a page named in the text and opens it inside the app', async () => {
        renderGuide();
        const item = within(block('Второй раздел')).getByRole('listitem');
        expect(item.textContent).toBe('Откройте «Группы» и выберите нужную.');
        const link = within(item).getByRole('link', { name: 'Группы' });
        expect(link.getAttribute('href')).toBe('/groups');
        await userEvent.click(link);
        expect(screen.getByTestId('location').textContent).toBe('/groups');
    });
    it('shows the screenshots of a topic after its list, in data order', () => {
        renderGuide();
        const images = screen.getAllByRole('img');
        expect(images.map(image => [image.getAttribute('alt'), image.getAttribute('src')])).toEqual([['Высокий снимок', '/tall.webp'], ['Маленький снимок', '/small.webp']]);
        const list = within(block('Первый раздел')).getAllByRole('list')[1]!;
        expect(list.compareDocumentPosition(images[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(block('Первый раздел').contains(images[1]!)).toBe(true);
    });
    it('limits a tall screenshot to 600px keeping its proportions and never enlarges a small one', () => {
        renderGuide();
        const size = (name: string) => ['width', 'height'].map(attribute => screen.getByRole('img', { name }).getAttribute(attribute));
        expect(size('Высокий снимок')).toEqual(['300', '600']);
        expect(size('Маленький снимок')).toEqual(['300', '200']);
    });
    it('links the contents to the anchors of the blocks', () => {
        renderGuide();
        const links = within(screen.getByRole('navigation', { name: 'Содержание' })).getAllByRole('link');
        expect(links.map(link => [link.textContent, link.getAttribute('href')])).toEqual([['Первый раздел', '#first'], ['Второй раздел', '#second']]);
        for (const section of sections) expect(block(section.title).id).toBe(section.id);
    });
    it('scrolls to the block named in the address when the page opens', () => {
        const scrolled: Element[] = [];
        Element.prototype.scrollIntoView = vi.fn(function (this: Element) { scrolled.push(this); });
        renderGuide('/guide#second');
        expect(scrolled).toEqual([block('Второй раздел')]);
    });
    it.each(['/guide', '/guide#unknown'])('does not scroll when %s names no block', path => {
        const scroll = vi.fn();
        Element.prototype.scrollIntoView = scroll;
        renderGuide(path);
        expect(screen.getByRole('heading', { level: 1, name: 'Инструкция' })).toBeTruthy();
        expect(scroll).not.toHaveBeenCalled();
    });
});

describe('Guide content', () => {
    it('has sections with unique anchors and no empty text', () => {
        expect(guideSections.length).toBeGreaterThan(0);
        const ids = guideSections.map(section => section.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const section of guideSections) {
            expect(section.id).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
            expect(section.title.trim()).not.toBe('');
            expect(section.topics.length, section.id).toBeGreaterThan(0);
            for (const topic of section.topics) {
                expect(topic.title.trim()).not.toBe('');
                expect(topic.items.length, topic.title).toBeGreaterThan(0);
                for (const item of topic.items) expect(textOf(item).trim()).not.toBe('');
            }
        }
    });
    it('links the pages it describes, each at most once per instruction', () => {
        const items = guideSections.flatMap(section => section.topics.flatMap(topic => topic.items));
        const links = items.map(item => typeof item === 'string' ? [] : item.flatMap(part => typeof part === 'string' ? [] : [part.to]));
        expect(new Set(links.flat())).toEqual(new Set(['/recipes', '/my-recipes', '/favourites', '/groups', '/news', '/recipes/new']));
        for (const targets of links) expect(new Set(targets).size).toBe(targets.length);
    });
    it.each([['general', [1, 2, 1]], ['find-recipe', [1, 2]], ['cook', [1, 1]], ['add-recipe', [1, 1, 1, 1, 1, 1]], ['manage-recipe', [2, 1]], ['favourites', [2, 2]], ['groups', [1, 1, 1, 1, 1]]])('illustrates the topics of %s', (sectionId, counts) => {
        const topics = guideSections.find(({ id }) => id === sectionId)!.topics;
        expect(topics.map(topic => topic.images?.length ?? 0)).toEqual(counts);
    });
    it('describes every screenshot and shows it once', () => {
        const images = guideSections.flatMap(section => section.topics.flatMap(topic => topic.images ?? []));
        for (const image of images) {
            expect(image.src).toMatch(/\.webp$/);
            expect(image.alt.trim()).not.toBe('');
        }
        expect(new Set(images.map(image => image.src)).size).toBe(images.length);
    });
});
