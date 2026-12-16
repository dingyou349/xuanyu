import "./picker-styles.css";
import type { ComponentProps, ReactNode } from "react";
import { ResponsiveDialog } from "./ui/responsive-dialog";
import { Button } from "./ui/button";
import { WheelMotionProvider,useWheelsMoving } from "./ui/wheel-picker-motion";
import { useBodyScrollLock } from "../hooks/useBodyScrollLock";

interface WheelPickerDialogProps {
  open: boolean;
  label: string;
  onCancel: () => void;
  className?: string;
  children: ReactNode;
}

/** Shared desktop dialog / mobile drawer; business drafts stay in the caller. */
export function WheelPickerDialog({ open, label, onCancel, className = "", children }: WheelPickerDialogProps) {
  useBodyScrollLock(open);
  return (
    <WheelMotionProvider><ResponsiveDialog open={open} label={label} onClose={onCancel}
      overlayClassName="wheel-picker-modal-overlay wheel-picker-glass-overlay"
      backdropClassName="wheel-picker-glass-backdrop"
      className={`wheel-picker-modal-sheet ${className}`}>
      <div className="wheel-picker-scroll">{children}</div>
    </ResponsiveDialog></WheelMotionProvider>
  );
}

export function WheelPickerConfirmButton(props:ComponentProps<typeof Button>){
  const moving=useWheelsMoving();
  return <Button {...props} disabled={props.disabled||moving}/>;
}
