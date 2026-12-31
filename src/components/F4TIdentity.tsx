import React from 'react';
import { Bot, User } from 'lucide-react';
import { f4tSdk } from '../free4talk/sdk';

interface F4TAvatarProps {
  userId?: string | null;
  isBot?: boolean;
  inFree4Talk: boolean;
  sizeClass?: string;
  ringClass?: string;
}

export const F4TAvatar: React.FC<F4TAvatarProps> = ({
  userId,
  isBot = false,
  inFree4Talk,
  sizeClass = 'w-8 h-8',
  ringClass = 'border border-[#2b6b5a]',
}) => {
  if (isBot) {
    return (
      <div
        className={`${sizeClass} ${ringClass} rounded-full shrink-0 bg-[#1a4338] text-[#e8b838] flex items-center justify-center`}
        aria-label="Bot avatar"
      >
        <Bot className="w-4 h-4" />
      </div>
    );
  }

  if (inFree4Talk && userId) {
    return (
      <div
        className={`${sizeClass} ${ringClass} rounded-full overflow-hidden shrink-0 bg-[#113128] relative`}
      >
        <iframe
          title="Player avatar"
          src={f4tSdk.getAvatarUrl(userId)}
          sandbox="allow-scripts allow-same-origin"
          scrolling="no"
          className="w-full h-full border-0 pointer-events-none block"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${ringClass} rounded-full shrink-0 bg-[#173f34] text-[#d9e7e0] flex items-center justify-center`}
      aria-label="Player avatar"
    >
      <User className="w-4 h-4" />
    </div>
  );
};

interface F4TNameProps {
  userId?: string | null;
  fallbackLabel: string;
  inFree4Talk: boolean;
  isBot?: boolean;
  widthClass?: string;
  fontSize?: string;
  fontWeight?: string;
  lineHeight?: string;
  color?: string;
  textAlign?: 'left' | 'center' | 'right';
  className?: string;
}

/**
 * Official Free4Talk name iframe wrapper.
 * - Never uses w-auto (HTML iframes default to 300px wide).
 * - Matches exact system sans-serif stack, fontSize, fontWeight, lineHeight, and solid color.
 * - Uses sandbox="allow-scripts allow-same-origin" and pointer-events-none.
 */
export const F4TName: React.FC<F4TNameProps> = ({
  userId,
  fallbackLabel,
  inFree4Talk,
  isBot = false,
  widthClass = 'w-[92px]',
  fontSize = '13px',
  fontWeight = '700',
  lineHeight = '18px',
  color = '#F4F1E8',
  textAlign = 'left',
  className = '',
}) => {
  const heightPx = `${parseInt(lineHeight, 10) || 18}px`;

  if (inFree4Talk && userId && !isBot) {
    const src = f4tSdk.getNameUrl(userId, {
      fontSize,
      fontWeight,
      lineHeight,
      color,
      textAlign,
    });
    return (
      <span
        className={`inline-flex items-center shrink-0 align-middle overflow-hidden ${widthClass} ${className}`}
        style={{ height: heightPx }}
      >
        <iframe
          title="Player name"
          src={src}
          sandbox="allow-scripts allow-same-origin"
          scrolling="no"
          className="w-full h-full border-0 pointer-events-none block bg-transparent"
          style={{ height: heightPx }}
        />
      </span>
    );
  }

  return (
    <span
      className={`font-f4t inline-flex items-center truncate shrink-0 align-middle ${className}`}
      style={{
        fontSize,
        fontWeight,
        lineHeight,
        color,
        height: heightPx,
        justifyContent:
          textAlign === 'right'
            ? 'flex-end'
            : textAlign === 'center'
            ? 'center'
            : 'flex-start',
        textAlign,
      }}
    >
      {fallbackLabel}
    </span>
  );
};
