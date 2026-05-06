export type CellId = string;

type Token =
  | { type: 'NUMBER'; value: number }
  | { type: 'CELL'; value: string }
  | { type: 'OPERATOR'; value: '+' | '-' | '*' | '/' }
  | { type: 'LPAREN' }
  | { type: 'RPAREN' }
  | { type: 'FUNCTION'; value: string }
  | { type: 'COLON' }
  | { type: 'COMMA' };

const FUNCTIONS = new Set(['SUM', 'AVG', 'AVERAGE', 'MIN', 'MAX', 'COUNT']);

export const parseTokens = (expr: string): Token[] => {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const char = expr[i];
    if (/\s/.test(char)) {
      i++;
      continue;
    }
    if (char === '+' || char === '-' || char === '*' || char === '/') {
      tokens.push({ type: 'OPERATOR', value: char });
      i++;
      continue;
    }
    if (char === '(') {
      tokens.push({ type: 'LPAREN' });
      i++;
      continue;
    }
    if (char === ')') {
      tokens.push({ type: 'RPAREN' });
      i++;
      continue;
    }
    if (char === ':') {
      tokens.push({ type: 'COLON' });
      i++;
      continue;
    }
    if (char === ',') {
      tokens.push({ type: 'COMMA' });
      i++;
      continue;
    }
    if (/[0-9.]/.test(char)) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i];
        i++;
      }
      tokens.push({ type: 'NUMBER', value: parseFloat(numStr) });
      continue;
    }
    if (/[A-Za-z]/.test(char)) {
      let str = '';
      while (i < expr.length && /[A-Za-z0-9]/.test(expr[i])) {
        str += expr[i];
        i++;
      }
      const upper = str.toUpperCase();
      if (FUNCTIONS.has(upper)) {
        tokens.push({ type: 'FUNCTION', value: upper });
      } else {
        tokens.push({ type: 'CELL', value: upper });
      }
      continue;
    }
    throw new Error(`Unknown character: ${char}`);
  }
  return tokens;
};

/**
 * Parse a cell ID like "A1" into { col: 0, row: 0 }
 */
export const parseCellId = (id: string): { col: number; row: number } => {
  const match = id.match(/^([A-Z]+)(\d+)$/);
  if (!match) throw new Error(`Invalid cell ID: ${id}`);
  let col = 0;
  for (let i = 0; i < match[1].length; i++) {
    col = col * 26 + (match[1].charCodeAt(i) - 64);
  }
  return { col: col - 1, row: parseInt(match[2]) - 1 };
};

/**
 * Build a cell ID from zero-based col/row indices
 */
export const buildCellId = (col: number, row: number): string => {
  if (col < 0 || row < 0) return '#REF!';
  let colStr = '';
  let c = col;
  do {
    colStr = String.fromCharCode(65 + (c % 26)) + colStr;
    c = Math.floor(c / 26) - 1;
  } while (c >= 0);
  return `${colStr}${row + 1}`;
};

/**
 * Shift cell references in a formula string by a row and col offset
 */
export const shiftFormula = (formula: string, colOffset: number, rowOffset: number): string => {
  if (!formula.startsWith('=')) return formula;
  
  // Replace cell references using regex
  // We use a regex that matches valid cell IDs but isn't part of a larger word
  const cellRegex = /\b([A-Z]+)(\d+)\b/g;
  
  return formula.replace(cellRegex, (match) => {
    // Check if it's actually a function name, which might look like a cell but is followed by (
    // Actually, function names are usually just letters (like SUM), not letters+numbers (like SUM1).
    // Let's assume letters+numbers is a cell reference.
    if (FUNCTIONS.has(match)) return match;

    try {
      const parsed = parseCellId(match);
      const newCol = parsed.col + colOffset;
      const newRow = parsed.row + rowOffset;
      return buildCellId(newCol, newRow);
    } catch {
      return match;
    }
  });
};

/**
 * Expand a range like A1:C3 into all cell IDs within that rectangle
 */
export const expandRange = (startCell: string, endCell: string): string[] => {
  const start = parseCellId(startCell);
  const end = parseCellId(endCell);
  const minCol = Math.min(start.col, end.col);
  const maxCol = Math.max(start.col, end.col);
  const minRow = Math.min(start.row, end.row);
  const maxRow = Math.max(start.row, end.row);

  const cells: string[] = [];
  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      cells.push(buildCellId(c, r));
    }
  }
  return cells;
};

export class Parser {
  private tokens: Token[];
  private pos = 0;
  private getValue: (cellId: string) => number;

  constructor(tokens: Token[], getValue: (cellId: string) => number) {
    this.tokens = tokens;
    this.getValue = getValue;
  }

  private peek(): Token | null {
    return this.tokens[this.pos] || null;
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  public parse(): number {
    if (this.tokens.length === 0) return 0;
    const value = this.parseExpression();
    if (this.pos < this.tokens.length) {
      throw new Error('Unexpected token at end of expression');
    }
    return value;
  }

  private parseExpression(): number {
    let value = this.parseTerm();

    while (true) {
      const p = this.peek();
      if (p?.type === 'OPERATOR' && (p.value === '+' || p.value === '-')) {
        const op = (this.consume() as { type: 'OPERATOR', value: string }).value as '+' | '-';
        const right = this.parseTerm();
        if (op === '+') value += right;
        if (op === '-') value -= right;
      } else {
        break;
      }
    }

    return value;
  }

  private parseTerm(): number {
    let value = this.parseFactor();

    while (true) {
      const p = this.peek();
      if (p?.type === 'OPERATOR' && (p.value === '*' || p.value === '/')) {
        const op = (this.consume() as { type: 'OPERATOR', value: string }).value as '*' | '/';
        const right = this.parseFactor();
        if (op === '*') value *= right;
        if (op === '/') {
          if (right === 0) throw new Error('Division by zero');
          value /= right;
        }
      } else {
        break;
      }
    }

    return value;
  }

  /**
   * Collect all numeric values from function arguments.
   * Arguments can be: single expressions, cell refs, or ranges (CELL:CELL).
   */
  private collectFunctionArgs(): number[] {
    const values: number[] = [];

    const collectOne = () => {
      // Check if this argument is a range: CELL COLON CELL
      if (
        this.peek()?.type === 'CELL' &&
        this.pos + 2 < this.tokens.length &&
        this.tokens[this.pos + 1]?.type === 'COLON' &&
        this.tokens[this.pos + 2]?.type === 'CELL'
      ) {
        const startCell = (this.consume() as { type: 'CELL'; value: string }).value;
        this.consume(); // consume COLON
        const endCell = (this.consume() as { type: 'CELL'; value: string }).value;
        const cellIds = expandRange(startCell, endCell);
        for (const cid of cellIds) {
          values.push(this.getValue(cid));
        }
      } else {
        // Single expression argument
        values.push(this.parseExpression());
      }
    };

    collectOne();
    while (this.peek()?.type === 'COMMA') {
      this.consume(); // consume COMMA
      collectOne();
    }

    return values;
  }

  private parseFactor(): number {
    const token = this.consume();
    if (!token) throw new Error('Unexpected end of expression');

    if (token.type === 'NUMBER') return token.value;

    if (token.type === 'FUNCTION') {
      const fnName = token.value;
      const lp = this.consume();
      if (lp?.type !== 'LPAREN') throw new Error(`Expected '(' after function ${fnName}`);

      const args = this.collectFunctionArgs();

      const rp = this.consume();
      if (rp?.type !== 'RPAREN') throw new Error(`Expected ')' after function arguments`);

      switch (fnName) {
        case 'SUM':
          return args.reduce((a, b) => a + b, 0);
        case 'AVG':
        case 'AVERAGE':
          if (args.length === 0) throw new Error('AVG requires at least one argument');
          return args.reduce((a, b) => a + b, 0) / args.length;
        case 'MIN':
          if (args.length === 0) throw new Error('MIN requires at least one argument');
          return Math.min(...args);
        case 'MAX':
          if (args.length === 0) throw new Error('MAX requires at least one argument');
          return Math.max(...args);
        case 'COUNT':
          return args.length;
        default:
          throw new Error(`Unknown function: ${fnName}`);
      }
    }

    if (token.type === 'CELL') {
      const val = this.getValue(token.value);
      if (isNaN(val)) throw new Error(`Invalid value in cell ${token.value}`);
      return val;
    }

    if (token.type === 'LPAREN') {
      const value = this.parseExpression();
      const next = this.consume();
      if (next?.type !== 'RPAREN') throw new Error("Expected ')'");
      return value;
    }

    if (token.type === 'OPERATOR' && (token.value === '-' || token.value === '+')) {
      const value = this.parseFactor();
      return token.value === '-' ? -value : value;
    }

    throw new Error(`Unexpected token: ${JSON.stringify(token)}`);
  }
}

export const extractDependencies = (expr: string): string[] => {
  if (!expr.startsWith('=')) return [];
  try {
    const tokens = parseTokens(expr.substring(1));
    const deps: string[] = [];

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.type === 'CELL') {
        // Check if this is part of a range (CELL:CELL)
        if (i + 2 < tokens.length && tokens[i + 1]?.type === 'COLON' && tokens[i + 2]?.type === 'CELL') {
          const startCell = t.value;
          const endCell = (tokens[i + 2] as { type: 'CELL'; value: string }).value;
          const rangeCells = expandRange(startCell, endCell);
          deps.push(...rangeCells);
          i += 2; // skip the COLON and end CELL
        } else {
          deps.push(t.value);
        }
      }
    }

    return deps;
  } catch (e) {
    // If it's malformed, we might not extract all dependencies properly,
    // but returning an empty array avoids crashing. We'll handle errors during evaluation.
    return [];
  }
};

export const hasCycle = (dependenciesMap: Map<string, Set<string>>): boolean => {
  const visited = new Set<string>();
  const recursionStack = new Set<string>();

  const isCyclic = (node: string): boolean => {
    if (recursionStack.has(node)) return true;
    if (visited.has(node)) return false;

    visited.add(node);
    recursionStack.add(node);

    const deps = dependenciesMap.get(node) || new Set();
    for (const dep of deps) {
      if (isCyclic(dep)) return true;
    }

    recursionStack.delete(node);
    return false;
  };

  for (const node of dependenciesMap.keys()) {
    if (isCyclic(node)) return true;
  }
  return false;
};

// Topological sort to find recalculation order
export const getRecalculationOrder = (
  dependenciesMap: Map<string, Set<string>>
): string[] => {
  const order: string[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();

  const visit = (node: string) => {
    if (visited.has(node)) return;
    if (visiting.has(node)) return; // Should be caught by hasCycle, but just in case

    visiting.add(node);
    const deps = dependenciesMap.get(node) || new Set();
    for (const dep of deps) {
      visit(dep);
    }
    visiting.delete(node);
    visited.add(node);
    order.push(node); // Dependents are added after dependencies
  };

  for (const node of dependenciesMap.keys()) {
    visit(node);
  }

  return order;
};
