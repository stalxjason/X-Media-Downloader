import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { syncContent, syncVersions, VERSION_TARGETS } from '../sync-version.mjs';

describe('版本号统一同步', () => {
  test('仓库所有发布文件与 package.json 一致', () => {
    const result = syncVersions({ write: false });
    expect(result.files.filter(file => file.changed).map(file => file.file)).toEqual([]);
  });

  test('同步器覆盖标题、品牌、页脚、README 与 SW 缓存五处标记', () => {
    for (const target of VERSION_TARGETS) {
      const before = readFileSync(new URL('../' + target.file, import.meta.url), 'utf8');
      const after = syncContent(before, '9.8.7', target.markers, target.file);
      expect(after).not.toBe(before);
      expect(after).toContain('9.8.7');
    }
  });

  test('版本标记丢失时明确失败而不是静默跳过', () => {
    expect(() => syncContent('missing marker', '3.4.4', VERSION_TARGETS[0].markers, 'bad.html'))
      .toThrow(/版本标记应匹配 1 次/);
  });
});
