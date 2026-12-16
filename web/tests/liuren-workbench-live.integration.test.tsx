import React from "react";
import { writeFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { LiuRenStudio } from "../src/renderers/liuren/LiuRenStudio";
import { loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { techniqueContentStore } from "../src/ai/techniqueContentSettings";
import type { Chart } from "../src/types";
import { chooseSelectOption, chooseOpenOption, openSelect } from "./helpers/select";
import { liurenControlText, liurenMoment, liurenPlan } from "../../scripts/audit/lib/technique-workbench-liuren.mjs";
import { liurenCastCases } from "../../scripts/audit/lib/technique-workbench-liuren-casts.mjs";

const output = process.env.XUANYU_LIUREN_WORKBENCH_OUTPUT;

it.skipIf(!output)("actual LiuRen settings recalculate and publish the same course to the mounted workbench", async () => {
  const origin = "http://127.0.0.1:19077";
  window.XUANYU_API_BASE_URL = origin;
  const http: { endpoint: string; request?: BodyInit | null; status: number; response: string }[] = [];
  const fetchLive = globalThis.fetch.bind(globalThis);
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const target = new URL(url);
    expect(target.origin).toBe(origin);
    expect(["/api/v1/calculate", "/api/v1/pc/operations"], target.pathname).toContain(target.pathname);
    const response = await fetchLive(url, init);
    const decoded = await response.clone().text();
    http.push({ endpoint: target.pathname, request: init?.body, status: response.status, response: decoded });
    return response;
  });
  localStorage.clear();
  techniqueContentStore.save({ "liureng:取象": true });
  const { date, time, zone, latitude, longitude, gender } = liurenMoment;
  const chart: Chart = {
    kind: "liureng-gods", name: "六壬", coreVersion: "live-workbench-test", calculatedAt: `${date}T${time}${zone}`, result: null,
    params: { date, time, zone, latitude, longitude, gender },
  };
  const mounted = () => collectMountedAiSnapshots().find(item => item.id === "liureng.course");
  let options: Record<string, string | number | boolean> = {};
  const saved = new Map<string, Chart>();
  try {
    let save: (() => void) | undefined;
    const view = render(<LiuRenStudio chart={chart} onWorkspaceOptionsChange={value => { options = value; }} onSave={() => save?.()} />);
    await screen.findByRole("region", { name: "六壬方盘" }, { timeout: 25_000 });
    const pro = screen.queryByRole("radio", { name: "专业研课" }) ?? screen.getByRole("radio", { name: "专业" });
    fireEvent.click(pro);
    const pin = screen.queryByRole("button", { name: "固定参数栏" });
    if (pin) fireEvent.click(pin);
    const drawer = screen.queryByRole("button", { name: "六壬参数设置" });
    if (drawer) fireEvent.click(drawer);
    const rows = [];
    for (const item of liurenPlan) {
      if (item.prerequisite && options[item.prerequisite.field] !== item.prerequisite.value) {
        chooseSelectOption("贵人体系", item.prerequisite.option);
      }
      const trigger = openSelect(item.label);
      const beforeLabel = liurenControlText(trigger.textContent);
      const offered = screen.getAllByRole("option").map(node => liurenControlText(node.textContent));
      chooseOpenOption(item.option);
      const value = options[item.field];
      const selected = liurenControlText(trigger.textContent);
      const snapshot = loadTechniqueSnapshot("liureng")?.content;
      expect(value, item.id).toBe(item.value);
      expect(mounted()?.text, item.id).toBe(snapshot);
      expect(snapshot, item.id).toBeTruthy();
      rows.push({ id: item.id, before: beforeLabel, offered, value, selected, snapshot });
    }
    expect([...new Set(http.map(row => row.endpoint))].sort()).toEqual(["/api/v1/calculate", "/api/v1/pc/operations"]);
    expect(http.every(row => row.status === 200)).toBe(true);
    const casts = [], archive = [];
    if (process.env.XUANYU_LIUREN_CAST_CASES === "1") {
      for (const item of liurenCastCases) {
        const trigger = openSelect("起课法");
        const before = liurenControlText(trigger.textContent);
        const offered = screen.getAllByRole("option").map(node => liurenControlText(node.textContent));
        chooseOpenOption(optionText(item.label));
        if (item.branch) chooseSelectOption("选时·时辰", `${item.branch}时`);
        if (item.number) fireEvent.change(screen.getByRole("textbox", { name: "演数或报数" }), { target: { value: item.number } });
        const snapshot = mounted()?.text;
        expect(snapshot, item.id).toBeTruthy();
        expect(options.castMethod, item.id).toBe(item.value);
        expect(loadTechniqueSnapshot("liureng")?.content, item.id).toBe(snapshot);
        expect(trigger, item.id).toHaveTextContent(optionText(item.label));
        casts.push({ id: item.id, before, offered, value: options.castMethod, selected: liurenControlText(trigger.textContent),
          branch: options.xuanShiZhi, number: options.yanShuNum, snapshot });
        if (item.reopen) {
          save = () => {
            const record = { ...chart, params: { ...chart.params, options } };
            saved.set(item.id, JSON.parse(JSON.stringify(record)));
          };
          fireEvent.click(screen.getAllByRole("button", { name: "保存" })[0]);
          expect(saved.get(item.id)?.params.options?.liurengFrozenCourse, item.id).toBeTruthy();
        }
      }
      view.unmount();
      for (const [id, savedChart] of saved) {
        const requestCount = http.length;
        const reopened = render(<LiuRenStudio chart={savedChart} />);
        await screen.findByRole("region", { name: "六壬方盘" });
        const snapshot = mounted()?.text;
        expect(snapshot, id).toBe(casts.find(row => row.id === id)?.snapshot);
        expect(http.length, id).toBe(requestCount);
        archive.push({ id, saved: savedChart, snapshot, requests: http.length - requestCount });
        reopened.unmount();
      }
    }
    writeFileSync(output!, JSON.stringify({ input: liurenMoment, http, rows, ...(casts.length && { casts, archive }) }), { flag: "wx" });
  } finally {
    vi.unstubAllGlobals();
    delete window.XUANYU_API_BASE_URL;
  }
}, 90_000);

function optionText(label: string): string {
  return ["演数", "报数"].some(word => label.startsWith(word)) ? label.replace("（", "(").replace("）", ")") : label;
}
