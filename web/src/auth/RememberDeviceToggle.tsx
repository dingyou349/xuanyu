export function RememberDeviceToggle({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="xy-auth-remember">
      <span className="xy-auth-remember-copy">
        <span className="xy-auth-remember-title">在此设备保持登录（90 天）</span>
        <span className="xy-auth-remember-desc">
          {checked
            ? "日常使用自动保持在线，无需频繁重新登录"
            : "公共设备模式：关闭浏览器后自动退出登录"}
        </span>
      </span>
      <span className="xy-auth-remember-control">
        <input
          type="checkbox"
          className="xy-auth-remember-input"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="xy-auth-remember-track" aria-hidden="true">
          <span className="xy-auth-remember-thumb" />
        </span>
      </span>
    </label>
  );
}
