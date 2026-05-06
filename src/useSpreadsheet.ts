import { useState, useCallback, useMemo, useEffect } from 'react';
import { extractDependencies, hasCycle, getRecalculationOrder, Parser, parseTokens } from './engine';

export const getColName = (idx: number): string => {
  let name = '';
  let i = idx;
  do {
    name = String.fromCharCode(65 + (i % 26)) + name;
    i = Math.floor(i / 26) - 1;
  } while (i >= 0);
  return name;
};

export const parseCellRef = (id: string): { col: number; row: number } | null => {
  const match = id.match(/^([A-Z]+)(\d+)$/);
  if (!match) return null;
  let col = 0;
  for (let i = 0; i < match[1].length; i++) {
    col = col * 26 + (match[1].charCodeAt(i) - 64);
  }
  return { col: col - 1, row: parseInt(match[2]) - 1 };
};

export const useSpreadsheet = (initialRows: number = 10, initialCols: number = 10) => {
  const [rows, setRows] = useState(() => {
    const saved = localStorage.getItem('spreadsheet_rows');
    return saved ? parseInt(saved, 10) : initialRows;
  });
  const [cols, setCols] = useState(() => {
    const saved = localStorage.getItem('spreadsheet_cols');
    return saved ? parseInt(saved, 10) : initialCols;
  });

  const [cells, setCells] = useState<Record<string, string>>(() => {
    const saved = localStorage.getItem('spreadsheet_cells');
    return saved ? JSON.parse(saved) : {};
  });

  const [computed, setComputed] = useState<Record<string, string | number>>({});
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [circular, setCircular] = useState<Record<string, boolean>>({});
  const [selectedCell, setSelectedCell] = useState<string | null>(null);
  
  // Selection and Fill
  const [selectionRange, setSelectionRange] = useState<{ start: string, end: string } | null>(null);
  const [fillTargetRange, setFillTargetRange] = useState<{ start: string, end: string } | null>(null);

  const [history, setHistory] = useState<Record<string, string>[]>([{}]);
  const [historyIndex, setHistoryIndex] = useState(0);

  // Initialize history with loaded cells on mount
  useEffect(() => {
    setHistory([cells]);
  }, []); // Only on mount

  // Save to localStorage on change
  useEffect(() => {
    localStorage.setItem('spreadsheet_rows', rows.toString());
    localStorage.setItem('spreadsheet_cols', cols.toString());
    localStorage.setItem('spreadsheet_cells', JSON.stringify(cells));
  }, [rows, cols, cells]);

  const recalculateAll = useCallback((currentCells: Record<string, string>) => {
    const dependenciesMap = new Map<string, Set<string>>();
    
    Object.keys(currentCells).forEach((id) => {
      const deps = extractDependencies(currentCells[id]);
      dependenciesMap.set(id, new Set(deps));
    });

    const newCircular: Record<string, boolean> = {};
    if (hasCycle(dependenciesMap)) {
      const findCycleNodes = () => {
        const cycleNodes = new Set<string>();
        
        const checkCycle = (startNode: string) => {
          const visited = new Set<string>();
          const stack = new Set<string>();
          let foundCycle = false;

          const dfs = (node: string) => {
            if (stack.has(node)) {
              foundCycle = true;
              cycleNodes.add(node);
              return;
            }
            if (visited.has(node)) return;

            visited.add(node);
            stack.add(node);
            
            const deps = dependenciesMap.get(node) || new Set();
            for (const dep of deps) {
              dfs(dep);
              if (foundCycle) cycleNodes.add(node);
            }
            
            stack.delete(node);
          };

          dfs(startNode);
          return foundCycle;
        };

        for (const node of dependenciesMap.keys()) {
          if (!cycleNodes.has(node)) {
            checkCycle(node);
          }
        }
        return cycleNodes;
      };

      const involved = findCycleNodes();
      for (const node of involved) {
        newCircular[node] = true;
      }
    }
    
    const order = getRecalculationOrder(dependenciesMap);
    
    const newComputed: Record<string, string | number> = {};
    const newErrors: Record<string, boolean> = {};

    const getValue = (id: string): number => {
      if (newCircular[id]) throw new Error('Circular');
      
      const raw = currentCells[id];
      if (!raw) return 0;
      
      const val = newComputed[id];
      if (val === undefined) {
          const num = parseFloat(raw);
          if (!isNaN(num)) return num;
          return 0;
      }
      
      if (typeof val === 'number') return val;
      if (val === '#CIRCULAR' || val === '#ERROR') throw new Error(val);
      
      const num = parseFloat(val);
      if (isNaN(num)) throw new Error('Not a number');
      return num;
    };

    for (const id of order) {
      if (newCircular[id]) {
        newComputed[id] = '#CIRCULAR';
        continue;
      }

      const raw = currentCells[id];
      if (!raw) {
        newComputed[id] = '';
        continue;
      }

      if (raw.startsWith('=')) {
        try {
          const parser = new Parser(parseTokens(raw.substring(1)), getValue);
          const result = parser.parse();
          // To avoid issues with floating point math (e.g. 0.1 + 0.2 = 0.30000000000000004)
          newComputed[id] = Math.round(result * 100000000) / 100000000;
        } catch (e) {
          newComputed[id] = '#ERROR';
          newErrors[id] = true;
        }
      } else {
        const num = parseFloat(raw);
        if (!isNaN(num) && num.toString() === raw.trim()) {
          newComputed[id] = num;
        } else {
          newComputed[id] = raw;
        }
      }
    }
    
    setComputed(newComputed);
    setErrors(newErrors);
    setCircular(newCircular);

  }, []);

  // Initialize recalculation on mount
  useEffect(() => {
    recalculateAll(cells);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateCell = useCallback((id: string, value: string) => {
    const newCells = { ...cells, [id]: value };
    if (value.trim() === '') {
      delete newCells[id];
    }
    
    setCells(newCells);
    
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(newCells);
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);

    recalculateAll(newCells);
  }, [cells, history, historyIndex, recalculateAll]);

  const bulkUpdate = useCallback((updates: Record<string, string>) => {
    const newCells = { ...cells };
    let changed = false;
    for (const [id, value] of Object.entries(updates)) {
      if (value.trim() === '') {
        if (newCells[id] !== undefined) {
          delete newCells[id];
          changed = true;
        }
      } else {
        if (newCells[id] !== value) {
          newCells[id] = value;
          changed = true;
        }
      }
    }

    if (changed) {
      setCells(newCells);
      const newHistory = history.slice(0, historyIndex + 1);
      newHistory.push(newCells);
      setHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);
      recalculateAll(newCells);
    }
  }, [cells, history, historyIndex, recalculateAll]);

  const undo = useCallback(() => {
    if (historyIndex > 0) {
      const prevIndex = historyIndex - 1;
      setHistoryIndex(prevIndex);
      const prevCells = history[prevIndex];
      setCells(prevCells);
      recalculateAll(prevCells);
    }
  }, [history, historyIndex, recalculateAll]);

  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const nextIndex = historyIndex + 1;
      setHistoryIndex(nextIndex);
      const nextCells = history[nextIndex];
      setCells(nextCells);
      recalculateAll(nextCells);
    }
  }, [history, historyIndex, recalculateAll]);

  const addRow = useCallback(() => setRows(r => r + 1), []);
  const addCol = useCallback(() => setCols(c => c + 1), []);

  const removeRow = useCallback(() => {
    if (rows <= 1) return;
    const removedRow = rows;
    // Clean up cells in the removed row
    const newCells = { ...cells };
    let changed = false;
    for (let c = 0; c < cols; c++) {
      const id = `${getColName(c)}${removedRow}`;
      if (newCells[id]) {
        delete newCells[id];
        changed = true;
      }
    }
    setRows(r => r - 1);
    if (changed) {
      setCells(newCells);
      recalculateAll(newCells);
      const newHistory = history.slice(0, historyIndex + 1);
      newHistory.push(newCells);
      setHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);
    }
    // Deselect if selected cell was in removed row
    if (selectedCell) {
      const ref = parseCellRef(selectedCell);
      if (ref && ref.row >= rows - 1) {
        setSelectedCell(null);
      }
    }
  }, [rows, cols, cells, history, historyIndex, recalculateAll, selectedCell]);

  const removeCol = useCallback(() => {
    if (cols <= 1) return;
    const removedColName = getColName(cols - 1);
    // Clean up cells in the removed column
    const newCells = { ...cells };
    let changed = false;
    for (let r = 1; r <= rows; r++) {
      const id = `${removedColName}${r}`;
      if (newCells[id]) {
        delete newCells[id];
        changed = true;
      }
    }
    setCols(c => c - 1);
    if (changed) {
      setCells(newCells);
      recalculateAll(newCells);
      const newHistory = history.slice(0, historyIndex + 1);
      newHistory.push(newCells);
      setHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);
    }
    // Deselect if selected cell was in removed column
    if (selectedCell) {
      const ref = parseCellRef(selectedCell);
      if (ref && ref.col >= cols - 1) {
        setSelectedCell(null);
      }
    }
  }, [rows, cols, cells, history, historyIndex, recalculateAll, selectedCell]);

  /**
   * Get precedents (cells this cell depends on) and dependents (cells that depend on this cell)
   */
  const getDependencies = useCallback((cellId: string | null): { precedents: string[]; dependents: string[] } => {
    if (!cellId) return { precedents: [], dependents: [] };

    // Precedents: cells that cellId's formula references
    const raw = cells[cellId] || '';
    const precedents = extractDependencies(raw);

    // Dependents: cells whose formulas reference cellId
    const dependents: string[] = [];
    for (const [id, value] of Object.entries(cells)) {
      if (id === cellId) continue;
      const deps = extractDependencies(value);
      if (deps.includes(cellId)) {
        dependents.push(id);
      }
    }

    return { precedents, dependents };
  }, [cells]);

  /**
   * Export current grid as CSV and trigger download
   */
  const exportCSV = useCallback(() => {
    const csvRows: string[] = [];

    // Data rows
    for (let r = 1; r <= rows; r++) {
      const rowData: string[] = [];
      for (let c = 0; c < cols; c++) {
        const id = `${getColName(c)}${r}`;
        const val = computed[id];
        if (val === undefined || val === '') {
          rowData.push('');
        } else {
          // Escape values with commas or quotes
          const strVal = String(val);
          if (strVal.includes(',') || strVal.includes('"') || strVal.includes('\n')) {
            rowData.push(`"${strVal.replace(/"/g, '""')}"`);
          } else {
            rowData.push(strVal);
          }
        }
      }
      csvRows.push(rowData.join(','));
    }

    const csvContent = csvRows.join('\n');
    
    // Use a Data URI to bypass ObjectURL filename issues in some browsers
    const uri = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', uri);
    link.setAttribute('download', 'spreadsheet.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [rows, cols, computed]);

  /**
   * Navigate from the current cell in a direction, returning the target cell ID
   */
  const navigate = useCallback((fromId: string, direction: 'up' | 'down' | 'left' | 'right' | 'tab'): string | null => {
    const ref = parseCellRef(fromId);
    if (!ref) return null;

    let { col, row } = ref;

    switch (direction) {
      case 'up':    row = Math.max(0, row - 1); break;
      case 'down':  row = Math.min(rows - 1, row + 1); break;
      case 'left':  col = Math.max(0, col - 1); break;
      case 'right':
      case 'tab':   col = Math.min(cols - 1, col + 1); break;
    }

    return `${getColName(col)}${row + 1}`;
  }, [rows, cols]);

  // Memoize dependency info for the selected cell
  const selectedDeps = useMemo(() => getDependencies(selectedCell), [getDependencies, selectedCell]);

  const resetSpreadsheet = useCallback(() => {
    localStorage.removeItem('spreadsheet_rows');
    localStorage.removeItem('spreadsheet_cols');
    localStorage.removeItem('spreadsheet_cells');
    setRows(initialRows);
    setCols(initialCols);
    setCells({});
    setHistory([{}]);
    setHistoryIndex(0);
    setSelectedCell('A1');
    setSelectionRange(null);
    setFillTargetRange(null);
    recalculateAll({});
  }, [initialRows, initialCols, recalculateAll]);

  return {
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
    addRow,
    addCol,
    removeRow,
    removeCol,
    exportCSV,
    resetSpreadsheet,
    navigate,
    canUndo: historyIndex > 0,
    canRedo: historyIndex < history.length - 1
  };
};
