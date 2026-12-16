import { useEffect, useRef, useState, type ReactNode } from "react";
import { readSkeletonPreviewMode } from "./autoSkeletonBlueprint";
import "../ui/skeleton.css";
import "./auto-skeleton.css";

/**
 * Delay skeleton activation by `delayMs` (default 120ms) so fast local calculations
 * never flash a skeleton frame, while slower recalculations transition smoothly.
 */
export function useDelayedSkeleton(loading: boolean, delayMs = 120): boolean {
  const previewInPlace = readSkeletonPreviewMode() === "inplace";
  const [visible, setVisible] = useState(previewInPlace);

  useEffect(() => {
    if (previewInPlace) {
      setVisible(true);
      return;
    }
    if (!loading) {
      setVisible(false);
      return;
    }
    if (delayMs <= 0) {
      setVisible(true);
      return;
    }
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [loading, delayMs, previewInPlace]);

  return previewInPlace || (loading && visible);
}

interface AutoSkeletonBoundaryProps {
  loading: boolean;
  delayMs?: number;
  label?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Engine 2: SwiftUI-inspired in-place real-component skeleton wrapper.
 * Keeps real DOM mounted with `[data-xy-skeleton="true"]`, blocks keyboard/pointer
 * interaction via `inert` while active, and uses a pre-mounted persistent `role="status"`
 * live region outside the inert container for reliable VoiceOver announcements.
 */
export function AutoSkeletonBoundary({
  loading,
  delayMs = 120,
  label,
  className = "",
  children,
}: AutoSkeletonBoundaryProps) {
  const active = useDelayedSkeleton(loading, delayMs);
  const lastAnnouncementRef = useRef("");
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    if (!label) {
      setAnnouncement("");
      return;
    }
    if (!active) {
      setAnnouncement("");
      return;
    }
    const base = `正在更新${label}…`;
    const next = base === lastAnnouncementRef.current ? `${base}\u00A0` : base;
    lastAnnouncementRef.current = next;
    setAnnouncement(next);
  }, [active, label]);

  return (
    <>
      {label ? (
        <span className="xy-sr-only" role="status" aria-live="polite">
          {announcement}
        </span>
      ) : null}
      <div
        className={className || undefined}
        data-xy-skeleton={active ? "true" : undefined}
        aria-busy={loading || active ? "true" : undefined}
        aria-hidden={active ? "true" : undefined}
        inert={active || undefined}
      >
        {children}
      </div>
    </>
  );
}
