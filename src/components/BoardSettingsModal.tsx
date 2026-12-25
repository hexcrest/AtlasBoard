import React, { useEffect } from 'react';
import { ExternalLink, Github, Grid, Heart, Moon, Settings, Sliders, Sun, Users, X } from 'lucide-react';
import { ConnectorStyle, GridStyle } from '../types';
import { ConnectorLineShapeIcon } from './ConnectorLineShapeIcon';

interface BoardSettingsModalProps {
  gridStyle: GridStyle;
  snapToGrid: boolean;
  darkTheme: boolean;
  showRemoteCursors: boolean;
  defaultConnectorStyle: ConnectorStyle;
  onChangeGridStyle: (g: GridStyle) => void;
  onToggleSnapToGrid: () => void;
  onToggleDarkTheme: () => void;
  onToggleShowRemoteCursors: () => void;
  onChangeDefaultConnectorStyle: (s: ConnectorStyle) => void;
  onClose: () => void;
}

const CONNECTOR_STYLE_OPTIONS: Array<{ style: ConnectorStyle; label: string }> = [
  { style: 'BEZIER', label: 'Curved' },
  { style: 'ORTHOGONAL', label: 'Elbow' },
  { style: 'STRAIGHT', label: 'Straight' },
  { style: 'CYCLICAL', label: 'Cyclical' },
  { style: 'SKETCH', label: 'Sketch' },
];

export const BoardSettingsModal: React.FC<BoardSettingsModalProps> = ({
  gridStyle,
  snapToGrid,
  darkTheme,
  showRemoteCursors,
  defaultConnectorStyle,
  onChangeGridStyle,
  onToggleSnapToGrid,
  onToggleDarkTheme,
  onToggleShowRemoteCursors,
  onChangeDefaultConnectorStyle,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const cardBg = darkTheme ? 'bg-[#23252A] text-slate-100 border border-[#3F424B]' : 'bg-white text-[#282C33]';
  const labelText = darkTheme ? 'text-slate-300' : 'text-[#4B5563]';
  const inactiveBtn = darkTheme
    ? 'border-[#3F424B] bg-[#1E1F22] text-slate-200 hover:bg-[#2B2D31]'
    : 'border-[#DFE3E8] bg-[#FAFBFC] hover:bg-[#F2F3F5] text-[#282C33]';
  const dividerBorder = darkTheme ? 'border-[#3F424B]' : 'border-[#F2F3F5]';

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`${cardBg} rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl flex flex-col gap-5`}
      >
        <div className={`flex items-center justify-between border-b ${dividerBorder} pb-3`}>
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#FA7811]" />
            <h3 className="font-bold text-base">Board Settings</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Board Settings"
            className={`p-1 rounded ${darkTheme ? 'hover:bg-[#3F424B]' : 'hover:bg-[#F2F3F5]'}`}
          >
            <X className="w-4 h-4 opacity-70" />
          </button>
        </div>

        {/* Canvas Grid Style */}
        <div className="space-y-2">
          <label className={`text-xs font-bold ${labelText} flex items-center gap-1.5`}>
            <Grid className="w-3.5 h-3.5 text-[#2888FA]" /> Canvas Grid
          </label>
          <div className="grid grid-cols-3 gap-2 text-xs">
            {(['SQUARE', 'DOT', 'NONE'] as GridStyle[]).map((g) => (
              <button
                key={g}
                onClick={() => onChangeGridStyle(g)}
                className={`py-2 px-3 rounded-lg border font-semibold transition-colors ${
                  gridStyle === g ? 'border-[#FA7811] bg-[#FFF7ED] text-[#AB4200]' : inactiveBtn
                }`}
              >
                {g === 'SQUARE' ? 'Square' : g === 'DOT' ? 'Dot' : 'None'}
              </button>
            ))}
          </div>
        </div>

        {/* Canvas Theme */}
        <div className="space-y-2">
          <label className={`text-xs font-bold ${labelText} flex items-center gap-1.5`}>
            <Sliders className="w-3.5 h-3.5 text-[#635DFF]" /> Appearance
          </label>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              onClick={() => darkTheme && onToggleDarkTheme()}
              className={`py-2 px-3 rounded-lg border font-semibold flex items-center justify-center gap-1.5 ${
                !darkTheme ? 'border-[#FA7811] bg-[#FFF7ED] text-[#AB4200]' : inactiveBtn
              }`}
            >
              <Sun className="w-3.5 h-3.5" /> Light Paper
            </button>
            <button
              onClick={() => !darkTheme && onToggleDarkTheme()}
              className={`py-2 px-3 rounded-lg border font-semibold flex items-center justify-center gap-1.5 ${
                darkTheme ? 'border-[#FA7811] bg-[#FFF7ED] text-[#AB4200]' : inactiveBtn
              }`}
            >
              <Moon className="w-3.5 h-3.5" /> Dark Canvas
            </button>
          </div>
        </div>

        {/* Default Connector Shape */}
        <div className="space-y-2">
          <label className={`text-xs font-bold ${labelText}`}>Default Connector Shape</label>
          <div className="grid grid-cols-5 gap-1.5">
            {CONNECTOR_STYLE_OPTIONS.map(({ style: st, label }) => (
              <button
                key={st}
                onClick={() => onChangeDefaultConnectorStyle(st)}
                aria-label={`${label} connector`}
                className={`py-2 px-1 rounded-lg border flex flex-col items-center justify-center gap-1 ${
                  defaultConnectorStyle === st ? 'border-[#FA7811] bg-[#FFF7ED] text-[#AB4200]' : inactiveBtn
                }`}
                title={label}
              >
                <ConnectorLineShapeIcon style={st} className="w-7 h-4" />
                <span className="text-[10px] font-medium leading-none">{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Snap & Online Cursors Toggles */}
        <div className={`space-y-2.5 pt-2 border-t ${dividerBorder} text-xs`}>
          <label className="flex items-center justify-between cursor-pointer py-1">
            <span className="font-semibold">Snap Cards &amp; Shapes to Grid</span>
            <input
              type="checkbox"
              checked={snapToGrid}
              onChange={onToggleSnapToGrid}
              className="w-4 h-4 accent-[#FA7811]"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer py-1">
            <span className="font-semibold flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#2888FA]" /> Show Live Collaborator Cursors
            </span>
            <input
              type="checkbox"
              checked={showRemoteCursors}
              onChange={onToggleShowRemoteCursors}
              className="w-4 h-4 accent-[#FA7811]"
            />
          </label>
        </div>

        {/* Creator Credits */}
        <div
          className={`rounded-xl border p-3.5 flex flex-col gap-2 text-xs ${
            darkTheme ? 'border-[#3F424B] bg-[#1E1F22]' : 'border-[#DFE3E8] bg-[#FAFBFC]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={`font-bold flex items-center gap-1.5 ${labelText}`}>
              <Heart className="w-3.5 h-3.5 text-[#FA7811]" /> Credits
            </span>
            <span className="text-[11px] opacity-75">AtlasBoard Studio</span>
          </div>
          <p className="text-[12px]">
            Created &amp; maintained by <strong className="font-bold">Subrata Das</strong>
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <a
              href="https://github.com/hexcrest"
              target="_blank"
              rel="noreferrer"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                darkTheme
                  ? 'border-[#3F424B] bg-[#2B2D31] text-slate-100 hover:border-[#FA7811]'
                  : 'border-[#CED4DB] bg-white text-[#282C33] hover:border-[#FA7811] hover:text-[#AB4200]'
              }`}
            >
              <Github className="w-3.5 h-3.5" />
              <span>github.com/hexcrest</span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>
            <a
              href="https://github.com/hexcrest/AtlasBoard"
              target="_blank"
              rel="noreferrer"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                darkTheme
                  ? 'border-[#3F424B] bg-[#2B2D31] text-slate-300 hover:border-[#2888FA]'
                  : 'border-[#CED4DB] bg-white text-[#4B5563] hover:border-[#2888FA] hover:text-[#1071E5]'
              }`}
            >
              <span>Source Repo</span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </a>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            onClick={onClose}
            className={`px-4 py-2 rounded-lg text-xs font-semibold ${
              darkTheme ? 'bg-[#FA7811] hover:bg-[#EB5A00] text-white' : 'bg-[#282C33] hover:bg-[#1a1d22] text-white'
            }`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
