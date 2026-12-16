import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import {type ComponentProps, type ReactNode} from 'react';
import {useOpeningPresentation} from '@/hooks/useOpeningPresentation';
import {useBodyScrollLock} from '@/hooks/useBodyScrollLock';
import {Drawer as DrawerPrimitive} from '@base-ui/react/drawer';
import {Dialog,DialogOverlay,DialogPopup,DialogPortal,DialogTitle} from './dialog';
import {cn} from '@/design/cn';
import './responsive-dialog.css';

interface ResponsiveDialogProps {
 open:boolean;
 label:string;
 onClose:()=>void;
 children:ReactNode;
 overlayClassName?:string;
 backdropClassName?:string;
 className?:string;
 initialFocus?:ComponentProps<typeof DialogPopup>["initialFocus"];
 finalFocus?:ComponentProps<typeof DialogPopup>["finalFocus"];
}

function useCompactDialog(){ return useMediaQuery(RESPONSIVE_QUERIES.taskSheet); }

/** Coss-style composition on our existing primitives; keep one tree per opening. */
export function ResponsiveDialog({open,label,onClose,children,overlayClassName,backdropClassName,className,initialFocus,finalFocus}:ResponsiveDialogProps){
 useBodyScrollLock(open);
 const compact=useCompactDialog(),presentation=useOpeningPresentation(open,compact);
 const overlay=cn('xy-responsive-dialog-overlay',overlayClassName),popup=cn('xy-responsive-dialog-popup',className);
 const change=(next:boolean)=>{if(!next)onClose();};
 if(presentation)return <DrawerPrimitive.Root open={open} onOpenChange={change} swipeDirection="down" disablePointerDismissal>
  <DrawerPrimitive.Portal>
   <DrawerPrimitive.Backdrop forceRender data-xy-motion="backdrop" className={cn('xy-responsive-dialog-backdrop',backdropClassName)} onClick={onClose}/>
   <div className={overlay} data-presentation="drawer">
    <DrawerPrimitive.VirtualKeyboardProvider>
     <DrawerPrimitive.Viewport className="xy-responsive-dialog-viewport" onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
      <DrawerPrimitive.Popup className={popup} initialFocus={initialFocus} finalFocus={finalFocus} data-solid-glass="pane" data-presentation="drawer">
       <DrawerPrimitive.Title className="sr-only">{label}</DrawerPrimitive.Title>
       <div className="xy-responsive-dialog-handle" aria-hidden="true"><span/></div>
       <DrawerPrimitive.Content className="xy-responsive-dialog-body" data-base-ui-swipe-ignore>{children}</DrawerPrimitive.Content>
      </DrawerPrimitive.Popup>
     </DrawerPrimitive.Viewport>
    </DrawerPrimitive.VirtualKeyboardProvider>
   </div>
  </DrawerPrimitive.Portal>
 </DrawerPrimitive.Root>;
 return <Dialog open={open} disablePointerDismissal onOpenChange={change}>
  <DialogPortal>
   <DialogOverlay forceRender unstyled className={cn('xy-responsive-dialog-backdrop',backdropClassName)} onClick={onClose}/>
   <div className={overlay} data-presentation="dialog">
    <DialogPopup className={popup} initialFocus={initialFocus} finalFocus={finalFocus} data-solid-glass="pane" data-presentation="dialog">
     <DialogTitle className="sr-only">{label}</DialogTitle>
     <div className="xy-responsive-dialog-body">{children}</div>
    </DialogPopup>
   </div>
  </DialogPortal>
 </Dialog>;
}
