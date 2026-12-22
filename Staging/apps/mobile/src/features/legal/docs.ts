import type { LegalDoc } from '@nel/shared';
import type { IconName } from '../../ui';

export const DOC_ICON: Record<LegalDoc, IconName> = {
  privacy: 'lock-closed-outline', terms: 'document-text-outline', guidelines: 'people-outline',
  credits: 'wallet-outline', safety: 'shield-checkmark', notices: 'info-outline',
};
