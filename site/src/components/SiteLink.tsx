import { Link } from "@tanstack/react-router";
import type { AnchorHTMLAttributes, ReactNode } from "react";

interface SiteLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  children?: ReactNode;
}

function isInternalSiteHref(href: string): boolean {
  if (!href.startsWith("/")) return false;
  if (href.startsWith("//") || href === "/app" || href.startsWith("/app/") || href.startsWith("/app?")) {
    return false;
  }
  return true;
}

export function SiteLink({ href, children, ...rest }: SiteLinkProps) {
  if (!isInternalSiteHref(href)) {
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  }
  const hashIndex = href.indexOf("#");
  const rawPath = hashIndex >= 0 ? href.slice(0, hashIndex) : href;
  const hash = hashIndex >= 0 ? href.slice(hashIndex + 1) : undefined;
  return (
    <Link to={rawPath || "/"} hash={hash} preload="intent" {...rest}>
      {children}
    </Link>
  );
}
