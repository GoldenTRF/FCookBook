import { describe, expect, it } from 'vitest';
import { safeReturnTo } from '@/lib/redirect';

describe('safe post-login destinations', () => {
    it.each(['/', '/recipes', '/recipes/new', '/recipes/family-pie', '/recipes/recipe_1/edit', '/random', '/news', '/news?source=login#latest', '/guide', '/guide#groups', '/recipes?sort=recent#saved'])(
        'preserves the internal route %s', path => expect(safeReturnTo(path, false)).toBe(path)
    );
    it.each([undefined, null, {}, 42, '//evil.example', 'https://evil.example', '/\\evil.example', '/\nevil.example',
        '/login', '/register', '/news/1', '/guide/1', '/newsletter', '/account/status', '/unknown', '/recipes/%2f%2fevil.example', '/admin', '/admin/users', '/admin/ingredients'])(
        'rejects unsafe, irrelevant or unauthorized destination %s', path => expect(safeReturnTo(path, false)).toBe('/')
    );
    it.each(['/admin', '/admin/users', '/admin/users?source=login#list'])('allows %s for approved admins', path => expect(safeReturnTo(path, true)).toBe(path));
    it('rejects the retired catalog as a post-login destination for an administrator', () => {
        expect(safeReturnTo('/admin/ingredients?source=bookmark#catalog', true)).toBe('/');
    });
});
