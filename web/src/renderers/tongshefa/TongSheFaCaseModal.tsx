import { Button } from "@/components/ui/button";
import { AppModal, TextAreaField, TextInput } from "../../components/shared/index";

interface TongSheFaCaseModalProps {
  open: boolean;
  busy: boolean;
  caseName: string;
  caseNotes: string;
  caseError: string;
  onCaseNameChange: (value: string) => void;
  onCaseNotesChange: (value: string) => void;
  onClose: () => void;
  onSave: () => void;
}

export function TongSheFaCaseModal({
  open,
  busy,
  caseName,
  caseNotes,
  caseError,
  onCaseNameChange,
  onCaseNotesChange,
  onClose,
  onSave,
}: TongSheFaCaseModalProps) {
  return (
    <AppModal
      open={open}
      title="保存为事盘"
      closable={!busy}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <Button disabled={busy} onClick={onClose} variant="outline" type="button">
            取消
          </Button>
          <Button variant="default" loading={busy} disabled={busy} onClick={onSave} type="button">
            保存到本地
          </Button>
        </>
      }
    >
      <div className="tongshefa-case-fields">
        <label>
          事件名称
          <TextInput aria-label="事件名称" value={caseName} maxLength={80} onChange={(event) => onCaseNameChange(event.target.value)} />
        </label>
        <label>
          备注
          <TextAreaField aria-label="备注" value={caseNotes} onChange={(event) => onCaseNotesChange(event.target.value)} />
        </label>
        {caseError ? <p role="alert">{caseError}</p> : null}
      </div>
    </AppModal>
  );
}
