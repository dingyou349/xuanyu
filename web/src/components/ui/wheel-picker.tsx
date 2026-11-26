// Adapted from the ncdai shadcn registry (MIT); use the project's theme tokens.
import '@ncdai/react-wheel-picker/style.css';
import {WheelPicker as WheelPickerPrimitive,type WheelPickerProps} from '@ncdai/react-wheel-picker';
import './wheel-picker.css';
import {useReportWheelMotion} from './wheel-picker-motion';

export function WheelPicker(props:WheelPickerProps<number>){
 const report=useReportWheelMotion();
 return <WheelPickerPrimitive {...props} onScrollStateChange={report} classNames={{
  optionItem:'xy-wheel-option',highlightWrapper:'xy-wheel-highlight',highlightItem:'xy-wheel-selected',
 }}/>
}
