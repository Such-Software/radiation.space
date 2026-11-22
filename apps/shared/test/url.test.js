/**
 * The shared query primitives: numbers in their shortest form, tuples and token lists, and a
 * query writer that refuses anything a chat app's link detection would cut.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  num,
  parseNum,
  tuple,
  parseTuple,
  tokens,
  parseTokens,
  writeQuery,
  linkSafe,
  isUnreserved,
} from '../url.js';

test('num writes the shortest decimal in at most sig significant digits', () => {
  assert.equal(num(0.000468, 3), '0.000468');
  assert.equal(num(29.96, 3), '30');
  assert.equal(num(30, 3), '30');
  assert.equal(num(1234.5, 3), '1230');
  assert.equal(num(-0.4, 2), '-0.4');
  assert.equal(num(4.25, 3), '4.25');
  assert.equal(num(1e-7, 3), '0.0000001');
  assert.equal(num(2.5e7, 2), '25000000');
  assert.equal(num(0, 3), '0');
  assert.equal(num(-0, 3), '0');
  assert.equal(num(-1e-20, 3), '-0.00000000000000000001');
  assert.throws(() => num(NaN));
  assert.throws(() => num(Infinity));
});

test('parseNum reads what num writes and nothing else', () => {
  for (const x of [0.000468, 29.96, -0.4, 1e-7, 123456, -98.7654321])
    for (const sig of [1, 3, 6]) assert.equal(parseNum(num(x, sig)), +x.toPrecision(sig), `${x} at ${sig}`);
  for (const bad of ['', '-', '1e5', 'abc', '1.2.3', '+3', ' 3', null, undefined])
    assert.equal(parseNum(bad), null);
  assert.equal(parseNum('.5'), 0.5);
  assert.equal(parseNum('5.'), 5);
});

test('tuples and token lists', () => {
  assert.equal(tuple(['30re', 215, 22]), '30re_215_22');
  assert.deepEqual(parseTuple('30re_215_22'), ['30re', '215', '22']);
  assert.deepEqual(parseTuple(''), []);
  assert.equal(tokens(['belts', 'sep01', '~gcrhe']), 'belts.sep01.~gcrhe');
  assert.deepEqual(parseTokens('belts..sep01.'), ['belts', 'sep01']);
  assert.deepEqual(parseTokens(null), []);
});

test('writeQuery keeps the order, drops empty values and refuses unsafe characters', () => {
  assert.equal(
    writeQuery([
      ['v', 2],
      ['t', ''],
      ['f', 'voyager1'],
      ['x', null],
      ['c', '400au_160_30'],
    ]),
    'v=2&f=voyager1&c=400au_160_30',
  );
  assert.equal(writeQuery([]), '');
  for (const bad of ['a b', 'a&b', 'a=b', 'é', 'a/b', 'a+b', "a'b"])
    assert.throws(() => writeQuery([['k', bad]]), bad);
});

test('linkSafe: unreserved pairs, never ending in . _ or ~', () => {
  assert.ok(linkSafe(''));
  assert.ok(linkSafe('v=2&l=belts.~gcrhe&c=30re_215_22'));
  for (const bad of ['v=2&l=belts.', 'v=2&c=1_', 'v=2&d=~', 'v=2&x', 'v=2&a=b=c', 'v=2&a=%20', '=1'])
    assert.equal(linkSafe(bad), false, bad);
  assert.ok(isUnreserved('A-z_0.9~'));
  assert.equal(isUnreserved('a,b'), false);
});
