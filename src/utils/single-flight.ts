type FlightSlot<T> = { current: Promise<T> | null }

/** Повторный вызов ждёт уже идущий запрос и второй не отправляет. */
export function singleFlight<T>(slot: FlightSlot<T>, task: () => Promise<T>): Promise<T> {
  if (slot.current) return slot.current
  const promise = task().finally(() => {
    slot.current = null
  })
  slot.current = promise
  return promise
}
