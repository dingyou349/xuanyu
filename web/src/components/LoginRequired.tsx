import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";

export interface LoginRequiredProps {
  onLogin: () => void;
}

export function LoginRequired({ onLogin }: LoginRequiredProps) {
  return (
    <section className="card empty">
      <h2>让每次探索都有记录</h2>
      <p>请登录后查看个人资料与档案。</p>
      <ShadcnButton unstyled type="button" className="primary" onClick={onLogin}>
        登录 / 注册
      </ShadcnButton>
    </section>
  );
}

export default LoginRequired;
