import { describe, expect, it } from 'vitest';
import { createHealthHandler, type HealthResponse } from '../../api/health';
import type { ApiHandler, ApiResponse } from '../../src/lib/http';

async function invoke(
  handler: ApiHandler,
  method: 'GET' | 'POST',
  body?: unknown,
): Promise<{ status: number; body: unknown }> {
  let raw = '';
  const res: ApiResponse = {
    statusCode: 200,
    setHeader: () => undefined,
    end(chunk) {
      raw = chunk ?? '';
    },
  };
  await handler({ method, headers: {}, body }, res);
  return { status: res.statusCode, body: JSON.parse(raw) as unknown };
}

describe('api/health', () => {
  it('never exposes the key', async () => {
    const handler = createHealthHandler({ env: { GEMINI_API_KEY: 'secret-key' } });
    const res = await invoke(handler, 'GET');
    expect(res.status).toBe(200);
    expect((res.body as HealthResponse).aiConfigured).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain('secret-key');
  });

  it('works with default deps', async () => {
    const res = await invoke(createHealthHandler(), 'GET');
    expect(res.status).toBe(200);
  });
});
