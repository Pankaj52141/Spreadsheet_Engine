import React, { useState, useEffect, useRef, useCallback } from 'react';

interface CellProps {
  id: string;
  rawValue: string;
  computedValue: string | number;
  hasError: boolean;
  isCircular: boolean;
  isSelected: boolean;
  isPrecedent: boolean;
  isDependent: boolean;
  inSelection?: boolean;
  inFillTarget?: boolean;
  overrideDisplayValue?: string;
  onUpdate: (id: string, value: string) => void;
  onSelect: (id: string) => void;
  onNavigate: (id: string, direction: 'up' | 'down' | 'left' | 'right' | 'tab') => void;
}

export const Cell: React.FC<CellProps> = ({
  id,
  rawValue,
  computedValue,
  hasError,
  isCircular,
  isSelected,
  isPrecedent,
  isDependent,
  inSelection,
  inFillTarget,
  overrideDisplayValue,
  onUpdate,
  onSelect,
  onNavigate,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [inputValue, setInputValue] = useState(rawValue || '');
  const inputRef = useRef<HTMLInputElement>(null);
  const cellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInputValue(rawValue || '');
  }, [rawValue]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isEditing]);

  // Focus the cell div when selected (for keyboard events)
  useEffect(() => {
    if (isSelected && !isEditing && cellRef.current) {
      cellRef.current.focus();
    }
  }, [isSelected, isEditing]);

  const commitValue = useCallback(() => {
    setIsEditing(false);
    if (inputValue !== (rawValue || '')) {
      onUpdate(id, inputValue);
    }
  }, [id, inputValue, rawValue, onUpdate]);

  const handleClick = useCallback(() => {
    onSelect(id);
  }, [id, onSelect]);

  const handleDoubleClick = useCallback(() => {
    onSelect(id);
    setIsEditing(true);
  }, [id, onSelect]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitValue();
      onNavigate(id, 'down');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      commitValue();
      onNavigate(id, 'tab');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setInputValue(rawValue || '');
      setIsEditing(false);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      commitValue();
      onNavigate(id, 'up');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      commitValue();
      onNavigate(id, 'down');
    } else if (e.key === 'ArrowLeft') {
      const input = e.target as HTMLInputElement;
      if (input.selectionStart === 0 && input.selectionEnd === 0) {
        e.preventDefault();
        commitValue();
        onNavigate(id, 'left');
      }
    } else if (e.key === 'ArrowRight') {
      const input = e.target as HTMLInputElement;
      if (input.selectionStart === input.value.length && input.selectionEnd === input.value.length) {
        e.preventDefault();
        commitValue();
        onNavigate(id, 'right');
      }
    }
  };

  const handleCellKeyDown = (e: React.KeyboardEvent) => {
    if (isEditing) return;

    switch (e.key) {
      case 'ArrowUp':
        e.preventDefault();
        onNavigate(id, 'up');
        break;
      case 'ArrowDown':
        e.preventDefault();
        onNavigate(id, 'down');
        break;
      case 'ArrowLeft':
        e.preventDefault();
        onNavigate(id, 'left');
        break;
      case 'ArrowRight':
        e.preventDefault();
        onNavigate(id, 'right');
        break;
      case 'Tab':
        e.preventDefault();
        onNavigate(id, 'tab');
        break;
      case 'Enter':
        e.preventDefault();
        setIsEditing(true);
        break;
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        setInputValue('');
        onUpdate(id, '');
        break;
      default:
        // If it's a printable character, start editing with that character
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          setInputValue(e.key);
          setIsEditing(true);
        }
        break;
    }
  };

  const displayValue = overrideDisplayValue !== undefined 
    ? overrideDisplayValue 
    : (computedValue !== undefined && computedValue !== '' ? computedValue : '');
  
  let cellClass = 'cell';
  if (isCircular) cellClass += ' circular-error';
  else if (hasError) cellClass += ' formula-error';
  if (inSelection) cellClass += ' in-selection';
  if (inFillTarget) cellClass += ' in-fill-target';
  if (isSelected) cellClass += ' selected';
  if (isPrecedent) cellClass += ' precedent';
  if (isDependent) cellClass += ' dependent';

  return (
    <div 
      ref={cellRef}
      className={cellClass} 
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      onKeyDown={handleCellKeyDown}
      tabIndex={isSelected ? 0 : -1}
    >
      {isEditing ? (
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onBlur={commitValue}
          onKeyDown={handleInputKeyDown}
          className="cell-input"
        />
      ) : (
        <span className="cell-display">{displayValue}</span>
      )}
    </div>
  );
};
