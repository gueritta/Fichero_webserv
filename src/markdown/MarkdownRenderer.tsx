import React from 'react';
import type {
  BlockStyleOverride,
  ElementStyleRule,
  InlineNode,
  MarkdownStyleConfig,
  MdBlockNode,
  StyleTargetKey,
} from './types';
import { buildMarkdownCssVars, greyToHex, resolveBorderSides, resolveElementDecoration, ruleToInlineStyle } from './themes';
import type { ElementDecoration, RuleDecorationStyle } from './types';

interface MarkdownRendererProps {
  blocks: MdBlockNode[];
  styleConfig: MarkdownStyleConfig;
  blockOverrides: Record<string, BlockStyleOverride>;
  selectedBlockId: string | null;
  onSelectBlock?: (blockId: string, elementKey: Exclude<StyleTargetKey, 'container'>) => void;
}

export function blockToStyleKey(block: MdBlockNode): Exclude<StyleTargetKey, 'container'> {
  switch (block.type) {
    case 'heading':
      return `h${block.level}` as Exclude<StyleTargetKey, 'container'>;
    case 'paragraph':
      return 'body';
    case 'blockquote':
      return 'blockquote';
    case 'code_block':
      return 'code';
    case 'list':
      return 'list';
    case 'table':
      return 'table';
    case 'hr':
      return 'hr';
  }
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  blocks,
  styleConfig,
  blockOverrides,
  selectedBlockId,
  onSelectBlock,
}) => {
  const linkRule = styleConfig.elements.link;
  const codeRule = styleConfig.elements.code;

  const renderInline = (nodes: InlineNode[]): React.ReactNode =>
    nodes.map((node, idx) => {
      switch (node.type) {
        case 'text':
          return <React.Fragment key={idx}>{node.value}</React.Fragment>;
        case 'strong':
          return <strong key={idx} className="font-bold">{renderInline(node.children)}</strong>;
        case 'em':
          return <em key={idx} className="italic">{renderInline(node.children)}</em>;
        case 'code':
          return (
            <code
              key={idx}
              style={{
                fontFamily: `"${codeRule.fontFamily}", monospace`,
                fontSize: '0.88em',
                backgroundColor: codeRule.backgroundColor === 'transparent' ? 'rgba(128,128,128,0.14)' : codeRule.backgroundColor,
                color: codeRule.color,
                padding: '0.1em 0.35em',
                borderRadius: '4px',
              }}
            >
              {node.value}
            </code>
          );
        case 'link':
          if (node.blocked) {
            return (
              <span
                key={idx}
                title="Unsafe URL blocked"
                className="line-through opacity-60"
              >
                {renderInline(node.label)}
              </span>
            );
          }
          return (
            <a
              key={idx}
              href={node.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              style={{
                color: linkRule.color,
                fontWeight: linkRule.fontWeight,
                textDecoration: 'underline',
                textUnderlineOffset: '2px',
              }}
            >
              {renderInline(node.label)}
            </a>
          );
      }
    });

  const mergeRule = (
    baseKey: Exclude<StyleTargetKey, 'container'>,
    blockId: string
  ): ElementStyleRule => {
    const base = styleConfig.elements[baseKey];
    const override = blockOverrides[blockId];
    return override ? { ...base, ...override } : base;
  };

  const cssRuleStyle = (r: RuleDecorationStyle, horiz: boolean, invert: boolean): React.CSSProperties => {
    const color = invert && r.grey >= 50 ? '#ffffff' : greyToHex(r.grey);
    const w = Math.max(1, r.style === 'double' ? Math.max(3, r.widthDots) : r.widthDots);
    const borderType =
      r.style === 'dotted'
        ? 'dotted'
        : r.style === 'double'
          ? 'double'
          : r.style === 'dashed' || r.style === 'dash-dot' || r.style === 'scissors'
            ? 'dashed'
            : 'solid';
    if (horiz) {
      const spanW =
        r.span === 'custom'
          ? `${Math.max(10, Math.min(100, r.spanPercent ?? 60))}%`
          : r.span === 'content'
            ? 'fit-content'
            : '100%';
      const alignSelf =
        r.spanAlign === 'center' ? 'center' : r.spanAlign === 'right' ? 'flex-end' : 'flex-start';
      return {
        width: spanW,
        minWidth: r.span === 'content' ? '40%' : undefined,
        alignSelf,
        borderTop: `${w}px ${borderType} ${color}`,
      };
    }
    return {
      width: 0,
      alignSelf: 'stretch',
      borderLeft: `${w}px ${borderType} ${color}`,
      flexShrink: 0,
    };
  };

  const backgroundStyleForDeco = (deco: ElementDecoration): React.CSSProperties => {
    if (deco.invert) {
      return { backgroundColor: '#000000', color: '#ffffff' };
    }
    if (!deco.background.enabled) return {};
    const c = greyToHex(deco.background.grey);
    const pat = deco.background.pattern;
    if (pat === 'hatch-diag') {
      return {
        backgroundImage: `repeating-linear-gradient(-45deg, ${c} 0, ${c} 1px, transparent 1px, transparent 5px)`,
      };
    }
    if (pat === 'hatch-cross') {
      return {
        backgroundImage: `repeating-linear-gradient(45deg, ${c} 0, ${c} 1px, transparent 1px, transparent 6px), repeating-linear-gradient(-45deg, ${c} 0, ${c} 1px, transparent 1px, transparent 6px)`,
      };
    }
    if (pat === 'checkerboard') {
      return {
        backgroundImage: `linear-gradient(45deg, ${c} 25%, transparent 25%), linear-gradient(-45deg, ${c} 25%, transparent 25%), linear-gradient(45deg, transparent 75%, ${c} 75%), linear-gradient(-45deg, transparent 75%, ${c} 75%)`,
        backgroundSize: '8px 8px',
        backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
      };
    }
    if (pat === 'dots' || pat === 'dither-ordered') {
      return {
        backgroundImage: `radial-gradient(${c} 1px, transparent 1px)`,
        backgroundSize: '4px 4px',
      };
    }
    return { backgroundColor: c };
  };

  const decorateWrapperStyle = (deco: ElementDecoration, mmToPx = 6): React.CSSProperties => {
    const style: React.CSSProperties = {
      marginTop: `${Math.max(0, deco.marginMm.top * mmToPx)}px`,
      marginBottom: `${Math.max(0, deco.marginMm.bottom * mmToPx)}px`,
      paddingTop: `${Math.max(0, deco.paddingMm.top * mmToPx)}px`,
      paddingRight: `${Math.max(0, deco.paddingMm.right * mmToPx)}px`,
      paddingBottom: `${Math.max(0, deco.paddingMm.bottom * mmToPx)}px`,
      paddingLeft: `${Math.max(0, deco.paddingMm.left * mmToPx)}px`,
      ...backgroundStyleForDeco(deco),
    };
    if (deco.border.enabled) {
      const b = deco.border;
      const sides = resolveBorderSides(b.sides);
      const bw = b.style === 'double' ? Math.max(3, b.widthDots) : Math.max(1, b.widthDots);
      const bs =
        b.style === 'dotted'
          ? 'dotted'
          : b.style === 'double'
            ? 'double'
            : b.style === 'dashed' || b.style === 'dash-dot' || b.style === 'scissors'
              ? 'dashed'
              : 'solid';
      const bc = deco.invert && b.grey >= 50 ? '#ffffff' : greyToHex(b.grey);
      const val = `${bw}px ${bs} ${bc}`;
      style.borderTop = sides.top ? val : 'none';
      style.borderRight = sides.right ? val : 'none';
      style.borderBottom = sides.bottom ? val : 'none';
      style.borderLeft = sides.left ? val : 'none';
      if (b.cornerStyle === 'rounded') style.borderRadius = `${Math.max(0, b.radiusDots)}px`;
      if (b.cornerStyle === 'chamfer' && b.radiusDots > 0) {
        const r = Math.round(b.radiusDots);
        style.clipPath = `polygon(${r}px 0, calc(100% - ${r}px) 0, 100% ${r}px, 100% calc(100% - ${r}px), calc(100% - ${r}px) 100%, ${r}px 100%, 0 calc(100% - ${r}px), 0 ${r}px)`;
      }
    }
    return style;
  };

  const renderBlock = (block: MdBlockNode, isNested = false): React.ReactNode => {
    const key = blockToStyleKey(block);
    const merged = mergeRule(key, block.id);
    const hasExplicitDeco = Boolean(merged.decoration);
    const deco = hasExplicitDeco ? resolveElementDecoration(merged, key) : null;
    const inlineStyle = deco
      ? {
          ...ruleToInlineStyle(merged),
          border: 'none',
          backgroundColor: 'transparent',
          marginTop: 0,
          marginBottom: 0,
          paddingLeft: 0,
          paddingRight: 0,
          paddingTop: 0,
          paddingBottom: 0,
          color: deco.invert ? '#ffffff' : merged.color,
        }
      : ruleToInlineStyle(merged);
    const isSelected = selectedBlockId === block.id;
    const hasOverride = Boolean(blockOverrides[block.id] && Object.keys(blockOverrides[block.id]).length > 0);

    const wrapWithDeco = (node: React.ReactNode) => {
      if (!deco) return node;
      return (
        <div
          style={{
            ...decorateWrapperStyle(deco),
            display: 'flex',
            flexDirection: 'column',
            gap: 0,
          }}
        >
          {deco.barBefore.enabled && (
            <div style={{ ...cssRuleStyle(deco.barBefore, true, deco.invert), marginBottom: `${deco.barBefore.offsetDots}px` }} />
          )}
          <div style={{ display: 'flex', alignItems: 'stretch', width: '100%' }}>
            {deco.barLeft.enabled && (
              <div style={{ ...cssRuleStyle(deco.barLeft, false, deco.invert), marginRight: `${deco.barLeft.offsetDots}px` }} />
            )}
            <div style={{ flex: 1, minWidth: 0 }}>{node}</div>
            {deco.barRight.enabled && (
              <div style={{ ...cssRuleStyle(deco.barRight, false, deco.invert), marginLeft: `${deco.barRight.offsetDots}px` }} />
            )}
          </div>
          {deco.barAfter.enabled && (
            <div style={{ ...cssRuleStyle(deco.barAfter, true, deco.invert), marginTop: `${deco.barAfter.offsetDots}px` }} />
          )}
        </div>
      );
    };

    const selectableProps = onSelectBlock && !isNested
      ? {
          onClick: (e: React.MouseEvent) => {
            e.stopPropagation();
            onSelectBlock(block.id, key);
          },
          className: `relative cursor-pointer transition-shadow rounded-[2px] ${
            isSelected
              ? 'ring-2 ring-[#e85d2a] ring-offset-2 ring-offset-transparent'
              : 'hover:ring-1 hover:ring-[#e85d2a]/45'
          }`,
          'data-block-id': block.id,
          'data-override': hasOverride ? 'true' : undefined,
        }
      : {};

    const overrideBadge = !isNested && (isSelected || hasOverride) ? (
      <span
        className="absolute -top-2.5 right-1 px-1.5 py-0 rounded text-[9px] font-mono leading-4 pointer-events-none select-none z-10"
        style={{
          backgroundColor: isSelected ? '#e85d2a' : '#262932',
          color: '#ffffff',
        }}
      >
        {key.toUpperCase()}{hasOverride ? ' · custom' : ''}
      </span>
    ) : null;

    if (block.type === 'heading') {
      const Tag = (`h${block.level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6');
      return (
        <div key={block.id} {...selectableProps}>
          {overrideBadge}
          {wrapWithDeco(
            <Tag style={{ ...inlineStyle, marginTop: isNested ? 0 : inlineStyle.marginTop }}>
              {renderInline(block.children)}
            </Tag>
          )}
        </div>
      );
    }

    if (block.type === 'paragraph') {
      return (
        <div key={block.id} {...selectableProps}>
          {overrideBadge}
          {wrapWithDeco(<p style={inlineStyle}>{renderInline(block.children)}</p>)}
        </div>
      );
    }

    if (block.type === 'blockquote') {
      return (
        <div key={block.id} {...selectableProps}>
          {overrideBadge}
          {wrapWithDeco(
            <blockquote style={inlineStyle}>
              {block.children.map((child) => renderBlock(child, true))}
            </blockquote>
          )}
        </div>
      );
    }

    if (block.type === 'list') {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <div key={block.id} {...selectableProps}>
          {overrideBadge}
          {wrapWithDeco(
            <ListTag
              style={{
                ...inlineStyle,
                listStyleType: block.ordered ? 'decimal' : 'disc',
                listStylePosition: 'outside',
                paddingLeft: `${deco ? 18 : Math.max(18, merged.paddingX)}px`,
              }}
            >
              {block.items.map((item, idx) => (
                <li key={idx} style={{ marginBottom: `${Math.max(3, styleConfig.container.paragraphGap * 0.3)}px` }}>
                  {renderInline(item)}
                </li>
              ))}
            </ListTag>
          )}
        </div>
      );
    }

    if (block.type === 'code_block') {
      return (
        <div key={block.id} {...selectableProps}>
          {overrideBadge}
          {wrapWithDeco(
            <pre
              style={{
                ...inlineStyle,
                overflowX: 'auto',
                whiteSpace: 'pre',
              }}
            >
              {block.lang && (
                <div className="text-[10px] opacity-55 mb-1.5 font-mono uppercase tracking-wider select-none">
                  {block.lang}
                </div>
              )}
              <code style={{ fontFamily: 'inherit' }}>{block.value}</code>
            </pre>
          )}
        </div>
      );
    }

    if (block.type === 'hr') {
      const hrHasBar = deco && (deco.barBefore.enabled || deco.barAfter.enabled);
      return (
        <div key={block.id} {...selectableProps} style={{ paddingTop: 4, paddingBottom: 4 }}>
          {overrideBadge}
          {deco ? (
            wrapWithDeco(
              hrHasBar ? (
                <div style={{ height: 0 }} />
              ) : (
                <hr
                  style={{
                    border: 'none',
                    borderTop: `${merged.borderStyle === 'double' ? Math.max(3, merged.borderWidth || 3) : Math.max(1, merged.borderWidth || 1)}px ${merged.borderStyle === 'none' ? 'solid' : merged.borderStyle} ${merged.borderColor || '#000000'}`,
                  }}
                />
              )
            )
          ) : (
            <hr
              style={{
                border: 'none',
                marginTop: `${merged.marginTop}px`,
                marginBottom: `${merged.marginBottom}px`,
                borderTop: `${merged.borderStyle === 'double' ? Math.max(3, merged.borderWidth || 3) : Math.max(1, merged.borderWidth || 1)}px ${merged.borderStyle === 'none' ? 'solid' : merged.borderStyle} ${merged.borderColor || '#d0d7de'}`,
              }}
            />
          )}
        </div>
      );
    }

    if (block.type === 'table') {
      const cellBorder =
        deco?.border.enabled
          ? `${Math.max(1, Math.min(3, deco.border.widthDots))}px solid ${deco.invert && deco.border.grey >= 50 ? '#ffffff' : greyToHex(deco.border.grey)}`
          : merged.borderStyle !== 'none' && merged.borderWidth > 0
            ? `${merged.borderWidth}px ${merged.borderStyle} ${merged.borderColor}`
            : '1px solid #d0d7de';
      return (
        <div key={block.id} {...selectableProps} className={`${selectableProps.className || ''} overflow-x-auto`}>
          {overrideBadge}
          {wrapWithDeco(
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                marginTop: deco ? 0 : `${merged.marginTop}px`,
                marginBottom: deco ? 0 : `${merged.marginBottom}px`,
                fontFamily: `"${merged.fontFamily}", system-ui, sans-serif`,
                fontSize: `${merged.fontSize}px`,
                lineHeight: merged.lineHeight,
                color: deco?.invert ? '#ffffff' : merged.color,
                backgroundColor: deco ? 'transparent' : merged.backgroundColor,
                borderRadius: deco ? 0 : `${merged.borderRadius}px`,
                overflow: 'hidden',
              }}
            >
              <thead>
                <tr>
                  {block.headers.map((h, i) => (
                    <th
                      key={i}
                      style={{
                        textAlign: block.alignments[i] || 'left',
                        padding: `${merged.paddingY}px ${merged.paddingX}px`,
                        border: cellBorder,
                        fontWeight: 700,
                      }}
                    >
                      {renderInline(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        style={{
                          textAlign: block.alignments[cIdx] || 'left',
                          padding: `${merged.paddingY}px ${merged.paddingX}px`,
                          border: cellBorder,
                        }}
                      >
                        {renderInline(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      );
    }

    return null;
  };

  const cssVars = buildMarkdownCssVars(styleConfig);

  return (
    <article
      style={{
        ...cssVars,
        maxWidth: 'var(--md-max-w)',
        padding: 'var(--md-pad-y) var(--md-pad-x)',
        marginTop: 'var(--md-margin-y)',
        marginBottom: 'var(--md-margin-y)',
        backgroundColor: 'var(--md-bg)',
        borderTop: 'var(--md-border-top)',
        borderRight: 'var(--md-border-right)',
        borderBottom: 'var(--md-border-bottom)',
        borderLeft: 'var(--md-border-left)',
        borderRadius: 'var(--md-radius)',
        fontFamily: 'var(--md-base-font)',
        textAlign: styleConfig.container.textAlign || 'left',
        display: 'flex',
        flexDirection: 'column',
        gap: 'calc(var(--md-gap) * 0.25)',
      }}
      className="w-full mx-auto shadow-xl transition-colors"
      onClick={() => onSelectBlock?.('', 'body')}
    >
      {blocks.length === 0 ? (
        <p className="text-sm text-[#8e96a6] text-center py-10">
          Paste Markdown or drop a .md / .txt file to preview styled elements here.
        </p>
      ) : (
        blocks.map((block) => renderBlock(block))
      )}
    </article>
  );
};
