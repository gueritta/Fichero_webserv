import type { MarkdownStyleConfig, MdBlockNode } from '../types';
import { blocksToSafeHtml, escapeHtml, extractPlainTextFromInline } from '../parser';

export const MAX_MD_FILE_BYTES = 2 * 1024 * 1024; // 2 MB limit
export const ALLOWED_MD_EXTS = ['.md', '.txt'];

const safeNum = (v: unknown, fallback: number, min: number, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const safeBorderStyle = (v: string) =>
  ['solid', 'dashed', 'dotted', 'double', 'none'].includes(v) ? v : 'none';

const safeAlign = (v: string) =>
  ['left', 'center', 'right', 'justify'].includes(v) ? v : 'left';

const safeCssColor = (v: string, fallback: string) =>
  /^(#[0-9a-fA-F]{3,8}|transparent|rgba?\([\d\s.,%]+\))$/.test((v || '').trim()) ? v.trim() : fallback;

const safeFont = (v: string) => escapeHtml(String(v || 'system-ui').replace(/["'\\;{}<>]/g, ''));

export function buildStyledMarkdownHtml(
  blocks: MdBlockNode[],
  styleConfig: MarkdownStyleConfig
): string {
  const bodyHtml = blocksToSafeHtml(blocks);
  const c = styleConfig.container;
  const h1 = styleConfig.elements.h1;
  const body = styleConfig.elements.body;
  const bq = styleConfig.elements.blockquote;
  const code = styleConfig.elements.code;
  const borderStyle = safeBorderStyle(c.borderStyle);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Styled Markdown Export</title>
<style>
  body { margin: 0; padding: 32px 16px; background: #111214; font-family: "${safeFont(c.baseFontFamily)}", system-ui, sans-serif; }
  article { max-width: ${safeNum(c.maxWidth, 720, 280, 1400)}px; margin: 0 auto; padding: ${safeNum(c.paddingY, 32, 0, 160)}px ${safeNum(c.paddingX, 32, 0, 160)}px; background: ${safeCssColor(c.backgroundColor, '#ffffff')}; border: ${borderStyle === 'none' ? 'none' : `${safeNum(c.borderWidth, 1, 0, 16)}px ${borderStyle} ${safeCssColor(c.borderColor, '#d0d7de')}`}; border-radius: ${safeNum(c.borderRadius, 8, 0, 64)}px; color: ${safeCssColor(body.color, '#18181b')}; }
  h1 { font-size: ${safeNum(h1.fontSize, 28, 10, 96)}px; font-weight: ${safeNum(h1.fontWeight, 700, 100, 900)}; color: ${safeCssColor(h1.color, '#111214')}; text-align: ${safeAlign(h1.textAlign)}; }
  p { font-size: ${safeNum(body.fontSize, 15, 10, 48)}px; line-height: ${safeNum(body.lineHeight, 1.6, 1, 3)}; margin-bottom: ${safeNum(c.paragraphGap, 14, 0, 64)}px; }
  blockquote { border-left: ${safeNum(bq.accentWidth, 3, 0, 16)}px solid ${safeCssColor(bq.accentColor, '#e85d2a')}; padding: ${safeNum(bq.paddingY, 10, 0, 64)}px ${safeNum(bq.paddingX, 14, 0, 64)}px; background: ${safeCssColor(bq.backgroundColor, 'transparent')}; color: ${safeCssColor(bq.color, '#3f3f46')}; margin: ${safeNum(bq.marginTop, 14, 0, 64)}px 0; }
  pre { background: ${safeCssColor(code.backgroundColor, '#17181c')}; color: ${safeCssColor(code.color, '#eceef2')}; padding: ${safeNum(code.paddingY, 12, 0, 64)}px ${safeNum(code.paddingX, 14, 0, 64)}px; border-radius: ${safeNum(code.borderRadius, 6, 0, 32)}px; overflow-x: auto; font-size: ${safeNum(code.fontSize, 13, 10, 32)}px; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0; }
  th, td { border: 1px solid #d0d7de; padding: 8px 10px; }
</style>
</head>
<body><article>${bodyHtml}</article></body>
</html>`;
}

export function extractLabelLinesFromBlocks(blocks: MdBlockNode[], maxLines = 4): string[] {
  const lines: string[] = [];
  for (const b of blocks) {
    if (b.type === 'heading') lines.push(extractPlainTextFromInline(b.children));
    else if (b.type === 'paragraph') lines.push(extractPlainTextFromInline(b.children).slice(0, 80));
    else if (b.type === 'list') {
      b.items.slice(0, 3).forEach((it) => lines.push(`• ${extractPlainTextFromInline(it).slice(0, 48)}`));
    }
    if (lines.length >= maxLines) break;
  }
  return lines;
}
