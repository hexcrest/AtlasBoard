import React from 'react';
import { Grid, Moon, Settings, Sliders, Sun, Users, X } from 'lucide-react';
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
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white text-[#282C33] rounded-2xl max-w-md w-full p-6 shadow-2xl flex flex-col gap-5"
      >
        <div className="flex items-center justify-between border-b border-[#F2F3F5] pb-3">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#FA7811]" />
            <h3 className="font-bold text-base">Board Settings</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-[#F2F3F5]">
            <X className="w-4 h-4 text-[#6B7280]" />
          </button>
        </div>

        {/* Canvas Grid Style */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-[#4B5563] flex items-center gap-1.5">
            <Grid className="w-3.5 h-3.5 text-[#2888FA]" /> Canvas Grid
          </label>
          <div className="grid grid-cols-3 gap-2 text-xs">
            {(['SQUARE', 'DOT', 'NONE'] as GridStyle[]).map((g) => (
              <button
                key={g}
                onClick={() => onChangeGridStyle(g)}
                className={`py-2 px-3 rounded-lg border font-semibold transition-colors ${
                  gridStyle === g
                    ? 'border-[#FA7811] bg-[#FFF7ED] text-[#AB4200]'
                    : 'border-[#DFE3E8] bg-[#FAFBFC] hover:bg-[#F2F3F5]'
                }`}
              >
                {g === 'SQUARE' ? 'Square' : g === 'DOT' ? 'Dot' : 'None'}
              </button>
            ))}
          </div>
        </div>

        {/* Canvas Theme */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-[#4B5563] flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-[#635DFF]" /> Appearance
          </label>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              onClick={() => darkTheme && onToggleDarkTheme()}
              className={`py-2 px-3 rounded-lg border font-semibold flex items-center justify-center gap-1.5 ${
                !darkTheme ? 'border-[#FA7811] bg-[#FFF7ED] text-[#AB4200]' : 'border-[#DFE3E8] bg-[#FAFBFC]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" /> Light Paper
            </button>
            <button
              onClick={() => !darkTheme && onToggleDarkTheme()}
              className={`py-2 px-3 rounded-lg border font-semibold flex items-center justify-center gap-1.5 ${
                darkTheme ? 'border-[#FA7811] bg-[#FFF7ED] text-[#AB4200]' : 'border-[#DFE3E8] bg-[#FAFBFC]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" /> Dark Canvas
            </button>
          </div>
        </div>

        {/* Default Connector Shape (SVG visual shapes) */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-[#4B5563]">Default Connector Shape</label>
          <div className="grid grid-cols-4 gap-2">
            {(['BEZIER', 'ORTHOGONAL', 'STRAIGHT', 'SKETCH'] as ConnectorStyle[]).map((st) => (
              <button
                key={st}
                onClick={() => onChangeDefaultConnectorStyle(st)}
                className={`py-2 rounded-lg border flex items-center justify-center ${
                  defaultConnectorStyle === st
                    ? 'border-[#FA7811] bg-[#FFF7ED] text-[#AB4200]'
                    : 'border-[#DFE3E8] bg-[#FAFBFC] hover:bg-[#F2F3F5] text-[#282C33]'
                }`}
                title={st[0] + st.slice(1).toLowerCase()}
              >
                <ConnectorLineShapeIcon style={st} className="w-8 h-5" />
              </button>
            ))}
          </div>
        </div>

        {/* Snap & Online Cursors Toggles */}
        <div className="space-y-2.5 pt-1 border-t border-[#F2F3F5] text-xs">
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

        <div className="flex justify-end pt-1">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#282C33] hover:bg-[#1a1d22] text-white text-xs font-semibold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
