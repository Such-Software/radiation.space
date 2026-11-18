/**
 * Small drawn icons for the navigation bar: each body recognizable at a glance, sized so the row
 * reads as the solar system (Sun largest, giants next, rocky planets small; not to scale).
 *
 * bodyIcon(key) returns an inline SVG string. Gradient ids are prefixed per key, so several icons
 * can share a page.
 */

// Display diameter of the disc in px, and the viewBox width (Saturn's ring needs more).
const SIZE = {
  free: 18,
  sun: 26,
  mercury: 9,
  venus: 12,
  earth: 13,
  moon: 7,
  probes: 18,
  mars: 10,
  jupiter: 22,
  saturn: 19,
  uranus: 15,
  neptune: 15,
};

/** A shaded sphere: a light from the upper left, a dark limb. */
function ball(id, base, light, dark) {
  return `<radialGradient id="${id}" cx="35%" cy="32%" r="75%">
    <stop offset="0" stop-color="${light}"/><stop offset="0.55" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/></radialGradient>`;
}

const DRAW = {
  free: () =>
    `<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
      <circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>
      <path d="M12 2.5l-2 2M12 2.5l2 2M12 21.5l-2-2M12 21.5l2-2M2.5 12l2-2M2.5 12l2 2M21.5 12l-2-2M21.5 12l-2 2"/></g>`,
  sun: (id) =>
    `<defs><radialGradient id="${id}g" r="50%"><stop offset="0.45" stop-color="#ffb347" stop-opacity="0.9"/>
      <stop offset="1" stop-color="#ff8c1a" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}" cx="42%" cy="40%" r="60%"><stop offset="0" stop-color="#fff6d8"/>
      <stop offset="0.5" stop-color="#ffd36b"/><stop offset="1" stop-color="#f08a24"/></radialGradient></defs>
      <circle cx="12" cy="12" r="12" fill="url(#${id}g)"/><circle cx="12" cy="12" r="7.6" fill="url(#${id})"/>`,
  mercury: (id) =>
    `<defs>${ball(id, '#9a948c', '#d6d1c9', '#4a4743')}</defs><circle cx="12" cy="12" r="11" fill="url(#${id})"/>
      <circle cx="8" cy="9" r="1.8" fill="#6f6a64" opacity="0.7"/><circle cx="14.5" cy="15" r="2.3" fill="#6f6a64" opacity="0.6"/>`,
  venus: (id) =>
    `<defs>${ball(id, '#e2c88f', '#fbf0d2', '#8f7444')}</defs><circle cx="12" cy="12" r="11" fill="url(#${id})"/>
      <path d="M3 10.5c5-2 12-2 18 0M3.5 14.5c5 1.6 11 1.6 17 0" stroke="#fff3d6" stroke-width="1.2" fill="none" opacity="0.45"/>`,
  earth: (id) =>
    `<defs>${ball(id, '#2f6fc2', '#8cc4ff', '#0d2a55')}</defs><circle cx="12" cy="12" r="11" fill="url(#${id})"/>
      <path d="M6 6.5c2.5-1 4.6.4 4 2.6-.5 1.8-3 1.4-3.4 3.4-.3 1.6 1 3 .2 4.2C5 15.5 3.6 11 6 6.5z" fill="#4f9a4a"/>
      <path d="M14 9.5c2-.8 4.6.2 5.3 2.4.6 2-1 4.4-2.8 4.8-1.4.3-1.2-1.8-2.3-2.8-1.1-1-2.2-3.6-.2-4.4z" fill="#5aa356"/>
      <path d="M4 8c4-2.5 9-3 15-1" stroke="#fff" stroke-width="1" fill="none" opacity="0.5"/>`,
  moon: (id) =>
    `<defs>${ball(id, '#b8b4ac', '#ecebe6', '#55524c')}</defs><circle cx="12" cy="12" r="11" fill="url(#${id})"/>
      <circle cx="9" cy="9" r="2.6" fill="#8d8981" opacity="0.6"/><circle cx="15" cy="14" r="2" fill="#8d8981" opacity="0.5"/>`,
  probes: () =>
    `<g fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
      <path d="M5 6.5a8.5 8.5 0 0 0 9.5 9.5z" fill="currentColor" fill-opacity="0.25"/>
      <path d="M9.8 11.2l2.7-2.7"/><rect x="12" y="11" width="4" height="4" transform="rotate(45 14 13)"/>
      <path d="M16.5 15.5l4.5 4.5M13 16l-2.5 5.5M17.5 11l4-4"/></g>`,
  mars: (id) =>
    `<defs>${ball(id, '#c45a32', '#f0a07a', '#5e2412')}</defs><circle cx="12" cy="12" r="11" fill="url(#${id})"/>
      <ellipse cx="12" cy="2.6" rx="4" ry="1.6" fill="#fbeee6"/><path d="M6 13c3 1.5 7 1 11-1" stroke="#7a2e16" stroke-width="2" fill="none" opacity="0.55"/>`,
  jupiter: (id) =>
    `<defs>${ball(id, '#d2b48c', '#f6e7cf', '#6e5232')}<clipPath id="${id}c"><circle cx="12" cy="12" r="11"/></clipPath></defs>
      <circle cx="12" cy="12" r="11" fill="url(#${id})"/>
      <g clip-path="url(#${id}c)" fill="none" stroke-linecap="round">
        <path d="M0 6.8h24" stroke="#a87a50" stroke-width="1.6" opacity="0.7"/>
        <path d="M0 10.2h24" stroke="#c99a6a" stroke-width="2.2" opacity="0.75"/>
        <path d="M0 14h24" stroke="#9c6a42" stroke-width="2" opacity="0.7"/>
        <path d="M0 17.6h24" stroke="#b88a5e" stroke-width="1.4" opacity="0.6"/></g>
      <ellipse cx="15.5" cy="14.6" rx="2.2" ry="1.3" fill="#c4502e"/>`,
  saturn: (id) =>
    `<defs>${ball(id, '#dcc58e', '#fbf1d3', '#7a6638')}</defs>
      <path d="M1 12A17 4.6 0 0 1 35 12" transform="rotate(-16 18 12)" fill="none" stroke="#b39d6c" stroke-width="2.4"/>
      <circle cx="18" cy="12" r="8.6" fill="url(#${id})"/>
      <path d="M1 12A17 4.6 0 0 0 35 12" transform="rotate(-16 18 12)" fill="none" stroke="#e2cf9c" stroke-width="2.4"/>`,
  uranus: (id) =>
    `<defs>${ball(id, '#8fd3dc', '#d9f6f8', '#2f6e78')}</defs>
      <ellipse cx="12" cy="12" rx="4" ry="11.6" fill="none" stroke="#bfe8ec" stroke-width="0.9" opacity="0.6" transform="rotate(8 12 12)"/>
      <circle cx="12" cy="12" r="9.4" fill="url(#${id})"/>`,
  neptune: (id) =>
    `<defs>${ball(id, '#3f63d0', '#9db4ff', '#121f5a')}</defs><circle cx="12" cy="12" r="11" fill="url(#${id})"/>
      <ellipse cx="9" cy="13.5" rx="2.4" ry="1.4" fill="#1c2e7a" opacity="0.8"/><path d="M5 8.5c4 1 9 1 14 0" stroke="#c8d6ff" stroke-width="0.9" fill="none" opacity="0.5"/>`,
};

export function bodyIcon(key) {
  const d = SIZE[key] || 12;
  const wide = key === 'saturn';
  const w = wide ? Math.round(d * 1.5) : d;
  return `<svg class="bi" width="${w}" height="${d}" viewBox="0 0 ${wide ? 36 : 24} 24" aria-hidden="true">${DRAW[
    key
  ]('bi-' + key)}</svg>`;
}
