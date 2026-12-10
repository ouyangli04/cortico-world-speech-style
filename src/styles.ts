/**
 * 说话方式的「风格文件」：一个 .md = 一种说话方式。
 *
 * 文件格式（也写在 风格模板.md 里）：
 *   # 名字            ← 第一行一级标题，作为显示名（没有就用文件名）
 *   > 一句话用途      ← 标题后的第一行引用，给下拉和 style_list 看
 *   正文             ← 其余全部原样返回给助手
 *
 * 以 `_` 开头的文件（比如 `_active.json`）不算风格。
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export type StyleSource = 'preset' | 'custom';

export interface StyleFile {
  /** 文件名去掉 .md，也就是风格名（下拉里显示的值）。 */
  name: string;
  /** 文件里的一级标题；没有就用文件名。 */
  title: string;
  /** 标题后第一行 `>` 的说明，一句话。 */
  summary: string;
  /** 去掉标题和说明后的正文。 */
  body: string;
  bytes: number;
  /** 修改时间，ISO 字符串。 */
  updated: string;
  /** 包内预设，还是设置里指定的自定文件夹。 */
  source: StyleSource;
}

/** `_active.json` 里记的是「现在用哪一份」，给人和调试看；真正的选择存在 config.json。 */
export interface ActiveRecord {
  name: string;
  at: string;
}

const ACTIVE_FILE = '_active.json';

function parse(name: string, raw: string, bytes: number, updated: string, source: StyleSource): StyleFile {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  let title = name;
  let summary = '';
  let i = 0;
  // 允许文件开头有空行；标题必须是第一个非空行。
  while (i < lines.length && lines[i]!.trim() === '') i++;
  if (i < lines.length && /^#\s+/.test(lines[i]!)) {
    title = lines[i]!.replace(/^#\s+/, '').trim() || name;
    i++;
    // 标题和正文之间允许空行；第一行引用当一句话说明。
    let j = i;
    while (j < lines.length && lines[j]!.trim() === '') j++;
    if (j < lines.length && /^>\s?/.test(lines[j]!)) {
      summary = lines[j]!.replace(/^>\s?/, '').trim();
      i = j + 1;
    }
  }
  const body = lines.slice(i).join('\n').replace(/^\n+/, '').trim();
  return { name, title, summary, body, bytes, updated, source };
}

/** 扫目录里的 *.md，按名字排好（中文按本地排序）。目录不存在就返回空表。 */
export function listStyles(dir: string, source: StyleSource = 'preset'): StyleFile[] {
  if (!dir || !existsSync(dir)) return [];
  let entries: string[] = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  const out: StyleFile[] = [];
  for (const file of entries) {
    if (!/\.md$/i.test(file) || file.startsWith('_')) continue;
    const full = join(dir, file);
    let raw = '';
    let stat: { size: number; mtime: Date };
    try {
      stat = statSync(full);
      if (!stat.isFile()) continue;
      raw = readFileSync(full, 'utf8');
    } catch {
      continue;
    }
    out.push(parse(file.slice(0, -3), raw, stat.size, stat.mtime.toISOString(), source));
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
}

/**
 * 合并包内预设和自定目录：同名时自定覆盖预设，预设那份不出现。
 * 名字比较不区分大小写；返回的顺序仍是按显示名排序。
 */
export function mergeStyles(presetDir: string, customDir: string | null): StyleFile[] {
  const byName = new Map<string, StyleFile>();
  for (const file of listStyles(presetDir, 'preset')) {
    byName.set(file.name.toLowerCase(), file);
  }
  if (customDir) {
    for (const file of listStyles(customDir, 'custom')) {
      byName.set(file.name.toLowerCase(), file);
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh'));
}

/** 按名字找一份；允许带 `.md`，大小写不同也认（合并表里同名已被自定覆盖）。 */
export function matchStyle(all: StyleFile[], asked: string): StyleFile | null {
  const name = asked.trim().replace(/\.md$/i, '');
  if (name === '') return null;
  return all.find((s) => s.name === name)
    ?? all.find((s) => s.name.toLowerCase() === name.toLowerCase())
    ?? null;
}

/** 从合并后的两处目录里读一份；读正文和 style_list 用同一张表。 */
export function readStyle(presetDir: string, customDir: string | null, name: string): StyleFile | null {
  return matchStyle(mergeStyles(presetDir, customDir), name);
}

export function readActive(dir: string): ActiveRecord | null {
  const file = join(dir, ACTIVE_FILE);
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<ActiveRecord>;
    if (typeof raw.name === 'string' && raw.name.trim() !== '') {
      return { name: raw.name.trim(), at: typeof raw.at === 'string' ? raw.at : '' };
    }
  } catch {
    /* 没有文件、坏文件都当作没选 */
  }
  return null;
}

/** name 为空 = 清掉记录（写 `{}`，不删文件，避免只读目录报错）。 */
export function writeActive(dir: string, name: string | null, at: string): void {
  const file = join(dir, ACTIVE_FILE);
  if (!name) {
    if (existsSync(file)) writeFileSync(file, '{}\n', 'utf8');
    return;
  }
  writeFileSync(file, `${JSON.stringify({ name, at }, null, 2)}\n`, 'utf8');
}

/** 截断长正文：风格文件太长会挤占上下文、也费钱。 */
export function clip(text: string, maxChars: number): { text: string; clipped: boolean } {
  const max = Math.max(200, Math.min(12000, Math.round(maxChars)));
  if (text.length <= max) return { text, clipped: false };
  return {
    text: `${text.slice(0, max).trimEnd()}\n\n（这份风格有 ${text.length} 字，超过上限 ${max} 字，这里只取了前 ${max} 字；要全文可把设置里的「返回上限」调大。）`,
    clipped: true,
  };
}

/** 正文里的口头禅占位符；设置里有值就替换，留空就整行删掉。 */
export const CATCHPHRASE_PLACEHOLDER = '{{catchphrase}}';

/** 文件自己在 `## 口癖` / `## 口头禅` 一节写了内容：这一节存在且非空，就听文件的。 */
function hasFileCatchphrase(text: string): boolean {
  let inSection = false;
  for (const line of text.split('\n')) {
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      inSection = /口癖|口头禅/.test(heading[1]!);
      continue;
    }
    if (inSection && line.trim() !== '') return true;
  }
  return false;
}

/**
 * 返回正文前处理占位符：
 * - 正文有占位符：填了替换；留空删掉带占位符的整行。
 * - 正文没占位符：原样返回；要不要补行由 catchphraseSuffix 决定。
 */
export function renderCatchphrase(text: string, raw: string): string {
  if (!text.includes(CATCHPHRASE_PLACEHOLDER)) return text;
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (value !== '') return text.split(CATCHPHRASE_PLACEHOLDER).join(value);
  return text.split('\n').filter((line) => !line.includes(CATCHPHRASE_PLACEHOLDER)).join('\n');
}

/**
 * 没占位符、文件也没写口癖节、设置又有值：返回要补在正文末尾的一行。
 * 由调用方在截断之后追加，避免超长正文把补的行截掉。
 */
export function catchphraseSuffix(text: string, raw: string): string {
  if (text.includes(CATCHPHRASE_PLACEHOLDER)) return '';
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (value === '' || hasFileCatchphrase(text)) return '';
  return `口头禅：${value}`;
}
