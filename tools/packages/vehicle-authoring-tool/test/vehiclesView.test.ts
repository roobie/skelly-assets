import { expect, it, vi } from 'vitest';
import { vehiclesView } from '../src/vehiclesView.ts';

it('retries a failed Vehicles selection once and keeps the mounted table across later selections', async () => {
  const status = { textContent: '' };
  const table = { replaceChildren: vi.fn() };
  const section = {
    querySelector: (selector: string) => (selector === '.vehicles-status' ? status : table),
  } as unknown as HTMLElement;
  const repaired = Promise.withResolvers<Response>();
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response('broken model', { status: 400 }))
    .mockReturnValueOnce(repaired.promise);
  vi.stubGlobal('fetch', request);
  try {
    const select = vehiclesView(section);
    select();
    select();
    await vi.waitFor(() => expect(status.textContent).toContain('broken model'));
    expect(request).toHaveBeenCalledTimes(1);
    expect(table.replaceChildren).not.toHaveBeenCalled();

    select();
    select();
    expect(status.textContent).not.toContain('broken model');
    repaired.resolve(Response.json({ vehicles: { car: { sites: {} } } }));
    await vi.waitFor(() => expect(table.replaceChildren).toHaveBeenCalledTimes(1));
    expect(status.textContent).toContain('moving sites');
    select();
    expect(request).toHaveBeenCalledTimes(2);
    expect(table.replaceChildren).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
