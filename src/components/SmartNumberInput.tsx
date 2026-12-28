import React, { useEffect, useRef, useState } from 'react';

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
 * without clamping mid-keystroke. Supports mouse wheel and arrow keys to
 * increment/decrement (Shift = 10x faster, Alt = 0.1x finer).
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
  const inputRef = useRef<HTMLInputElement | null>(null);
  const latestRef = useRef({ value, draft, min, max, step, precision, onCommit });
  latestRef.current = { value, draft, min, max, step, precision, onCommit };

  useEffect(() => {
    if (!focused) {
      setDraft(formatVal(value));
    }
  }, [value, focused, precision]);

  const applyDelta = (direction: 1 | -1, shiftKey: boolean, altKey: boolean) => {
    const {
      value: curVal,
      draft: curDraft,
      min: minV,
      max: maxV,
      step: propStep,
      precision: prec,
      onCommit: commitFn,
    } = latestRef.current;

    const baseStep =
      propStep ?? (prec <= 0 ? 1 : prec === 1 ? 0.5 : prec === 2 ? 0.05 : 0.01);
    const mult = shiftKey ? 10 : altKey ? 0.1 : 1;
    const parsedDraft = Number(curDraft.replace(',', '.').trim());
    const base = Number.isFinite(parsedDraft) && curDraft.trim() !== '' ? parsedDraft : curVal;
    let next = Number((base + direction * baseStep * mult).toFixed(Math.max(prec, 3)));
    if (minV !== undefined && next < minV) next = minV;
    if (maxV !== undefined && next > maxV) next = maxV;
    const rounded = Number(next.toFixed(Math.max(prec, 2)));
    commitFn(rounded);
    setDraft(String(Number(rounded.toFixed(prec))));
  };

  // Non-passive wheel listener so scrolling over the input doesn't scroll the sidebar
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (el.disabled) return;
      if (e.deltaY === 0) return;
      e.preventDefault();
      e.stopPropagation();
      const dir: 1 | -1 = e.deltaY < 0 ? 1 : -1;
      applyDelta(dir, e.shiftKey, e.altKey);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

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
      ref={inputRef}
      type="text"
      inputMode="decimal"
      value={draft}
      placeholder={placeholder}
      step={step}
      className={className}
      title="Lăn chuột hoặc ↑/↓ để tăng giảm (Shift: nhanh hơn)"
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
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          applyDelta(1, e.shiftKey, e.altKey);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          applyDelta(-1, e.shiftKey, e.altKey);
        }
      }}
    />
  );
};
