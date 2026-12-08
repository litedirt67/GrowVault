import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules enforces Eight Pillars and covers all blueprint collections', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  // Pillar 0: Default deny catch-all
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);

  // Rules version 2
  assert.match(rules, /rules_version\s*=\s*'2'/);

  // Email verification gate (prevents unverified email spoofing)
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);

  // Every collection from firebase-blueprint.json has a match block
  for (const collectionPath of Object.keys(blueprint.firestore)) {
    const segments = collectionPath.split('/').filter(Boolean);
    const leafCollection = segments[segments.length - 2];
    assert.ok(
      rules.includes(`match /${leafCollection}/`),
      `Missing match block for collection: ${collectionPath}`
    );
  }

  // No blanket allow read/list: if isSignedIn();
  assert.doesNotMatch(rules, /allow\s+(read|list):\s*if\s+isSignedIn\(\)\s*;/);

  // Validation blueprints present and wrap updates
  for (const helper of [
    'isValidPlayerPublic',
    'isValidPlayerPrivate',
    'isValidStorageSlot',
    'isValidWorld',
    'isValidWorldAccess',
    'isValidAdminRecord',
    'isValidAuditLog',
  ]) {
    assert.ok(rules.includes(`function ${helper}(`), `Missing validator ${helper}`);
  }

  // Strict key controls and affectedKeys().hasOnly()
  assert.match(rules, /hasAll\(/);
  assert.match(rules, /hasOnly\(/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);

  // Server timestamp enforcement
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt\s*==\s*request\.time/);

  // Audit logs immutable on update
  assert.match(rules, /match \/auditLogs\/\{logId\}[\s\S]*allow update:\s*if\s+false;/);

  // PII private doc blocks list queries
  assert.match(rules, /match \/private\/\{docId\}[\s\S]*allow list:\s*if\s+false;/);

  // Prevents self-assignment of admin/owner role on player creation
  assert.match(rules, /\(incoming\(\)\.role\s*==\s*'player'\)/);
});
