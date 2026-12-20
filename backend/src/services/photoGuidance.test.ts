import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  detectItemKind,
  missingShots,
  qualityNoteFromIssues,
  shotListForItem,
} from './photoGuidance.js';

test('detects a bike and returns the bike shot list', () => {
  assert.equal(detectItemKind('rower górski', 'Rower Kross'), 'bike');
  const guidance = shotListForItem('rower', 'Rower Kross');
  assert.equal(guidance.recommendedPhotoCount, 8);
  assert.deepEqual(guidance.shots.map((s) => s.id), ['left_side', 'right_side', 'drivetrain', 'damage', 'serial']);
});

test('detects clothes and returns front, back, label, and flaws', () => {
  assert.equal(detectItemKind('kurtka zimowa'), 'clothes');
  const guidance = shotListForItem('odzież', 'Kurtka');
  assert.deepEqual(guidance.shots.map((s) => s.id), ['front', 'back', 'label', 'flaws']);
});

test('falls back to a generic shot list for unknown items', () => {
  assert.equal(detectItemKind('dziwny gadżet'), 'generic');
  assert.equal(shotListForItem('').shots.length, 6);
});

test('missingShots lists recommended shots that are not covered', () => {
  const shots = shotListForItem('rower').shots;
  const missing = missingShots(shots, ['left_side', 'damage']);
  assert.deepEqual(missing.map((s) => s.id), ['right_side', 'drivetrain', 'serial']);
});

test('qualityNoteFromIssues writes Polish labels when Claude gives no note', () => {
  assert.equal(qualityNoteFromIssues(['blurry', 'too_dark']), 'Uwagi: rozmazane, za ciemne.');
  assert.equal(qualityNoteFromIssues([], 'Za ciemne tło'), 'Za ciemne tło');
  assert.equal(qualityNoteFromIssues([]), '');
});
