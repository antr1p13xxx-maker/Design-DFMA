import React from 'react';

interface EditableTextProps {
  value: string;
  editing: boolean;
  onChange: (next: string) => void;
  multiline?: boolean;
  rows?: number;
  className?: string;
  inputClassName?: string;
  ariaLabel?: string;
}

export function EditableText({
  value,
  editing,
  onChange,
  multiline = false,
  rows = 3,
  className = '',
  inputClassName = '',
  ariaLabel = 'Edit teks',
}: EditableTextProps) {
  if (!editing) {
    return <span className={className}>{value}</span>;
  }

  const sharedInputClass =
    'bg-[#EFF6FF]/70 border border-dashed border-[#1D4ED8]/60 rounded px-1.5 py-0.5 text-inherit font-inherit tracking-inherit leading-inherit focus:outline-none focus:bg-white focus:border-[#1D4ED8] focus:border-solid transition-colors';

  const stopClick = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
  };

  if (multiline) {
    return (
      <textarea
        rows={rows}
        value={value}
        aria-label={ariaLabel}
        onClick={stopClick}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full resize-y ${sharedInputClass} ${inputClassName}`}
      />
    );
  }

  return (
    <input
      type="text"
      value={value}
      aria-label={ariaLabel}
      onClick={stopClick}
      onKeyDown={(e) => {
        stopClick(e);
        if (e.key === ' ') e.stopPropagation();
      }}
      onChange={(e) => onChange(e.target.value)}
      className={`${sharedInputClass} ${inputClassName}`}
    />
  );
}
