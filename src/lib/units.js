// All units the app knows about. Which ones are *offered* for a given item is
// narrowed down by allowedUnitsFor() below — e.g. eggs should never show
// liters or kg, a bottle of milk should never show "pc".
export const UNITS_ALL = ['g', 'kg', 'ml', 'l', 'pc'];

export const UNIT_LABELS = {
  g: 'g', kg: 'kg', ml: 'ml', l: 'l', pc: 'pc',
};

// item: { allowed_units } (item-level override, most specific)
// category: { default_allowed_units } (category-level fallback)
// Falls back to every unit if neither is set (e.g. a brand-new custom item
// with no category picked yet).
export function allowedUnitsFor(item, category) {
  return item?.allowed_units?.length
    ? item.allowed_units
    : category?.default_allowed_units?.length
    ? category.default_allowed_units
    : UNITS_ALL;
}
