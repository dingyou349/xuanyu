import { fireEvent, render, screen } from "@testing-library/react";
import { useState, type ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { DEFAULT_PROFILES } from "../src/profile/profileManager";
import type { ModuleDefinition } from "../src/types";

const lens = vi.hoisted(() => ({ mount: vi.fn(), dispose: vi.fn() }));
vi.mock("../src/components/ui/liquid-glass/mount-glass-lens", () => ({ mountGlassLens: lens.mount }));
import { TechniqueInput } from "../src/pages/technique/TechniqueInput";

const module: ModuleDefinition = {
  kind: "synastry", label: "比较盘", group: "推运合盘", description: "", coverage: "complete-core",
  optionFields: [{ key: "secondLatitude", label: "第二人纬度", type: "number", required: true, min: -90, max: 90 }],
};
afterEach(() => { vi.clearAllMocks(); });

function DraftTechniqueInput({ onDraftChange, ...props }: ComponentProps<typeof TechniqueInput>) {
  const [draft, setDraft] = useState(props.draft);
  return <TechniqueInput {...props} draft={draft} onDraftChange={values => {
    setDraft(values);
    onDraftChange?.(values);
  }} />;
}

it("排盘表单提交与切换档案时保持控件和数据，不启动装饰镜片", () => {
  lens.mount.mockReturnValue(lens.dispose);
  const submit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    return Object.fromEntries(new FormData(event.currentTarget));
  });
  const openProfile = vi.fn(), onDraftChange = vi.fn();
  const form = (profile = DEFAULT_PROFILES[0]) => <DraftTechniqueInput key={profile.id} activeProfile={profile} module={module} modules={[module]}
    calculating={false} onSubmit={submit} onDraftChange={onDraftChange} onOpenProfile={openProfile}
    onOpenDate={vi.fn()} onOpenCity={vi.fn()} onKindChange={vi.fn()} />;
  const view = render(form());
  const surface = view.container.querySelector<HTMLFormElement>("form#xy-technique-form")!;
  const holder = surface.querySelector<HTMLElement>("[data-liquid-glass-lens]");
  expect(surface).toBeInTheDocument();
  expect(holder).toBeNull();
  expect(lens.mount).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("手动时空参数"));
  fireEvent.change(screen.getByLabelText("纬度"), { target: { value: "0" } });
  fireEvent.change(screen.getByLabelText("第二人纬度"), { target: { value: "12" } });
  fireEvent.click(screen.getByRole("button", { name: "切换当前档案" }));
  expect(openProfile).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  expect(submit).toHaveBeenCalledOnce();
  expect(submit.mock.results[0].value).toEqual(expect.objectContaining({ latitude: "0", "option.secondLatitude": "12" }));
  expect(onDraftChange).toHaveBeenLastCalledWith(expect.objectContaining({ latitude: "0", "option.secondLatitude": "12" }));
  view.rerender(form({ ...DEFAULT_PROFILES[0], id: "other-profile" }));
  expect(view.container.querySelector("form#xy-technique-form")).toBeInTheDocument();
  expect(lens.dispose).not.toHaveBeenCalled();
  expect(lens.mount).not.toHaveBeenCalled();
  view.unmount();
  expect(lens.dispose).not.toHaveBeenCalled();
});
