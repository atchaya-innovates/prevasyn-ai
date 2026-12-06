import {
  buildSyntheticDataset,
  createDemoUsers,
  type DemoUserCredential,
  type SyntheticDataset,
} from '@/lib/demo-data';
import { formatIsoDate } from '@/lib/engine/forecasting';
import type { ForecastRunSummary, UserProfile } from '@/types/domain';

export interface DemoRuntimeStore extends SyntheticDataset {
  users: Array<DemoUserCredential>;
  forecastRuns: ForecastRunSummary[];
  processedIdempotencyKeys: Set<string>;
}

const globalForStore = globalThis as unknown as {
  __prevasynDemoStore?: DemoRuntimeStore;
};

function createInitialStore(): DemoRuntimeStore {
  const referenceDate = formatIsoDate(new Date());
  const dataset = buildSyntheticDataset(referenceDate);
  return {
    ...dataset,
    users: createDemoUsers(referenceDate),
    forecastRuns: [],
    processedIdempotencyKeys: new Set<string>(),
  };
}

export function getDemoStore(): DemoRuntimeStore {
  if (!globalForStore.__prevasynDemoStore) {
    globalForStore.__prevasynDemoStore = createInitialStore();
  }
  return globalForStore.__prevasynDemoStore;
}

export function resetDemoStore(): DemoRuntimeStore {
  globalForStore.__prevasynDemoStore = createInitialStore();
  return globalForStore.__prevasynDemoStore;
}

export function findDemoUserById(id: string): UserProfile | null {
  const store = getDemoStore();
  return store.users.find((u) => u.profile.id === id)?.profile ?? null;
}
