import React, { useLayoutEffect, useRef } from 'react';

interface RupiahInputProps {
  id: string;
  value: number;
  onChange: (value: number) => void;
  placeholder?: string;
  className?: string;
}

function formatWithDots(num: number): string {
  if (!Number.isFinite(num) || num <= 0) return '';
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(Math.round(num));
}

export const RupiahInput: React.FC<RupiahInputProps> = ({
  id,
  value,
  onChange,
  placeholder = '0',
  className = 'text-sm',
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingDigitsBeforeCaret = useRef<number | null>(null);

  const formattedValue = formatWithDots(value);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || pendingDigitsBeforeCaret.current === null) return;

    const targetDigits = pendingDigitsBeforeCaret.current;
    pendingDigitsBeforeCaret.current = null;

    let digitsSeen = 0;
    let caretPos = 0;
    while (caretPos < formattedValue.length && digitsSeen < targetDigits) {
      if (/\d/.test(formattedValue[caretPos])) {
        digitsSeen += 1;
      }
      caretPos += 1;
    }

    el.setSelectionRange(caretPos, caretPos);
  }, [formattedValue]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const selectionStart = e.target.selectionStart ?? raw.length;
    const digitsLeft = raw.slice(0, selectionStart).replace(/\D/g, '').length;
    pendingDigitsBeforeCaret.current = digitsLeft;

    const digitsOnly = raw.replace(/\D/g, '');
    if (!digitsOnly) {
      onChange(0);
      return;
    }

    // Clamp to safe integer range (up to 999 billion)
    const parsed = Math.min(999_999_999_999, Number.parseInt(digitsOnly, 10));
    onChange(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
  };

  return (
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 pointer-events-none">
        Rp
      </span>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={formattedValue}
        onChange={handleChange}
        placeholder={placeholder}
        className={`w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 font-mono tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${className}`}
      />
    </div>
  );
};
