import { Asset } from 'expo-asset';

/**
 * The web build (staging previews): the browser's print window makes the PDF ("Save as PDF"), from a hidden frame
 * holding only the certificate page.
 */
export type SaveOutcome =
  | { kind: 'saved'; folder: string | null; dirUri: string | null }
  | { kind: 'shared' }
  | { kind: 'printed' }
  | { kind: 'cancelled' };

export class CertFileError extends Error {
  reason: 'no_share' | 'failed';
  constructor(reason: 'no_share' | 'failed') {
    super(reason);
    this.reason = reason;
  }
}

export async function fontSource(mod: number): Promise<string> {
  return `url("${Asset.fromModule(mod).uri}") format('truetype')`;
}

type Frame = { style: { cssText: string }; srcdoc: string; onload: (() => void) | null; remove: () => void; contentWindow: { focus: () => void; print: () => void } | null; setAttribute: (k: string, v: string) => void };
type Doc = { createElement: (k: 'iframe') => Frame; body: { appendChild: (f: Frame) => void } };

let open: Frame | null = null;
function printInFrame(html: string): Promise<SaveOutcome> {
  const doc = (globalThis as unknown as { document?: Doc }).document;
  if (!doc) return Promise.reject(new CertFileError('failed'));
  open?.remove();
  return new Promise((resolve, reject) => {
    const frame = doc.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        resolve({ kind: 'printed' });
      } catch {
        reject(new CertFileError('failed'));
      }
    };
    frame.srcdoc = html;
    doc.body.appendChild(frame);
    open = frame;
  });
}

export function savePdf(o: { key: string; html: string; base: string; title: string; dirUri: string | null }): Promise<SaveOutcome> {
  return printInFrame(o.html);
}
export function sharePdf(_o: { key: string; html: string; base: string; title: string }): Promise<SaveOutcome> {
  return Promise.reject(new CertFileError('no_share'));
}
export function printPage(html: string): Promise<SaveOutcome> {
  return printInFrame(html);
}
export const canShareFiles = false;
export const canPrint = false;
