/** 1 день, 2 дня, 5 дней, 11 дней. */
export function plural(count: number, one: string, few: string, many: string): string {
  const value = Math.abs(Math.trunc(count))
  const mod100 = value % 100
  const mod10 = value % 10
  if (mod100 > 10 && mod100 < 20) return many
  if (mod10 > 1 && mod10 < 5) return few
  if (mod10 === 1) return one
  return many
}

export function daysLeftLabel(count: number): string {
  return `${plural(count, 'день', 'дня', 'дней')} осталось`
}
