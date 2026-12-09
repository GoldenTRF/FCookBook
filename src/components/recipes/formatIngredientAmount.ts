const quantityFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 20, useGrouping: false });

// "<quantity> <unit>" in Russian number format, e.g. "250 гр", "1,5 кг".
export function formatIngredientAmount(quantity: number, unit: string): string {
    return unit ? `${quantityFormat.format(quantity)} ${unit}` : quantityFormat.format(quantity);
}
