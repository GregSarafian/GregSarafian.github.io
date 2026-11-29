export function budgetBounds(units, selectedMax = 0) {
  return Math.max(10000, Math.ceil(Math.max(selectedMax || 0, ...units.map(u => u.price), 0) / 1000) * 1000);
}
export function withinBudget(price, {min = 0, max = null}) {
  return price >= min && (max === null || price <= max);
}
export function budgetHistogram(units, ceiling, bins = 24) {
  const counts = Array(bins).fill(0);
  for (const unit of units) counts[Math.min(bins - 1, Math.max(0, Math.floor(unit.price / ceiling * bins)))]++;
  return counts;
}
