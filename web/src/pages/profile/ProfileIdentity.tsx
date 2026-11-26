import { Button as ShadcnButton } from "@/components/ui/button";
import type { Session } from "../../types";
import type { UserProfile } from "../../profile/profileManager";
import { Icon } from "../../design/icons";
import { cloudArchivesEnabled } from "../../cloudCapabilities";
import { EmailAccountVerification } from "../../auth/EmailAccountVerification";
import { OAuthAccountLinks } from "../../auth/OAuthControls";
import { AccountAvatar, AccountAvatarControl } from "../../auth/AccountAvatar";

export function ProfileIdentity({
  session,
  activeProfile,
  busy,
  onLogin,
  onLogout,
}: {
  session: Session | null;
  activeProfile: UserProfile;
  busy: boolean;
  onLogin: () => void;
  onLogout: () => void;
}) {
  const name = session?.user.displayName || session?.user.email || "本地档案模式";
  const email = session ? session.user.email || "尚未绑定邮箱" : "数据默认保存在此设备，无需登录即可使用";
  return (
    <section className="xy-profile-card" aria-label="账号与存储模式">
      {session
        ? <AccountAvatarControl userId={session.user.id} name={name} disabled={busy} />
        : <AccountAvatar className="xy-profile-avatar" fallback={<Icon name="user" size={24} />} />}
      <div className="xy-profile-copy">
        <h2>{name}</h2>
        <p>{email}</p>
        <small className="xy-profile-current-mobile">当前档案 · {activeProfile.name}</small>
        <div className="xy-profile-badges">
          <span className="xy-profile-badge">{session ? "云端已登录" : "本地优先"}</span>
          <span className="xy-profile-badge">当前档案 · {activeProfile.name}</span>
          <span className="xy-profile-badge">本地档案常驻</span>
        </div>
      </div>
      <div className="xy-profile-actions">
        {session ? (
          <>
            <EmailAccountVerification key={`email:${session.user.id}:${session.user.email}`} userId={session.user.id} email={session.user.email} disabled={busy} />
            <OAuthAccountLinks key={session.user.id} disabled={busy} userId={session.user.id} />
            <ShadcnButton variant="outline" size="sm" type="button" disabled={busy} onClick={onLogout}>
              退出登录
            </ShadcnButton>
          </>
        ) : (
          <ShadcnButton variant="default" size="sm" type="button" onClick={onLogin}>
            <Icon name="cloud" size={15} /> {cloudArchivesEnabled() ? "登录使用云端档案" : "登录使用云模型"}
          </ShadcnButton>
        )}
      </div>
    </section>
  );
}
