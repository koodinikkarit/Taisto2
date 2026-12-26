const alphabet = new Intl.Collator("fi-FI", { sensitivity: "base", numeric: true });

export const itemName = item => String(item.slug || item.name || item.username || item.portNum || item.id).trim();

export const screenName = screen => screen.conPort?.slug || itemName(screen);

export function sortItems(items, weights = {}, name = itemName, key = item => item.id) {
  return [...(items || [])].sort((a, b) =>
    (weights[key(b)] || 0) - (weights[key(a)] || 0) ||
    alphabet.compare(name(a), name(b)) ||
    alphabet.compare(String(a.portNum ?? key(a)), String(b.portNum ?? key(b)))
  );
}

export function dragWeights(items, from, to) {
  const ids = items.map(item => item.id);
  ids.splice(to, 0, ...ids.splice(from, 1));
  return Object.fromEntries(ids.map((id, i) => [id, ids.length - i]));
}
