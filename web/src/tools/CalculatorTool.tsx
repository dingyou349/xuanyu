import { Button } from "@/components/ui/button";
import { useState } from "react";
import { TextInput, TextAreaField } from "../components/shared";
import { evaluateSmallCalculator } from "./smallToolCalculator";

const KEYS = ["+", "-", "*", "/", "^", "%", "(", ")", "!", "pi", "sin(", "cos(", "tan(", "sqrt(", "ln(", "log(", "abs(", "min(", "max("];

export function CalculatorTool() {
  const [expression, setExpression] = useState(""), [variables, setVariables] = useState("");
  const [result, setResult] = useState<number | null>(null), [error, setError] = useState("");
  const calculate = () => {
    try { setResult(evaluateSmallCalculator(expression, variables)); setError(""); }
    catch (e) { setResult(null); setError(e instanceof Error ? e.message : String(e)); }
  };
  return <div className="small-tool-panel small-tool-stack">
    <label>表达式<TextInput aria-label="表达式" value={expression} onChange={e => { setExpression(e.target.value); setResult(null); }} onKeyDown={e => { if (e.nativeEvent.isComposing || e.keyCode === 229) return; if (e.key === "Enter") calculate(); }} placeholder="例如 sin(pi/2)+2^3" /></label>
    <label>变量定义<TextAreaField aria-label="变量定义" value={variables} onChange={e => { setVariables(e.target.value); setResult(null); }} placeholder={'每行一项，例如 a=2\nb=a+3'} /></label>
    <div className="small-tool-calculator-keys" aria-label="计算符号">{KEYS.map(key => <Button key={key} size="sm" onClick={() => { setExpression(value => value + key); setResult(null); }} variant="outline" type="button">{key}</Button>)}</div>
    <Button variant="default" onClick={calculate} type="button">计算</Button>
    <p className="small-tool-hint">三角函数使用弧度。支持基本运算、阶乘及所列函数；变量按行从上到下计算。</p>
    {error && <p role="alert">{error}</p>}
    {result !== null && <p role="status">结果：<strong>{String(result)}</strong></p>}
  </div>;
}
