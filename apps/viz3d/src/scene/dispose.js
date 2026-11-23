/**
 * Free the GPU buffers of a scene subtree that is being thrown away. Removing an object from the
 * scene does not: its geometries and materials keep their WebGL buffers until disposed. A shared
 * material or geometry is disposed once.
 */
export function disposeTree(root) {
  const seen = new Set();
  const free = (x) => {
    if (x && !seen.has(x) && typeof x.dispose === 'function') {
      seen.add(x);
      x.dispose();
    }
  };
  root.traverse((o) => {
    free(o.geometry);
    for (const m of [o.material].flat()) free(m);
  });
}
