import React, { useState } from 'react';
import { Check, X, Zap } from 'lucide-react';
import type { GameId } from '../types/game';
import {
  CARROM_BOARD_THEMES,
  CARROM_COIN_THEMES,
  CARROM_STRIKERS,
  GUTI_BOARD_THEMES,
  GUTI_PIECE_THEMES,
  type ThemePreferences,
} from '../config/themes';
import { DEFAULT_GAME_ID, IS_SINGLE_GAME } from '../config/appVariant';

interface ThemePickerModalProps {
  initialTab: GameId;
  prefs: ThemePreferences;
  onChange: (patch: Partial<ThemePreferences>) => void;
  onClose: () => void;
}

export const ThemePickerModal: React.FC<ThemePickerModalProps> = ({
  initialTab,
  prefs,
  onChange,
  onClose,
}) => {
  const lockedTab: 'carrom' | 'guti' = DEFAULT_GAME_ID === 'carrom' ? 'carrom' : 'guti';
  const [tab, setTab] = useState<'carrom' | 'guti'>(
    IS_SINGLE_GAME ? lockedTab : initialTab === 'carrom' ? 'carrom' : 'guti'
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/62 px-3 py-4 modal-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-label="Board and piece designs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] max-h-[86dvh] rounded-2xl bg-[#11352c] border border-[#2a6756] shadow-[0_24px_60px_rgba(0,0,0,0.62)] flex flex-col overflow-hidden modal-card-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#205245] shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="font-f4t text-base font-bold text-[#f4f1e8]">
              {IS_SINGLE_GAME
                ? lockedTab === 'carrom'
                  ? 'Carrom Board Style'
                  : 'Board & Guti Style'
                : 'Board & Guti Style'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close styles"
            className="w-8 h-8 rounded-lg bg-[#17463a] text-[#d6e4dc] hover:text-[#f4f1e8] hover:bg-[#1f594a] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clean 2-tab switch (hidden in single-game exports) */}
        {!IS_SINGLE_GAME && (
          <div className="px-4 pt-3 shrink-0">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#081f19] border border-[#1f4d41]">
              <button
                type="button"
                onClick={() => setTab('guti')}
                className={`font-f4t min-h-[36px] rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer ${
                  tab === 'guti'
                    ? 'bg-[#e8b838] text-[#161512]'
                    : 'text-[#b4cabf] hover:text-[#f4f1e8]'
                }`}
              >
                3 &amp; 16 Guti
              </button>
              <button
                type="button"
                onClick={() => setTab('carrom')}
                className={`font-f4t min-h-[36px] rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer ${
                  tab === 'carrom'
                    ? 'bg-[#e8b838] text-[#161512]'
                    : 'text-[#b4cabf] hover:text-[#f4f1e8]'
                }`}
              >
                Carrom Board
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto nice-scroll px-4 py-4 flex flex-col gap-5">
          {tab === 'guti' ? (
            <>
              <section className="flex flex-col gap-2">
                <h3 className="font-f4t text-xs font-semibold text-[#b4cabf]">
                  Board Design
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {GUTI_BOARD_THEMES.map((t) => {
                    const active = prefs.gutiBoard === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onChange({ gutiBoard: t.id })}
                        className={`relative rounded-xl p-2 border text-left transition cursor-pointer flex flex-col gap-1.5 ${
                          active
                            ? 'bg-[#194d3f] border-[#e8b838]'
                            : 'bg-[#0b2720] border-[#1f4f42] hover:border-[#327664]'
                        }`}
                      >
                        <div
                          className="w-full h-11 rounded-lg border-2 flex items-center justify-center relative overflow-hidden"
                          style={{
                            borderColor: t.previewFrame,
                            backgroundColor: t.previewSurface,
                          }}
                        >
                          <div
                            className="w-full h-[2px] absolute"
                            style={{ backgroundColor: t.previewLine, opacity: 0.75 }}
                          />
                          <div
                            className="h-full w-[2px] absolute"
                            style={{ backgroundColor: t.previewLine, opacity: 0.75 }}
                          />
                          <span
                            className="w-2.5 h-2.5 rounded-full relative z-10"
                            style={{ backgroundColor: t.nodeFill }}
                          />
                          {active && (
                            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#e8b838] text-[#161512] flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <span className="font-f4t text-[11px] font-semibold text-[#f4f1e8] truncate">
                          {t.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="flex flex-col gap-2">
                <h3 className="font-f4t text-xs font-semibold text-[#b4cabf]">
                  Guti (Beads) Style
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {GUTI_PIECE_THEMES.map((t) => {
                    const active = prefs.gutiPieces === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onChange({ gutiPieces: t.id })}
                        className={`relative rounded-xl p-2 border text-left transition cursor-pointer flex flex-col gap-1.5 ${
                          active
                            ? 'bg-[#194d3f] border-[#e8b838]'
                            : 'bg-[#0b2720] border-[#1f4f42] hover:border-[#327664]'
                        }`}
                      >
                        <div className="w-full h-11 rounded-lg bg-[#09201a] flex items-center justify-center gap-2 relative">
                          <span
                            className="w-6 h-6 rounded-full border-2 shadow"
                            style={{
                              background: `radial-gradient(circle at 32% 30%, ${t.p0Stops[0]}, ${t.p0Stops[1]} 55%, ${t.p0Stops[2]})`,
                              borderColor: t.p0Stroke,
                            }}
                          />
                          <span
                            className="w-6 h-6 rounded-full border-2 shadow"
                            style={{
                              background: `radial-gradient(circle at 32% 30%, ${t.p1Stops[0]}, ${t.p1Stops[1]} 55%, ${t.p1Stops[2]})`,
                              borderColor: t.p1Stroke,
                            }}
                          />
                          {active && (
                            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#e8b838] text-[#161512] flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <span className="font-f4t text-[11px] font-semibold text-[#f4f1e8] truncate">
                          {t.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          ) : (
            <>
              <section className="flex flex-col gap-2">
                <h3 className="font-f4t text-xs font-semibold text-[#b4cabf]">
                  Carrom Board Template
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {CARROM_BOARD_THEMES.map((t) => {
                    const active = prefs.carromBoard === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onChange({ carromBoard: t.id })}
                        className={`relative rounded-xl p-2 border text-left transition cursor-pointer flex flex-col gap-1.5 ${
                          active
                            ? 'bg-[#194d3f] border-[#e8b838]'
                            : 'bg-[#0b2720] border-[#1f4f42] hover:border-[#327664]'
                        }`}
                      >
                        <div
                          className="w-full h-11 rounded-lg p-[4px] relative overflow-hidden"
                          style={{
                            background: `linear-gradient(135deg, ${t.frame[0]}, ${t.frame[2]})`,
                          }}
                        >
                          <div
                            className="w-full h-full rounded flex items-center justify-center relative"
                            style={{
                              background: `radial-gradient(circle, ${t.surface[0]}, ${t.surface[2]})`,
                            }}
                          >
                            <span
                              className="w-5 h-5 rounded-full border-2 flex items-center justify-center"
                              style={{ borderColor: t.lineMain }}
                            >
                              <span
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: t.centerFill }}
                              />
                            </span>
                            <span className="w-1.5 h-1.5 rounded-full bg-black/80 absolute top-0.5 left-0.5" />
                            <span className="w-1.5 h-1.5 rounded-full bg-black/80 absolute top-0.5 right-0.5" />
                            <span className="w-1.5 h-1.5 rounded-full bg-black/80 absolute bottom-0.5 left-0.5" />
                            <span className="w-1.5 h-1.5 rounded-full bg-black/80 absolute bottom-0.5 right-0.5" />
                          </div>
                          {active && (
                            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#e8b838] text-[#161512] flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <span className="font-f4t text-[11px] font-semibold text-[#f4f1e8] truncate">
                          {t.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="flex flex-col gap-2">
                <h3 className="font-f4t text-xs font-semibold text-[#b4cabf]">
                  Coins &amp; Striker
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {CARROM_COIN_THEMES.map((t) => {
                    const active = prefs.carromCoins === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onChange({ carromCoins: t.id })}
                        className={`relative rounded-xl p-2 border text-left transition cursor-pointer flex flex-col gap-1.5 ${
                          active
                            ? 'bg-[#194d3f] border-[#e8b838]'
                            : 'bg-[#0b2720] border-[#1f4f42] hover:border-[#327664]'
                        }`}
                      >
                        <div className="w-full h-11 rounded-lg bg-[#09201a] flex items-center justify-center gap-1.5 relative">
                          <span
                            className="w-5 h-5 rounded-full border"
                            style={{
                              background: `radial-gradient(circle at 32% 30%, ${t.white[0]}, ${t.white[1]} 65%, ${t.white[2]})`,
                              borderColor: t.whiteStroke,
                            }}
                          />
                          <span
                            className="w-4 h-4 rounded-full border"
                            style={{
                              background: `radial-gradient(circle at 32% 30%, ${t.queen[0]}, ${t.queen[1]} 55%, ${t.queen[2]})`,
                              borderColor: t.queenStroke,
                            }}
                          />
                          <span
                            className="w-5 h-5 rounded-full border"
                            style={{
                              background: `radial-gradient(circle at 32% 30%, ${t.black[0]}, ${t.black[1]} 55%, ${t.black[2]})`,
                              borderColor: t.blackStroke,
                            }}
                          />
                          <span
                            className="w-6 h-6 rounded-full border-2"
                            style={{
                              background: `radial-gradient(circle at 32% 30%, ${t.striker[0]}, ${t.striker[2]} 78%, ${t.striker[3]})`,
                              borderColor: t.strikerStroke,
                            }}
                          />
                          {active && (
                            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#e8b838] text-[#161512] flex items-center justify-center">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <span className="font-f4t text-[11px] font-semibold text-[#f4f1e8] truncate">
                          {t.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="flex flex-col gap-2">
                <h3 className="font-f4t text-xs font-semibold text-[#b4cabf]">
                  Striker Type
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {CARROM_STRIKERS.map((s) => {
                    const active = (prefs.carromStriker ?? 'classic') === s.id;
                    const isPower = s.id === 'power';
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onChange({ carromStriker: s.id })}
                        className={`relative rounded-xl p-2.5 border text-left transition cursor-pointer flex items-center gap-2.5 ${
                          active
                            ? 'bg-[#194d3f] border-[#e8b838]'
                            : 'bg-[#0b2720] border-[#1f4f42] hover:border-[#327664]'
                        }`}
                      >
                        <div
                          className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center border-2 shadow"
                          style={
                            isPower
                              ? {
                                  background:
                                    'radial-gradient(circle at 30% 30%, #fef08a, #134e4a 52%, #052e2b 92%)',
                                  borderColor: '#eab308',
                                }
                              : {
                                  background:
                                    'radial-gradient(circle at 30% 30%, #ffffff, #fbf6ea 55%, #c9a772)',
                                  borderColor: '#735128',
                                }
                          }
                        >
                          {isPower && <Zap className="w-4 h-4 text-[#fde047] fill-[#fde047]" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-f4t text-xs font-bold text-[#f4f1e8] truncate">
                            {s.label}
                          </div>
                          <div className="font-f4t text-[10px] text-[#9ec0b3] truncate">
                            {s.description}
                          </div>
                        </div>
                        {active && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#e8b838] text-[#161512] flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
