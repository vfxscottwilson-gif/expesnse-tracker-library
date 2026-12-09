// File storage. Production: private Vercel Blob store. Without one (and locally): the database.

const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
export const DB_FILE_LIMIT = 1.5 * 1024 * 1024;

export function storeName() { return useBlob() ? 'blob' : 'db'; }

const key = (id) => `files/${id}`;

export async function putFile(db, id, bytes, type) {
  const now = new Date().toISOString();
  if (useBlob()) {
    const { put } = await import('@vercel/blob');
    await put(key(id), bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), {
      access: 'private', contentType: type, addRandomSuffix: false, allowOverwrite: true,
    });
    await db.q(
      `INSERT INTO files (id, type, size, store, data, created_at) VALUES ($1,$2,$3,'blob',NULL,$4)
       ON CONFLICT (id) DO UPDATE SET type = EXCLUDED.type, size = EXCLUDED.size, store = 'blob', data = NULL`,
      [id, type, bytes.byteLength, now]);
    return 'blob';
  }
  if (bytes.byteLength > DB_FILE_LIMIT) { const e = new Error('too_large_db'); e.code = 'too_large_db'; throw e; }
  await db.q(
    `INSERT INTO files (id, type, size, store, data, created_at) VALUES ($1,$2,$3,'db',$4,$5)
     ON CONFLICT (id) DO UPDATE SET type = EXCLUDED.type, size = EXCLUDED.size, store = 'db', data = EXCLUDED.data`,
    [id, type, bytes.byteLength, Buffer.from(bytes).toString('base64'), now]);
  return 'db';
}

// Returns { type, size, body } where body is a ReadableStream or Uint8Array, or null.
export async function getFile(db, id) {
  const rows = await db.q(`SELECT type, size, store, data FROM files WHERE id = $1`, [id]);
  if (!rows.length) return null;
  const f = rows[0];
  if (f.store === 'blob') {
    const { get } = await import('@vercel/blob');
    const r = await get(key(id), { access: 'private' });
    if (!r || r.statusCode !== 200 || !r.stream) return null;
    return { type: f.type, size: f.size, body: r.stream };
  }
  return { type: f.type, size: f.size, body: new Uint8Array(Buffer.from(f.data || '', 'base64')) };
}

export async function deleteFiles(db, ids) {
  if (!ids.length) return;
  const all = ids.flatMap((id) => [id, `${id}.t`]);
  const marks = all.map((_, i) => `$${i + 1}`).join(',');
  const rows = await db.q(`SELECT id, store FROM files WHERE id IN (${marks})`, all);
  const blobKeys = rows.filter((r) => r.store === 'blob').map((r) => key(r.id));
  if (blobKeys.length) {
    try { const { del } = await import('@vercel/blob'); await del(blobKeys); }
    catch (e) { console.error('blob delete failed', e?.message); }
  }
  await db.q(`DELETE FROM files WHERE id IN (${marks})`, all);
}
