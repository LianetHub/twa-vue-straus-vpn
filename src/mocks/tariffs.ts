import { settle } from '@/mocks/runtime'
import type { Tariff } from '@/types/payment'

/** Черновик ТЗ, заменить ответом Salebot. */
export const mockTariffs: Tariff[] = [
  {
    id: 'm1',
    months: 1,
    title: '1 месяц',
    priceRub: 100,
    discountPriceRub: 99,
    priceUsdt: 1.5,
  },
  {
    id: 'm3',
    months: 3,
    title: '3 месяца',
    priceRub: 250,
    discountPriceRub: 249,
    priceUsdt: 4,
  },
  {
    id: 'm6',
    months: 6,
    title: '6 месяцев',
    priceRub: 450,
    discountPriceRub: 449,
    priceUsdt: 7,
  },
  {
    id: 'm12',
    months: 12,
    title: '12 месяцев',
    priceRub: 800,
    discountPriceRub: 790,
    priceUsdt: 12,
  },
]

export function findMockTariff(tariffId: string): Tariff | undefined {
  return mockTariffs.find((tariff) => tariff.id === tariffId)
}

export async function getMockTariffs(): Promise<Tariff[]> {
  await settle('tariffs')
  return mockTariffs
}
