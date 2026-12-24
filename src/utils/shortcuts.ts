export interface ShortcutEntry {
  keys: string;
  label: string;
}

export interface ShortcutGroup {
  title: string;
  items: ShortcutEntry[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Tools & Click-to-Place',
    items: [
      { keys: 'V', label: 'Select / Move Mode' },
      { keys: 'H', label: 'Pan Board Mode' },
      { keys: 'X', label: 'Expand Canvas Spacing' },
      { keys: 'Z or L', label: 'Laser Pointer' },
      { keys: '.', label: 'Cursor Chat Bubble' },
      { keys: 'Ctrl+Alt+S', label: 'Freehand Lasso Select' },
      { keys: 'N', label: 'Sticky Note (Click to Place)' },
      { keys: 'Shift+N', label: 'Sticky Color & Bulk Selector' },
      { keys: 'S', label: 'Toggle Shapes Selector' },
      { keys: 'R', label: 'Process Shape (Click to Place)' },
      { keys: 'Shift+R', label: 'Rounded Shape (Click to Place)' },
      { keys: 'D', label: 'Decision Diamond (Click to Place)' },
      { keys: 'O', label: 'Circle Shape (Click to Place)' },
      { keys: 'T', label: 'Text Box (Click to Place)' },
      { keys: 'Shift+T', label: 'Text Style Selector' },
      { keys: 'A', label: 'Connector Line Shape Selector' },
      { keys: 'F', label: 'Section Frame (Click to Place)' },
      { keys: 'Shift+F', label: 'Frame Preset Selector' },
      { keys: 'I', label: 'Cards & Media Selector' },
      { keys: 'P', label: 'Pen Tool' },
      { keys: 'M', label: 'Highlighter Marker' },
      { keys: 'E', label: 'Eraser Tool' },
      { keys: 'Shift+P', label: 'Drawing Tools & Color Popover' },
      { keys: 'C', label: 'Pin Comment' },
    ],
  },
  {
    title: 'Cards & Media Shortcuts',
    items: [
      { keys: 'Alt+N', label: 'Note Card (Click to Place)' },
      { keys: 'Alt+C', label: 'Code Block (Click to Place)' },
      { keys: 'Alt+I', label: 'Insert Image / Screenshot' },
      { keys: 'Ctrl+V', label: 'Paste Clipboard Image / Items' },
      { keys: 'Shift+D', label: 'Embed PDF' },
      { keys: 'Alt+R', label: 'Start / Stop Voice Memo' },
    ],
  },
  {
    title: 'Selection, Edit & Canvas',
    items: [
      { keys: 'Ctrl+Z / Ctrl+Y', label: 'Undo / Redo' },
      { keys: 'Ctrl+A', label: 'Select All Items' },
      { keys: 'Ctrl+C / Ctrl+V', label: 'Copy / Paste Items' },
      { keys: 'Ctrl+D', label: 'Duplicate Selection' },
      { keys: 'Delete / Backspace', label: 'Delete Selection' },
      { keys: 'Arrows / Shift+Arrows', label: 'Nudge Selection (10px / 40px)' },
      { keys: 'Enter', label: 'Edit Card / Read PDF / Toggle Arrow' },
      { keys: '[ / ]', label: 'Smaller / Larger Text (or PDF Page)' },
      { keys: 'Ctrl+B', label: 'Bold Selected Text' },
      { keys: 'Shift+S', label: 'Spotlight Selected Node' },
      { keys: 'Ctrl+K', label: 'Cross-Board Link' },
      { keys: 'Alt+K', label: 'Open Color Picker' },
      { keys: 'Shift+A', label: 'Align Selected Items' },
      { keys: 'Shift+W', label: 'Toggle Connector Arrowhead' },
      { keys: 'Alt+1 / 2 / 3', label: 'Transform → Mind Map / Flow / Slides' },
      { keys: 'Esc', label: 'Cancel Placement / Close / Clear' },
    ],
  },
  {
    title: 'Zoom, View & Collaboration',
    items: [
      { keys: '+ / -', label: 'Zoom In / Zoom Out' },
      { keys: '0', label: 'Reset Zoom (100%)' },
      { keys: '1 or Shift+1', label: 'Fit to Screen' },
      { keys: 'G / Shift+G', label: 'Cycle Grid / Toggle Snap' },
      { keys: 'Alt+D', label: 'Toggle Dark / Light Theme' },
      { keys: 'Ctrl+F or /', label: 'Search Board' },
      { keys: 'F2', label: 'Rename Board Title' },
      { keys: 'F5 or Shift+Enter', label: 'Start Presentation Mode' },
      { keys: 'Alt+P', label: 'Add New Page' },
      { keys: 'Alt+[ / Alt+]', label: 'Previous / Next Page' },
      { keys: 'Ctrl+S', label: 'Save to Drive / Local Snapshot' },
      { keys: 'Ctrl+,', label: 'Board Settings' },
      { keys: 'Alt+B / T / V / E', label: 'Backlinks / Templates / History / Export' },
      { keys: 'Q / Shift+V / Alt+5', label: 'Reactions / Dot Voting / 5m Timer' },
      { keys: 'Alt+S / Ctrl+Shift+C', label: 'Share Modal / Copy Share Link' },
      { keys: 'Shift+U / Alt+L', label: 'Cursors / Draft-Live Toggle' },
      { keys: 'Alt+M / Alt+H', label: 'Board Menu / Documents Home' },
      { keys: '?', label: 'Keyboard Shortcuts Reference' },
    ],
  },
];

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target) return false;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return true;
  }
  if (target instanceof HTMLElement) {
    return target.isContentEditable || Boolean(target.closest('[contenteditable="true"]'));
  }
  return false;
}
