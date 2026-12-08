import Dexie, { type Table } from "dexie";
import type { Person, Split } from "./types";

/**
 * Storage. The UI only talks to `repo` (the SplitRepository interface), never to Dexie directly,
 * so a cloud version (e.g. Supabase) can be dropped in later without touching the screens.
 */
export interface SplitRepository {
  listSplits(): Promise<Split[]>;
  getSplit(id: string): Promise<Split | undefined>;
  saveSplit(split: Split): Promise<void>;
  deleteSplit(id: string): Promise<void>;

  listPeople(): Promise<Person[]>;
  savePerson(person: Person): Promise<void>;
  deletePerson(id: string): Promise<void>;

  getPhotos(splitId: string): Promise<Blob[]>;
  setPhotos(splitId: string, photos: Blob[]): Promise<void>;

  exportAll(): Promise<BackupFile>;
  importAll(data: BackupFile): Promise<{ splits: number; people: number }>;
}

export interface BackupFile {
  app: "split";
  version: 1;
  exportedAt: string;
  splits: Split[];
  people: Person[];
}

interface PhotoRow {
  id: string;
  splitId: string;
  index: number;
  blob: Blob;
}

class SplitDB extends Dexie {
  splits!: Table<Split, string>;
  people!: Table<Person, string>;
  photos!: Table<PhotoRow, string>;

  constructor() {
    super("split-app");
    this.version(1).stores({
      splits: "id, updatedAt",
      people: "id, lastUsedAt",
      photos: "id, splitId",
    });
  }
}

let db: SplitDB | null = null;
function getDb() {
  if (!db) db = new SplitDB();
  return db;
}

export const localRepo: SplitRepository = {
  async listSplits() {
    return getDb().splits.orderBy("updatedAt").reverse().toArray();
  },
  async getSplit(id) {
    return getDb().splits.get(id);
  },
  async saveSplit(split) {
    await getDb().splits.put(split);
  },
  async deleteSplit(id) {
    const d = getDb();
    await d.transaction("rw", d.splits, d.photos, async () => {
      await d.splits.delete(id);
      await d.photos.where("splitId").equals(id).delete();
    });
  },
  async listPeople() {
    return getDb().people.orderBy("lastUsedAt").reverse().toArray();
  },
  async savePerson(person) {
    await getDb().people.put(person);
  },
  async deletePerson(id) {
    await getDb().people.delete(id);
  },
  async getPhotos(splitId) {
    const rows = await getDb().photos.where("splitId").equals(splitId).toArray();
    return rows.sort((a, b) => a.index - b.index).map((r) => r.blob);
  },
  async setPhotos(splitId, photos) {
    const d = getDb();
    await d.transaction("rw", d.photos, async () => {
      await d.photos.where("splitId").equals(splitId).delete();
      await d.photos.bulkPut(photos.map((blob, index) => ({ id: `${splitId}:${index}`, splitId, index, blob })));
    });
  },
  async exportAll() {
    const d = getDb();
    return {
      app: "split",
      version: 1,
      exportedAt: new Date().toISOString(),
      splits: await d.splits.toArray(),
      people: await d.people.toArray(),
    };
  },
  async importAll(data) {
    if (data?.app !== "split" || !Array.isArray(data.splits) || !Array.isArray(data.people)) {
      throw new Error("This is not a backup file from this app.");
    }
    const d = getDb();
    await d.transaction("rw", d.splits, d.people, async () => {
      await d.splits.bulkPut(data.splits);
      await d.people.bulkPut(data.people);
    });
    return { splits: data.splits.length, people: data.people.length };
  },
};

/** The repository the app uses. Swap this for a Supabase-backed one later. */
export const repo: SplitRepository = localRepo;
