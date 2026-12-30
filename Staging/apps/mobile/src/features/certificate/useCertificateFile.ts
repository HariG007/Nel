import { useCallback, useEffect, useRef, useState } from 'react';
import { certificateFileBase, type Certificate, type Locale } from '@nel/shared';
import { CertFileError, printPage, savePdf, sharePdf, type SaveOutcome } from '../../lib/certFiles';
import { useT } from '../../lib/i18n';
import { successFeedback, tapFeedback } from '../../lib/haptics';
import { usePrefs, useToast } from '../../state/prefs';

export type CertAction = 'save' | 'share' | 'print';

/**
 * Save as PDF, Share and Print for one certificate (S47b). One action at a time (a second tap while one runs does
 * nothing); cancelling a picker or share sheet is quiet; a saved, shared or printed certificate loses its New mark
 * and its nudge. The PDF is made once per language and reused.
 */
export function useCertificateFile(c: Certificate, lang: Locale, html: string | null, withFonts: boolean) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const markCert = usePrefs((s) => s.markCert);
  const setCertDir = usePrefs((s) => s.setCertDir);
  const toast = useToast((s) => s.show);
  const [busy, setBusy] = useState<CertAction | null>(null);
  const running = useRef(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const base = `${certificateFileBase(c)}${lang === 'en' ? '' : `-${lang}`}`;
  const key = `${c.id}:${lang}:${withFonts ? 'f' : 's'}`;

  const run = useCallback(async (kind: CertAction) => {
    if (running.current || !html) return;
    running.current = true;
    setBusy(kind);
    tapFeedback('light', lite);
    const title = t('cert.doc.title');
    try {
      const out: SaveOutcome = kind === 'save'
        ? await savePdf({ key, html, base, title, dirUri: usePrefs.getState().certDir })
        : kind === 'share' ? await sharePdf({ key, html, base, title }) : await printPage(html);
      if (out.kind === 'cancelled') return;
      markCert(c.id, 'saved');
      if (out.kind === 'saved') {
        if (out.dirUri) setCertDir(out.dirUri);
        successFeedback(lite);
        toast(out.folder ? t('cert.saved', { folder: out.folder }) : t('cert.savedPlain'), 'done');
      }
    } catch (e) {
      toast(e instanceof CertFileError && e.reason === 'no_share' ? t('cert.noShare') : t('cert.failed'), 'problem');
    } finally {
      running.current = false;
      if (alive.current) setBusy(null);
    }
  }, [html, key, base, c.id, lite, markCert, setCertDir, t, toast]);

  return { busy, save: () => run('save'), share: () => run('share'), print: () => run('print') };
}
