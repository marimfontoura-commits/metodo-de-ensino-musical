export function memoryStore() {
  const rows = new Map();
  let version = 0;
  return {
    async read(key) { return structuredClone(rows.get(key) ?? null); },
    async write(key, data, etag) {
      if (rows.get(key)?.etag !== etag) return false;
      rows.set(key, {etag:String(++version), data:structuredClone(data)});
      return true;
    },
    async list(prefix) {
      return [...rows].filter(([key]) => key.startsWith(prefix)).map(([, row]) => structuredClone(row.data));
    }
  };
}
