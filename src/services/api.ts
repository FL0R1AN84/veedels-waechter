export async function api<T>(service: string, data: object = {}): Promise<T> {
  const response = await fetch(`/api/index.php?service=${encodeURIComponent(service)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error('Die Datenquelle ist zurzeit nicht erreichbar.');
  return response.json() as Promise<T>;
}
