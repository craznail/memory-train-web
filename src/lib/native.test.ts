import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveBackAction } from './native.ts';

describe('resolveBackAction (Android hardware back navigation)', () => {
  it('exits app on root home route even if browser history has prior entries', () => {
    assert.equal(resolveBackAction('/', true), 'exit');
    assert.equal(resolveBackAction('/', false), 'exit');
    assert.equal(resolveBackAction('', true), 'exit');
  });

  it('navigates back on sub-pages when WebView history can go back', () => {
    assert.equal(resolveBackAction('/test', true), 'back');
    assert.equal(resolveBackAction('/practice', true), 'back');
    assert.equal(resolveBackAction('/studio/palace', true), 'back');
    assert.equal(resolveBackAction('/wrongbook', true), 'back');
  });

  it('falls back to home on sub-pages when history stack is empty', () => {
    assert.equal(resolveBackAction('/test', false), 'home');
    assert.equal(resolveBackAction('/report', false), 'home');
  });
});
