// Assembles a runnable Mingle in out/. Add --run to launch it, --check to test it (in out-check/)
// or --installer to make an installer (in out-release/).
// Electron only reports isPackaged when its binary isn't called "electron", and
// Signal uses its staging servers when unpackaged, so the binary gets renamed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const NAME = 'mingle';
const root = path.join(import.meta.dirname, '..');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
// Checks get their own folder, so they can't disturb a Mingle that's open.
const installer = process.argv.includes('--installer');
const outDir = path.join(root, process.argv.includes('--check') ? 'out-check' : installer ? 'out-installer' : 'out');
const dist = path.join(root, 'node_modules/electron/dist');
if (fs.existsSync(outDir)) {
  // Windows refuses to rename a folder that's in use, which stops us deleting half of it.
  const old = `${outDir}-old`;
  try {
    fs.rmSync(old, { recursive: true, force: true });
    fs.renameSync(outDir, old);
  } catch (error) {
    console.error(`Could not replace ${outDir}. Close Mingle first, then try again. (${error.code})`);
    process.exit(1);
  }
  fs.rmSync(old, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

// Windows shows the program's own icon and name in the taskbar and Task Manager.
async function brandExe(file) {
  const { NtExecutable, NtExecutableResource, Data, Resource } = await import('resedit');
  const exe = NtExecutable.from(fs.readFileSync(file), { ignoreCert: true });
  const res = NtExecutableResource.from(exe);
  const { icons } = Data.IconFile.from(fs.readFileSync(path.join(root, 'src/brand/icon.ico')));
  for (const { id, lang } of Resource.IconGroupEntry.fromEntries(res.entries))
    Resource.IconGroupEntry.replaceIconsForResource(res.entries, id, lang, icons.map(({ data }) => data));
  const [info] = Resource.VersionInfo.fromEntries(res.entries);
  for (const lang of info.getAllLanguagesForStringValues())
    info.setStringValues(lang, { CompanyName: 'Freddie Yershon', FileDescription: 'Mingle', ProductName: 'Mingle', InternalName: NAME, OriginalFilename: `${NAME}.exe` });
  info.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(file, Buffer.from(exe.generate()));
}

// Signs the app with a Developer ID and hardened runtime when MINGLE_CODESIGN_IDENTITY is set,
// otherwise ad hoc so Apple Silicon will run it.
function signMac(bundle) {
  const identity = process.env.MINGLE_CODESIGN_IDENTITY;
  if (!identity) {
    // Editing the bundle breaks its signature, and Apple Silicon refuses unsigned code.
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', bundle]);
    return;
  }
  const entitlements = path.join(root, 'scripts/entitlements.plist');
  const base = ['--force', '--timestamp', '--options', 'runtime', '--sign', identity];
  if (process.env.MINGLE_CODESIGN_KEYCHAIN) base.push('--keychain', process.env.MINGLE_CODESIGN_KEYCHAIN);
  const sign = (target, extra = []) => execFileSync('codesign', [...base, ...extra, target], { stdio: 'inherit' });
  const frameworks = path.join(bundle, 'Contents/Frameworks');
  for (const name of fs.readdirSync(frameworks)) {
    if (name.endsWith('.app')) sign(path.join(frameworks, name), ['--entitlements', entitlements]);
  }
  for (const name of fs.readdirSync(frameworks)) {
    if (!name.endsWith('.framework')) continue;
    const framework = path.join(frameworks, name);
    for (const folder of ['Helpers', 'Libraries']) {
      const nested = path.join(framework, 'Versions/A', folder);
      if (!fs.existsSync(nested)) continue;
      for (const file of fs.readdirSync(nested)) {
        if (folder === 'Helpers' || file.endsWith('.dylib')) sign(path.join(nested, file));
      }
    }
    sign(framework);
  }
  sign(bundle, ['--entitlements', entitlements]);
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', bundle], { stdio: 'inherit' });
}

function notaryCredentials() {
  if (process.env.MINGLE_NOTARY_KEY_PATH)
    return ['--key', process.env.MINGLE_NOTARY_KEY_PATH, '--key-id', process.env.MINGLE_NOTARY_KEY_ID, '--issuer', process.env.MINGLE_NOTARY_ISSUER];
  if (process.env.MINGLE_NOTARY_APPLE_ID)
    return ['--apple-id', process.env.MINGLE_NOTARY_APPLE_ID, '--team-id', process.env.MINGLE_NOTARY_TEAM_ID, '--password', process.env.MINGLE_NOTARY_PASSWORD];
  return null;
}

// Submits a signed file to Apple, then staples the ticket to `staple` (the file itself, or an app after submitting its zip).
function notarize(file, staple) {
  const credentials = process.env.MINGLE_CODESIGN_IDENTITY && notaryCredentials();
  if (!credentials) return false;
  console.log(`[mingle] notarising ${path.basename(file)} (this can take a few minutes)...`);
  execFileSync('xcrun', ['notarytool', 'submit', file, ...credentials, '--wait'], { stdio: 'inherit' });
  if (staple) execFileSync('xcrun', ['stapler', 'staple', staple], { stdio: 'inherit' });
  return true;
}

let resources;
let binary;
if (process.platform === 'darwin') {
  const bundle = path.join(outDir, `${NAME}.app`);
  fs.mkdirSync(outDir, { recursive: true });
  execFileSync('cp', ['-R', path.join(dist, 'Electron.app'), bundle]);
  binary = path.join(bundle, 'Contents/MacOS', NAME);
  fs.renameSync(path.join(bundle, 'Contents/MacOS/Electron'), binary);
  const plist = path.join(bundle, 'Contents/Info.plist');
  const set = (key, value) => execFileSync('plutil', ['-replace', key, '-string', value, plist]);
  set('CFBundleExecutable', NAME);
  set('CFBundleIdentifier', 'dev.mingle.app');
  set('CFBundleName', 'Mingle');
  set('CFBundleDisplayName', 'Mingle');
  set('CFBundleIconFile', 'mingle.icns');
  set('CFBundleShortVersionString', version);
  set('CFBundleVersion', version);
  set('LSApplicationCategoryType', 'public.app-category.social-networking');
  resources = path.join(bundle, 'Contents/Resources');
  fs.copyFileSync(path.join(root, 'src/brand/icon.icns'), path.join(resources, 'mingle.icns'));
} else {
  fs.cpSync(dist, outDir, { recursive: true });
  const ext = process.platform === 'win32' ? '.exe' : '';
  binary = path.join(outDir, NAME + ext);
  fs.renameSync(path.join(outDir, `electron${ext}`), binary);
  if (ext) await brandExe(binary);
  resources = path.join(outDir, 'resources');
}

const app = path.join(resources, 'app');
fs.mkdirSync(app, { recursive: true });
fs.cpSync(path.join(root, 'src'), app, { recursive: true });
fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: NAME, version, main: 'main.cjs' }));

if (process.platform === 'darwin') signMac(path.join(outDir, `${NAME}.app`));
console.log(`Built ${binary}`);

if (installer) {
  const release = path.join(root, 'out-release');
  fs.mkdirSync(release, { recursive: true });
  if (process.platform === 'win32') {
    const out = path.join(release, `Mingle-Setup-${version}.exe`);
    const makensis = process.env.MAKENSIS ?? path.join(process.env['ProgramFiles(x86)'], 'NSIS/makensis.exe');
    if (!fs.existsSync(makensis)) throw new Error('Install NSIS first: https://nsis.sourceforge.io');
    execFileSync(makensis, ['/V2', '/WX', `/DVERSION=${version}`, `/DSOURCE=${outDir}`, `/DOUT=${out}`, ...(process.env.FAST_INSTALLER ? ['/DFAST'] : []), path.join(root, 'installer/windows.nsi')], { stdio: 'inherit' });
    console.log(`Built ${out}`);
  } else if (process.platform === 'darwin') {
    const out = path.join(release, `Mingle-${version}-${process.arch}.dmg`);
    const finalApp = path.join(outDir, 'Mingle.app');
    fs.renameSync(path.join(outDir, `${NAME}.app`), finalApp);
    if (process.env.MINGLE_CODESIGN_IDENTITY && notaryCredentials()) {
      const zip = path.join(os.tmpdir(), `mingle-notarize-${process.pid}.zip`);
      execFileSync('ditto', ['-c', '-k', '--keepParent', finalApp, zip]);
      try {
        notarize(zip, finalApp);
      } finally {
        fs.rmSync(zip, { force: true });
      }
    }
    fs.symlinkSync('/Applications', path.join(outDir, 'Applications'));
    execFileSync('hdiutil', ['create', '-volname', 'Mingle', '-srcfolder', outDir, '-format', 'UDZO', '-ov', out], { stdio: 'inherit' });
    if (process.env.MINGLE_CODESIGN_IDENTITY) {
      const base = ['--force', '--timestamp', '--sign', process.env.MINGLE_CODESIGN_IDENTITY];
      if (process.env.MINGLE_CODESIGN_KEYCHAIN) base.push('--keychain', process.env.MINGLE_CODESIGN_KEYCHAIN);
      execFileSync('codesign', [...base, out], { stdio: 'inherit' });
      notarize(out, out);
    }
    console.log(`Built ${out}`);
  } else throw new Error('Installers can only be made on Windows and Mac');
}
if (process.argv.includes('--check')) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'mingle-check-'));
  const check = (env) => spawnSync(binary, { stdio: 'inherit', timeout: 60_000, env: { ...process.env, MINGLE_CHECK: profile, ...env } }).status;
  let status = check();
  if (status === 0) {
    // Then pretend Signal had an update Mingle can't use. It should run its saved copy instead.
    const broken = path.join(profile, 'broken-signal');
    fs.mkdirSync(path.join(broken, 'bundles'), { recursive: true });
    fs.writeFileSync(path.join(broken, 'package.json'), '{"version":"99.0.0"}');
    fs.writeFileSync(path.join(broken, 'bundles/main.js'), '');
    status = check({ MINGLE_SIGNAL_ASAR: broken, MINGLE_CHECK_COPY: '1' });
    console.log(`[mingle] saved copy check ${status === 0 ? 'passed' : 'FAILED'}`);
  }
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  process.exit(status ?? 1);
}
if (process.argv.includes('--run')) {
  const args = process.argv.slice(process.argv.indexOf('--run') + 1);
  process.exit(spawnSync(binary, args, { stdio: 'inherit' }).status ?? 1);
}
