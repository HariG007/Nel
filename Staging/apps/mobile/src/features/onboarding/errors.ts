import type { ServiceFailure } from '../../services';
import type { useT } from '../../lib/i18n';

type T = ReturnType<typeof useT>;

/** Sign-in errors in the person's language. Falls back to the service message (English) for rare cases. */
export function otpErrorText(f: ServiceFailure, t: T): string {
  if (f.kind === 'offline' || f.kind === 'network') return t('err.offline');
  switch (f.code) {
    case 'phone_invalid':
      return t('onb.phone.invalid');
    case 'otp_expired':
      return t('onb.otp.expired');
    case 'otp_locked':
      return t('onb.otp.lockedBody');
    case 'resend_wait':
    case 'otp_wrong':
    case 'otp_format':
      return f.message;
    default:
      return f.kind === 'server' ? t('err.generic') : f.message;
  }
}
