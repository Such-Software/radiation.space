/**
 * The model engine's protocol: the messages between a page and the engine, which runs the
 * expensive model calls off the main thread (docs/architecture/overview.md, "Model engine").
 *
 * page -> engine   { id: number, op: string, args: object }
 * engine -> page   { op: 'ready', protocol, revision }   once, when the engine has loaded
 *                  { id, ok: true, result, ms }          ms: time spent in the engine
 *                  { id, ok: false, error: string }
 *
 * Ops of protocol 1 (results are posted by structured clone; spectra are Float64Arrays):
 *
 *   evaluate { sc }
 *         -> { rid, res }
 *   probe    { sc, shield: g/cm² or 0, fluence: boolean, stripWall: g/cm², habitat id or null }
 *         -> { rid, raw, evRid?, evRaw?, res, dose, strip? }
 *            raw: evaluate(sc); evRaw: the event's SEP and solar-neutron fluence spectra at the same
 *            place (fluence and a SEP in sc); res: raw behind the shell, or raw; dose: dose() of
 *            res, or null without a shell; strip: orbitDose(raw, stripWall), { mGy, mSv } per day
 *   doses    { rid, wall, evRid? }
 *         -> { rate: Row[], event?: Row[] }       computeDoses rows (model/src/targets.js)
 *   spectrum { sc, shield, eventComps, fluenceMode }
 *         -> { rid, res, dose }                   the spectrum explorer's compute
 *   ping     {} -> { protocol, revision }
 *
 * `sc` is the scenario exactly as model evaluate() takes it, plus `ground: 'moon'` for the lunar
 * surface (model/src/moon.js), orbit entry and EP/EE included, so the
 * engine holds no orbit table. `rid` names a raw result the engine keeps (the last RESULTS of
 * them), so a later `doses` call for another wall does not send the spectra back.
 */
export const ENGINE_PROTOCOL = 1;
export const OPS = Object.freeze(['evaluate', 'probe', 'doses', 'spectrum', 'ping']);
/** Raw results the engine keeps for `rid` reuse. */
export const RESULTS = 8;
/** The meta element a hosted page names the engine script with. */
export const ENGINE_META = 'radiation-space-engine';
/** The id of the inert script element that carries the engine in a one-file offline copy. */
export const ENGINE_INLINE_ID = 'rs-engine';
