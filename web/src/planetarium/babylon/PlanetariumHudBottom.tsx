import React from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Slider } from "@/components/ui/slider";
import type { DateTime } from "../dateTime";
import { PlanetariumTimeControl } from "../timeControl";
import type { AstroEventItem } from "../planetariumTypes";
import { HUD_QUICK_SPEEDS } from "./babylonConstants";

export interface PlanetariumHudBottomProps {
	readoutDensity: "dense" | "standard";
	sceneJd: number;
	sceneLst: string;
	sceneEps: string;
	syncing: boolean;
	syncLabel: string;
	error: string | null;
	time: DateTime;
	speed: number;
	minutesOfDay: number;
	astroEvents: AstroEventItem[];
	onTimeChange: (time: DateTime, confirmed: boolean) => void;
	onStepTime: (amount: number, unit: "d" | "h") => void;
	onChangeSpeed: (speed: number) => void;
	onScrubDayMinutes: (minutes: number) => void;
	onJumpToJd: (jd: number | undefined) => void;
	onJumpNow: () => void;
}

export function PlanetariumHudBottom(props: PlanetariumHudBottomProps): React.ReactElement {
	const {
		readoutDensity,
		sceneJd,
		sceneLst,
		sceneEps,
		syncing,
		syncLabel,
		error,
		time,
		speed,
		minutesOfDay,
		astroEvents,
		onTimeChange,
		onStepTime,
		onChangeSpeed,
		onScrubDayMinutes,
		onJumpToJd,
		onJumpNow,
	} = props;

	return (
		<div className="planetarium-hud-bottom">
			<div className="planetarium-hud-bottom-meta">
				<div className="planetarium-scene-readout planetarium-scene-readout-bl" data-canvas-glass={readoutDensity}>
					<span>JD<b>{Number(sceneJd).toFixed(3)}</b></span>
					<span>LST<b>{sceneLst}</b></span>
					<span>ε<b>{sceneEps}</b></span>
				</div>
				{syncing ? (
					<div className="planetarium-status is-syncing" data-canvas-glass="dense">
						{syncLabel || "更新天空..."}
					</div>
				) : null}
				{error ? <div className="planetarium-status is-error">{error}</div> : null}
			</div>

			<div className="planetarium-time-capsule xy-obs-scrubber" data-canvas-glass="dense" role="region" aria-label="观测时间轴控制">
				<div className="planetarium-time-row-main">
					<PlanetariumTimeControl time={time} onChange={onTimeChange} />
					<div className="planetarium-time-transport">
						<ShadcnButton variant="ghost" size="xs" type="button" className="planetarium-hud-btn" onClick={() => onStepTime(-1, "d")}>-1日</ShadcnButton>
						<ShadcnButton variant="ghost" size="xs" type="button" className="planetarium-hud-btn" onClick={() => onStepTime(-1, "h")}>-1时</ShadcnButton>
						<ShadcnButton
							variant="ghost"
							size="xs"
							type="button"
							className={`planetarium-hud-btn ${speed === 0 ? "is-on" : ""}`}
							aria-pressed={speed === 0}
							onClick={() => onChangeSpeed(speed === 0 ? 60 : 0)}
						>
							{speed === 0 ? "播放" : "暂停"}
						</ShadcnButton>
						<ShadcnButton variant="ghost" size="xs" type="button" className="planetarium-hud-btn" onClick={() => onStepTime(1, "h")}>+1时</ShadcnButton>
						<ShadcnButton variant="ghost" size="xs" type="button" className="planetarium-hud-btn" onClick={() => onStepTime(1, "d")}>+1日</ShadcnButton>
					</div>
					<RadioGroup<number | null>
						className="planetarium-speed-strip"
						aria-label="时间播放速度"
						value={speed === 0 ? null : speed}
						onValueChange={(val) => onChangeSpeed(Number(val))}
					>
						{HUD_QUICK_SPEEDS.map(([spd, label]) => (
							<RadioGroupItem
								variant="segment"
								nativeButton
								render={<button type="button" />}
								key={spd}
								value={spd}
								className={`planetarium-hud-seg ${speed === spd ? "is-active" : ""}`}
								onClick={() => {
									if (speed === spd) onChangeSpeed(spd);
								}}
							>
								{label}
							</RadioGroupItem>
						))}
					</RadioGroup>
				</div>
				<div className="planetarium-time-row-scrubber">
					<div className="planetarium-day-slider-wrap">
						<span className="planetarium-day-slider-label">当日时刻</span>
						<Slider
							className="planetarium-day-slider"
							min={0}
							max={1439}
							step={1}
							value={minutesOfDay}
							onValueChange={(val) => onScrubDayMinutes(Array.isArray(val) ? val[0] : val)}
							thumbLabel="当日时刻滑块"
							thumbValueText={time.format("HH:mm")}
						/>
					</div>
					<div className="planetarium-astro-jumps">
						{astroEvents.map((ev) => (
							<ShadcnButton
								variant="ghost"
								size="xs"
								key={ev.key}
								type="button"
								className="planetarium-event-chip"
								title={`${ev.label} ${ev.clock}`}
								onClick={() => onJumpToJd(ev.jd)}
							>
								{ev.label}
							</ShadcnButton>
						))}
						<ShadcnButton variant="outline" size="xs" type="button" className="planetarium-event-chip is-reset" onClick={onJumpNow}>
							回命盘时刻
						</ShadcnButton>
					</div>
				</div>
			</div>
		</div>
	);
}
