import { test } from 'node:test';
import assert from 'node:assert/strict';

test('colour slots are named after the parts of your own (or assets) that use them', async () => {
  const { slotName } = await import('../src/character.js');
  const { SLOT_BY_ID } = await import('../src/format.js');
  const variant = (part, slots) => ({ part, layers: [{ slotId: null, mask: { slots } }] });
  const variants = new Map([['hat', variant('Hat', ['accA', 'accASub1'])], ['acc', variant('AccA', ['accA'])], ['win', variant('Window', new Set(['asset']))]]);
  const library = { variants };
  const on = (...ids) => ({ parts: Object.fromEntries(ids.map((id, i) => [`P${i}`, id])) });
  assert.equal(slotName(SLOT_BY_ID.get('accA'), on(), library), 'Accessory A main');
  assert.equal(slotName(SLOT_BY_ID.get('accA'), on('hat'), library), 'Hat');
  assert.equal(slotName(SLOT_BY_ID.get('accASub1'), on('hat'), library), 'Hat sub 1');
  assert.equal(slotName(SLOT_BY_ID.get('accA'), on('hat', 'acc'), library), 'Accessory A main · Hat');
  assert.equal(slotName(SLOT_BY_ID.get('asset'), on('win'), library), 'Window');
  assert.equal(slotName(SLOT_BY_ID.get('hair'), on('hat'), library), 'Hair');
});
