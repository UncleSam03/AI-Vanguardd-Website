import Dexie from 'dexie';

const db = new Dexie('AIVanguardDashboardDB');

db.version(1).stores({
  datasets: 'id, updatedAt',
});

const ACTIVE_KEY = 'active_dataset';

export async function saveActiveDataset({ fileName, headers, rows, source = 'upload' }) {
  try {
    await db.datasets.put({
      id: ACTIVE_KEY,
      fileName,
      headers,
      rows,
      source,
      updatedAt: Date.now(),
    });
  } catch (err) {
    // IndexedDB may be disabled in strict private browsing; keep app functional in-memory.
    console.warn('IndexedDB save skipped:', err?.message || err);
  }
}

export async function loadActiveDataset() {
  try {
    const record = await db.datasets.get(ACTIVE_KEY);
    return record || null;
  } catch (err) {
    console.warn('IndexedDB load skipped:', err?.message || err);
    return null;
  }
}

export async function clearActiveDataset() {
  try {
    await db.datasets.delete(ACTIVE_KEY);
  } catch (err) {
    console.warn('IndexedDB clear skipped:', err?.message || err);
  }
}
