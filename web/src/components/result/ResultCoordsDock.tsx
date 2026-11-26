import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import { XQSelect } from "../xq-ui";

export interface ResultCoordsDockProps {
  showCoordEditor: boolean;
  setShowCoordEditor: (show: boolean) => void;
  editName: string;
  setEditName: (name: string) => void;
  editDate: string;
  setEditDate: (date: string) => void;
  editTime: string;
  setEditTime: (time: string) => void;
  editZone: string;
  setEditZone: (zone: string) => void;
  editLat: number;
  setEditLat: (lat: number) => void;
  editLon: number;
  setEditLon: (lon: number) => void;
  editGender: string;
  setEditGender: (gender: string) => void;
  onRecalculate?: (updatedParams?: any, updatedName?: string) => void;
}

export function ResultCoordsDock({
  showCoordEditor,
  setShowCoordEditor,
  editName,
  setEditName,
  editDate,
  setEditDate,
  editTime,
  setEditTime,
  editZone,
  setEditZone,
  editLat,
  setEditLat,
  editLon,
  setEditLon,
  editGender,
  setEditGender,
  onRecalculate,
}: ResultCoordsDockProps) {
  if (!showCoordEditor) return null;

  return (
    <div className="result-integrated-coords-dock" role="region" aria-label="时空坐标调节">
      <form
        className="integrated-coords-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (onRecalculate) {
            onRecalculate(
              {
                date: editDate,
                time: editTime,
                zone: editZone,
                latitude: editLat,
                longitude: editLon,
                gender: editGender,
              },
              editName
            );
          }
        }}
      >
        <div className="coords-form-grid">
          <label>
            命盘名称
            <ShadcnInput unstyled
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="姓名 / 命盘标题"
            />
          </label>
          <label>
            出生日期
            <ShadcnInput unstyled
              type="date"
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              required
            />
          </label>
          <label>
            出生时间
            <ShadcnInput unstyled
              type="time"
              step="1"
              value={editTime}
              onChange={(e) => setEditTime(e.target.value)}
              required
            />
          </label>
          <label>
            时区 (UTC)
            <ShadcnInput unstyled
              type="text"
              value={editZone}
              onChange={(e) => setEditZone(e.target.value)}
              placeholder="+08:00"
              required
            />
          </label>
          <label>
            经度 (°E / -W)
            <ShadcnInput unstyled
              type="number"
              step="0.0001"
              value={editLon}
              onChange={(e) => setEditLon(parseFloat(e.target.value) || 0)}
              required
            />
          </label>
          <label>
            纬度 (°N / -S)
            <ShadcnInput unstyled
              type="number"
              step="0.0001"
              value={editLat}
              onChange={(e) => setEditLat(parseFloat(e.target.value) || 0)}
              required
            />
          </label>
          <XQSelect
            label="性别造化"
            value={editGender}
            onChange={(val) => setEditGender(String(val))}
            options={[
              { value: "male", label: "乾造 (男)" },
              { value: "female", label: "坤造 (女)" },
            ]}
          />
        </div>

        <div className="coords-stepper-bar">
          <span className="stepper-label">时空步进:</span>
          {[
            { label: "-1年", unit: "year", delta: -1 },
            { label: "+1年", unit: "year", delta: 1 },
            { label: "-1月", unit: "month", delta: -1 },
            { label: "+1月", unit: "month", delta: 1 },
            { label: "-1天", unit: "date", delta: -1 },
            { label: "+1天", unit: "date", delta: 1 },
            { label: "-4分", unit: "minute", delta: -4 },
            { label: "+4分", unit: "minute", delta: 4 },
          ].map((step) => (
            <ShadcnButton unstyled
              key={step.label}
              type="button"
              className="stepper-btn"
              onClick={() => {
                const [y, m, d] = editDate.split("-").map(Number);
                const [h, min, s] = (editTime || "12:00:00").split(":").map(Number);
                const cur = new Date(y, (m || 1) - 1, d || 1, h || 0, min || 0, s || 0);
                if (step.unit === "year") cur.setFullYear(cur.getFullYear() + step.delta);
                else if (step.unit === "month") cur.setMonth(cur.getMonth() + step.delta);
                else if (step.unit === "date") cur.setDate(cur.getDate() + step.delta);
                else if (step.unit === "minute") cur.setMinutes(cur.getMinutes() + step.delta);

                const nextDate = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}-${String(cur.getDate()).padStart(2, "0")}`;
                const nextTime = `${String(cur.getHours()).padStart(2, "0")}:${String(cur.getMinutes()).padStart(2, "0")}:${String(cur.getSeconds()).padStart(2, "0")}`;
                setEditDate(nextDate);
                setEditTime(nextTime);
                if (onRecalculate) {
                  onRecalculate({ date: nextDate, time: nextTime });
                }
              }}
            >
              {step.label}
            </ShadcnButton>
          ))}
          <ShadcnButton unstyled
            type="button"
            className="stepper-btn stepper-now"
            onClick={() => {
              const now = new Date();
              const nextDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
              const nextTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
              setEditDate(nextDate);
              setEditTime(nextTime);
              if (onRecalculate) {
                onRecalculate({ date: nextDate, time: nextTime });
              }
            }}
          >
            此刻 (Now)
          </ShadcnButton>
        </div>

        <div className="coords-form-actions">
          <ShadcnButton unstyled type="submit" className="primary btn-apply-coords">
            ✦ 应用时空并重新排盘
          </ShadcnButton>
          <ShadcnButton unstyled
            type="button"
            className="btn-cancel-coords"
            onClick={() => setShowCoordEditor(false)}
          >
            收起
          </ShadcnButton>
        </div>
      </form>
    </div>
  );
}
