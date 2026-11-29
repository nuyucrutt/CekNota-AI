export async function parseApiJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  const trimmed = text.trim();

  if (!trimmed) {
    if (!res.ok) {
      throw new Error(
        `Server API mengembalikan respons kosong (HTTP ${res.status}). Pastikan backend /api aktif.`,
      );
    }
    return {} as T;
  }

  if (trimmed.startsWith('<')) {
    throw new Error(
      `Layanan API mengembalikan HTML bukan JSON (HTTP ${res.status}). Pastikan fungsi backend /api sudah aktif pada deployment Anda.`,
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(
      `Respons server bukan format JSON yang valid (HTTP ${res.status}).`,
    );
  }
}
