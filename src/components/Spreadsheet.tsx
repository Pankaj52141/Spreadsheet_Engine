import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useSpreadsheet, getColName, parseCellRef } from '../useSpreadsheet';
import { expandRange, buildCellId, shiftFormula } from '../engine';
import { Cell } from './Cell';
import { Undo, Redo, Plus, Minus, Download, Trash2 } from 'lucide-react';

export const Spreadsheet: React.FC = () => {
  const {
    rows,
    cols,
    cells,
    computed,
    errors,
    circular,
    selectedCell,
    setSelectedCell,
    selectionRange,
    setSelectionRange,
    fillTargetRange,
    setFillTargetRange,
    selectedDeps,
    updateCell,
    bulkUpdate,
    undo,
    redo,
    canUndo,
    canRedo,
    addRow,
    addCol,
    removeRow,
    removeCol,
    exportCSV,
    resetSpreadsheet,
    navigate
  } = useSpreadsheet(10, 10);

  // Formula bar state
  const [formulaInput, setFormulaInput] = useState('');
  const [isFormulaFocused, setIsFormulaFocused] = useState(false);
  const formulaRef = useRef<HTMLInputElement>(null);

  // Drag states
  const [isDraggingSelection, setIsDraggingSelection] = useState(false);
  const [isDraggingFill, setIsDraggingFill] = useState(false);
  
  // Modal state
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Sync formula bar with selected cell
  useEffect(() => {
    if (selectedCell && !isFormulaFocused) {
      setFormulaInput(cells[selectedCell] || '');
    }
  }, [selectedCell, cells, isFormulaFocused]);

  const handleFormulaSubmit = useCallback(() => {
    if (selectedCell) {
      updateCell(selectedCell, formulaInput);
    }
    setIsFormulaFocused(false);
  }, [selectedCell, formulaInput, updateCell]);

  const handleFormulaKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleFormulaSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setFormulaInput(selectedCell ? (cells[selectedCell] || '') : '');
      setIsFormulaFocused(false);
    }
  }, [handleFormulaSubmit, selectedCell, cells]);

  const handleNavigate = useCallback((fromId: string, direction: 'up' | 'down' | 'left' | 'right' | 'tab') => {
    const target = navigate(fromId, direction);
    if (target) {
      setSelectedCell(target);
      setSelectionRange({ start: target, end: target });
    }
  }, [navigate, setSelectedCell, setSelectionRange]);

  const handleSelect = useCallback((id: string, isShift: boolean) => {
    if (isShift && selectedCell) {
      setSelectionRange({ start: selectedCell, end: id });
    } else {
      setSelectedCell(id);
      setSelectionRange({ start: id, end: id });
    }
  }, [selectedCell, setSelectedCell, setSelectionRange]);

  // Drag Handlers
  const handleCellMouseDown = useCallback((e: React.MouseEvent, id: string) => {
    if (e.button !== 0) return; // only left click
    if (e.shiftKey) {
      handleSelect(id, true);
    } else {
      handleSelect(id, false);
      setIsDraggingSelection(true);
    }
  }, [handleSelect]);

  const handleCellMouseEnter = useCallback((id: string) => {
    if (isDraggingSelection && selectionRange) {
      setSelectionRange({ start: selectionRange.start, end: id });
    } else if (isDraggingFill && selectionRange) {
      setFillTargetRange({ start: selectionRange.start, end: id });
    }
  }, [isDraggingSelection, isDraggingFill, selectionRange, setSelectionRange, setFillTargetRange]);

  const handleMouseUp = useCallback(() => {
    if (isDraggingFill && selectionRange && fillTargetRange) {
      // Execute Fill
      const startRef = parseCellRef(selectionRange.start);
      const endRef = parseCellRef(selectionRange.end);
      const targetEndRef = parseCellRef(fillTargetRange.end);

      if (startRef && endRef && targetEndRef) {
        const selMinCol = Math.min(startRef.col, endRef.col);
        const selMaxCol = Math.max(startRef.col, endRef.col);
        const selMinRow = Math.min(startRef.row, endRef.row);
        const selMaxRow = Math.max(startRef.row, endRef.row);

        const fillMinCol = Math.min(selMinCol, targetEndRef.col);
        const fillMaxCol = Math.max(selMaxCol, targetEndRef.col);
        const fillMinRow = Math.min(selMinRow, targetEndRef.row);
        const fillMaxRow = Math.max(selMaxRow, targetEndRef.row);

        const selWidth = selMaxCol - selMinCol + 1;
        const selHeight = selMaxRow - selMinRow + 1;

        const updates: Record<string, string> = {};

        for (let r = fillMinRow; r <= fillMaxRow; r++) {
          for (let c = fillMinCol; c <= fillMaxCol; c++) {
            // Skip the original selection
            if (r >= selMinRow && r <= selMaxRow && c >= selMinCol && c <= selMaxCol) continue;

            const targetId = buildCellId(c, r);
            
            // Determine source cell to copy from (wrap around if selection is smaller than fill area)
            const srcColOffset = (c - selMinCol) % selWidth;
            const srcRowOffset = (r - selMinRow) % selHeight;
            
            // The offset is relative to the start of the pattern block
            const actualSrcCol = selMinCol + srcColOffset;
            const actualSrcRow = selMinRow + srcRowOffset;
            const srcId = buildCellId(actualSrcCol, actualSrcRow);
            
            const rawVal = cells[srcId] || '';
            const colDiff = c - actualSrcCol;
            const rowDiff = r - actualSrcRow;

            updates[targetId] = shiftFormula(rawVal, colDiff, rowDiff);
          }
        }
        bulkUpdate(updates);
        setSelectionRange({ start: buildCellId(fillMinCol, fillMinRow), end: buildCellId(fillMaxCol, fillMaxRow) });
      }
    }

    setIsDraggingSelection(false);
    setIsDraggingFill(false);
    setFillTargetRange(null);
  }, [isDraggingSelection, isDraggingFill, selectionRange, fillTargetRange, cells, bulkUpdate, setSelectionRange, setFillTargetRange]);

  const handleFillHandleMouseDown = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setIsDraggingFill(true);
    if (selectionRange) {
      setFillTargetRange(selectionRange);
    }
  }, [selectionRange, setFillTargetRange]);

  // Global mouse up
  useEffect(() => {
    window.addEventListener('mouseup', handleMouseUp);
    return () => window.removeEventListener('mouseup', handleMouseUp);
  }, [handleMouseUp]);

  // Keyboard Shortcuts (Copy, Paste, Delete)
  useEffect(() => {
    const handleGlobalKeyDown = async (e: KeyboardEvent) => {
      // Don't trigger if user is typing in an input (except our formula bar or cell input)
      if (e.target instanceof HTMLInputElement && e.target !== formulaRef.current && !e.target.classList.contains('cell-input')) {
        return;
      }
      // If we are actively editing a cell, don't hijack copy/paste/delete
      if (e.target instanceof HTMLInputElement && e.target.classList.contains('cell-input')) {
         return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectionRange) {
        // Bulk delete
        e.preventDefault();
        const rangeCells = expandRange(selectionRange.start, selectionRange.end);
        const updates: Record<string, string> = {};
        for (const cid of rangeCells) {
          updates[cid] = '';
        }
        bulkUpdate(updates);
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'c' && selectionRange) {
        // Copy to clipboard as TSV
        e.preventDefault();
        const startRef = parseCellRef(selectionRange.start);
        const endRef = parseCellRef(selectionRange.end);
        if (startRef && endRef) {
          const minCol = Math.min(startRef.col, endRef.col);
          const maxCol = Math.max(startRef.col, endRef.col);
          const minRow = Math.min(startRef.row, endRef.row);
          const maxRow = Math.max(startRef.row, endRef.row);

          let tsv = '';
          for (let r = minRow; r <= maxRow; r++) {
            const rowData: string[] = [];
            for (let c = minCol; c <= maxCol; c++) {
              const id = buildCellId(c, r);
              rowData.push(cells[id] || '');
            }
            tsv += rowData.join('\t') + '\n';
          }
          try {
            await navigator.clipboard.writeText(tsv.trimEnd());
          } catch (err) {
            console.error('Clipboard copy failed:', err);
          }
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'v' && selectedCell) {
        // Paste from clipboard
        e.preventDefault();
        try {
          const text = await navigator.clipboard.readText();
          if (!text) return;
          
          const pasteRows = text.split(/\r?\n/).map(row => row.split('\t'));
          const startRef = parseCellRef(selectedCell);
          
          if (startRef) {
            const updates: Record<string, string> = {};
            let maxCol = startRef.col;
            let maxRow = startRef.row;

            for (let r = 0; r < pasteRows.length; r++) {
              const rowData = pasteRows[r];
              for (let c = 0; c < rowData.length; c++) {
                const targetCol = startRef.col + c;
                const targetRow = startRef.row + r;
                if (targetCol < cols && targetRow < rows) {
                  const targetId = buildCellId(targetCol, targetRow);
                  updates[targetId] = shiftFormula(rowData[c], c, r);
                  maxCol = Math.max(maxCol, targetCol);
                  maxRow = Math.max(maxRow, targetRow);
                }
              }
            }
            bulkUpdate(updates);
            setSelectionRange({ start: selectedCell, end: buildCellId(maxCol, maxRow) });
          }
        } catch (err) {
          console.error('Clipboard paste failed:', err);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [selectionRange, selectedCell, cells, cols, rows, bulkUpdate, setSelectionRange]);

  // Compute bounding boxes for selection and fill targets
  const getRangeBounds = (range: { start: string, end: string } | null) => {
    if (!range) return new Set<string>();
    return new Set(expandRange(range.start, range.end));
  };

  const selectionSet = useMemo(() => getRangeBounds(selectionRange), [selectionRange]);
  const fillSet = useMemo(() => getRangeBounds(fillTargetRange), [fillTargetRange]);

  // Build sets for fast lookup
  const precedentSet = new Set(selectedDeps.precedents);
  const dependentSet = new Set(selectedDeps.dependents);

  const colHeaders = Array.from({ length: cols }, (_, i) => getColName(i));
  const rowHeaders = Array.from({ length: rows }, (_, i) => i + 1);

  // Calculate coordinates to place the fill handle
  let fillHandleCell = '';
  if (selectionRange) {
    const startRef = parseCellRef(selectionRange.start);
    const endRef = parseCellRef(selectionRange.end);
    if (startRef && endRef) {
      fillHandleCell = buildCellId(Math.max(startRef.col, endRef.col), Math.max(startRef.row, endRef.row));
    }
  }

  return (
    <div className="spreadsheet-container">
      {/* Toolbar */}
      <div className="toolbar">
        <div className="toolbar-group">
          <button onClick={undo} disabled={!canUndo} className="btn btn-undo" title="Undo"><Undo size={16} /></button>
          <button onClick={redo} disabled={!canRedo} className="btn btn-undo" title="Redo"><Redo size={16} /></button>
          <div className="toolbar-divider" />
          <button onClick={exportCSV} className="btn btn-export" title="Download as CSV"><Download size={16} /> CSV</button>
          <div className="toolbar-divider" />
          <button onClick={() => setShowResetConfirm(true)} className="btn btn-danger" title="Reset Sheet"><Trash2 size={16} /> Reset</button>
        </div>
        <div className="toolbar-group">
          <button onClick={removeRow} disabled={rows <= 1} className="btn btn-remove" title="Remove Row"><Minus size={16} /> Row</button>
          <button onClick={removeCol} disabled={cols <= 1} className="btn btn-remove" title="Remove Column"><Minus size={16} /> Col</button>
          <div className="toolbar-divider" />
          <button onClick={addRow} className="btn btn-add"><Plus size={16} /> Row</button>
          <button onClick={addCol} className="btn btn-add"><Plus size={16} /> Col</button>
        </div>
      </div>

      {/* Formula Bar */}
      <div className="formula-bar">
        <div className="formula-bar-label">
          {selectedCell || '—'}
        </div>
        <div className="formula-bar-fx">fx</div>
        <input
          ref={formulaRef}
          type="text"
          className="formula-bar-input"
          value={formulaInput}
          placeholder={selectedCell ? 'Enter value or formula (e.g. =SUM(A1:A5))' : 'Select a cell'}
          disabled={!selectedCell}
          onChange={(e) => setFormulaInput(e.target.value)}
          onFocus={() => setIsFormulaFocused(true)}
          onBlur={handleFormulaSubmit}
          onKeyDown={handleFormulaKeyDown}
        />
      </div>

      {/* Grid */}
      <div className="grid-wrapper">
        <div 
          className="grid" 
          style={{ gridTemplateColumns: `50px repeat(${cols}, 100px)` }}
        >
          {/* Header Row */}
          <div className="header-cell corner"></div>
          {colHeaders.map((col) => (
            <div key={col} className="header-cell col-header">{col}</div>
          ))}

          {/* Grid Rows */}
          {rowHeaders.map((row) => (
            <React.Fragment key={row}>
              <div className="header-cell row-header">{row}</div>
              {colHeaders.map((col) => {
                const id = `${col}${row}`;
                const inSelection = selectionSet.has(id);
                const inFillTarget = fillSet.has(id);
                
                return (
                  <div 
                    key={id} 
                    className="cell-wrapper"
                    onMouseDown={(e) => handleCellMouseDown(e, id)}
                    onMouseEnter={() => handleCellMouseEnter(id)}
                  >
                    <Cell
                      id={id}
                      rawValue={cells[id]}
                      computedValue={computed[id]}
                      hasError={errors[id]}
                      isCircular={circular[id]}
                      isSelected={selectedCell === id}
                      isPrecedent={precedentSet.has(id)}
                      isDependent={dependentSet.has(id)}
                      inSelection={inSelection}
                      inFillTarget={inFillTarget}
                      overrideDisplayValue={(selectedCell === id && isFormulaFocused) ? formulaInput : undefined}
                      onUpdate={updateCell}
                      onSelect={(cellId) => handleSelect(cellId, false)}
                      onNavigate={handleNavigate}
                    />
                    {id === fillHandleCell && (
                      <div 
                        className="fill-handle" 
                        onMouseDown={handleFillHandleMouseDown}
                      />
                    )}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Reset Confirmation Modal */}
      {showResetConfirm && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Reset sheet?</h3>
            <p>This will clear all cells and cannot be undone.</p>
            <div className="modal-buttons">
              <button className="btn" onClick={() => setShowResetConfirm(false)}>Cancel</button>
              <button className="btn btn-danger" onClick={() => {
                resetSpreadsheet();
                setShowResetConfirm(false);
              }}>
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
