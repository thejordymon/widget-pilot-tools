const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

function periodOrder(period) {
  const match = period.trim().match(/^([a-z]+)\s+(\d{4})$/i);
  if (!match) return -Infinity;

  const name = match[1].toLowerCase();
  const month = MONTHS.findIndex(value =>
    name === value || name === value.slice(0, 3) ||
    (name === 'sept' && value === 'september')
  );
  return month === -1 ? -Infinity : Number(match[2]) * 12 + month;
}

export function sortBidPeriods(periods) {
  return [...new Set(periods.filter(period =>
    typeof period === 'string' && period.trim()
  ))].sort((a, b) => {
    const first = periodOrder(a);
    const second = periodOrder(b);
    if (first !== second) return first > second ? -1 : 1;
    return a.localeCompare(b);
  });
}
