// Android Auto Backup for the streak journal (founder, 29 Dec 2026).
//
// Daily snaps live only on the phone, in the app's private documents folder (filesDir/journal). Auto Backup copies
// an app's files to the person's own Google account, free, but it stops backing up an app entirely past 25 MB.
// So these rules back up only what keeps a journal whole after a new phone or a reinstall:
//   - journal/index.json   which day each photo is
//   - journal/thumbs/      the 400 px copies (about 30 KB each)
//   - the app's settings database (language, Large text, Lite mode)
// and leave out journal/photos/ (the 1080 px copies), the cache and everything else. Sign-in tokens live in the
// Android Keystore and are never backed up. Runs at prebuild (EAS builds); Expo Go keeps its own backup settings.
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const RULES = 'nel_backup_rules';
const EXTRACTION = 'nel_data_extraction_rules';

const include = [
  '<include domain="file" path="journal/index.json" />',
  '<include domain="file" path="journal/thumbs/" />',
  '<include domain="database" path="RKStorage" />',
];
const exclude = ['<exclude domain="file" path="journal/photos/" />'];

// Android 11 and earlier.
const fullBackupContent = `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
  ${[...include, ...exclude].join('\n  ')}
</full-backup-content>
`;

// Android 12 and later: cloud backup with these rules; device-to-device transfer takes the same set.
const dataExtraction = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
    ${[...include, ...exclude].join('\n    ')}
  </cloud-backup>
  <device-transfer>
    ${[...include, ...exclude].join('\n    ')}
  </device-transfer>
</data-extraction-rules>
`;

function withRulesFiles(config) {
  return withDangerousMod(config, ['android', async (cfg) => {
    const dir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${RULES}.xml`), fullBackupContent);
    fs.writeFileSync(path.join(dir, `${EXTRACTION}.xml`), dataExtraction);
    return cfg;
  }]);
}

function withManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application && cfg.modResults.manifest.application[0];
    if (app) {
      app.$['android:allowBackup'] = 'true';
      app.$['android:fullBackupContent'] = `@xml/${RULES}`;
      app.$['android:dataExtractionRules'] = `@xml/${EXTRACTION}`;
    }
    return cfg;
  });
}

module.exports = function withJournalBackup(config) {
  return withManifest(withRulesFiles(config));
};
