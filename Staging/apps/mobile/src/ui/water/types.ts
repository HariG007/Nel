/** What the GL water surface can draw: the water and the label, the water only, or nothing (native press). */
export type WaterGLState = 'text' | 'body' | 'off';

/** The finger, sent from the native button to the GL surface, in button-local points. */
export interface WaterGLInput { seq: number; kind: 'down' | 'move' | 'up'; x: number; y: number }

/** How far the GL surface reaches past the button on every side (the engine's BLEED: room for the bulge and shadow). */
export const WATER_GL_BLEED = 26;
