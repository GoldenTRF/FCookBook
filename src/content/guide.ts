import addDoneImage from '../assets/guide/add-done.webp';
import addDraftImage from '../assets/guide/add-draft.webp';
import addIngredientsImage from '../assets/guide/add-ingredients.webp';
import addMainImage from '../assets/guide/add-main.webp';
import addStartImage from '../assets/guide/add-start.webp';
import addStepsImage from '../assets/guide/add-steps.webp';
import ingredientsImage from '../assets/guide/cook-ingredients.webp';
import stepsImage from '../assets/guide/cook-steps.webp';
import favouriteCardImage from '../assets/guide/favourite-card.webp';
import favouritesPageImage from '../assets/guide/favourites-page.webp';
import cardMenuImage from '../assets/guide/find-card-menu.webp';
import filtersPanelImage from '../assets/guide/find-filters-panel.webp';
import filtersResultImage from '../assets/guide/find-filters-result.webp';
import accountImage from '../assets/guide/general-account.webp';
import phoneBarImage from '../assets/guide/general-phone-bar.webp';
import phoneMenuImage from '../assets/guide/general-phone-menu.webp';
import sectionsImage from '../assets/guide/general-sections.webp';
import groupsCreateImage from '../assets/guide/groups-create.webp';
import groupsMenuImage from '../assets/guide/groups-menu.webp';
import groupsPageImage from '../assets/guide/groups-page.webp';
import groupsRecipeImage from '../assets/guide/groups-recipe.webp';
import groupsUnavailableImage from '../assets/guide/groups-unavailable.webp';
import manageDeleteImage from '../assets/guide/manage-delete.webp';
import manageHiddenImage from '../assets/guide/manage-hidden.webp';
import manageMenuImage from '../assets/guide/manage-menu.webp';
import reactionCountsImage from '../assets/guide/reaction-counts.webp';
import reactionPickerImage from '../assets/guide/reaction-picker.webp';
import type { ContentLink } from '../types/content';
import type { GuideSection } from '../types/guide';

const allRecipes: ContentLink = { label: 'Все рецепты', to: '/recipes' };
const myRecipes: ContentLink = { label: 'Мои рецепты', to: '/my-recipes' };
const favourites: ContentLink = { label: 'Избранное', to: '/favourites' };
const groups: ContentLink = { label: 'Группы', to: '/groups' };
const news: ContentLink = { label: 'Новости', to: '/news' };
/** Opens the create wizard over «Мои рецепты». */
const addRecipe: ContentLink = { label: 'Добавить рецепт', to: '/recipes/new' };

/**
 * The «Инструкция» page, in page order. Names in «» repeat the labels of the interface: update the text together with
 * the screen it describes. A page named in an instruction is a link; a path of several pages links only its last one.
 */
export const guideSections: readonly GuideSection[] = [
    {
        id: 'general',
        title: 'Общее',
        topics: [
            {
                title: 'Что где находится',
                items: [
                    ['«', allRecipes, '» — рецепты всех участников. Эта страница открывается первой.'],
                    ['«', myRecipes, '» — всё, что добавили вы, включая скрытые рецепты.'],
                    ['«', favourites, '» — рецепты, которые вы отметили сердечком.'],
                    ['«', groups, '» — ваши личные подборки рецептов.'],
                    ['«', news, '» — что изменилось в новых версиях. Красная точка значит, что там есть непрочитанное.']
                ],
                images: [
                    { src: sectionsImage, alt: 'Сайт на компьютере: слева меню с разделами, справа карточки на странице «Все рецепты»', width: 1375, height: 1281 }
                ]
            },
            {
                title: 'Как открыть меню',
                items: [
                    'На компьютере меню всегда слева.',
                    'На планшете нажмите ☰ слева вверху.',
                    ['На телефоне главные разделы и кнопка «+» находятся внизу экрана, а «', news, '», «Инструкция» и аккаунт — в меню ☰ справа вверху.']
                ],
                images: [
                    { src: phoneBarImage, alt: 'Сайт на телефоне: кнопка ☰ справа вверху, разделы и кнопка «+» внизу экрана', width: 550, height: 1205 },
                    { src: phoneMenuImage, alt: 'Открытое меню на телефоне: «Новости», «Инструкция» и аккаунт внизу', width: 550, height: 1205 }
                ]
            },
            {
                title: 'Аккаунт и тема',
                items: [
                    'Нажмите на своё имя внизу меню, чтобы выбрать светлую, тёмную или системную тему.',
                    'Там же находится кнопка «Выйти».'
                ],
                images: [
                    { src: accountImage, alt: 'Меню аккаунта на компьютере: светлая, тёмная и системная тема, кнопка «Выйти»', width: 357, height: 307 }
                ]
            }
        ]
    },
    {
        id: 'find-recipe',
        title: 'Как найти рецепт?',
        topics: [
            {
                title: 'Карточка рецепта',
                items: [
                    'На карточке видны фото, название, время приготовления, порции и сложность.',
                    'Нажмите на карточку, чтобы открыть рецепт.',
                    'Кнопка «⋯» открывает действия с рецептом, не заходя в него.'
                ],
                images: [
                    { src: cardMenuImage, alt: 'Карточка рецепта с открытым меню «⋯»: реакция, «Поделиться» и группы', width: 380, height: 435 }
                ]
            },
            {
                title: 'Фильтры',
                items: [
                    ['Нажмите «Фильтры» над списком и выберите тип блюда, сложность или время приготовления. В «', { ...myRecipes, label: 'Моих рецептах' }, '» можно выбрать ещё и группу.'],
                    'Если отметить несколько вариантов в одном фильтре, подойдёт любой из них. Разные фильтры действуют вместе.',
                    'Выбранные фильтры показаны над списком. Нажмите на фильтр, чтобы убрать его, или «Сбросить», чтобы убрать все.',
                    'Каждая страница запоминает свои фильтры.'
                ],
                images: [
                    { src: filtersPanelImage, alt: 'Панель «Фильтры» с отмеченными типом блюда, сложностью и временем приготовления', width: 473, height: 1062 },
                    { src: filtersResultImage, alt: 'Страница «Все рецепты» после выбора: фильтры над списком, кнопка «Сбросить» и подходящий рецепт', width: 645, height: 651 }
                ]
            }
        ]
    },
    {
        id: 'cook',
        title: 'Как готовить по рецепту?',
        topics: [
            {
                title: 'Ингредиенты',
                items: [
                    'Измените число порций кнопками «−» и «+», и количество ингредиентов пересчитается. Сам рецепт при этом не изменится.',
                    'Нажимайте на ингредиенты, которые уже подготовили, чтобы отметить их.'
                ],
                images: [
                    { src: ingredientsImage, alt: 'Ингредиенты рецепта, пересчитанные с 4 на 6 порций; мука и вода отмечены', width: 426, height: 622 }
                ]
            },
            {
                title: 'Приготовление',
                items: [
                    'Нажмите на шаг, когда выполните его: он свернётся, а следующий станет текущим.',
                    'Чтобы перечитать выполненный шаг, нажмите «Показать». Чтобы снять отметку, нажмите на шаг ещё раз.',
                    'Отметки сохраняются на этом устройстве, поэтому страницу можно закрыть и вернуться к ней позже.'
                ],
                images: [
                    { src: stepsImage, alt: 'Шаги приготовления: два выполнены, текст первого раскрыт, третий выделен как текущий', width: 693, height: 322 }
                ]
            }
        ]
    },
    {
        id: 'add-recipe',
        title: 'Как добавить рецепт?',
        topics: [
            {
                title: 'С чего начать',
                items: [
                    ['Нажмите «', addRecipe, '» в меню, а на телефоне — «+» внизу экрана.'],
                    'Рецепт заполняется в четыре этапа. Переходите к следующему кнопкой «Далее» или открывайте любой этап вверху страницы.',
                    'Обязательны только название, тип блюда и хотя бы один ингредиент.'
                ],
                images: [
                    { src: addStartImage, alt: 'Страница «Новый рецепт»: этапы «Основное», «Состав», «Шаги» и «Готово» вверху, кнопка «Далее» внизу', width: 1160, height: 1288 }
                ]
            },
            {
                title: 'Этап 1. «Основное»',
                items: [
                    'Добавьте фото, название и тип блюда.',
                    'Укажите время приготовления, порции и сложность, а при желании добавьте описание.',
                    'Здесь же рецепт можно сразу положить в одну или несколько своих групп.'
                ],
                images: [
                    { src: addMainImage, alt: 'Заполненный этап «Основное»: название, тип блюда, время, порции и сложность', width: 839, height: 890 }
                ]
            },
            {
                title: 'Этап 2. «Состав»',
                items: [
                    'Впишите ингредиент одной строкой, например «Мука 300 г», и нажмите «+». Количество и единица заполнятся сами.',
                    'В меню «⋯» рядом с ингредиентом можно добавить примечание или отметить его как необязательный.',
                    'Если блюдо состоит из частей, нажмите «Добавить группу» и разделите ингредиенты, например на «Тесто» и «Начинка».'
                ],
                images: [
                    { src: addIngredientsImage, alt: 'Этап «Состав»: группа «Тесто» с тремя ингредиентами и открытое меню «⋯»', width: 828, height: 609 }
                ]
            },
            {
                title: 'Этап 3. «Шаги»',
                items: [
                    'Опишите приготовление по шагам. Новый шаг добавляет кнопка «Добавить шаг», а стрелки меняют порядок.',
                    'Можно вставить готовый текст из нескольких абзацев: сайт предложит разбить его на шаги.'
                ],
                images: [
                    { src: addStepsImage, alt: 'Этап «Шаги»: вставлен текст из трёх абзацев, под ним предложение разбить его на 3 шага', width: 832, height: 645 }
                ]
            },
            {
                title: 'Этап 4. «Готово»',
                items: [
                    'Выберите, кто увидит рецепт: «Только я» или «Все пользователи». Сначала выбрано «Только я».',
                    'При желании добавьте ссылки, например на видео или источник рецепта.',
                    'Проверьте, как будет выглядеть карточка, и нажмите «Сохранить рецепт».'
                ],
                images: [
                    { src: addDoneImage, alt: 'Этап «Готово»: выбор видимости, ссылки, вид карточки и кнопка «Сохранить рецепт»', width: 838, height: 835 }
                ]
            },
            {
                title: 'Если не успели закончить',
                items: [['Черновик сохраняется на этом устройстве. Когда вы снова нажмёте «', addRecipe, '», сайт предложит продолжить.']],
                images: [
                    { src: addDraftImage, alt: 'Окно «Продолжить черновик?» с кнопками «Начать заново» и «Продолжить»', width: 604, height: 238 }
                ]
            }
        ]
    },
    {
        id: 'manage-recipe',
        title: 'Как изменить, скрыть или удалить рецепт?',
        topics: [
            {
                title: 'Меню «⋯»',
                items: [
                    ['Откройте «⋯» на карточке в «', { ...myRecipes, label: 'Моих рецептах' }, '» или на странице своего рецепта.'],
                    '«Изменить» открывает те же четыре этапа, что и при создании.',
                    ['«Скрыть» убирает рецепт из ', { ...allRecipes, label: 'общего списка' }, ', а «Опубликовать» показывает его всем участникам.'],
                    '«Удалить» стирает рецепт для всех участников. Сайт сначала попросит подтверждение.'
                ],
                images: [
                    { src: manageMenuImage, alt: 'Меню «⋯» своего рецепта: «Изменить», «Группы…», «Скрыть» и «Удалить»', width: 416, height: 539 },
                    { src: manageDeleteImage, alt: 'Окно с вопросом об удалении рецепта и кнопками «Отмена» и «Удалить»', width: 466, height: 190 }
                ]
            },
            {
                title: 'Кто что может',
                items: [
                    'Изменять, скрывать и удалять рецепт могут только его автор и администраторы.',
                    'Скрытый рецепт тоже видят только автор и администраторы.'
                ],
                images: [
                    { src: manageHiddenImage, alt: 'Карточка рецепта с пометкой «Скрыт» на фото', width: 382, height: 424 }
                ]
            }
        ]
    },
    {
        id: 'favourites',
        title: 'Избранное и реакции',
        topics: [
            {
                title: 'Избранное',
                items: [
                    ['Нажмите на сердечко на карточке или на странице рецепта, и он появится в «', { ...favourites, label: 'Избранном' }, '». Нажмите ещё раз, чтобы убрать.'],
                    'На компьютере сердечко появляется при наведении на карточку.',
                    ['Ваше «', favourites, '» видите только вы.']
                ],
                images: [
                    { src: favouriteCardImage, alt: 'Карточка рецепта с красным сердечком на фото', width: 390, height: 428 },
                    { src: favouritesPageImage, alt: 'Страница «Избранное» с тремя рецептами, отмеченными сердечком', width: 1158, height: 625 }
                ]
            },
            {
                title: 'Реакции',
                items: [
                    'Выберите «Поставить реакцию» в меню «⋯», чтобы оценить рецепт смайликом.',
                    'У каждого участника одна реакция на рецепт, её можно поменять или убрать.',
                    'Сколько каких реакций у рецепта, видят все.'
                ],
                images: [
                    { src: reactionPickerImage, alt: 'Выбор реакции на карточке рецепта: пять смайликов, ваш подчёркнут', width: 376, height: 423 },
                    { src: reactionCountsImage, alt: 'Карточка с реакциями участников: ваша отмечена галочкой', width: 376, height: 423 }
                ]
            }
        ]
    },
    {
        id: 'groups',
        title: 'Группы',
        topics: [
            {
                title: 'Зачем они нужны',
                items: [
                    'Собирайте рецепты по поводам: к празднику, на дачу, для детей.',
                    'Ваши группы видите только вы. Один рецепт может быть сразу в нескольких.'
                ],
                images: [
                    { src: groupsPageImage, alt: 'Страница «Группы»: пять папок разных цветов и кнопка «Новая группа»', width: 1019, height: 297 }
                ]
            },
            {
                title: 'Как создать группу',
                items: [['Откройте «', groups, '», нажмите «Новая группа», введите название и выберите цвет.']],
                images: [
                    { src: groupsCreateImage, alt: 'Окно «Новая группа»: название «К празднику» и выбор цвета', width: 435, height: 321 }
                ]
            },
            {
                title: 'Как добавить рецепт в группу',
                items: [
                    'Откройте «⋯» у рецепта, выберите «Группы…», отметьте нужные и нажмите «Сохранить». Чтобы убрать рецепт из группы, снимите отметку.',
                    'Добавлять можно и свои рецепты, и рецепты других участников.'
                ],
                images: [
                    { src: groupsRecipeImage, alt: 'Окно «Группы рецепта» с двумя отмеченными группами и кнопкой «Сохранить»', width: 497, height: 503 }
                ]
            },
            {
                title: 'Как изменить или удалить группу',
                items: [
                    ['Откройте «', groups, '». В меню «⋯» на группе можно поменять её название и цвет или удалить её.'],
                    'При удалении группы рецепты остаются.'
                ],
                images: [
                    { src: groupsMenuImage, alt: 'Меню «⋯» на папке: «Переименовать», «Цвет» и «Удалить»', width: 466, height: 255 }
                ]
            },
            {
                title: 'Если рецепт стал недоступен',
                items: [['Когда автор скрывает или удаляет рецепт, в группе и в «', { ...favourites, label: 'Избранном' }, '» остаётся карточка с пометкой. Её можно убрать или оставить: рецепт вернётся, если автор снова его опубликует.']],
                images: [
                    { src: groupsUnavailableImage, alt: 'Карточка с пометкой «Рецепт удалён или скрыт автором» и кнопкой «Убрать из группы»', width: 409, height: 473 }
                ]
            }
        ]
    }
];
