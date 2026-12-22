// Minimal server-side Supabase REST helper. No client library needed, and the
// service-role key never leaves the server.
const URL_ = process.env.SUPABASE_URL || '';
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export const supabaseReady = () => Boolean(URL_ && KEY);

type Row = Record<string, unknown>;

export async function insertRow(
  table: string,
  row: Row
): Promise<{ ok: boolean; row?: Row; error?: string }> {
  if (!supabaseReady()) return { ok: false, error: 'Supabase is not configured' };
  const res = await fetch(`${URL_}/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      Prefer: 'return=representation',
    },
    body: JSON.stringify(row),
    cache: 'no-store',
  });
  if (!res.ok) return { ok: false, error: `${res.status} ${await res.text()}` };
  const rows = (await res.json()) as Row[];
  return { ok: true, row: rows[0] };
}

export async function upsertRow(
  table: string,
  row: Row,
  onConflict: string
): Promise<{ ok: boolean; rows: Row[]; error?: string }> {
  if (!supabaseReady()) return { ok: false, rows: [], error: 'Supabase is not configured' };
  const res = await fetch(`${URL_}/rest/v1/${table}?on_conflict=${onConflict}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify(row),
    cache: 'no-store',
  });
  if (!res.ok) return { ok: false, rows: [], error: `${res.status} ${await res.text()}` };
  return { ok: true, rows: (await res.json()) as Row[] };
}

export async function patchRows<T>(
  table: string,
  query: string,
  patch: Row
): Promise<{ ok: boolean; rows: T[]; error?: string }> {
  if (!supabaseReady()) return { ok: false, rows: [], error: 'Supabase is not configured' };
  const res = await fetch(`${URL_}/rest/v1/${table}?${query}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      Prefer: 'return=representation',
    },
    body: JSON.stringify(patch),
    cache: 'no-store',
  });
  if (!res.ok) return { ok: false, rows: [], error: `${res.status} ${await res.text()}` };
  return { ok: true, rows: (await res.json()) as T[] };
}

export async function selectRows<T>(
  table: string,
  query: string
): Promise<{ ok: boolean; rows: T[]; error?: string }> {
  if (!supabaseReady()) return { ok: false, rows: [], error: 'Supabase is not configured' };
  const res = await fetch(`${URL_}/rest/v1/${table}?${query}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
    cache: 'no-store',
  });
  if (!res.ok) return { ok: false, rows: [], error: `${res.status} ${await res.text()}` };
  return { ok: true, rows: (await res.json()) as T[] };
}

const auth = () => ({ apikey: KEY, Authorization: `Bearer ${KEY}` });

export async function deleteRows(table: string, query: string): Promise<{ ok: boolean; error?: string }> {
  if (!supabaseReady()) return { ok: false, error: 'Supabase is not configured' };
  const res = await fetch(`${URL_}/rest/v1/${table}?${query}`, { method: 'DELETE', headers: auth(), cache: 'no-store' });
  return res.ok ? { ok: true } : { ok: false, error: `${res.status} ${await res.text()}` };
}

/** Call a database function. Throws if the database can't be reached or says no, so callers handle one kind of failure. */
export async function rpc<T>(name: string, args: Row): Promise<T> {
  if (!supabaseReady()) throw new Error('Supabase is not configured');
  const res = await fetch(`${URL_}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...auth() },
    body: JSON.stringify(args),
    cache: 'no-store',
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${name}: ${res.status} ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}

/** Create a login for an address we have already proven belongs to them. Returns null if one exists already. */
export async function createUser(email: string): Promise<string | null> {
  const res = await fetch(`${URL_}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...auth() },
    body: JSON.stringify({ email, email_confirm: true }),
    cache: 'no-store',
  });
  if (res.status === 422) return null;
  if (!res.ok) throw new Error(`create user: ${res.status} ${await res.text()}`);
  return ((await res.json()) as { id: string }).id;
}

/** Delete a login. Everything that belongs to it goes too (the tables cascade). */
export async function deleteUser(id: string): Promise<void> {
  const res = await fetch(`${URL_}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: auth(), cache: 'no-store' });
  if (!res.ok && res.status !== 404) throw new Error(`delete user: ${res.status} ${await res.text()}`);
}
