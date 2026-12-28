import { describe, expect, it, vi } from 'vitest';
import { BASE_MAP_URL, loadStreetTiles } from './base-map.ts';

function answerWith(response: Response) {
  const fetched = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetched);
  return fetched;
}

const { signal } = new AbortController();

describe('loadStreetTiles', () => {
  it('asks the one address in the setting, and takes only the street tiles from its style', async () => {
    const fetched = answerWith(
      Response.json({
        version: 8,
        glyphs: 'https://tiles.example.test/fonts/{fontstack}/{range}.pbf',
        sources: {
          shading: { type: 'raster', tiles: ['https://tiles.example.test/{z}/{x}/{y}.png'] },
          openmaptiles: { type: 'vector', url: 'https://tiles.example.test/planet' },
        },
        layers: [],
      }),
    );

    expect(await loadStreetTiles(signal)).toEqual({
      type: 'vector',
      url: 'https://tiles.example.test/planet',
    });
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched.mock.calls[0]?.[0]).toBe(BASE_MAP_URL);
  });

  it('fails when the street map is down, or answers with something else', async () => {
    answerWith(new Response('down', { status: 503 }));
    await expect(loadStreetTiles(signal)).rejects.toThrow('503');

    answerWith(Response.json({ sources: {} }));
    await expect(loadStreetTiles(signal)).rejects.toThrow('no street tiles');

    answerWith(Response.json({ hello: 'world' }));
    await expect(loadStreetTiles(signal)).rejects.toThrow('sources');
  });
});
