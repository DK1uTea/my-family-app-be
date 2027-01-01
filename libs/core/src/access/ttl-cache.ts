type Entry = { expiresAt: number; value: Promise<unknown> };

export class TtlCache {
  private readonly entries = new Map<string, Entry>();
  private readonly pending = new Map<string, Promise<unknown>>();

  constructor(private readonly ttlMs: number, private readonly maxEntries = 2048) {}

  read<T>(key: string, load: () => Promise<T>, shouldCache: (value: T) => boolean = () => true): Promise<T> {
    if (this.ttlMs === 0) return load();

    const now = Date.now();
    const cached = this.entries.get(key);
    if (cached && cached.expiresAt > now) return cached.value as Promise<T>;
    this.entries.delete(key);

    const pending = this.pending.get(key);
    if (pending) return pending as Promise<T>;

    const value: Promise<T> = Promise.resolve().then(async () => {
      try {
        const resolved = await load();
        // Admit only cacheable results so rejected loads cannot displace cached entries.
        if (this.pending.get(key) === value && shouldCache(resolved)) {
          this.setBounded(this.entries, key, { expiresAt: Date.now() + this.ttlMs, value });
        }
        return resolved;
      } finally {
        if (this.pending.get(key) === value) this.pending.delete(key);
      }
    });
    this.setBounded(this.pending, key, value);
    return value;
  }

  clear(): void {
    this.entries.clear();
    this.pending.clear();
  }

  private setBounded<V>(map: Map<string, V>, key: string, value: V): void {
    if (map.size >= this.maxEntries) {
      const oldest = map.keys().next();
      if (!oldest.done) map.delete(oldest.value);
    }
    map.set(key, value);
  }
}
