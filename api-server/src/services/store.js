import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * A list of records in one JSON file, used for saved builds and for payments. Writes are queued and atomic (temp file, then
 * rename), so a crash can't leave a half-written file. Suits one API instance;
 * to scale out, implement the same five methods on a database.
 */
export async function createStore(file) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  let items = [];
  try {
    items = JSON.parse(await fs.readFile(file, 'utf8'));
    if (!Array.isArray(items)) throw new SyntaxError('expected an array');
  } catch (err) {
    if (err.code !== 'ENOENT') {
      if (!(err instanceof SyntaxError)) throw err;
      const backup = `${file}.corrupt-${Date.now()}`;
      await fs.rename(file, backup);
      console.error(`[api] ${file} was unreadable; moved to ${backup}`);
      items = [];
    }
  }

  let queue = Promise.resolve();
  /** Applies a change and only keeps it if it reached the disk. */
  const commit = (change) => {
    const run = queue.then(async () => {
      const next = change(items);
      const temp = `${file}.tmp`;
      await fs.writeFile(temp, JSON.stringify(next, null, 2));
      await fs.rename(temp, file);
      items = next;
    });
    queue = run.catch(() => {});
    return run;
  };

  return {
    list: (owner) => items.filter((i) => i.owner === owner).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    get: (id) => items.find((i) => i.id === id),
    count: (owner) => items.reduce((n, i) => n + (i.owner === owner), 0),
    add: (item) => commit((all) => [...all, item]),
    remove: (id) => commit((all) => all.filter((i) => i.id !== id)),
  };
}
