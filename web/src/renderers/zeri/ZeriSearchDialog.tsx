import { Button } from "@/components/ui/button";
import { useRef, useState, type ReactNode } from "react";
import { AppModal } from "../../components/shared";

interface ZeriSearchDialogProps {
  label: string;
  title: string;
  onOpen?: () => void;
  children: (close: () => void, open: boolean) => ReactNode;
}

/** Keep the trigger and dialog under the same settings sheet on phones. */
export function ZeriSearchDialog({ label, title, onOpen, children }: ZeriSearchDialogProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [visited, setVisited] = useState(false);
  const close = () => setOpen(false);

  return <>
    <Button ref={trigger} size="sm" variant="outline" type="button" aria-haspopup="dialog" onClick={() => {
      onOpen?.();
      setVisited(true);
      setOpen(true);
    }}>{label}</Button>
    <AppModal open={open} keepMounted title={title} width="min(1200px, 96vw)" className="tianxing-search-modal"
      finalFocus={() => trigger.current} onClose={close}>
      {visited && children(close, open)}
    </AppModal>
  </>;
}
