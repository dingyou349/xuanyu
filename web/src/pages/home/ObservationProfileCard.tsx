import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HolographicLayers, useHolographicMotion } from "@/components/ui/holographic-surface";
import { Icon } from "../../design/icons";
import type { UserProfile } from "../../profile/profileManager";

export function ObservationProfileCard({ profile, onOpenProfile, onNewChart }: {
  profile: UserProfile;
  onOpenProfile: () => void;
  onNewChart: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  useHolographicMotion(host);

  return (
    <div ref={host} className="xy-holographic-slot">
      <Card unstyled variant="solid-glass" className="xy-observation-profile xy-technique-card xy-holographic-card">
        <HolographicLayers />
        <div className="xy-observation-identity">
          <span className="xy-technique-card-icon"><Icon name="user" size={20} /></span>
          <div className="xy-observation-profile-details">
            <strong>{profile.name}</strong>
            <p>
              <span>{profile.date} {profile.time}</span>
              {(profile.cityName || profile.zone) && <span>{profile.cityName || `UTC${profile.zone}`}</span>}
            </p>
          </div>
        </div>
        <div className="xy-observation-actions">
          <Button type="button" variant="outline" onClick={onOpenProfile}
            aria-label={`切换档案，当前 ${profile.name}`}>
            切换档案 <Icon name="down" size={12} />
          </Button>
          <Button type="button" onClick={onNewChart}><Icon name="plus" size={16} /> 新排盘</Button>
        </div>
      </Card>
    </div>
  );
}
