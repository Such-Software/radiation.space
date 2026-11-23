/**
 * The layouts' media queries, one copy for both of the page's scripts and for the stylesheets'
 * blocks (which spell the same queries out): the phone layout is a narrow window or a short one
 * (a phone on its side), and a short wide window is the landscape form of it (live-ux 6.3).
 */

/** The phone layout: tab bar, sheets, the Now header. css: @media (max-width: 760px), (max-height: 500px) */
export const PHONE = '(max-width: 760px), (max-height: 500px)';
/** Its landscape form: one-line header, side panels. css: @media (max-height: 500px) and (orientation: landscape) */
export const LANDSCAPE = '(max-height: 500px) and (orientation: landscape)';

/** A MediaQueryList for the phone layout. */
export const phoneQuery = () => matchMedia(PHONE);
/** A MediaQueryList for the landscape phone layout. */
export const landscapeQuery = () => matchMedia(LANDSCAPE);
