type Entry = { expiresAt: number; value: Promise<unknown> };

export class TtlCache {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly ttlMs: number, private readonly maxEntries = 2048) {}

  read<T>(key: string, load: () => Promise<T>): Promise<T> {
    if (this.ttlMs === 0) return load();

    const now = Date.now();
    const cached = this.entries.get(key);
    if (cached && cached.expiresAt > now) return cached.value as Promise<T>;
    this.entries.delete(key);

    const entry = { expiresAt: Infinity, value: Promise.resolve().then(load) };
    void entry.value.then(
      () => { entry.expiresAt = Date.now() + this.ttlMs; },
      () => { if (this.entries.get(key) === entry) this.entries.delete(key); },
    );
    if (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next();
      if (!oldest.done) this.entries.delete(oldest.value);
    }
    this.entries.set(key, entry);
    return entry.value;
  }

  clear(): void {
    this.entries.clear();
  }
}
