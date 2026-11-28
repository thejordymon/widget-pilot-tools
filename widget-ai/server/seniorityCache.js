import { DataService } from '../src/seniority/services/DataService.js';

// Per-process, bounded and short-lived. Expired data is NEVER used when refresh
// fails. Concurrent callers share one load rather than stampeding Supabase.
export function createTimedCache(load, { ttl = 120000, now = Date.now } = {}) {
  let value, expires = 0, pending, version = 0;
  return {
    async get() {
      if (value && now() < expires) return value;
      if (pending) return pending;
      const generation = version;
      const request = Promise.resolve().then(load).then(result => {
        if (generation !== version) throw new Error('Data changed during loading. Please retry.');
        value = result;
        expires = now() + ttl;
        return result;
      }).finally(() => { if (pending === request) pending = undefined; });
      pending = request;
      return request;
    },
    invalidate() { version++; value = undefined; expires = 0; pending = undefined; },
  };
}

export function createSeniorityRepository(getClient) {
  const service = () => {
    const client = getClient();
    if (!client) throw new Error('Live database is not configured');
    return new DataService({ client });
  };
  const cache = createTimedCache(async () => {
    const source = service();
    const [pilots, bidData, aeData, projectedAssignments] = await Promise.all([
      source.fetchLatestPilots(), source.fetchLatestBidData(),
      source.fetchLatestAEData(), source.fetchProjectedAssignments(),
    ]);
    return { pilots, bidData, aeData, projectedAssignments };
  });
  const dates = createTimedCache(() => service().fetchAEAwardDates());
  const histories = new Map();
  return {
    get: () => cache.get(),
    async awardDates() { return dates.get(); },
    async awards(date) {
      if (!histories.has(date)) {
        if (histories.size >= 6) histories.delete(histories.keys().next().value);
        histories.set(date, createTimedCache(() => service().fetchAEDataByDate(date)));
      }
      return histories.get(date).get();
    },
    invalidate() {
      cache.invalidate();
      dates.invalidate();
      for (const history of histories.values()) history.invalidate();
      histories.clear();
    },
  };
}
