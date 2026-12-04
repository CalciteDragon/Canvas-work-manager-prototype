import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TaskCounter } from './tasks';

test('successful actions accumulate explicit counts and distinct surfaces', async () => {
  const counter = new TaskCounter();
  await counter.step('Open', 'Home', { clicks: 1 }, async () => {});
  await counter.step('Type name', 'Dialog', { keystrokes: 5 }, async () => {});
  await counter.step('Save', 'Dialog', { clicks: 1 }, async () => {});
  assert.deepEqual(counter.summary(), { clicks: 2, keystrokes: 5, surfaces: ['Home', 'Dialog'], deadEnds: 0 });
  assert.equal(counter.steps.length, 3);
  assert.equal(counter.steps[2]?.status, 'passed');
});

test('failed action records attempted cost, preserves completed counts and rethrows', async () => {
  const counter = new TaskCounter();
  await counter.step('Open', 'Home', { clicks: 1 }, async () => {});
  await assert.rejects(counter.step('Missing', 'Dialog', { clicks: 1 }, async () => { throw new Error('Absent'); }), /Absent/);
  assert.deepEqual(counter.summary(), { clicks: 1, keystrokes: 0, surfaces: ['Home'], deadEnds: 1 });
  assert.deepEqual(counter.steps[1], { action: 'Missing', surface: 'Dialog', clicks: 1, keystrokes: 0, status: 'blocked', error: 'Absent' });
});

test('Slice 81 locators key on UX_BEFORE directly, not on legacyBefore', async () => {
  const { navLocators } = await import('./tasks');
  assert.deepEqual(navLocators(true), { pageSettings: 'Project page settings for Home renovation', addWorkstream: 'Add workstream' });
  assert.deepEqual(navLocators(false), { pageSettings: 'Pages of Home renovation…', addWorkstream: 'Add workstream' });
});

test('T10 names its steps and its postcondition (Slice 83 R7)', async () => {
  const { T10_SCRIPT } = await import('./tasks');
  assert.deepEqual(T10_SCRIPT.steps, ['Inspect permission labels', 'Find Connect agent control', 'Open Connect agent', 'Type Zed', 'Connect', 'Read the token', 'Done']);
  assert.match(T10_SCRIPT.postcondition, /Zed.*card.*token answers initialize on \/mcp/);
});
