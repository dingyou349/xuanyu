import { useState } from "react";
import { createRoot } from "react-dom/client";
import "../../src/styles/entry";
import { applyThemeCssVariables } from "../../src/theme/themeConfig";
import { applyPaperTone } from "../../src/shell/appearance";
import { Button } from "../../src/components/ui/button";
import { Input } from "../../src/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "../../src/components/ui/card";
import { NumberField, NumberFieldGroup, NumberFieldInput, NumberFieldIncrement, NumberFieldDecrement, NumberFieldScrubArea } from "../../src/components/ui/number-field";
import { NumberDraftInput } from "../../src/components/ui/number-field";
import { FieldRow } from "../../src/components/shared/FieldLayout";
import { KeyValueRow } from "../../src/components/shared/KeyValueRow";
import { ResultTable } from "../../src/components/shared/ResultTable";
import { Select, SelectContent, SelectItem, SelectTrigger } from "../../src/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../src/components/ui/table";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "../../src/components/ui/dropdown-menu";
import { NativeSelect, NativeSelectOption } from "../../src/components/ui/native-select";
import { Slider } from "../../src/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../src/components/ui/tabs";
import { Combobox, ComboboxInput, ComboboxItem, ComboboxList } from "../../src/components/ui/combobox";
import { Popover, PopoverContent, PopoverTrigger } from "../../src/components/ui/popover";
import { XQCheckbox, XQDrawer, XQEmptyState, XQInput, XQListRow, XQModal, XQPageHeader, XQSegmentedControl, XQSelect, XQSkeleton, XQSwitch, XQTextArea, XQToastProvider, useXQToast } from "../../src/components/xq-ui";
import { BottomTabBar } from "../../src/shell/BottomTabBar";
import "../../src/shell/mobile-topbar.css";

function ToastActions() {
  const toast = useXQToast();
  return <Button variant="outline" onClick={() => toast("示例设置已保存", "success")}>显示通知</Button>;
}

function Fixture() {
  const [theme, setTheme] = useState<"paper" | "ink">("paper");
  const [open, setOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [segment, setSegment] = useState("chart");
  const [choice, setChoice] = useState("one");
  const [activeTab, setActiveTab] = useState("home");
  const [buttonPresses, setButtonPresses] = useState(0);
  const [committedNumber, setCommittedNumber] = useState(12);
  const switchTheme = (next: "paper" | "ink") => {
    applyThemeCssVariables(next);
    applyPaperTone(next, "xuan");
    setTheme(next);
  };

  return <XQToastProvider><main style={{ maxWidth: 1040, margin: "0 auto", padding: "16px 16px 100px", color: "var(--xy-text)" }}>
    <div className="xy-mobile-topbar" data-testid="fixture-topbar">共享组件 <span>· {theme}</span></div>
    <XQPageHeader title="共享组件检查" description="只使用合成数据，验证交互与不同屏幕尺寸。" />
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
      <Button onClick={() => switchTheme("paper")}>宣纸</Button>
      <Button variant="outline" onClick={() => switchTheme("ink")}>墨夜</Button>
      <Button unstyled data-testid="unstyled-button" style={{ backgroundColor: "rgb(42, 67, 91)", color: "white" }}>自定义按钮</Button>
      <Button disabled>不可用</Button>
    </div>
    <section aria-label="按钮与输入" style={{ display: "grid", gap: 12 }}>
      <div aria-label="Solid Glass 按钮" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <Button variant="solid-glass" onClick={() => setButtonPresses(value => value + 1)}>Solid Glass</Button>
        <Button variant="solid-glass" disabled>材质禁用态</Button>
        <Button variant="solid-glass" loading type="button">处理中</Button>
        <output aria-live="polite" aria-label="按钮触发次数">已触发 {buttonPresses} 次</output>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><Button variant="default" type="button">主要操作</Button><Button variant="outline" type="button">次要操作</Button><Button variant="destructive" type="button">危险操作</Button></div>
      <label>共享输入框<Input aria-label="共享输入框" placeholder="请输入" /></label>
      <label>错误输入<Input aria-label="错误输入" aria-invalid="true" defaultValue="需要重新填写" /></label>
      <NumberField defaultValue={3} min={0} max={10}>
        <NumberFieldScrubArea label="示例数量" />
        <NumberFieldGroup><NumberFieldDecrement aria-label="减少数量" /><NumberFieldInput /><NumberFieldIncrement aria-label="增加数量" /></NumberFieldGroup>
      </NumberField>
      <label>姓名<XQInput aria-label="姓名" defaultValue="示例用户" /></label>
      <label>备注<XQTextArea aria-label="备注" defaultValue="一段用于检查阅读的示例文字" /></label>
      <XQSelect ariaLabel="选择项目" value={choice} onChange={setChoice} options={[{ value: "one", label: "第一项" }, { value: "two", label: "较长的第二项选项名称" }]} />
      <label>原生选择<NativeSelect aria-label="原生选择" defaultValue="one"><NativeSelectOption value="one">第一项</NativeSelectOption><NativeSelectOption value="two">第二项</NativeSelectOption></NativeSelect></label>
      <XQCheckbox label="显示详细信息" defaultChecked />
      <XQSwitch label="启用提醒" />
      <label>音量<Slider thumbLabel="音量" defaultValue={40} /></label>
      <XQSegmentedControl ariaLabel="查看方式" value={segment} onChange={setSegment} options={[{ value: "chart", label: "盘面" }, { value: "table", label: "表格" }, { value: "disabled", label: "不可选", disabled: true }]} />
      <div style={{ display: "flex", gap: 8 }}>
        <Popover><PopoverTrigger render={<button type="button" />}>标准弹层</PopoverTrigger><PopoverContent>标准弹层内容</PopoverContent></Popover>
        <Popover><PopoverTrigger render={<button type="button" />}>自定义弹层</PopoverTrigger><PopoverContent unstyled>自定义弹层内容</PopoverContent></Popover>
      </div>
      <Combobox open items={["标准选项", "自定义选项"]}>
        <ComboboxInput aria-label="选项样式检查" />
        <ComboboxList>
          <ComboboxItem value="标准选项">标准选项</ComboboxItem>
          <ComboboxItem value="自定义选项" unstyled>自定义选项</ComboboxItem>
        </ComboboxList>
      </Combobox>
    </section>
    <section aria-label="内容表面" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16, marginTop: 24 }}>
      <Card><CardHeader><CardTitle>排盘摘要</CardTitle></CardHeader><CardContent><p>边缘高光与轻投影跟随当前主题。</p><div className="horosa-info-card" style={{ padding: 12, border: "1px solid var(--xy-border)", borderRadius: 12 }}>嵌套内容保留清晰边缘</div></CardContent></Card>
      <div className="xy-panel-frame" style={{ padding: 16, border: "1px solid var(--xy-border)", borderRadius: 14 }}>
        <Table><TableHeader><TableRow><TableHead>项目</TableHead><TableHead>示例值</TableHead></TableRow></TableHeader><TableBody><TableRow><TableCell>日期</TableCell><TableCell>2026-11-16</TableCell></TableRow><TableRow><TableCell>数量</TableCell><TableCell>3</TableCell></TableRow></TableBody></Table>
      </div>
      <XQEmptyState title="暂无记录" description="保存一份示例记录后可在这里查看。" />
      <XQSkeleton lines={3} label="正在加载示例" />
    </section>
    <section aria-label="列表和标签" style={{ marginTop: 20 }}>
      <Tabs defaultValue="first"><TabsList><TabsTrigger value="first">概览</TabsTrigger><TabsTrigger value="second">详细信息</TabsTrigger></TabsList><TabsContent value="first">概览内容</TabsContent><TabsContent value="second">详细内容</TabsContent></Tabs>
      <XQListRow title="可点击的列表项目" subtitle="一段附加说明" onClick={() => setOpen(true)} />
      <XQListRow title="较长的列表项目用于检查狭窄屏幕下的阅读和布局" subtitle="这是另一段说明" />
      <Button onClick={() => setOpen(true)} variant="outline" type="button">打开提示框</Button>
      <Button onClick={() => setDrawerOpen(true)} variant="outline" type="button">打开抽屉</Button>
      <ToastActions />
      <DropdownMenu><DropdownMenuTrigger render={<Button variant="outline" />}>更多操作</DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem>查看示例</DropdownMenuItem><DropdownMenuItem disabled>暂不可用</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
    </section>
    <section aria-label="共享字段与资料表" style={{ marginTop:24 }}>
      <FieldRow label="确认数值" htmlFor="fixture-number-draft" hint="失焦或回车时确认，保留输入中的负号和小数点。">
        <NumberDraftInput id="fixture-number-draft" aria-describedby="fixture-number-draft-hint" value={committedNumber} min={-180} max={180} onCommit={setCommittedNumber}/>
      </FieldRow>
      <KeyValueRow label="已确认数值" value={String(committedNumber)} />
      <ResultTable title="共享资料样本" rows={Array.from({length:125},(_,i)=>({name:`第 ${i+1} 条 · 较长的示例名称`,value:i*1.25,note:'长说明用于验证局部滚动与阅读。'}))}
        columns={[{key:'name',title:'名称'},{key:'value',title:'数值',numeric:true},{key:'note',title:'说明'}]}/>
    </section>
    <XQModal open={open} title="确认设置" onClose={() => setOpen(false)} onOk={() => setOpen(false)}><p>请确认示例设置。</p>
      <Select defaultValue="first"><SelectTrigger aria-label="弹窗内选项">选择示例</SelectTrigger><SelectContent><SelectItem value="first">第一项</SelectItem><SelectItem value="second">第二项</SelectItem></SelectContent></Select>
    </XQModal>
    <XQDrawer open={drawerOpen} title="示例参数" onClose={() => setDrawerOpen(false)}><p>抽屉材质与其他弹层保持一致。</p><label>抽屉备注<Input aria-label="抽屉备注" defaultValue="合成内容" /></label></XQDrawer>
    <BottomTabBar active={activeTab} onNavigate={(page) => setActiveTab(page === "chart" ? "technique" : page)} onMore={() => setActiveTab("more")} />
  </main></XQToastProvider>;
}

applyThemeCssVariables("paper");
applyPaperTone("paper", "xuan");
createRoot(document.getElementById("root")!).render(<Fixture />);
