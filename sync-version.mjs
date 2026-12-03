import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

// package.json 是唯一版本来源。每个标记必须且只能匹配一次，防止静默漏改。
export const VERSION_TARGETS = [
  {
    file: 'index.html',
    markers: [
      /(<title>X Media Downloader · 推特媒体下载器 v)\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?(<\/title>)/,
      /(<span class="brand-version">v)\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?(<\/span>)/,
      /(<p>X Media Downloader · v)\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?(<\/p>)/,
    ],
  },
  {
    file: 'sw.js',
    markers: [
      /(const CACHE_VERSION = 'xmd-v)\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?(';)/,
    ],
  },
  {
    file: 'README.md',
    markers: [
      /(> \*\*Fork 版本：v)\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?(\*\*)/,
    ],
  },
];

export function syncContent(content, version, markers, file = 'inline') {
  let output = content;
  for (const marker of markers) {
    const flags = marker.flags.includes('g') ? marker.flags : marker.flags + 'g';
    const matches = [...output.matchAll(new RegExp(marker.source, flags))];
    if (matches.length !== 1) {
      throw new Error(file + ': 版本标记应匹配 1 次，实际匹配 ' + matches.length + ' 次：' + marker.source);
    }
    output = output.replace(marker, '$1' + version + '$2');
  }
  return output;
}

export function syncVersions({ root = ROOT, version, write = true } = {}) {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const nextVersion = version ?? manifest.version;
  if (!SEMVER.test(nextVersion)) {
    throw new Error('package.json version 不是有效 SemVer：' + nextVersion);
  }

  const files = VERSION_TARGETS.map(target => {
    const path = join(root, target.file);
    const before = readFileSync(path, 'utf8');
    const after = syncContent(before, nextVersion, target.markers, target.file);
    const changed = before !== after;
    if (write && changed) writeFileSync(path, after, 'utf8');
    return { file: target.file, changed };
  });
  return { version: nextVersion, files };
}

function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--check')) {
    console.error('用法：node sync-version.mjs [--check]');
    process.exitCode = 2;
    return;
  }
  const check = args.includes('--check');
  try {
    const result = syncVersions({ write: !check });
    const changed = result.files.filter(file => file.changed);
    if (check && changed.length) {
      console.error('版本号未同步（package.json = ' + result.version + '）：');
      for (const file of changed) console.error('- ' + file.file);
      console.error('请运行 npm run version:sync');
      process.exitCode = 1;
      return;
    }
    console.log((check ? '版本号一致：v' : '已同步版本号：v') + result.version);
    for (const file of result.files) {
      console.log('- ' + file.file + (check || file.changed ? '' : '（无需修改）'));
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
