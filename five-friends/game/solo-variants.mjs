export const variants = {
  normal: '普通模式',
  points: '只打分',
  dealer: '固定庄',
  ten: '10张底',
};
// Older saves store one string; new games store the selected keys in menu order.
export function hasVariant(game, key) {
  return !!game.solo && (Array.isArray(game.variant) ? game.variant.includes(key) : game.variant === key);
}
export function selectedVariants(game) {
  return Object.keys(variants).filter(key => key !== 'normal' && hasVariant(game, key));
}
export function toggleVariant(selection, key) {
  if (key === 'normal') return [];
  return Object.keys(variants).filter(option => option !== 'normal' &&
    (option === key ? !selection.includes(option) : selection.includes(option)));
}
export const kittySize = g => hasVariant(g, 'ten') ? 10 : 5;
export const bottomFactor = (g, trump, length) => kittySize(g) === 10 ? 1 : (trump ? 5 : 1) * length;
export function promotedLevel(g, current, steps) {
  if (!hasVariant(g, 'points')) return current + steps;
  const ranks = [5, 10, 13];
  const lap = Math.floor((current - 1) / 13);
  const index = ranks.indexOf((current - 1) % 13 + 1) + steps;
  return 13 * (lap + Math.floor(index / 3)) + ranks[index % 3];
}
