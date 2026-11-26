import {describe,expect,it} from "vitest";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import path from "node:path";
import {restoreBaziV314Source} from "./helpers/restoreBaziV314Source";

const root=path.resolve("..");
const meta=JSON.parse(readFileSync("tests/fixtures/eastasia-zhufang-v314-source.json","utf8"));
const sha=(value:string|Buffer)=>createHash("sha256").update(value).digest("hex");
describe("3.14 pure calendar provenance",()=>{
  it("restores all original model and text bodies using only declared import and field-adapter changes",()=>{
    for(const [file,entry] of Object.entries(meta.files) as [string,any][]){
      const bytes=readFileSync(path.join(root,file));
      expect(sha(bytes),file).toBe(entry.portedSha256);
      let text=bytes.toString("utf8").split("// v314-body-begin\n")[1];
      expect(text,file+" body").toBeDefined();
      for(const op of [...entry.operations].reverse()){
        expect(text.split(op.to).length-1,file+" reversible adaptation").toBe(1);
        text=text.replace(op.to,op.from);
      }
      expect(sha(text),entry.source).toBe(entry.originalSha256);
    }
  });
  it("preserves prior Bazi bytes after reversing the declared facts and shared solar-time adaptations",()=>{
    const bytes=readFileSync(path.join(root,"web/src/platform/zeri/baziLunarLocal.js"));
    expect(sha(restoreBaziV314Source(bytes))).toBe(meta.bazi.beforeSha256);
  });
  it("uses the independently hashed shared 3.14 purple-white source and retains its prior bytes",()=>{
    const fixture=JSON.parse(readFileSync("tests/fixtures/eastasia-zhufang-v314.json","utf8"));
    let bytes=readFileSync(path.join(root,"web/src/platform/fengshui/zibai.js"));
    expect(sha(bytes)).toBe(fixture.sources[meta.fengshui.source]);
    for(const op of [...meta.fengshui.changes].reverse()){
      expect(bytes.subarray(op.start,op.end).equals(Buffer.from(op.after,"base64"))).toBe(true);
      bytes=Buffer.concat([bytes.subarray(0,op.start),Buffer.from(op.before,"base64"),bytes.subarray(op.end)]);
    }
    expect(sha(bytes)).toBe(meta.fengshui.beforeSha256);
  });
});
