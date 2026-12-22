import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTabScrollFades } from '@/components/ui/useTabScrollFades';
import { AppModal } from '../../components/shared';
import { Icon } from '../../design/icons';
import {
  DIGNITY_TABLE, DIZHI, DONGWEI_PALACE_YEARS, EQUATORIAL_TOTAL_DEGREE, GAN, HUAYAO_A,
  KUIXING_B, PALACE_LORD, SHIHUA_ORDER, SIYU_DAILY_RATE, SIYU_PERIOD_YEAR, SIYU_WUXING,
  SU28, SU28_DEGREE_LORD, SU28_DISTANCE, SU28_JIAO_START_ANCIENT, SU28_JIAO_START_MODERN,
} from './qizhengConstants';

const REFERENCE_TITLE = '七政四余 · 资料速查';
const REFERENCE_SECTIONS = [
  {
    title: '二十八宿',
    note: `宿距合计 360°，度主按木、金、土、日、月、火、水轮转。今宿角起 ${SU28_JIAO_START_MODERN}°（J2000，每年进动 50.29″），古宿固定在 ${SU28_JIAO_START_ANCIENT}°。赤道古度周天为 ${EQUATORIAL_TOTAL_DEGREE}°。`,
    tables: [{
      title: '宿距与度主', columns: ['序', '宿', '距度', '度主'],
      rows: SU28.map((name, index) => [index + 1, name, `${SU28_DISTANCE[index]}°`, SU28_DEGREE_LORD[index]]),
    }],
  },
  {
    title: '十二宫',
    note: '人事十二宫从命宫逆排，末宫为相貌。宫主为各黄道宫的入庙星，擢升栏列旺曜及度数。',
    tables: [{
      title: '宫主与擢升', columns: ['地支', '黄道宫 · 十二次', '宫主', '擢升'],
      rows: DIZHI.map(branch => {
        const [sign, lord, star, degree] = PALACE_LORD[branch];
        return [branch, sign, lord, `${star}${degree}`];
      }),
    }],
  },
  {
    title: '庙旺',
    note: '七政力量由强到弱为庙、旺、得地三方、平、落、陷。落为旺位的对宫，陷为庙位的对宫。',
    tables: [{
      title: '七政庙旺表', columns: ['曜', ...DIZHI],
      rows: Object.entries(DIGNITY_TABLE).map(([star, states]) => [star, ...states]),
    }],
  },
  {
    title: '化曜',
    note: '排盘取十化时使用化曜 A 诀。魁星 B 诀供对照。紫微四化为近似对应。',
    tables: [
      { title: '化曜与魁星', columns: ['天干', '化曜（A 诀）', '魁星（B 诀）'], rows: GAN.map(stem => [stem, HUAYAO_A[stem], KUIXING_B[stem]]) },
      { title: '十化所管宫', columns: ['化名', '所管宫', '约对应紫微四化'], rows: SHIHUA_ORDER.map(([god, palace, change], index) => [`${index + 1}. ${god}`, palace, change || '—']) },
    ],
  },
  {
    title: '四余',
    note: '下表为古法的匀速平行数据。今法按真交点或真拱点计算，计都与罗睺相对 180°。',
    tables: [{
      title: '四余行度与周期', columns: ['余', '五行', '每日行度', '周期'],
      rows: Object.entries(SIYU_DAILY_RATE).map(([star, rate]) => [star, SIYU_WUXING[star], `${rate}°/日`, `${SIYU_PERIOD_YEAR[star]} 年`]),
    }],
  },
  {
    title: '洞微大限',
    note: '各宫由命宫起顺行。命宫起限以太阳在命宫内的度数除以三，向下取整后加十。',
    tables: [{ title: '各宫限年', columns: ['宫名', '年数'], rows: DONGWEI_PALACE_YEARS.map(([palace, years]) => [palace, `${years} 年`]) }],
  },
  {
    title: '流派对照',
    note: '比较盘制、安命基准、四余算法和太阳时口径，可辨别不同派别的取法。',
    tables: [{
      title: '流派取法', columns: ['流派', '体用', '身宫', '命主', '取向'],
      rows: [
        ['琴堂五星', '四柱为体，星盘为辅', '逢酉安身', '宫主', '重八字合参'],
        ['果老星宗', '星盘为体', '太阴落宫', '专取度主', '重星占'],
        ['天官／耶律', '化曜参十神', '太阴落宫', '度主', '重年干起例'],
        ['弧角天星', '真太阳时与经纬弧角', '太阴落宫', '宫主', '重赤道弧角推步'],
      ],
    }],
  },
];

export function QiZhengReference() {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(REFERENCE_SECTIONS[0].title);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const { fadeStart, fadeEnd } = useTabScrollFades({ listRef, activeKey: activeTab, enabled: open });
  return <>
    <Button ref={triggerRef} type="button" variant="outline" size="field" aria-haspopup="dialog"
      className="w-full justify-start gap-1.5" onClick={() => setOpen(true)}>
      <Icon name="book" className="size-3.5 text-xy-text-muted" />
      <span className="flex-1 text-left">{REFERENCE_TITLE}</span>
      <Icon name="chevron" className="size-3 text-xy-text-muted" />
    </Button>
    <AppModal
      open={open}
      title={`${REFERENCE_TITLE}（古法立成）`}
      width="min(780px, 94vw)"
      className="qizheng-reference-dialog"
      finalFocus={() => triggerRef.current}
      onClose={() => setOpen(false)}
    >
      <Tabs value={activeTab} onValueChange={(next) => { if (typeof next === 'string') setActiveTab(next); }} className="min-h-0 min-w-0 flex-col gap-0">
        <div className="shrink-0 pb-1">
          <TabsList ref={listRef} variant="segmented" shape="rounded" fill={false} fadeStart={fadeStart} fadeEnd={fadeEnd} aria-label="七政资料分类">
            {REFERENCE_SECTIONS.map(({ title }) => <TabsTrigger key={title} value={title}>{title}</TabsTrigger>)}
          </TabsList>
        </div>
        {REFERENCE_SECTIONS.map(({ title, note, tables }) => <TabsContent key={title} value={title}
          className="qizheng-modal-body min-h-0 min-w-0 space-y-3 overflow-y-auto overscroll-contain pt-2.5">
          <div className="xy-ios-group qizheng-ref-note">
            <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">{note}</p>
          </div>
          {tables.map(table => <div key={table.title} className="xy-ios-group qizheng-ref-table-wrap"><Table aria-label={table.title} density="compact" stickyFirstColumn wrap>
            <TableHeader><TableRow>{table.columns.map(column => <TableHead key={column} scope="col">{column}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{table.rows.map(([heading, ...cells]) => <TableRow key={heading}>
              <TableHead scope="row">{heading}</TableHead>
              {cells.map((cell, index) => <TableCell key={table.columns[index + 1]}>{cell}</TableCell>)}
            </TableRow>)}</TableBody>
          </Table></div>)}
        </TabsContent>)}
      </Tabs>
    </AppModal>
  </>;
}
