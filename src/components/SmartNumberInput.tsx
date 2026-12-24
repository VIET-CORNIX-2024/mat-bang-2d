import React, { useEffect, useState } from 'react';

interface SmartNumberInputProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  className?: string;
  placeholder?: string;
  onCommit: (nextValue: number) => void;
}

/**
 * Numeric input that allows clearing the field completely and typing freely
 * without clamping mid-keystroke. Commits on Enter or blur.
 */
export const SmartNumberInput: React.FC<SmartNumberInputProps> = ({
  value,
  min,
  max,
  step,
  precision = 2,
  className,
  placeholder,
  onCommit,
}) => {
  const formatVal = (v: number) => {
    const rounded = Number(v.toFixed(precision));
    return String(rounded);
  };

  const [draft, setDraft] = useState<string>(formatVal(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatVal(value));
    }
  }, [value, focused, precision]);

  const commit = () => {
    const normalized = draft.replace(',', '.').trim();
    if (normalized === '') {
      setDraft(formatVal(value));
      return;
    }
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) {
      setDraft(formatVal(value));
      return;
    }
    let clamped = parsed;
    if (min !== undefined && clamped < min) clamped = min;
    if (max !== undefined && clamped > max) clamped = max;
    onCommit(clamped);
    setDraft(formatVal(clamped));
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={draft}
      placeholder={placeholder}
      step={step}
      className={className}
      onFocus={(e) => {
        setFocused(true);
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const raw = e.target.value;
        // Allow digits, minus, dot, comma, and empty string while typing
        if (/^-?[0-9]*[.,]?[0-9]*$/.test(raw)) {
          setDraft(raw);
        }
      }}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(formatVal(value));
          e.currentTarget.blur();
        }
      }}
    />
  );
};
