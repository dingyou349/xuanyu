import { FieldSelect } from "../../components/shared";
import { XINYI_GONG, XINYI_ITEMS, XINYI_KE, XINYI_SOUNDS_A, XINYI_SOUNDS_B } from "../../platform/shusuan/zhengchuanXinyi.js";

export type XinyiSettings = { item:string; sound:string; ke:string; gong:string; xqZhi:string; xqYushu:string };
export function readXinyiSettings(options: Record<string, unknown>): XinyiSettings {
  return { item: String(options.zhengchuanXinyiItem || "父母"), sound: String(options.zhengchuanXinyiSound || "日"),
    ke: String(options.zhengchuanXinyiKe || "一刻"), gong: String(options.zhengchuanXinyiGong || "乾"),
    xqZhi: String(options.zhengchuanXinyiZhi || "子"), xqYushu: String(options.zhengchuanXinyiYushu || "1") };
}
export function XinyiOptions({ settings, setSettings }: { settings:XinyiSettings; setSettings:React.Dispatch<React.SetStateAction<XinyiSettings>> }) {
  const select = (key: keyof XinyiSettings, label:string, values:string[]) => <FieldSelect label={label} value={settings[key]}
    onChange={(value) => setSettings((current) => ({ ...current, [key]: value }))} options={values.map((value) => ({ value, label:value }))} />;
  return <>
    {select("item", "查询项目", XINYI_ITEMS)}
    {select("sound", "声音", [...XINYI_SOUNDS_A, ...XINYI_SOUNDS_B])}
    {select("ke", "刻数", XINYI_KE)}
    {select("gong", "八宫", XINYI_GONG)}
    {select("xqZhi", "性情项 · 地支", Array.from("子丑寅卯辰巳午未申酉戌亥"))}
    {select("xqYushu", "性情项 · 余数", Array.from({ length:12 }, (_, index) => String(index + 1)))}
  </>;
}
