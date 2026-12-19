import fs from 'fs/promises';
import path from 'path';
import type { Comic, TweenProfile } from '@/types';

export interface BudgetEntry {
  id: string;
  userId: string;
  year: number;
  amountEur: number;
  action: 'generate-comic' | 'remix-panel' | 'generate-avatar';
  provider: string;
  model: string;
  createdAt: string;
}

export interface PersistedDatabase {
  profiles: TweenProfile[];
  comics: Comic[];
  budgetEntries: BudgetEntry[];
}

const EMPTY_DB: PersistedDatabase = {
  profiles: [],
  comics: [],
  budgetEntries: [],
};

export function getDataDir(): string {
  return process.env.DATA_DIR?.trim() || path.join(process.cwd(), 'data');
}

function getDbPath(): string {
  return path.join(getDataDir(), 'db.json');
}

let writeQueue: Promise<void> = Promise.resolve();

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(getDataDir(), { recursive: true });
}

export async function readDatabase(): Promise<PersistedDatabase> {
  try {
    const raw = await fs.readFile(getDbPath(), 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
    return {
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      comics: Array.isArray(parsed.comics) ? parsed.comics : [],
      budgetEntries: Array.isArray(parsed.budgetEntries) ? parsed.budgetEntries : [],
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return { ...EMPTY_DB, profiles: [], comics: [], budgetEntries: [] };
    }
    throw error;
  }
}

/**
 * Atomically mutate and persist the JSON database (serialized to prevent lost writes).
 */
export async function mutateDatabase<T>(
  mutator: (db: PersistedDatabase) => T | Promise<T>
): Promise<T> {
  let result!: T;

  const task = writeQueue.then(async () => {
    await ensureDataDir();
    const db = await readDatabase();
    result = await mutator(db);

    const dbPath = getDbPath();
    const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
    await fs.rename(tmpPath, dbPath);
  });

  writeQueue = task.catch(() => undefined);
  await task;
  return result;
}
