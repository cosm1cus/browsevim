// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { COMMANDS, DEFAULT_MAPPINGS } from '../../src/core/commandList';
import { buildCommands, buildKeymap, type AppApi } from '../../src/core/commands';
import { DEFAULT_SETTINGS } from '../../src/core/settings';

const cmds = buildCommands({} as AppApi, DEFAULT_SETTINGS);

it('an "only" keymap has the listed mappings and what continues them', () => {
  const keys = buildKeymap(cmds, DEFAULT_SETTINGS, ['j', 'gg', 'y']).bindings.map((b) => b.keys);
  expect(keys.sort()).toEqual(['gg', 'j', 'yf', 'ym', 'yt', 'yy']);
});

it('every default mapping points at a known command', () => {
  const ids = new Set(COMMANDS.map((c) => c.id));
  expect(DEFAULT_MAPPINGS.filter(([, id]) => !ids.has(id))).toEqual([]);
});
