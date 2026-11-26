// 统一到 xq-ui：本模块只做公开 API 转发，导出名保持不变，消费方无需改动。
export { XQToastProvider as ToastProvider, useXQToast as useToast } from "../components/xq-ui";
export type {
  XQToastProviderProps as ToastProviderProps,
  XQToastTone as ToastTone,
} from "../components/xq-ui";
