import { beforeEach, expect, it, vi } from 'vitest';

// Firefox for Android: no windows, history, bookmarks, sessions or commands API.
const event = () => ({ addListener: vi.fn() });
const android = {
  runtime: { id: 'x', getURL: (p: string) => `moz-extension://x${p}`, onMessage: event(), onInstalled: event() },
  tabs: {
    query: vi.fn(async () => [{ id: 1, index: 0, windowId: 1, active: true, title: 'One', url: 'https://one.example/' }]),
    update: vi.fn(async () => {}),
    onActivated: event(), onRemoved: event(), onUpdated: event(),
  },
  storage: { sync: { get: vi.fn(async () => ({})) }, onChanged: event() },
};
vi.mock('wxt/browser', () => ({ browser: android }));

beforeEach(() => vi.resetModules());

it('starts and fills the palette where most APIs are missing (Firefox for Android)', async () => {
  const bg = (await import('../../src/entrypoints/background')).default;
  bg.main();
  const listener = android.runtime.onMessage.addListener.mock.calls[0]![0];
  const ask = (msg: unknown) => new Promise((r) => listener(msg, { tab: { id: 2, index: 1, windowId: 1 } }, r));
  expect(await ask({ type: 'palette:initial' })).toMatchObject([{ kind: 'tab', tabId: 1 }]);
  expect(await ask({ type: 'palette:search', query: 'one' })).toEqual([]);
  await ask({ type: 'activate', tabId: 1, windowId: 1 });
  expect(android.tabs.update).toHaveBeenCalledWith(1, { active: true });
});
