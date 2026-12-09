import type { NewsGroup, NewsRelease } from '../types/news';

/** Shared text for technical releases with no visible change. */
const STABILITY_GROUP: NewsGroup = { title: 'Улучшения', items: ['Приложение стало стабильнее и надёжнее.'] };

/**
 * User-facing changelog, newest first (index 0 is the latest release). Every released version needs an entry;
 * `tests/news.test.ts` fails when the package.json version has none.
 */
export const newsReleases: readonly NewsRelease[] = [
    {
        version: '0.3.0',
        groups: [{
            title: 'Оформление',
            items: ['Обновлён блок с вашим аккаунтом в боковом меню.', 'Версия приложения отображается понятнее.']
        }]
    },
    { version: '0.2.3', groups: [STABILITY_GROUP] },
    { version: '0.2.2', groups: [STABILITY_GROUP] },
    {
        version: '0.2.1',
        groups: [{
            title: 'Работа с рецептами',
            items: [
                'Новые ингредиенты сохраняются вместе с рецептом, а не раньше.',
                'Администраторы могут вести общий список ингредиентов.'
            ]
        }]
    },
    {
        version: '0.2.0',
        groups: [
            { title: 'Работа с рецептами', items: ['Создавайте рецепты, редактируйте и удаляйте их.'] },
            { title: 'Администрирование', items: ['Администраторы подтверждают новых участников и управляют их доступом.'] },
            { title: 'Оформление', items: ['В приложении видна его текущая версия.'] }
        ]
    },
    { version: '0.1.1', groups: [STABILITY_GROUP] },
    {
        version: '0.1.0',
        groups: [{
            title: 'Первая версия',
            items: [
                'Регистрируйтесь и входите в семейную книгу рецептов.',
                'Новые участники получают доступ после подтверждения администратором.'
            ]
        }]
    }
];
