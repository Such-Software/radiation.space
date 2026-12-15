import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { lessons } from '../src/lessons.js';
import { entries } from '../src/tracks.js';
const dir = new URL('../../../site/static/events/', import.meta.url);
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  test(file + ' teaches the selected event, including on rewind', () => {
    const event = JSON.parse(readFileSync(new URL(file, dir)));
    const air = event.id === 'atmosphere';
    const cue = lessons(event, file === event.id + '.json', air ? [] : entries(event));
    const hit = cue(event.impactNs);
    assert.equal(hit.track.process, event.impactProcess);
    assert.equal(hit.point[0], event.impactNs);
    assert.doesNotMatch(hit.text, /undefined/);
    if (event.impactProcess === 'conv') {
      assert.equal(hit.title, 'Pair production');
      assert.match(hit.detail, /1\.022 MeV/);
      assert.ok(
        Math.abs(event.primary.energyMeV - hit.track.energyMeV - hit.other.energyMeV - 1.022) < 0.002,
      );
      assert.equal(hit.energies[0], air ? '80,000 MeV' : '56,000 MeV');
      assert.equal(hit.track.species, 'e+');
      assert.equal(hit.other.species, 'e-');
      assert.deepEqual(hit.track.points[0], hit.other.points[0]);
    }
    if (file === 'atmosphere.json') {
      assert.equal(hit.title, 'Pion production');
      assert.match(hit.text, /nitrogen-14.*20.*12 pions/);
      const products = event.tracks.filter(
        (t) => t.parent === 1 && t.process === 'protonInelastic' && t.points[0][0] === event.impactNs,
      );
      assert.equal(products.length, 20);
      assert.equal(products.filter((t) => t.species.startsWith('pi')).length, 12);
      assert.equal(products.filter((t) => t.species === 'pi0').length, 6);
      const guided = (id) => cue(event.tracks.find((t) => t.id === id).points[0][0], true);
      assert.equal(guided(5917).title, 'Annihilation');
      assert.equal(guided(5901).title, 'Pair production');
      assert.equal(guided(5449).title, 'Pion decay');
    }
    const end = cue(event.durationNs);
    if (air && event.impactProcess === 'conv') {
      assert.equal(end.track.process, 'eBrem');
      assert.equal(end.track.parent, hit.track.id);
      assert.deepEqual(end.point, end.track.points[0]);
      assert.match(end.text, /26.2 GeV/);
    }
    if (!air) {
      const incident = { Fe56: 'iron nucleus', alpha: 'helium nucleus', proton: 'proton', gamma: 'photon' }[
        event.primary.species
      ];
      assert.equal(
        end.text,
        'One ' + incident + ' struck the wall. ' + entries(event).length + ' tracks entered the cabin.',
      );
      if (incident === 'helium nucleus') assert.equal(entries(event).length, 79);
    }
    assert.equal(cue(0).track.id, 1);
    assert.equal(cue(event.impactNs), hit);
  });
}
