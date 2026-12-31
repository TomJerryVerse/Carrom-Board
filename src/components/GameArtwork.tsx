import React from 'react';
import type { GameId } from '../types/game';

export const GameArtwork: React.FC<{ gameId: GameId }> = ({ gameId }) => {
  if (gameId === 'guti3') {
    return (
      <svg
        viewBox="0 0 180 120"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="art3Wood" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d4a76d" />
            <stop offset="100%" stopColor="#a9753c" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="180" height="120" fill="#0d2b23" />
        <rect x="44" y="14" width="92" height="92" rx="10" fill="url(#art3Wood)" stroke="#623c1c" strokeWidth="3" />
        <g stroke="#4c2c13" strokeWidth="2.5" strokeLinecap="round">
          <line x1="60" y1="30" x2="120" y2="30" />
          <line x1="60" y1="60" x2="120" y2="60" />
          <line x1="60" y1="90" x2="120" y2="90" />
          <line x1="60" y1="30" x2="60" y2="90" />
          <line x1="90" y1="30" x2="90" y2="90" />
          <line x1="120" y1="30" x2="120" y2="90" />
          <line x1="60" y1="30" x2="120" y2="90" />
          <line x1="120" y1="30" x2="60" y2="90" />
        </g>
        {/* Top crimson beads */}
        <circle cx="60" cy="30" r="8" fill="#c93531" stroke="#450a0a" strokeWidth="1.5" />
        <circle cx="90" cy="30" r="8" fill="#c93531" stroke="#450a0a" strokeWidth="1.5" />
        <circle cx="120" cy="30" r="8" fill="#c93531" stroke="#450a0a" strokeWidth="1.5" />
        {/* Bottom ivory beads */}
        <circle cx="60" cy="90" r="8" fill="#f6e7bd" stroke="#6b4e13" strokeWidth="1.5" />
        <circle cx="90" cy="60" r="8" fill="#f6e7bd" stroke="#6b4e13" strokeWidth="1.5" />
        <circle cx="120" cy="90" r="8" fill="#f6e7bd" stroke="#6b4e13" strokeWidth="1.5" />
      </svg>
    );
  }

  if (gameId === 'guti16') {
    return (
      <svg
        viewBox="0 0 180 120"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="art16Wood" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d4a76d" />
            <stop offset="100%" stopColor="#a7743c" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="180" height="120" fill="#0d2b23" />
        <rect x="44" y="10" width="92" height="100" rx="10" fill="url(#art16Wood)" stroke="#623c1c" strokeWidth="3" />
        <g stroke="#4c2c13" strokeWidth="1.6" strokeLinecap="round">
          {/* Top wing */}
          <line x1="66" y1="22" x2="114" y2="22" />
          <line x1="66" y1="22" x2="90" y2="42" />
          <line x1="114" y1="22" x2="90" y2="42" />
          <line x1="90" y1="22" x2="90" y2="42" />
          {/* Bottom wing */}
          <line x1="66" y1="98" x2="114" y2="98" />
          <line x1="66" y1="98" x2="90" y2="78" />
          <line x1="114" y1="98" x2="90" y2="78" />
          <line x1="90" y1="98" x2="90" y2="78" />
          {/* Center 5x5 */}
          <rect x="62" y="42" width="56" height="36" fill="none" />
          <line x1="76" y1="42" x2="76" y2="78" />
          <line x1="90" y1="42" x2="90" y2="78" />
          <line x1="104" y1="42" x2="104" y2="78" />
          <line x1="62" y1="51" x2="118" y2="51" />
          <line x1="62" y1="60" x2="118" y2="60" />
          <line x1="62" y1="69" x2="118" y2="69" />
          <line x1="62" y1="42" x2="118" y2="78" />
          <line x1="118" y1="42" x2="62" y2="78" />
        </g>
        {/* Top crimson army */}
        {[
          [66, 22], [90, 22], [114, 22],
          [78, 32], [90, 32], [102, 32],
          [62, 42], [76, 42], [90, 42], [104, 42], [118, 42],
        ].map(([cx, cy], i) => (
          <circle key={`t-${i}`} cx={cx} cy={cy} r="3.8" fill="#c93531" stroke="#4a0909" strokeWidth="1" />
        ))}
        {/* Bottom ivory army */}
        {[
          [62, 78], [76, 78], [90, 78], [104, 78], [118, 78],
          [78, 88], [90, 88], [102, 88],
          [66, 98], [90, 98], [114, 98],
        ].map(([cx, cy], i) => (
          <circle key={`b-${i}`} cx={cx} cy={cy} r="3.8" fill="#f6e7bd" stroke="#6b4e13" strokeWidth="1" />
        ))}
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 180 120"
      className="w-full h-full block"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="artCarromBg" cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor="#f4dfb3" />
          <stop offset="100%" stopColor="#d0a76b" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="180" height="120" fill="#0d2b23" />
      <rect x="42" y="12" width="96" height="96" rx="10" fill="#462212" />
      <rect x="50" y="20" width="80" height="80" rx="5" fill="url(#artCarromBg)" />
      {/* Corner pockets */}
      <circle cx="54" cy="24" r="5" fill="#12100e" />
      <circle cx="126" cy="24" r="5" fill="#12100e" />
      <circle cx="54" cy="96" r="5" fill="#12100e" />
      <circle cx="126" cy="96" r="5" fill="#12100e" />
      {/* Center compass */}
      <circle cx="90" cy="60" r="18" fill="none" stroke="#7c211d" strokeWidth="1.4" />
      <line x1="64" y1="34" x2="77" y2="47" stroke="#2c221b" strokeWidth="1.2" />
      <line x1="116" y1="34" x2="103" y2="47" stroke="#2c221b" strokeWidth="1.2" />
      <line x1="64" y1="86" x2="77" y2="73" stroke="#2c221b" strokeWidth="1.2" />
      <line x1="116" y1="86" x2="103" y2="73" stroke="#2c221b" strokeWidth="1.2" />
      {/* Cluster of coins */}
      <circle cx="90" cy="60" r="5.5" fill="#cf2929" stroke="#530b0b" strokeWidth="1.2" />
      <circle cx="90" cy="49" r="5" fill="#f4e4bd" stroke="#7b5f29" strokeWidth="1.1" />
      <circle cx="100" cy="54" r="5" fill="#2b2b2e" stroke="#0d0d0f" strokeWidth="1.1" />
      <circle cx="100" cy="66" r="5" fill="#f4e4bd" stroke="#7b5f29" strokeWidth="1.1" />
      <circle cx="90" cy="71" r="5" fill="#2b2b2e" stroke="#0d0d0f" strokeWidth="1.1" />
      <circle cx="80" cy="66" r="5" fill="#f4e4bd" stroke="#7b5f29" strokeWidth="1.1" />
      <circle cx="80" cy="54" r="5" fill="#2b2b2e" stroke="#0d0d0f" strokeWidth="1.1" />
      {/* Baseline & Striker */}
      <line x1="65" y1="88" x2="115" y2="88" stroke="#2c221b" strokeWidth="1.2" />
      <circle cx="65" cy="88" r="2.8" fill="#c8322c" />
      <circle cx="115" cy="88" r="2.8" fill="#c8322c" />
      <circle cx="90" cy="88" r="6" fill="#fffdf6" stroke="#b58927" strokeWidth="1.6" />
    </svg>
  );
};
