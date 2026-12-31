/**
 * The units and abbreviations of the 3D page's readouts and the glossary entry of each, so a line
 * composed as one string can explain its own words (apps/shared/terms).
 */
import { mark } from '../../shared/terms/term.js';

const WORDS = {
  eV: 'ev',
  keV: 'kev',
  MeV: 'mev',
  GeV: 'gev',
  'MeV/n': 'mevn',
  'GeV/n': 'gevn',
  MV: 'mv',
  GV: 'gv',
  AU: 'au',
  UTC: 'utc',
  NOAA: 'noaa',
  SWPC: 'noaa',
  pfu: 'pfu',
  nT: 'nt',
  Kp: 'kp',
  Bz: 'bz',
  φ: 'phi',
  L: 'lshell',
  cutoff: 'cutoff',
  mSv: 'sv',
  µSv: 'sv',
  nSv: 'sv',
  Sv: 'sv',
  mGy: 'gy',
  µGy: 'gy',
  Gy: 'gy',
  'mrad(Si)': 'rad',
  'µrad(Si)': 'rad',
  'krad(Si)': 'rad',
  'Mrad(Si)': 'rad',
  'rad(Si)': 'rad',
  'g/cm²': 'gcm2',
  'dose equivalent': 'doseeq',
  'total ionizing dose': 'tid',
  GCR: 'gcr',
  ACR: 'acr',
  SEP: 'sep',
  GLE: 'gle',
  CME: 'cme',
  AP8: 'ap8',
  AE8: 'ap8',
  'AP8/AE8': 'ap8',
  'South Atlantic Anomaly': 'saa',
  SSO: 'sso',
  ISS: 'iss',
  L1: 'l1',
  nm: 'nm',
  Geant4: 'geant4',
};
for (const k of 'RSG') for (let n = 0; n <= 5; n++) WORDS[k + n] = `${k.toLowerCase()}scale`;

/** HTML for `text`, escaped, with each unit and abbreviation explained the first time it appears. */
export const say = (text) => mark(text, WORDS);
