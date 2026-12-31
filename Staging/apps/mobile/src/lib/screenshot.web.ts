/** The web preview has no screenshot module: the page says to use the device's own screenshot. */
export type ShotOutcome = 'shared' | 'unsupported' | 'failed' | 'busy';

export async function shareScreenshot(_target: unknown, _title: string): Promise<ShotOutcome> {
  return 'unsupported';
}
