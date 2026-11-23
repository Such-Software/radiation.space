/**
 * The tests' stand-in for the page's loadData(): the game's table, read from disk. Import it
 * before anything that reads the table.
 */
import fs from 'node:fs';
import { setData } from '../src/data.js';

setData(JSON.parse(fs.readFileSync(new URL('../../../data/mission.json', import.meta.url), 'utf8')));
