// The Hall and the browser use the same stable IDs. Charges are labels in units of e.
import catalog from '../data/catalog.json' with { type: 'json' };

export { catalog };
export const { particles, sources } = catalog;

export function getParticle(id) {
  return particles.find((particle) => particle.id === id);
}
