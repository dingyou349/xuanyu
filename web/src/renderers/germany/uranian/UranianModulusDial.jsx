// 根据星阙 3.13 原版移植：仅调整导入路径与盘面无障碍名称。
import { UranianTrueDialBase } from './UranianDialBase.jsx';

// 真 360° 多环模数盘（与折叠盘并列的另一种汉堡技法）：三层同心环按真实黄道位置画行星，
// 中央叠一圈可读的模数刻度盘 + 可拖红指针；除本命外每环可拖动旋转，拖指针/环读「指针所指真实度数」
// 与「该度数在所选模数(默认90°)下、orb 内对齐的中点/行星图」。对齐判定与折叠盘共用 uranianDial 引擎。
export default class UranianModulusDial extends UranianTrueDialBase {
	svgPrefix = 'uramod_';
	ariaLabel = '量化模数盘';
	houseFrameOpacity = 0.22;
	centerSuffix = '模数';
	degPrefix = '模';
}
