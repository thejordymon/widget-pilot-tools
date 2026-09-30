import test from 'node:test';
import assert from 'node:assert/strict';
import { trackEvent } from './analytics.js';

test('forwards an event to the injected tracker when available', () => {
  const previousWindow = globalThis.window;
  const events = [];
  try {
    globalThis.window = { umami: { track: (...args) => events.push(args) } };
    trackEvent('tool_opened', { tool: 'SeniorityAnalyzer' });
    assert.deepEqual(events, [['tool_opened', { tool: 'SeniorityAnalyzer' }]]);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test('does not break an action when analytics is unavailable or throws', () => {
  const previousWindow = globalThis.window;
  try {
    delete globalThis.window;
    assert.doesNotThrow(() => trackEvent('tool_opened'));
    globalThis.window = {};
    assert.doesNotThrow(() => trackEvent('tool_opened'));
    globalThis.window.umami = { track: () => { throw new Error('tracker unavailable'); } };
    assert.doesNotThrow(() => trackEvent('tool_opened'));
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});