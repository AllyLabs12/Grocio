// Sharing a list always goes out as the same clean bullet list regardless
// of where it's triggered from (the list detail screen's Share button, or
// the quick Share icon on a list card) — it reads straight from the
// underlying item data, not from whatever's currently on screen.
import { fetchListItems } from './data.js';

function groupByCategory(items) {
  const groups = new Map();
  for (const it of items) {
    const catName = it.categories?.name || 'Other';
    const sort = it.categories?.sort_order ?? 999;
    if (!groups.has(catName)) groups.set(catName, { sort, items: [] });
    groups.get(catName).items.push(it);
  }
  return Array.from(groups.entries())
    .sort((a, b) => a[1].sort - b[1].sort)
    .map(([name, v]) => ({ name, items: v.items }));
}

export function buildExportText(listName, description, items) {
  const groups = groupByCategory(items);
  const lines = [`*${listName}*`];
  if (description) lines.push(`_${description}_`);
  lines.push('');
  for (const g of groups) {
    lines.push(`_${g.name}_`);
    for (const it of g.items) {
      const name = it.items?.name || it.custom_name;
      const brand = it.brands?.name || it.custom_brand_name;
      const qty = it.quantity ? [it.quantity, it.unit].filter(Boolean).join(' ') : '';
      let line = `• ${name}`;
      if (brand) line += ` (${brand})`;
      if (qty) line += ` — ${qty}`;
      if (it.note && it.note.trim()) line += ` [${it.note.trim()}]`;
      lines.push(line);
    }
    lines.push('');
  }
  return lines.join('\n').trim();
}

// Used by the Share icon on a list card (home screen, group detail) where
// we don't already have the list's items loaded in state.
export async function shareListOnWhatsApp(list) {
  const items = await fetchListItems(list.id);
  const text = buildExportText(list.name, list.description, items);
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank');
}
