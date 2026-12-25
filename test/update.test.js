'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { check, newer, ahead, VERSION_URL } = require('../src/update');

test('versions are compared as numbers', () => {
  for (const [a, b] of [['0.2.0', '0.1.0'], ['0.10.0', '0.9.9'], ['1.0.0', '0.99.99'], ['0.1.2', '0.1.1']]) { assert.ok(newer(a, b), a); assert.ok(!newer(b, a), b); }
  for (const v of ['0.1.0', '', undefined, 'latest', '1.0.0; rm']) assert.ok(!newer(v, '0.1.0'), String(v));
});
test('only a newer version on GitHub is reported', async () => {
  const site = (version, ok = true) => async () => ({ ok, status: ok ? 200 : 404, json: async () => ({ version }) });
  assert.equal(await check(site('0.3.0'), '0.2.0'), '0.3.0');
  assert.equal(await check(site('0.2.0'), '0.2.0'), '');
  assert.equal(await check(site('0.1.0'), '0.2.0'), '');
  await assert.rejects(check(site('9.0.0', false), '0.2.0'));
});
test('only released versions are looked at, and a newer copy is not put back', async () => {
  const urls = [], site = version => async u => { urls.push(u); return { ok: true, json: async () => ({ version }) }; };
  assert.equal(await ahead(site('0.5.0'), '0.5.1'), true);
  assert.equal(await ahead(site('0.5.1'), '0.5.1'), false);
  assert.equal(await ahead(site('0.6.0'), '0.5.1'), false);
  assert.equal(await ahead(async () => { throw new Error('offline'); }, '0.5.1'), false);
  assert.ok(urls.every(u => u === VERSION_URL && u.includes('/stable/')));
});
