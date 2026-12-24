// Values of the recipe card's meta row (docs/ui-specs/recipe-card-0-5-0-v2.md UI-037, UI-038; v1 UI-012).
const pluralRules = new Intl.PluralRules('ru');
type PluralWords = { one: string; few: string; many: string };
const plural = (count: number, words: PluralWords) => {
    const rule = pluralRules.select(count);
    return `${count} ${rule === 'one' ? words.one : rule === 'few' ? words.few : words.many}`;
};

/** "20 мин", "1 ч", "1 ч 30 мин" (v2 UI-037). */
export function formatCookingTime(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return `${rest} мин`;
    return rest === 0 ? `${hours} ч` : `${hours} ч ${rest} мин`;
}

/** "1 порция", "2 порции", "5 порций" (v2 UI-038). */
export function formatServings(count: number): string {
    return plural(count, { one: 'порция', few: 'порции', many: 'порций' });
}

/** The spoken ingredient count: "1 ингредиент", "2 ингредиента", "5 ингредиентов" (UI-012). */
export function formatIngredientCount(count: number): string {
    return plural(count, { one: 'ингредиент', few: 'ингредиента', many: 'ингредиентов' });
}
