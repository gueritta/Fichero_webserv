export type CliCategory = 'Printer' | 'Presets' | 'Canvas' | 'Jobs' | 'System';

export interface CliCommandSpec {
  id: string;
  insertText: string;
  syntax: string;
  summary: string;
  category: CliCategory;
  needsArg: boolean;
  keywords: readonly string[];
}

export const CLI_COMMANDS: readonly CliCommandSpec[] = [
  {
    id: 'status',
    insertText: 'status',
    syntax: 'status',
    summary: 'Show printer link state, label dimensions & density/speed',
    category: 'Printer',
    needsArg: false,
    keywords: ['printer', 'connection', 'online', 'info'],
  },
  {
    id: 'battery',
    insertText: 'battery',
    syntax: 'battery',
    summary: 'Read reported printer battery percentage',
    category: 'Printer',
    needsArg: false,
    keywords: ['charge', 'power', 'pct'],
  },
  {
    id: 'poll',
    insertText: 'poll',
    syntax: 'poll',
    summary: 'Refresh live printer status now',
    category: 'Printer',
    needsArg: false,
    keywords: ['refresh', 'check', 'sync'],
  },
  {
    id: 'density',
    insertText: 'density ',
    syntax: 'density <1-10>',
    summary: 'Set thermal print darkness (1 = lightest, 10 = darkest)',
    category: 'Printer',
    needsArg: true,
    keywords: ['darkness', 'burn', 'heat', 'intensity'],
  },
  {
    id: 'speed',
    insertText: 'speed ',
    syntax: 'speed <1-5>',
    summary: 'Set print feed speed (1 = slowest/darkest, 5 = fastest)',
    category: 'Printer',
    needsArg: true,
    keywords: ['rate', 'motor', 'feed'],
  },
  {
    id: 'sn',
    insertText: 'sn',
    syntax: 'sn',
    summary: 'Display printer serial number',
    category: 'Printer',
    needsArg: false,
    keywords: ['serial'],
  },
  {
    id: 'version',
    insertText: 'version',
    syntax: 'version',
    summary: 'Display printer firmware version',
    category: 'Printer',
    needsArg: false,
    keywords: ['fw', 'firmware'],
  },
  {
    id: 'preset-list',
    insertText: 'preset list',
    syntax: 'preset list',
    summary: 'List all built-in and saved sheet presets',
    category: 'Presets',
    needsArg: false,
    keywords: ['presets', 'ls', 'templates'],
  },
  {
    id: 'preset-save',
    insertText: 'preset save ',
    syntax: 'preset save <name>',
    summary: 'Save current label size, density, and speed as a preset',
    category: 'Presets',
    needsArg: true,
    keywords: ['store', 'new'],
  },
  {
    id: 'preset-load',
    insertText: 'preset load ',
    syntax: 'preset load <name>',
    summary: 'Apply a saved or built-in preset by name',
    category: 'Presets',
    needsArg: true,
    keywords: ['apply', 'switch'],
  },
  {
    id: 'preset-del',
    insertText: 'preset del ',
    syntax: 'preset del <name>',
    summary: 'Delete a user-saved preset',
    category: 'Presets',
    needsArg: true,
    keywords: ['remove', 'delete'],
  },
  {
    id: 'ls',
    insertText: 'ls',
    syntax: 'ls',
    summary: 'List all elements on the current label canvas',
    category: 'Canvas',
    needsArg: false,
    keywords: ['elements', 'list', 'objects'],
  },
  {
    id: 'add-text',
    insertText: 'add text "',
    syntax: 'add text "<message>"',
    summary: 'Add a new text block to the label canvas',
    category: 'Canvas',
    needsArg: true,
    keywords: ['label', 'text', 'create'],
  },
  {
    id: 'add-qr',
    insertText: 'add qr "',
    syntax: 'add qr "<data>"',
    summary: 'Add a QR code element with custom content',
    category: 'Canvas',
    needsArg: true,
    keywords: ['qrcode', '2d', 'barcode'],
  },
  {
    id: 'add-barcode',
    insertText: 'add barcode "',
    syntax: 'add barcode "<digits>"',
    summary: 'Add a Code128 barcode element',
    category: 'Canvas',
    needsArg: true,
    keywords: ['code128', 'upc'],
  },
  {
    id: 'add-counter',
    insertText: 'add counter',
    syntax: 'add counter',
    summary: 'Add an auto-incrementing sequence counter',
    category: 'Canvas',
    needsArg: false,
    keywords: ['serial', 'number', 'increment'],
  },
  {
    id: 'add-rect',
    insertText: 'add rect',
    syntax: 'add rect',
    summary: 'Add a rectangle frame or divider shape',
    category: 'Canvas',
    needsArg: false,
    keywords: ['box', 'border', 'shape'],
  },
  {
    id: 'select',
    insertText: 'select ',
    syntax: 'select <id|none>',
    summary: 'Select a canvas element by ID or clear selection',
    category: 'Canvas',
    needsArg: true,
    keywords: ['focus', 'pick'],
  },
  {
    id: 'set',
    insertText: 'set ',
    syntax: 'set <id> x=5 y=10 w=30 h=12',
    summary: 'Update geometry or text properties of an element',
    category: 'Canvas',
    needsArg: true,
    keywords: ['edit', 'move', 'resize', 'position'],
  },
  {
    id: 'del',
    insertText: 'del ',
    syntax: 'del <id>',
    summary: 'Delete an element (or selected element if omitted)',
    category: 'Canvas',
    needsArg: true,
    keywords: ['rm', 'delete', 'remove'],
  },
  {
    id: 'fit',
    insertText: 'fit',
    syntax: 'fit',
    summary: 'Trim label height to fit current canvas artwork',
    category: 'Canvas',
    needsArg: false,
    keywords: ['trim', 'auto-height', 'bounds'],
  },
  {
    id: 'preview',
    insertText: 'preview',
    syntax: 'preview',
    summary: 'Run rasterization preview pipeline on server',
    category: 'Jobs',
    needsArg: false,
    keywords: ['render', 'raster'],
  },
  {
    id: 'print',
    insertText: 'print',
    syntax: 'print [--copies N]',
    summary: 'Open Print Review & confirmation modal',
    category: 'Jobs',
    needsArg: false,
    keywords: ['send', 'label', 'copies'],
  },
  {
    id: 'export-json',
    insertText: 'export json',
    syntax: 'export json',
    summary: 'Download current label scene as JSON',
    category: 'Jobs',
    needsArg: false,
    keywords: ['save', 'download', 'backup'],
  },
  {
    id: 'assets',
    insertText: 'assets',
    syntax: 'assets [gc]',
    summary: 'Inspect server assets (use "assets gc" to prune unused)',
    category: 'System',
    needsArg: false,
    keywords: ['gc', 'storage', 'fonts', 'images'],
  },
  {
    id: 'help',
    insertText: 'help',
    syntax: 'help',
    summary: 'Print full studio CLI reference to the console',
    category: 'System',
    needsArg: false,
    keywords: ['commands', 'docs', '?'],
  },
  {
    id: 'clear',
    insertText: 'clear',
    syntax: 'clear',
    summary: 'Clear all log entries in the console output',
    category: 'System',
    needsArg: false,
    keywords: ['reset', 'cls'],
  },
];

export function filterCliCommands(query: string): CliCommandSpec[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...CLI_COMMANDS];
  return CLI_COMMANDS.filter((c) => {
    const hay = `${c.insertText} ${c.syntax} ${c.summary} ${c.category} ${c.keywords.join(' ')}`.toLowerCase();
    return hay.includes(q);
  }).sort((a, b) => {
    const aStarts = a.insertText.toLowerCase().startsWith(q) || a.syntax.toLowerCase().startsWith(q);
    const bStarts = b.insertText.toLowerCase().startsWith(q) || b.syntax.toLowerCase().startsWith(q);
    if (aStarts && !bStarts) return -1;
    if (!aStarts && bStarts) return 1;
    return 0;
  });
}
