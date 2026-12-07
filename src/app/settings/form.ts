function raw(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function text(fd: FormData, key: string): string {
  const v = raw(fd, key);
  if (!v) throw new Error(`${key} is required`);
  return v;
}

export function optText(fd: FormData, key: string): string | null {
  return raw(fd, key) || null;
}

export function optNum(fd: FormData, key: string): number | null {
  const v = raw(fd, key);
  if (!v) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${key} must be a number of 0 or more`);
  return n;
}

export function num(fd: FormData, key: string): number {
  const n = optNum(fd, key);
  if (n == null) throw new Error(`${key} is required`);
  return n;
}

export function optCents(fd: FormData, key: string): number | null {
  const n = optNum(fd, key);
  return n == null ? null : Math.round(n * 100);
}

export function cents(fd: FormData, key: string): number {
  return Math.round(num(fd, key) * 100);
}

export function optMonth(fd: FormData, key: string): number | null {
  const n = optNum(fd, key);
  if (n != null && (!Number.isInteger(n) || n < 1 || n > 12)) throw new Error(`${key} must be 1–12`);
  return n;
}

export function optDate(fd: FormData, key: string): string | null {
  const v = optText(fd, key);
  if (v != null && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`${key} must be YYYY-MM-DD`);
  return v;
}

export function optPattern(fd: FormData, key: string): string | null {
  const v = optText(fd, key);
  if (v != null) new RegExp(v, "i");
  return v;
}

export function oneOf<T extends string>(fd: FormData, key: string, values: readonly T[]): T {
  const v = raw(fd, key);
  if (!values.includes(v as T)) throw new Error(`${key} must be one of ${values.join(", ")}`);
  return v as T;
}
