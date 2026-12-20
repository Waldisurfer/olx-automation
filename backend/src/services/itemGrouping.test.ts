import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CLAUDE_FAILED_ERROR,
  CLAUDE_MISSING_KEY_ERROR,
  assignPhoto,
  fallbackUngrouped,
  groupingStatus,
  mergeChunkGroups,
  normalizeClaudeGroups,
} from './itemGrouping.js';

const photos = ['a', 'b', 'c', 'd'];

test('fallback keeps every photo ungrouped and does not invent items', () => {
  const result = fallbackUngrouped(photos, CLAUDE_MISSING_KEY_ERROR);
  assert.deepEqual(result.groups, []);
  assert.deepEqual(result.ungroupedPhotoIds, photos);
  assert.equal(result.usedClaude, false);
  assert.equal(result.error, CLAUDE_MISSING_KEY_ERROR);
});

test('failed Claude grouping uses the same ungrouped fallback', () => {
  const result = fallbackUngrouped(['x', 'x', 'y'], CLAUDE_FAILED_ERROR);
  assert.deepEqual(result.ungroupedPhotoIds, ['x', 'y']);
  assert.equal(result.groups.length, 0);
});

test('normalizeClaudeGroups drops unknown ids, duplicates, and empty groups', () => {
  const result = normalizeClaudeGroups(photos, [
    { name: 'Rower', itemType: 'rower', condition: 'używany_dobry', photoIds: ['a', 'b', 'zzz'] },
    { name: 'Kurtka', itemType: 'ubranie', photoIds: ['b', 'c'] },
    { name: 'Puste', photoIds: ['nope'] },
  ]);

  assert.equal(result.groups.length, 2);
  assert.deepEqual(result.groups[0].photoIds, ['a', 'b']);
  assert.deepEqual(result.groups[1].photoIds, ['c']);
  assert.deepEqual(result.ungroupedPhotoIds, ['d']);
  assert.equal(result.groups[0].condition, 'używany_dobry');
});

test('normalizeClaudeGroups leaves leftovers ungrouped when Claude returns nothing useful', () => {
  const result = normalizeClaudeGroups(photos, [{ name: 'X', photoIds: [] }]);
  assert.equal(result.groups.length, 0);
  assert.deepEqual(result.ungroupedPhotoIds, photos);
});

test('mergeChunkGroups joins the same item across batches', () => {
  const merged = mergeChunkGroups([
    [{ name: 'Rower górski', itemType: 'rower', condition: null, photoIds: ['a'], coveredShots: ['left_side'], photoQuality: {} }],
    [{ name: 'rower gorski', itemType: 'rower', condition: 'używany_dobry', photoIds: ['b'], coveredShots: ['right_side'], photoQuality: {} }],
    [{ name: 'Kurtka', itemType: 'ubranie', condition: null, photoIds: ['c'], coveredShots: [], photoQuality: {} }],
  ]);

  assert.equal(merged.length, 2);
  assert.deepEqual(merged[0].photoIds, ['a', 'b']);
  assert.deepEqual(merged[0].coveredShots, ['left_side', 'right_side']);
  assert.equal(merged[0].condition, 'używany_dobry');
  assert.deepEqual(merged[1].photoIds, ['c']);
});

test('assignPhoto moves an id between groups without duplicating it', () => {
  const moved = assignPhoto('b', ['a', 'b'], ['c']);
  assert.deepEqual(moved.fromPhotoIds, ['a']);
  assert.deepEqual(moved.toPhotoIds, ['c', 'b']);
});

test('groupingStatus reports grouped, partial, or ungrouped', () => {
  assert.equal(groupingStatus(2, 0), 'grouped');
  assert.equal(groupingStatus(1, 2), 'partial');
  assert.equal(groupingStatus(0, 3), 'ungrouped');
});
