import { createRoot } from 'react-dom/client';
import { AIPanel } from '../../src/AIPanel';
import '../../src/styles/entry';

const chart:any={id:'browser-fixture',name:'合成测试命盘',kind:'astrology',params:{date:'2000-01-01',time:'12:00'},
  result:{objects:{Sun:{sign:'Aries',signLon:1}},fourColumns:{year:{ganzi:'庚辰'},month:{ganzi:'己卯'}}}};
createRoot(document.getElementById('root')!).render(<AIPanel currentChart={chart}/>);
