'use dom';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { IS_DOM } from 'expo/dom';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans';
import { NotoSansTamil_400Regular } from '@expo-google-fonts/noto-sans-tamil';
import { NotoSansKannada_400Regular } from '@expo-google-fonts/noto-sans-kannada';
import { BLEED, WATER_BUTTON_CSS, WaterRippleEngine } from './engine';
import { WATER_GL_BLEED, type WaterGLInput, type WaterGLState } from './types';

/*
 * The reference water button, drawn by its own WebGL engine and CSS (engine.ts), in Nel's colours. This is a DOM
 * component: a small transparent webview on phones, plain DOM on web. It takes no touches: the native button
 * underneath keeps the hit area, the tap and accessibility, and sends the finger here through `input`.
 * It reports what it can draw through `onState`: 'text' (the water and the label, refracted), 'body' (the water
 * only; the native label stays on top) or 'off' (no WebGL: the native press is used).
 */


interface Props {
  /** The button's size in dp (CSS pixels here); the surface is BLEED larger on every side for the bulge and shadow. */
  width: number;
  height: number;
  label: string;
  /** Draw the label in the water (refracted). False when it would wrap: the native label is used instead. */
  drawLabel: boolean;
  /** An icon as a character of Nel's icon font, or null. */
  icon: string | null;
  iconFill: boolean;
  script: 'en' | 'ta' | 'kn';
  fontSize: number;
  tracking: number;
  vars: Record<string, string>;
  tone: 'dark' | 'light';
  input: WaterGLInput | null;
  onState: (s: WaterGLState) => Promise<void>;
  dom?: import('expo/dom').DOMProps;
}

const STYLE_ID = 'ui-water-btn-styles';

/** The same families the app registers with expo-font, so on web the fonts already on the page are used as-is. */
const FAMILY = { en: 'Jakarta-SemiBold', ta: 'NotoSansTamil', kn: 'NotoSansKannada' } as const;
const ICON_FAMILY = { outline: 'NelSymbols', fill: 'NelSymbolsFill' } as const;
const SOURCES: Record<string, unknown> = {
  'Jakarta-SemiBold': PlusJakartaSans_600SemiBold,
  NotoSansTamil: NotoSansTamil_400Regular,
  NotoSansKannada: NotoSansKannada_400Regular,
  NelSymbols: require('../../../assets/icons/NelSymbols.ttf'),
  NelSymbolsFill: require('../../../assets/icons/NelSymbolsFill.ttf'),
};

function assetUrl(m: unknown): string | null {
  if (typeof m === 'string') return m;
  if (m && typeof m === 'object') {
    const o = m as { uri?: unknown; default?: unknown };
    if (typeof o.uri === 'string') return o.uri;
    if (typeof o.default === 'string') return o.default;
  }
  return null;
}

/** Loads a font into this document under the app's family name; resolves false if it cannot. */
async function ensureFont(family: string): Promise<boolean> {
  try {
    if (document.fonts.check(`16px "${family}"`)) {
      // On web the app already loaded it; `check` is also true for unknown families, so confirm one is present.
      for (const f of document.fonts) if (f.family.replace(/"/g, '') === family && f.status === 'loaded') return true;
    }
    const url = assetUrl(SOURCES[family]);
    if (!url) return false;
    const face = new FontFace(family, `url("${url}")`);
    await face.load();
    document.fonts.add(face);
    return true;
  } catch {
    return false;
  }
}

export default function WaterGL({ width, height, label, drawLabel, icon, iconFill, script, fontSize, tracking, vars, tone, input, onState }: Props) {
  const rootRef = useRef<HTMLButtonElement | null>(null);
  const bodyRef = useRef<HTMLSpanElement | null>(null);
  const surfaceRef = useRef<HTMLSpanElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const engineRef = useRef<WaterRippleEngine | null>(null);
  const [fonts, setFonts] = useState<'loading' | 'ok' | 'failed'>('loading');
  const [gl, setGl] = useState<string>('pending');
  const reported = useRef<WaterGLState | null>(null);

  // The stylesheet once, and inside the webview a transparent page that never scrolls.
  if (typeof document !== 'undefined' && !document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = WATER_BUTTON_CSS;
    document.head.prepend(style);
  }
  useEffect(() => {
    if (!IS_DOM) return;
    for (const el of [document.documentElement, document.body]) {
      el.style.margin = '0';
      el.style.padding = '0';
      el.style.background = 'transparent';
      el.style.overflow = 'hidden';
    }
  }, []);

  // The label's fonts first: the water draws text only in the app's own type.
  const family = FAMILY[script];
  const iconFamily = iconFill ? ICON_FAMILY.fill : ICON_FAMILY.outline;
  useEffect(() => {
    let live = true;
    setFonts('loading');
    Promise.all([ensureFont(family), icon ? ensureFont(iconFamily) : Promise.resolve(true)])
      .then((r) => { if (live) setFonts(r.every(Boolean) ? 'ok' : 'failed'); });
    return () => { live = false; };
  }, [family, iconFamily, icon]);
  const textInWater = drawLabel && fonts === 'ok';
  if (BLEED !== WATER_GL_BLEED) throw new Error('WaterGL: the native bleed and the engine bleed differ');

  // The engine, once the button is in the page.
  useEffect(() => {
    const root = rootRef.current, body = bodyRef.current, surface = surfaceRef.current, canvas = canvasRef.current, lab = labelRef.current;
    if (!root || !body || !surface || !canvas || !lab) return;
    let engine: WaterRippleEngine;
    try {
      engine = new WaterRippleEngine({ root, body, surface, canvas, label: lab }, { tone });
    } catch {
      setGl('off');
      return;
    }
    engineRef.current = engine;
    const mo = new MutationObserver(() => setGl(root.dataset.gl ?? 'pending'));
    mo.observe(root, { attributes: true, attributeFilter: ['data-gl'] });
    setGl(root.dataset.gl ?? 'pending');
    return () => {
      mo.disconnect();
      engine.destroy();
      engineRef.current = null;
    };
  }, [tone]);

  // What can be drawn, told to the native button once per change.
  useEffect(() => {
    if (fonts === 'loading' && drawLabel) return;
    const next: WaterGLState | null = gl === 'off' ? 'off' : gl === 'on' ? (textInWater ? 'text' : 'body') : gl === 'lit' ? 'body' : null;
    if (!next || next === reported.current) return;
    reported.current = next;
    onState(next).catch(() => undefined);
  }, [gl, fonts, textInWater, drawLabel, onState]);

  // The finger, from the native button.
  useEffect(() => {
    const e = engineRef.current;
    if (!e || !input) return;
    if (input.kind === 'down') e.inputDown(input.x, input.y);
    else if (input.kind === 'move') e.inputMove(input.x, input.y);
    else e.inputUp();
  }, [input?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{ position: 'relative', width: width + BLEED * 2, height: height + BLEED * 2, pointerEvents: 'none' }}>
      <button
        ref={rootRef}
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        className="ui-water-btn"
        data-shape="pill"
        data-size={height >= 56 ? 'lg' : 'md'}
        style={{
          ...(vars as CSSProperties),
          position: 'absolute',
          left: BLEED,
          top: BLEED,
          width,
          height,
          padding: 0,
          fontFamily: `"${family}", system-ui, sans-serif`,
          fontWeight: 600,
          fontSize,
          letterSpacing: tracking,
          colorScheme: tone,
        } as CSSProperties}
      >
        <span ref={bodyRef} className="ui-water-btn__body" aria-hidden="true">
          <span ref={surfaceRef} className="ui-water-btn__surface">
            <canvas ref={canvasRef} className="ui-water-btn__canvas" />
          </span>
        </span>
        <span ref={labelRef} className="ui-water-btn__label">
          {textInWater && icon ? <span style={{ fontFamily: `"${iconFamily}"`, fontSize: 20, fontWeight: 400, letterSpacing: 0, lineHeight: 1 }}>{icon}</span> : null}
          {textInWater ? <span>{label}</span> : null}
        </span>
      </button>
    </div>
  );
}
