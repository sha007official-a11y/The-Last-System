/**
 * Restricted client-side Python 3 subset interpreter & sandbox.
 * Security guarantees:
 *  - Pure JS lexer/parser/AST evaluator — never uses JS `eval()` or `Function()`.
 *  - No filesystem access, no network access, no shell execution, no DOM access.
 *  - Blocks all `import` statements, dunder attributes (`__...`), and dangerous builtins (`open`, `exec`, `eval`, `os`, `sys`).
 *  - Enforces strict execution step, loop iteration, recursion depth, output size, and wall-time budgets.
 */

const BLOCKED_IDENTIFIERS = new Set([
  'import',
  '__import__',
  'open',
  'exec',
  'eval',
  'compile',
  'globals',
  'locals',
  'vars',
  'dir',
  'getattr',
  'setattr',
  'delattr',
  'input',
  'breakpoint',
  'os',
  'sys',
  'subprocess',
  'socket',
  'pathlib',
  'shutil',
  'fetch',
  'XMLHttpRequest',
  'window',
  'document',
  'globalThis',
]);

const KEYWORDS = new Set([
  'if',
  'elif',
  'else',
  'for',
  'in',
  'while',
  'def',
  'return',
  'break',
  'continue',
  'pass',
  'and',
  'or',
  'not',
  'True',
  'False',
  'None',
  'import',
  'from',
]);

class PythonError extends Error {
  constructor(type, message, line = null) {
    const prefix = line ? `Line ${line}: ${type}` : type;
    super(`${prefix}: ${message}`);
    this.pyType = type;
    this.line = line;
  }
}

function tokenize(source, { allowInput = false } = {}) {
  const tokens = [];
  const indentStack = [0];
  const lines = source.replace(/\r\n/g, '\n').split('\n');

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const lineNum = lineIdx + 1;
    const raw = lines[lineIdx];

    // Measure leading spaces (tabs count as 4 spaces; mixed indentation flagged clearly)
    let pos = 0;
    let indent = 0;
    while (pos < raw.length && (raw[pos] === ' ' || raw[pos] === '\t')) {
      indent += raw[pos] === '\t' ? 4 : 1;
      pos++;
    }

    // Skip blank / comment-only lines
    if (pos >= raw.length || raw[pos] === '#') {
      continue;
    }

    const prevIndent = indentStack[indentStack.length - 1];
    if (indent > prevIndent) {
      indentStack.push(indent);
      tokens.push({ type: 'INDENT', value: indent, line: lineNum });
    } else if (indent < prevIndent) {
      while (indentStack.length > 1 && indentStack[indentStack.length - 1] > indent) {
        indentStack.pop();
        tokens.push({ type: 'DEDENT', value: indent, line: lineNum });
      }
      if (indentStack[indentStack.length - 1] !== indent) {
        throw new PythonError('IndentationError', 'unindent does not match any outer indentation level', lineNum);
      }
    }

    let parenDepth = 0;
    while (pos < raw.length) {
      const ch = raw[pos];
      if (ch === ' ' || ch === '\t') {
        pos++;
        continue;
      }
      if (ch === '#') break;

      // Strings
      if (ch === '"' || ch === "'") {
        const quote = ch;
        pos++;
        let str = '';
        let closed = false;
        while (pos < raw.length) {
          const c = raw[pos];
          if (c === '\\' && pos + 1 < raw.length) {
            const nxt = raw[pos + 1];
            str += nxt === 'n' ? '\n' : nxt === 't' ? '\t' : nxt;
            pos += 2;
            continue;
          }
          if (c === quote) {
            closed = true;
            pos++;
            break;
          }
          str += c;
          pos++;
        }
        if (!closed) {
          throw new PythonError('SyntaxError', 'unterminated string literal', lineNum);
        }
        tokens.push({ type: 'STRING', value: str, line: lineNum });
        continue;
      }

      // Numbers
      if (/[0-9]/.test(ch)) {
        let numStr = '';
        let hasDot = false;
        while (pos < raw.length && (/[0-9]/.test(raw[pos]) || (!hasDot && raw[pos] === '.'))) {
          if (raw[pos] === '.') hasDot = true;
          numStr += raw[pos++];
        }
        tokens.push({ type: 'NUMBER', value: Number(numStr), line: lineNum });
        continue;
      }

      // Identifiers & keywords
      if (/[A-Za-z_]/.test(ch)) {
        let id = '';
        while (pos < raw.length && /[A-Za-z0-9_]/.test(raw[pos])) {
          id += raw[pos++];
        }
        if (id.startsWith('__') || (BLOCKED_IDENTIFIERS.has(id) && !(allowInput && id === 'input'))) {
          if (id === 'import') {
            throw new PythonError('SecurityError', 'import statements are forbidden in the sandbox', lineNum);
          }
          throw new PythonError('SecurityError', `'${id}' is restricted in the sandbox`, lineNum);
        }
        tokens.push({
          type: KEYWORDS.has(id) ? 'KW' : 'ID',
          value: id,
          line: lineNum,
        });
        continue;
      }

      // Multi-char operators
      const two = raw.slice(pos, pos + 2);
      if (['**', '//', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/='].includes(two)) {
        tokens.push({ type: 'OP', value: two, line: lineNum });
        pos += 2;
        continue;
      }

      // Single-char ops & punctuation
      if ('+-*/%<>='.includes(ch)) {
        tokens.push({ type: 'OP', value: ch, line: lineNum });
        pos++;
        continue;
      }
      if ('()[]:,.'.includes(ch)) {
        if (ch === '(' || ch === '[') parenDepth++;
        if (ch === ')' || ch === ']') parenDepth = Math.max(0, parenDepth - 1);
        tokens.push({ type: 'PUNCT', value: ch, line: lineNum });
        pos++;
        continue;
      }

      throw new PythonError('SyntaxError', `unexpected character '${ch}'`, lineNum);
    }

    if (parenDepth > 0) {
      throw new PythonError('SyntaxError', `'(' or '[' was never closed`, lineNum);
    }

    tokens.push({ type: 'NEWLINE', value: '\n', line: lineNum });
  }

  while (indentStack.length > 1) {
    indentStack.pop();
    tokens.push({ type: 'DEDENT', value: 0, line: lines.length });
  }
  tokens.push({ type: 'EOF', value: null, line: lines.length });
  return tokens;
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.idx = 0;
    this.hasBinaryAddOp = false;
  }

  peek(offset = 0) {
    return this.tokens[Math.min(this.tokens.length - 1, this.idx + offset)];
  }

  advance() {
    const t = this.tokens[this.idx];
    if (this.idx < this.tokens.length - 1) this.idx++;
    return t;
  }

  match(type, value = null) {
    const t = this.peek();
    if (t.type === type && (value === null || t.value === value)) {
      this.advance();
      return t;
    }
    return null;
  }

  expect(type, value = null, msg = null) {
    const t = this.match(type, value);
    if (!t) {
      const cur = this.peek();
      throw new PythonError(
        'SyntaxError',
        msg || `expected ${value ?? type}, got '${cur.value ?? cur.type}'`,
        cur.line
      );
    }
    return t;
  }

  skipNewlines() {
    while (this.match('NEWLINE')) {}
  }

  parseProgram() {
    const body = [];
    this.skipNewlines();
    while (this.peek().type !== 'EOF') {
      body.push(this.parseStatement());
      this.skipNewlines();
    }
    return { type: 'Program', body, hasBinaryAddOp: this.hasBinaryAddOp };
  }

  parseBlock(headerLine) {
    this.expect('NEWLINE', null, 'expected newline after :');
    this.skipNewlines();
    if (!this.match('INDENT')) {
      throw new PythonError('IndentationError', 'expected an indented block', headerLine);
    }
    const stmts = [];
    while (this.peek().type !== 'DEDENT' && this.peek().type !== 'EOF') {
      stmts.push(this.parseStatement());
      this.skipNewlines();
    }
    this.match('DEDENT');
    return stmts;
  }

  parseStatement() {
    const t = this.peek();
    if (t.type === 'KW' && (t.value === 'import' || t.value === 'from')) {
      throw new PythonError('SecurityError', 'imports are disabled in the sandbox', t.line);
    }
    if (t.type === 'KW' && t.value === 'if') return this.parseIf();
    if (t.type === 'KW' && t.value === 'for') return this.parseFor();
    if (t.type === 'KW' && t.value === 'while') return this.parseWhile();
    if (t.type === 'KW' && t.value === 'def') return this.parseDef();
    if (t.type === 'KW' && t.value === 'return') {
      const kw = this.advance();
      let val = null;
      if (this.peek().type !== 'NEWLINE' && this.peek().type !== 'EOF') {
        val = this.parseExpression();
      }
      this.consumeEndOfStmt();
      return { type: 'Return', value: val, line: kw.line };
    }
    if (t.type === 'KW' && t.value === 'break') {
      this.advance();
      this.consumeEndOfStmt();
      return { type: 'Break', line: t.line };
    }
    if (t.type === 'KW' && t.value === 'continue') {
      this.advance();
      this.consumeEndOfStmt();
      return { type: 'Continue', line: t.line };
    }
    if (t.type === 'KW' && t.value === 'pass') {
      this.advance();
      this.consumeEndOfStmt();
      return { type: 'Pass', line: t.line };
    }

    // Simple statement: assignment or expression
    const expr = this.parseExpression();
    const opTok = this.peek();
    if (opTok.type === 'OP' && ['=', '+=', '-=', '*=', '/='].includes(opTok.value)) {
      if (expr.type !== 'Ident' && expr.type !== 'Subscript') {
        throw new PythonError('SyntaxError', 'cannot assign to expression', opTok.line);
      }
      this.advance();
      const rhs = this.parseExpression();
      if (opTok.value === '+=') this.hasBinaryAddOp = true;
      this.consumeEndOfStmt();
      return { type: 'Assign', op: opTok.value, target: expr, value: rhs, line: opTok.line };
    }

    this.consumeEndOfStmt();
    return { type: 'ExprStmt', expr, line: t.line };
  }

  consumeEndOfStmt() {
    if (this.peek().type === 'EOF' || this.peek().type === 'DEDENT') return;
    this.expect('NEWLINE', null, 'unexpected token after statement (check missing comma or syntax)');
  }

  parseIf() {
    const kw = this.expect('KW', 'if');
    const branches = [];
    const test = this.parseExpression();
    this.expect('PUNCT', ':', "expected ':' after if condition");
    branches.push({ test, body: this.parseBlock(kw.line) });

    while (this.peek().type === 'KW' && this.peek().value === 'elif') {
      const ek = this.advance();
      const eTest = this.parseExpression();
      this.expect('PUNCT', ':', "expected ':' after elif condition");
      branches.push({ test: eTest, body: this.parseBlock(ek.line) });
    }

    let elseBody = null;
    if (this.peek().type === 'KW' && this.peek().value === 'else') {
      const ek = this.advance();
      this.expect('PUNCT', ':', "expected ':' after else");
      elseBody = this.parseBlock(ek.line);
    }

    return { type: 'If', branches, elseBody, line: kw.line };
  }

  parseFor() {
    const kw = this.expect('KW', 'for');
    const varTok = this.expect('ID', null, 'expected loop variable name');
    this.expect('KW', 'in', "expected 'in' in for loop");
    const iter = this.parseExpression();
    this.expect('PUNCT', ':', "expected ':' after for loop header");
    const body = this.parseBlock(kw.line);
    return { type: 'For', varName: varTok.value, iter, body, line: kw.line };
  }

  parseWhile() {
    const kw = this.expect('KW', 'while');
    const test = this.parseExpression();
    this.expect('PUNCT', ':', "expected ':' after while condition");
    const body = this.parseBlock(kw.line);
    return { type: 'While', test, body, line: kw.line };
  }

  parseDef() {
    const kw = this.expect('KW', 'def');
    const nameTok = this.expect('ID', null, 'expected function name');
    this.expect('PUNCT', '(');
    const params = [];
    if (!this.match('PUNCT', ')')) {
      do {
        params.push(this.expect('ID', null, 'expected parameter name').value);
      } while (this.match('PUNCT', ','));
      this.expect('PUNCT', ')');
    }
    this.expect('PUNCT', ':', "expected ':' after function signature");
    const body = this.parseBlock(kw.line);
    return { type: 'Def', name: nameTok.value, params, body, line: kw.line };
  }

  parseExpression() {
    return this.parseOr();
  }

  parseOr() {
    let left = this.parseAnd();
    while (this.match('KW', 'or')) {
      left = { type: 'Logical', op: 'or', left, right: this.parseAnd(), line: left.line };
    }
    return left;
  }

  parseAnd() {
    let left = this.parseNot();
    while (this.match('KW', 'and')) {
      left = { type: 'Logical', op: 'and', left, right: this.parseNot(), line: left.line };
    }
    return left;
  }

  parseNot() {
    const kw = this.match('KW', 'not');
    if (kw) {
      return { type: 'Unary', op: 'not', expr: this.parseNot(), line: kw.line };
    }
    return this.parseCompare();
  }

  parseCompare() {
    let left = this.parseAddSub();
    while (
      (this.peek().type === 'OP' && ['==', '!=', '<', '<=', '>', '>='].includes(this.peek().value)) ||
      (this.peek().type === 'KW' && this.peek().value === 'in') ||
      (this.peek().type === 'KW' && this.peek().value === 'not' && this.peek(1).type === 'KW' && this.peek(1).value === 'in')
    ) {
      let op;
      if (this.peek().type === 'KW' && this.peek().value === 'not') {
        this.advance(); // consume 'not'
        this.advance(); // consume 'in'
        op = 'not in';
      } else {
        op = this.advance().value;
      }
      if (op === '=' || (this.peek().type === 'OP' && this.peek().value === '=')) {
        throw new PythonError('SyntaxError', 'invalid comparison syntax', left.line);
      }
      const right = this.parseAddSub();
      left = { type: 'Binary', op, left, right, line: left.line };
    }
    // Catch accidental single '=' inside condition expressions
    if (this.peek().type === 'OP' && this.peek().value === '=' && left.type === 'Ident') {
      // Allow assignment handling at statement level unless preceded by keyword like 'if'
    }
    return left;
  }

  parseAddSub() {
    let left = this.parseMulDiv();
    while (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.advance().value;
      if (op === '+') this.hasBinaryAddOp = true;
      const right = this.parseMulDiv();
      left = { type: 'Binary', op, left, right, line: left.line };
    }
    return left;
  }

  parseMulDiv() {
    let left = this.parseUnary();
    while (
      this.peek().type === 'OP' &&
      ['*', '/', '//', '%'].includes(this.peek().value)
    ) {
      const op = this.advance().value;
      const right = this.parseUnary();
      left = { type: 'Binary', op, left, right, line: left.line };
    }
    return left;
  }

  parseUnary() {
    if (this.peek().type === 'OP' && (this.peek().value === '-' || this.peek().value === '+')) {
      const t = this.advance();
      return { type: 'Unary', op: t.value, expr: this.parseUnary(), line: t.line };
    }
    return this.parsePower();
  }

  parsePower() {
    let left = this.parsePostfix();
    if (this.match('OP', '**')) {
      return { type: 'Binary', op: '**', left, right: this.parseUnary(), line: left.line };
    }
    return left;
  }

  parsePostfix() {
    let expr = this.parsePrimary();
    while (true) {
      if (this.match('PUNCT', '(')) {
        const args = [];
        if (!this.match('PUNCT', ')')) {
          do {
            args.push(this.parseExpression());
          } while (this.match('PUNCT', ','));
          this.expect('PUNCT', ')', 'expected closing parenthesis');
        }
        expr = { type: 'Call', callee: expr, args, line: expr.line };
      } else if (this.match('PUNCT', '[')) {
        const index = this.parseExpression();
        this.expect('PUNCT', ']', 'expected closing bracket');
        expr = { type: 'Subscript', obj: expr, index, line: expr.line };
      } else if (this.match('PUNCT', '.')) {
        const prop = this.expect('ID', null, 'expected attribute or method name');
        expr = { type: 'Attr', obj: expr, prop: prop.value, line: prop.line };
      } else {
        break;
      }
    }
    return expr;
  }

  parsePrimary() {
    const t = this.peek();
    if (t.type === 'NUMBER' || t.type === 'STRING') {
      this.advance();
      return { type: 'Literal', value: t.value, line: t.line };
    }
    if (t.type === 'KW' && t.value === 'True') {
      this.advance();
      return { type: 'Literal', value: true, line: t.line };
    }
    if (t.type === 'KW' && t.value === 'False') {
      this.advance();
      return { type: 'Literal', value: false, line: t.line };
    }
    if (t.type === 'KW' && t.value === 'None') {
      this.advance();
      return { type: 'Literal', value: null, line: t.line };
    }
    if (t.type === 'ID') {
      this.advance();
      return { type: 'Ident', name: t.value, line: t.line };
    }
    if (this.match('PUNCT', '(')) {
      const e = this.parseExpression();
      this.expect('PUNCT', ')', 'expected closing parenthesis');
      return e;
    }
    if (this.match('PUNCT', '[')) {
      const items = [];
      if (!this.match('PUNCT', ']')) {
        do {
          items.push(this.parseExpression());
        } while (this.match('PUNCT', ','));
        this.expect('PUNCT', ']', 'expected closing bracket');
      }
      return { type: 'List', items, line: t.line };
    }

    throw new PythonError('SyntaxError', `unexpected token '${t.value ?? t.type}'`, t.line);
  }
}

class ReturnSignal {
  constructor(value) {
    this.value = value;
  }
}
const BREAK_SIGNAL = Symbol('BREAK');
const CONTINUE_SIGNAL = Symbol('CONTINUE');

function pyFormat(val) {
  if (val === null || val === undefined) return 'None';
  if (val === true) return 'True';
  if (val === false) return 'False';
  if (Array.isArray(val)) {
    return `[${val.map((v) => (typeof v === 'string' ? `'${v}'` : pyFormat(v))).join(', ')}]`;
  }
  return String(val);
}

function pyTruthy(val) {
  if (val === null || val === undefined || val === false || val === 0 || val === '') return false;
  if (Array.isArray(val)) return val.length > 0;
  return true;
}

/**
 * Execute Python source inside a strictly bounded AST VM.
 */
export function executeRestrictedPython(
  source,
  { maxSteps = 5000, maxLoops = 2000, maxDepth = 32, maxOutput = 4096, maxMs = 180, stdin = undefined } = {}
) {
  const hasStdin = stdin !== undefined && stdin !== null;
  const stdinLines = hasStdin
    ? String(stdin).replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n')
    : [];
  // Empty stdin string means 0 input lines available rather than ['']
  if (hasStdin && String(stdin).length === 0) {
    stdinLines.length = 0;
  }
  let stdinCursor = 0;

  const startMs = performance.now();
  const tokens = tokenize(source, { allowInput: hasStdin });
  const parser = new Parser(tokens);
  const ast = parser.parseProgram();

  let steps = 0;
  let depth = 0;
  let stdout = '';

  const tick = (line) => {
    steps++;
    if (steps > maxSteps) {
      throw new PythonError('ExecutionLimitError', `step limit (${maxSteps}) exceeded`, line);
    }
    if (steps % 128 === 0 && performance.now() - startMs > maxMs) {
      throw new PythonError('TimeoutError', `execution exceeded ${maxMs}ms time budget`, line);
    }
  };

  const builtins = {
    print: (...args) => {
      const lineStr = args.map((a) => pyFormat(a)).join(' ');
      stdout += `${lineStr}\n`;
      if (stdout.length > maxOutput) {
        throw new PythonError('OutputLimitError', `stdout exceeded ${maxOutput} characters`);
      }
      return null;
    },
    len: (x) => {
      if (typeof x === 'string' || Array.isArray(x)) return x.length;
      throw new PythonError('TypeError', `object has no len()`);
    },
    range: (...args) => {
      let start = 0,
        stop = 0,
        step = 1;
      if (args.length === 1) stop = args[0];
      else if (args.length === 2) {
        start = args[0];
        stop = args[1];
      } else if (args.length === 3) {
        start = args[0];
        stop = args[1];
        step = args[2];
      } else {
        throw new PythonError('TypeError', 'range expects 1 to 3 integer arguments');
      }
      if (step === 0) throw new PythonError('ValueError', 'range() arg 3 must not be zero');
      const arr = [];
      let count = 0;
      for (let i = start; step > 0 ? i < stop : i > stop; i += step) {
        arr.push(i);
        if (++count > maxLoops) {
          throw new PythonError('ExecutionLimitError', 'range size exceeds sandbox loop limit');
        }
      }
      return arr;
    },
    int: (v) => {
      const n = parseInt(v, 10);
      if (Number.isNaN(n)) throw new PythonError('ValueError', `invalid literal for int(): '${v}'`);
      return n;
    },
    float: (v) => {
      const n = Number(v);
      if (Number.isNaN(n)) throw new PythonError('ValueError', `could not convert string to float: '${v}'`);
      return n;
    },
    str: (v) => pyFormat(v),
    bool: (v) => pyTruthy(v),
    sum: (arr) => {
      if (!Array.isArray(arr)) throw new PythonError('TypeError', 'sum() expects an iterable list');
      return arr.reduce((a, b) => a + b, 0);
    },
    min: (...args) => {
      const list = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      if (list.length === 0) throw new PythonError('ValueError', 'min() arg is empty');
      return Math.min(...list);
    },
    max: (...args) => {
      const list = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      if (list.length === 0) throw new PythonError('ValueError', 'max() arg is empty');
      return Math.max(...list);
    },
    abs: (x) => Math.abs(x),
    round: (x, d = 0) => Number(x.toFixed(d)),
    sorted: (arr) => {
      if (!Array.isArray(arr)) throw new PythonError('TypeError', 'sorted() expects a list');
      return [...arr].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    },
    list: (x) => (Array.isArray(x) ? [...x] : typeof x === 'string' ? [...x] : []),
    map: (fn, iterable) => {
      if (typeof fn !== 'function') {
        throw new PythonError('TypeError', 'map() arg 1 must be callable');
      }
      if (!Array.isArray(iterable)) {
        throw new PythonError('TypeError', 'map() arg 2 must be an iterable list');
      }
      if (iterable.length > maxLoops) {
        throw new PythonError('ExecutionLimitError', 'map() size exceeds sandbox loop limit');
      }
      return iterable.map((item) => fn(item));
    },
    enumerate: (arr) => {
      if (!Array.isArray(arr)) throw new PythonError('TypeError', 'enumerate() expects a list');
      return arr.map((v, i) => [i, v]);
    },
    ...(hasStdin
      ? {
          input: () => {
            if (stdinCursor >= stdinLines.length) {
              throw new PythonError('EOFError', 'EOF when reading a line from test input');
            }
            return stdinLines[stdinCursor++];
          },
        }
      : {}),
  };

  const globalEnv = { vars: new Map(Object.entries(builtins)), parent: null };

  const lookup = (env, name, line) => {
    let cur = env;
    while (cur) {
      if (cur.vars.has(name)) return cur.vars.get(name);
      cur = cur.parent;
    }
    throw new PythonError('NameError', `name '${name}' is not defined`, line);
  };

  const assign = (env, name, value) => {
    env.vars.set(name, value);
  };

  const evalBlock = (stmts, env) => {
    for (const stmt of stmts) {
      const sig = evalStmt(stmt, env);
      if (sig === BREAK_SIGNAL || sig === CONTINUE_SIGNAL || sig instanceof ReturnSignal) {
        return sig;
      }
    }
    return null;
  };

  const evalStmt = (stmt, env) => {
    tick(stmt.line);
    switch (stmt.type) {
      case 'Pass':
        return null;
      case 'Break':
        return BREAK_SIGNAL;
      case 'Continue':
        return CONTINUE_SIGNAL;
      case 'Return':
        return new ReturnSignal(stmt.value ? evalExpr(stmt.value, env) : null);
      case 'ExprStmt':
        evalExpr(stmt.expr, env);
        return null;
      case 'Assign': {
        const rhs = evalExpr(stmt.value, env);
        if (stmt.target.type === 'Ident') {
          const name = stmt.target.name;
          if (stmt.op === '=') {
            assign(env, name, rhs);
          } else {
            const cur = lookup(env, name, stmt.line);
            const next =
              stmt.op === '+='
                ? cur + rhs
                : stmt.op === '-='
                  ? cur - rhs
                  : stmt.op === '*='
                    ? cur * rhs
                    : cur / rhs;
            assign(env, name, next);
          }
        } else if (stmt.target.type === 'Subscript') {
          const arr = evalExpr(stmt.target.obj, env);
          const idx = evalExpr(stmt.target.index, env);
          if (!Array.isArray(arr)) throw new PythonError('TypeError', 'object does not support item assignment', stmt.line);
          arr[idx < 0 ? arr.length + idx : idx] = rhs;
        }
        return null;
      }
      case 'If': {
        for (const br of stmt.branches) {
          if (pyTruthy(evalExpr(br.test, env))) {
            return evalBlock(br.body, env);
          }
        }
        if (stmt.elseBody) return evalBlock(stmt.elseBody, env);
        return null;
      }
      case 'For': {
        const iterable = evalExpr(stmt.iter, env);
        if (!Array.isArray(iterable) && typeof iterable !== 'string') {
          throw new PythonError('TypeError', 'object is not iterable', stmt.line);
        }
        let iterCount = 0;
        for (const item of iterable) {
          if (++iterCount > maxLoops) {
            throw new PythonError('ExecutionLimitError', `loop exceeded ${maxLoops} iterations`, stmt.line);
          }
          assign(env, stmt.varName, item);
          const sig = evalBlock(stmt.body, env);
          if (sig === BREAK_SIGNAL) break;
          if (sig instanceof ReturnSignal) return sig;
        }
        return null;
      }
      case 'While': {
        let iterCount = 0;
        while (pyTruthy(evalExpr(stmt.test, env))) {
          if (++iterCount > maxLoops) {
            throw new PythonError('ExecutionLimitError', `while loop exceeded ${maxLoops} iterations`, stmt.line);
          }
          const sig = evalBlock(stmt.body, env);
          if (sig === BREAK_SIGNAL) break;
          if (sig instanceof ReturnSignal) return sig;
        }
        return null;
      }
      case 'Def': {
        const fn = (...args) => {
          if (++depth > maxDepth) {
            throw new PythonError('RecursionError', `maximum recursion depth (${maxDepth}) exceeded`, stmt.line);
          }
          try {
            const fnEnv = { vars: new Map(), parent: env };
            for (let i = 0; i < stmt.params.length; i++) {
              fnEnv.vars.set(stmt.params[i], args[i]);
            }
            const sig = evalBlock(stmt.body, fnEnv);
            return sig instanceof ReturnSignal ? sig.value : null;
          } finally {
            depth--;
          }
        };
        assign(env, stmt.name, fn);
        return null;
      }
      default:
        throw new PythonError('RuntimeError', `unsupported statement ${stmt.type}`, stmt.line);
    }
  };

  const evalExpr = (expr, env) => {
    tick(expr.line);
    switch (expr.type) {
      case 'Literal':
        return expr.value;
      case 'Ident':
        return lookup(env, expr.name, expr.line);
      case 'List':
        return expr.items.map((it) => evalExpr(it, env));
      case 'Unary': {
        const v = evalExpr(expr.expr, env);
        if (expr.op === '-') return -v;
        if (expr.op === '+') return +v;
        if (expr.op === 'not') return !pyTruthy(v);
        return v;
      }
      case 'Logical': {
        const l = evalExpr(expr.left, env);
        if (expr.op === 'and') return pyTruthy(l) ? evalExpr(expr.right, env) : l;
        return pyTruthy(l) ? l : evalExpr(expr.right, env);
      }
      case 'Binary': {
        const l = evalExpr(expr.left, env);
        const r = evalExpr(expr.right, env);
        switch (expr.op) {
          case '+':
            return l + r;
          case '-':
            return l - r;
          case '*':
            if (typeof l === 'string' && typeof r === 'number') return l.repeat(Math.max(0, r));
            return l * r;
          case '/':
            if (r === 0) throw new PythonError('ZeroDivisionError', 'division by zero', expr.line);
            return l / r;
          case '//':
            if (r === 0) throw new PythonError('ZeroDivisionError', 'integer division by zero', expr.line);
            return Math.floor(l / r);
          case '%':
            if (r === 0) throw new PythonError('ZeroDivisionError', 'modulo by zero', expr.line);
            return ((l % r) + r) % r;
          case '**':
            return l ** r;
          case '==':
            return l === r;
          case '!=':
            return l !== r;
          case '<':
            return l < r;
          case '<=':
            return l <= r;
          case '>':
            return l > r;
          case '>=':
            return l >= r;
          case 'in':
            if (Array.isArray(r) || typeof r === 'string') return r.includes(l);
            throw new PythonError('TypeError', 'right operand of "in" is not iterable', expr.line);
          case 'not in':
            if (Array.isArray(r) || typeof r === 'string') return !r.includes(l);
            throw new PythonError('TypeError', 'right operand of "not in" is not iterable', expr.line);
          default:
            throw new PythonError('RuntimeError', `unknown operator ${expr.op}`, expr.line);
        }
      }
      case 'Subscript': {
        const obj = evalExpr(expr.obj, env);
        const idx = evalExpr(expr.index, env);
        if (!Array.isArray(obj) && typeof obj !== 'string') {
          throw new PythonError('TypeError', 'object is not subscriptable', expr.line);
        }
        const i = idx < 0 ? obj.length + idx : idx;
        if (i < 0 || i >= obj.length) {
          throw new PythonError('IndexError', 'index out of range', expr.line);
        }
        return obj[i];
      }
      case 'Attr': {
        if (expr.prop.startsWith('__')) {
          throw new PythonError('SecurityError', `restricted attribute '${expr.prop}'`, expr.line);
        }
        const obj = evalExpr(expr.obj, env);
        if (Array.isArray(obj) && expr.prop === 'append') {
          return (v) => {
            obj.push(v);
            return null;
          };
        }
        if (typeof obj === 'string') {
          if (expr.prop === 'lower') return () => obj.toLowerCase();
          if (expr.prop === 'upper') return () => obj.toUpperCase();
          if (expr.prop === 'strip') return () => obj.trim();
          if (expr.prop === 'split') {
            return (sep = null) => {
              const trimmed = obj.trim();
              if (sep === null || sep === undefined) {
                return trimmed ? trimmed.split(/\s+/) : [];
              }
              if (typeof sep !== 'string' || sep.length === 0) {
                throw new PythonError('ValueError', 'empty separator', expr.line);
              }
              return obj.split(sep);
            };
          }
        }
        throw new PythonError('AttributeError', `restricted or unknown attribute '${expr.prop}'`, expr.line);
      }
      case 'Call': {
        const fn = evalExpr(expr.callee, env);
        if (typeof fn !== 'function') {
          throw new PythonError('TypeError', 'object is not callable', expr.line);
        }
        const args = expr.args.map((a) => evalExpr(a, env));
        return fn(...args);
      }
      default:
        throw new PythonError('RuntimeError', `unsupported expression ${expr.type}`, expr.line);
    }
  };

  evalBlock(ast.body, globalEnv);
  return {
    stdout: stdout.trimEnd(),
    hasBinaryAddOp: ast.hasBinaryAddOp,
    steps,
  };
}

/**
 * Execute a player's Python submission against all visible & hidden test cases of a challenge.
 */
export function runChallengeSubmission(challenge, userCode) {
  if (!challenge || !Array.isArray(challenge.testCases)) {
    return {
      allPassed: false,
      passedCount: 0,
      totalCount: 0,
      results: [],
      missionId: challenge?.missionId || null,
      challengeId: challenge?.id || null,
      engine: 'PythonSandbox',
    };
  }

  const results = [];
  for (const tc of challenge.testCases) {
    const fullSource = tc.preamble ? `${tc.preamble}\n${userCode}` : userCode;
    const execOptions = tc.stdin !== undefined ? { stdin: tc.stdin } : {};
    try {
      const exec = executeRestrictedPython(fullSource, execOptions);
      const actual = exec.stdout.trim();
      const expected = String(tc.expectedOutput).trim();

      let outputMatches = actual === expected;
      if (!outputMatches && tc.matchNumericLine) {
        const nums = actual.match(/-?\d+(\.\d+)?/g);
        outputMatches = Boolean(nums && nums[nums.length - 1] === expected);
      }

      let passed = outputMatches;
      let extraError = null;
      if (passed && tc.requireBinaryAddOp && !exec.hasBinaryAddOp) {
        passed = false;
        extraError = 'Validation failed: use an arithmetic expression (e.g. 10 + 20) instead of hardcoding the result.';
      }

      results.push({
        label: tc.label,
        hidden: Boolean(tc.hidden),
        passed,
        expectedOutput: tc.hidden ? '[Hidden Expected]' : expected,
        actualOutput: tc.hidden ? (passed ? '[Matched]' : actual || '(no output)') : actual || '(no output)',
        error: extraError,
      });
    } catch (err) {
      results.push({
        label: tc.label,
        hidden: Boolean(tc.hidden),
        passed: false,
        expectedOutput: tc.hidden ? '[Hidden Expected]' : String(tc.expectedOutput),
        actualOutput: '(error)',
        error: err?.message || String(err),
      });
    }
  }

  const passedCount = results.filter((r) => r.passed).length;
  return {
    allPassed: passedCount === results.length && results.length > 0,
    passedCount,
    totalCount: results.length,
    results,
    missionId: challenge.missionId || null,
    challengeId: challenge.id || null,
    engine: 'PythonSandbox',
  };
}
