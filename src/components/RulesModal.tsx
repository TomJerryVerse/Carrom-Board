import React from 'react';
import { X } from 'lucide-react';
import { GAME_META, type GameId } from '../types/game';

interface RulesModalProps {
  gameId: GameId;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ gameId, onClose }) => {
  const meta = GAME_META[gameId];
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 py-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${meta.title} rules`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] max-h-[88dvh] overflow-y-auto nice-scroll rounded-2xl bg-[#11352c] border border-[#2b6b5a] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.6)] fade-in-slide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#205245]">
          <h2 className="font-f4t text-lg font-bold text-[#e8b838]">
            {meta.title} Rules
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-lg bg-[#0c261f] text-[#d6e4dc] hover:text-[#f4f1e8] flex items-center justify-center cursor-pointer"
            aria-label="Close rules"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <ol className="font-f4t mt-3 space-y-2.5 text-sm text-[#e4efe9] list-decimal list-inside leading-relaxed">
          {meta.rules.map((rule, idx) => (
            <li key={idx}>{rule}</li>
          ))}
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="font-f4t mt-5 w-full min-h-[44px] rounded-xl bg-[#e8b838] text-[#161512] font-bold text-sm hover:brightness-105 transition cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  );
};
