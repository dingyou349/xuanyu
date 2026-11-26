import { XQSheet, XQListRow } from "../components/xq-ui";
import { LanguageControl } from "../locale/LanguageControl";

export interface MoreSheetProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: string) => void;
}

export function MoreSheet({ open, onClose, onNavigate }: MoreSheetProps) {
  const go = (page: string) => {
    onClose();
    onNavigate(page);
  };

  return (
    <XQSheet open={open} title="更多" onClose={onClose}>
      <div className="xy-more-list">
        <XQListRow
          icon="database"
          title="名人星盘数据库"
          subtitle="离线检索 59,199 份名人案例"
          onClick={() => go("astrodata")}
        />
        <XQListRow
          icon="book"
          title="中国玄学史"
          subtitle="事件、人物、星象与地图"
          onClick={() => go("xuanshi")}
        />
        <XQListRow
          icon="wallet"
          title="会员与订单"
          subtitle="服务与权益"
          onClick={() => go("member")}
        />
        <XQListRow icon="star" title="天文馆" subtitle="观测与星空" onClick={() => go("planetarium")} />
        <LanguageControl />
      </div>
    </XQSheet>
  );
}
