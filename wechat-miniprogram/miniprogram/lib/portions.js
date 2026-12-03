const { id, round, sum } = require('./model');

function estimatePortion(item, multiplier, grams = Math.max(1, Math.round(item.base.estimatedGrams * multiplier))) {
  return {
    ...item, multiplier, estimatedGrams: grams, gramsInput: String(grams),
    calories: Math.round(item.base.calories * multiplier),
    protein: round(item.base.protein * multiplier),
    carbs: round(item.base.carbs * multiplier),
    fat: round(item.base.fat * multiplier),
  };
}

function toPortion(item, diners) {
  return estimatePortion({ ...item, id: id(), source: item, sourceDiners: diners, base: item }, 1);
}

function rescalePortion(item, diners) {
  const ratio = item.sourceDiners / diners;
  const origin = estimatePortion({ base: item.source }, ratio);
  const base = { estimatedGrams: origin.estimatedGrams, calories: origin.calories,
    protein: origin.protein, carbs: origin.carbs, fat: origin.fat };
  return estimatePortion({ ...item, base }, 1);
}

function fitBudget(items, available) {
  const total = sum(items, 'calories');
  if (available <= 50 || total <= available) return items;
  const density = ({ base }) => base.calories ? base.protein / base.calories : 0;
  const ranked = items.map((item, index) => ({ index, score: density(item) })).sort((a, b) => a.score - b.score);
  const adjusted = items.slice();
  let running = total;
  for (const portion of [0.75, 0.5, 0.25]) {
    for (const { index } of ranked) {
      if (running <= available) return adjusted;
      const item = adjusted[index];
      if (item.multiplier <= portion) continue;
      adjusted[index] = estimatePortion(item, portion);
      running += adjusted[index].calories - item.calories;
    }
  }
  if (running <= available) return adjusted;
  return adjusted.map((item) => estimatePortion(item,
    Math.min(item.multiplier, Math.max(0.1, Math.round(item.multiplier * available / running * 100) / 100))));
}

module.exports = { estimatePortion, toPortion, rescalePortion, fitBudget };
