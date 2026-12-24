import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

/**
 * Turning a certificate page into a PDF and getting it off the phone (S47b). Everything happens on the phone:
 * expo-print draws the page into an A4 landscape PDF in the app's cache, then it is saved to a folder the person
 * picks (Android), handed to the share sheet (Save to Files on iPhone, WhatsApp, Drive…) or sent to a printer.
 */

/** A4 landscape in points (72 per inch). */
const PAGE = { width: 842, height: 595 };
const PDF = 'application/pdf';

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

/** A font as a CSS src: embedded, so the PDF needs nothing from outside. */
export async function fontSource(mod: number): Promise<string> {
  const asset = Asset.fromModule(mod);
  await asset.downloadAsync();
  const b64 = await new File(asset.localUri ?? asset.uri).base64();
  return `url(data:font/ttf;base64,${b64}) format('truetype')`;
}

/** Made PDFs by key (number, language, fonts), and the ones being made, so a double tap makes one file. */
const made = new Map<string, string>();
const making = new Map<string, Promise<File>>();

async function makePdf(key: string, html: string, base: string): Promise<File> {
  const done = made.get(key);
  if (done) {
    const f = new File(done);
    if (f.exists) return f;
    made.delete(key);
  }
  const busy = making.get(key);
  if (busy) return busy;
  const p = (async () => {
    const { uri } = await Print.printToFileAsync({ html, width: PAGE.width, height: PAGE.height });
    const src = new File(uri);
    let out = src;
    try {
      const dest = new File(Paths.cache, `${base}.pdf`);
      if (dest.exists) dest.delete();
      src.copy(dest);
      out = dest;
      src.delete();
    } catch {
      out = src; // keep the printed file under its own name
    }
    made.set(key, out.uri);
    return out;
  })();
  making.set(key, p);
  try {
    return await p;
  } catch {
    throw new CertFileError('failed');
  } finally {
    making.delete(key);
  }
}

/** Android: write the PDF into a folder through the system picker (no storage permission needed). */
async function saveToFolder(file: File, base: string, dirUri: string | null): Promise<SaveOutcome> {
  let dir: Directory | null = null;
  let target: File | null = null;
  if (dirUri) {
    try {
      dir = new Directory(dirUri);
      target = dir.createFile(base, PDF);
    } catch {
      dir = null; // the folder was removed or its permission revoked: ask again
    }
  }
  if (!target) {
    try {
      dir = await Directory.pickDirectoryAsync();
    } catch {
      return { kind: 'cancelled' };
    }
    if (!dir) return { kind: 'cancelled' };
    try {
      target = dir.createFile(base, PDF);
    } catch {
      throw new CertFileError('failed');
    }
  }
  try {
    target.write(await file.bytes());
  } catch {
    try { target.delete(); } catch { /* nothing left to tidy */ }
    throw new CertFileError('failed');
  }
  return { kind: 'saved', folder: dir?.name ?? null, dirUri: dir?.uri ?? null };
}

async function share(file: File, title: string): Promise<SaveOutcome> {
  if (!(await Sharing.isAvailableAsync())) throw new CertFileError('no_share');
  await Sharing.shareAsync(file.uri, { mimeType: PDF, UTI: 'com.adobe.pdf', dialogTitle: title });
  return { kind: 'shared' };
}

/** Save as PDF: a folder on Android; the share sheet's Save to Files on iPhone. */
export async function savePdf(o: { key: string; html: string; base: string; title: string; dirUri: string | null }): Promise<SaveOutcome> {
  const file = await makePdf(o.key, o.html, o.base);
  return Platform.OS === 'android' ? saveToFolder(file, o.base, o.dirUri) : share(file, o.title);
}

export async function sharePdf(o: { key: string; html: string; base: string; title: string }): Promise<SaveOutcome> {
  return share(await makePdf(o.key, o.html, o.base), o.title);
}

export async function printPage(html: string): Promise<SaveOutcome> {
  try {
    await Print.printAsync({ html, orientation: Print.Orientation.landscape });
    return { kind: 'printed' };
  } catch {
    throw new CertFileError('failed');
  }
}

/** Whether this phone can share and print (the buttons show only when it can). */
export const canShareFiles = true;
export const canPrint = true;
