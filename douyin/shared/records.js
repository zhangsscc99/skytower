import { createCloudProgress } from '../cloud-progress.js'

export function createRecords(records, invalidate) {
  let storage
  try { storage = localStorage } catch {}
  let best = records(storage)
  function merge({ floor, people }) {
    if (![floor, people].every(v => Number.isSafeInteger(v) && v >= 0)) return
    best = records(storage, Math.max(floor, best.floor), Math.max(people, best.people))
    invalidate()
  }
  const cloud = typeof dy.request === 'function' && createCloudProgress(() => best, merge)
  if (cloud) {
    if (best.floor || best.people) cloud.changed()
    else cloud.start()
  }
  return {
    get best() { return best },
    record(g) {
      if (g.demo || (g.floor <= best.floor && g.people <= best.people)) return
      merge(g)
      if (cloud) cloud.changed()
    }
  }
}
