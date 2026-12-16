import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [new URL('../src/shell/sidebarSizing.ts', import.meta.url).pathname],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
});
const module = { exports: {} };
vm.runInNewContext(bundle.outputFiles[0].text, { module, exports: module.exports });
const { savedRightSidebarWidth, rightSidebarSizing, rightSidebarDragWidth } = module.exports;
const base = {
  viewport: 1440,
  scale: 0.98,
  gap: 1,
  rightPreference: null,
  rightDefault: 296,
  rightVisible: true,
};

test('stored widths reject malformed values and keep valid preferences', () => {
  for (const value of [null, undefined, true, '', '370', {}, [], NaN, Infinity, -1, 239, 521])
    assert.equal(savedRightSidebarWidth(value), null);
  for (const value of [240, 272, 370, 519.5, 520])
    assert.equal(savedRightSidebarWidth(value), value);
});

test('right edge drag follows physical pointer movement at UI zoom and respects limits', () => {
  assert.equal(rightSidebarDragWidth(272, 1000, 902, 0.98, 520), 372);
  assert.equal(rightSidebarDragWidth(372, 902, 1000, 0.98, 520), 272);
  assert.equal(rightSidebarDragWidth(272, 1000, 2000, 0.98, 520), 240);
  assert.equal(rightSidebarDragWidth(272, 1000, 0, 0.98, 410), 410);
});

test('the smallest desktop viewport allows the full right panel without a left rail', () => {
  const preferences = { ...base, viewport: 1101, rightPreference: 520 };
  assert.equal(rightSidebarSizing(preferences).width, 520);
  const zoomed = { ...preferences, scale: 1.4, gap: 4 };
  const available = Math.floor(zoomed.viewport / zoomed.scale - 360 - 3 * zoomed.gap);
  assert.equal(rightSidebarSizing(zoomed).width, available);
  assert.equal(rightSidebarSizing(preferences).width, 520);
});

test('default task width, saved width and overlay drawer keep independent layout budgets', () => {
  assert.equal(rightSidebarSizing(base).width, 296);
  assert.equal(rightSidebarSizing({ ...base, rightDefault: 342 }).width, 342);
  assert.equal(rightSidebarSizing({ ...base, rightDefault: 342, rightPreference: 450 }).width, 450);
  const drawer = { ...base, viewport: 390, rightVisible: false };
  assert.equal(rightSidebarSizing(drawer).width, 296);
  assert.equal(rightSidebarSizing({ ...drawer, rightPreference: 520 }).width, 520);
});
