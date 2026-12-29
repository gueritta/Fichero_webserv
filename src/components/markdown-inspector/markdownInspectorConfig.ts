import type { ElementDecoration, StyleTargetKey } from '../../markdown/types';

export const SUB_ELEMENT_ROLES: Array<Exclude<StyleTargetKey, 'container'>> = [
  'h1',
  'h2',
  'h3',
  'body',
  'table',
  'list',
  'blockquote',
  'code',
  'hr',
  'h4',
  'h5',
  'h6',
];

export const ROLE_DISPLAY: Record<StyleTargetKey, string> = {
  container: 'Page / Container',
  h1: 'H1 · Title',
  h2: 'H2 · Heading',
  h3: 'H3 · Subheading',
  h4: 'H4',
  h5: 'H5',
  h6: 'H6',
  body: 'Paragraph',
  table: 'Table',
  list: 'List',
  blockquote: 'Blockquote',
  code: 'Code Block',
  hr: 'Horizontal Rule (HR)',
  link: 'Link',
};

export const MAX_MD_BYTES = 2 * 1024 * 1024;

export function countActiveDecorations(d: ElementDecoration): number {
  return [
    d.invert,
    d.background.enabled,
    d.border.enabled,
    d.barLeft.enabled,
    d.barRight.enabled,
    d.barBefore.enabled,
    d.barAfter.enabled,
  ].filter(Boolean).length;
}
