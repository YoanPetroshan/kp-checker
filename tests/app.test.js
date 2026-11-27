'use strict';
// Сглобеният код на екрана (src/app/*.js в една функция) трябва да е валиден JavaScript.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dir = path.join(__dirname, '../src/app');
const parts = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort();

test('частите на екрана се сглобяват във валиден код', () => {
  assert.ok(parts.length > 1);
  const code = "(function () {\n  'use strict';\n" + parts.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('') + '})();\n';
  assert.doesNotThrow(() => new vm.Script(code, { filename: 'app.js' }));
});
