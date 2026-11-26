type FunctionSpec = { count: number; run: (...args: number[]) => number };

const FUNCTIONS: Record<string, FunctionSpec> = {
  sin: { count: 1, run: Math.sin }, cos: { count: 1, run: Math.cos }, tan: { count: 1, run: Math.tan },
  asin: { count: 1, run: Math.asin }, acos: { count: 1, run: Math.acos }, atan: { count: 1, run: Math.atan },
  sqrt: { count: 1, run: Math.sqrt }, abs: { count: 1, run: Math.abs }, exp: { count: 1, run: Math.exp },
  ln: { count: 1, run: Math.log }, log: { count: 1, run: Math.log10 },
  floor: { count: 1, run: Math.floor }, ceil: { count: 1, run: Math.ceil }, round: { count: 1, run: Math.round },
  min: { count: 2, run: Math.min }, max: { count: 2, run: Math.max }, pow: { count: 2, run: Math.pow },
};
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

/** A small arithmetic grammar; input is never executed as JavaScript. */
export function evaluateSmallExpression(expression: string, variables: Record<string, number> = {}): number {
  if (!expression.trim() || expression.length > 1000) throw new Error("请输入不超过 1000 字的表达式。");
  const tokens = expression.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z_][A-Za-z_0-9]*|\s+|./g) || [];
  const words = tokens.filter(token => !/^\s+$/.test(token));
  if (words.length > 500) throw new Error("表达式过长。");
  let position = 0, depth = 0;
  const peek = () => words[position];
  const consume = (word: string) => peek() === word ? (position++, true) : false;
  const atom = (): number => {
    if (++depth > 80) throw new Error("括号嵌套过深。");
    try {
      if (consume("(")) {
        const result = sum();
        if (!consume(")")) throw new Error("缺少右括号。");
        return result;
      }
      const token = words[position++];
      if (!token) throw new Error("表达式不完整。");
      if (/^(?:\d|\.)/.test(token)) return Number(token);
      if (!/^[A-Za-z_][A-Za-z_0-9]*$/.test(token)) throw new Error(`无法识别“${token}”。`);
      const name = token.toLowerCase();
      if (consume("(")) {
        const fn = FUNCTIONS[name];
        if (!fn) throw new Error(`不支持函数 ${token}。`);
        const args = [sum()];
        while (consume(",")) args.push(sum());
        if (!consume(")") || args.length !== fn.count) throw new Error(`${token} 需要 ${fn.count} 个参数。`);
        return fn.run(...args);
      }
      const value = Object.hasOwn(variables, name) ? variables[name] : CONSTANTS[name];
      if (value === undefined) throw new Error(`未定义变量 ${token}。`);
      return value;
    } finally { depth--; }
  };
  const postfix = (): number => {
    let value = atom();
    while (consume("!")) {
      if (!Number.isInteger(value) || value < 0 || value > 170) throw new Error("阶乘只支持 0 至 170 的整数。");
      let product = 1;
      for (let n = 2; n <= value; n++) product *= n;
      value = product;
    }
    return value;
  };
  const power = (): number => { const value = postfix(); return consume("^") ? value ** unary() : value; };
  const unary = (): number => consume("+") ? unary() : consume("-") ? -unary() : power();
  const product = (): number => {
    let value = unary();
    while (["*", "/", "%"].includes(peek())) {
      const op = words[position++], right = unary();
      value = op === "*" ? value * right : op === "/" ? value / right : value % right;
    }
    return value;
  };
  const sum = (): number => {
    let value = product();
    while (peek() === "+" || peek() === "-") {
      const op = words[position++], right = product();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  };
  const result = sum();
  if (position !== words.length) throw new Error(`无法识别“${peek()}”。`);
  if (!Number.isFinite(result)) throw new Error("计算结果不是有限实数。");
  return result;
}

export function evaluateSmallCalculator(expression: string, definitions: string): number {
  const values: Record<string, number> = Object.create(null);
  if (definitions.length > 2000) throw new Error("变量定义过长。");
  for (const line of definitions.split(/[;\n]/).map(value => value.trim()).filter(Boolean)) {
    const match = /^([A-Za-z_][A-Za-z_0-9]*)\s*=\s*(.+)$/.exec(line);
    if (!match) throw new Error("变量请按 a=1 的格式填写，每行一项。");
    const name = match[1].toLowerCase();
    if (Object.hasOwn(CONSTANTS, name) || Object.hasOwn(FUNCTIONS, name) || Object.hasOwn(values, name)) throw new Error(`变量 ${name} 已被使用。`);
    values[name] = evaluateSmallExpression(match[2], values);
  }
  return evaluateSmallExpression(expression, values);
}
