import React from 'react';
import {render,screen} from '@testing-library/react';
import {beforeEach,expect,it} from 'vitest';
import {balbillusV313,year129V313} from './fixtures/v313-fixtures';
import {AstroBalbillusOriginalPanel} from '../src/direction/AstroBalbillusOriginalPanel';
import {AstroYearSystem129OriginalPanel} from '../src/direction/AstroYearSystem129OriginalPanel';
import {BALBILLUS_SUB_RULES} from '../src/ai/original/astro/balbillus';
import {YS129_SECT_START_LABEL,YS129_SUB_RULES} from '../src/ai/original/astro/yearSystem129';
import {chooseSelectValue} from './helpers/select';

beforeEach(()=>localStorage.clear());

it('Balbillus 长子限选项在窄屏能显示完整当前内容，并随选择更新',()=>{
 render(<AstroBalbillusOriginalPanel chart={balbillusV313.charts[0]}/>);
 expect(screen.getByText(BALBILLUS_SUB_RULES.once,{selector:'.balbillus-choice-description'})).toBeTruthy();
 chooseSelectValue('巴尔比卢斯子限铺法','fill');
 expect(screen.getByText(BALBILLUS_SUB_RULES.fill,{selector:'.balbillus-choice-description'})).toBeTruthy();
});

it('129 年系统的长起点和子限选项在窄屏能显示完整当前内容',()=>{
 render(<AstroYearSystem129OriginalPanel chart={year129V313.charts[0]}/>);
 chooseSelectValue('129年系统起始星','sect');
 expect(screen.getByText(YS129_SECT_START_LABEL,{selector:'.balbillus-choice-description'})).toBeTruthy();
 expect(screen.getByText(YS129_SUB_RULES.days,{selector:'.balbillus-choice-description'})).toBeTruthy();
 chooseSelectValue('129年系统子限铺法','proportional');
 expect(screen.getByText(YS129_SUB_RULES.proportional,{selector:'.balbillus-choice-description'})).toBeTruthy();
});
