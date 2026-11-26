"""Reproducible audit: original PC top-level menu vs currently evidenced parity.

The 36 named sub-workflows are a 2026-10-05 historical backlog, never the
number still missing after subsequent source-golden implementation batches.
Do not equate Rust file existence with end-to-end full functionality.
"""
from pathlib import Path
import argparse,re,json,hashlib,gzip
REPO=Path(__file__).resolve().parents[1]
SOURCE=Path(r"C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astrostudyui")
HISTORICAL={
 "direction":["月相推运","产前朔望","多重回归"],
 "auxchart":["十三分盘","十二分盘","占星地图","骰子","卜卦","择日","世俗","巴比伦"],
 "relativechart":["影响盘","时空中点","Marks","关系量化"],
 "shusuan":["参评数","河洛理数","神数正传"],
 "mingother":["策天飞星","一掌经"],
 "cnyibu":["宿盘","统摄","皇极轨策","小六壬","小成图","飞宫小奇门"],
 "zeri":["天星","奇门","黄历","八字","太乙","紫微","六壬","三式","七政","印度"]
}
RUST={
 "astrochart":["western_objects","western_lots"],"direction":["western_time_lords","western_six_techniques"],
 "bazi":["bazi_analysis"],"ziwei":["ziwei_engine"],"guolao":["qizheng_election_dynamic","qizheng_election_mansion","qizheng_election_rows","qizheng_election_explain","qizheng_guolao_ancient"],
 "indiachart":["india_kernel","india_rectification"],"auxchart":["western_six_techniques"],
 "relativechart":["western_six_techniques"],"shusuan":["shusuan_heluo_snapshot","shusuan_shaozi_natal"],
 "mingother":["cetian_yiyu","cetian_natal"],"sanshiunited":[],"liureng":[],"dunjia":["secondary_source_kernels","qimen_jinhan_native","qimen_fa_p1_original","qimen_fa_p3_original","qimen_settings_source","qimen_native_planes","qimen_native_yuanju","qimen_native_shike","qimen_native_birth"],
 "guazhan":[],"taiyi":["secondary_source_kernels"],"jieqichart":["traditional_solar_terms","jieqi_cnyibu_original","fenzhi_swiss_chart"],"fengshui":["secondary_source_kernels","fengshui_three_native"],
 "tarot":["tarot_draw_engine"],"cnyibu":["jieqi_cnyibu_original","guice_xiaoliuren_source","guice_source_engine","guice_source_qigua","guice_full_remainder","guice_full_snapshot","feigong_original_native","feigong_snapshot_native"],"aianalysis":[],"planetarium":["planetarium_astrodata_original"],
 "calendar":["calendar"],"cntradition":[],"xuanshi":["xuanshi"],
 "astrochart3D":[],"astrodata":["planetarium_astrodata_original"],"zeri":["qizheng_election_dynamic","qizheng_election_mansion","qizheng_election_rows","qizheng_election_explain"]
}
def build(root):
 src=root/"src/pages/index.js"
 text=src.read_text(encoding="utf8").split("const navigationPages = [",1)[1].split("\n];",1)[0]
 matches=re.findall(r"^\s*\{\s*label:\s*'([^']+)'\s*,\s*key:\s*'([^']+)'\s*,",text,re.M)
 if len(matches)!=27:raise SystemExit(f"Source navigation changed; 27 expected, {len(matches)} found")
 if len(set(k for _,k in matches))!=27:raise SystemExit("Duplicated original menu keys")
 original=json.loads((REPO/"web/src-tauri/test-data/cetian-yiyu-original-source-oracle.json").read_text(encoding="utf8"))
 methods=original["meta"]["methods"]
 if len(methods)!=11 or len(original["cases"])!=921:raise SystemExit("Cetian source baseline drift")
 natal=json.loads((REPO/"web/src-tauri/test-data/cetian-natal-original-source-oracle.json").read_text(encoding="utf8"))
 lunar=json.loads((REPO/"web/src-tauri/test-data/cetian-lunar-input-source-functions-oracle.json").read_text(encoding="utf8"))
 if len(natal["meta"]["methods"])!=16 or len(natal["cases"])!=1878 or len(lunar["cases"])!=84:
  raise SystemExit("Original CesTian natal source golden inventory drift")
 mansion=json.loads((REPO/"web/src-tauri/test-data/qizheng-election-mansion-original-source-oracle.json").read_text(encoding="utf8"))
 minute=json.loads((REPO/"web/src-tauri/test-data/qizheng-election-minute-rows-original-oracle.json").read_text(encoding="utf8"))
 if len(mansion["cases"])!=9567 or len(minute["cases"])!=510:
  raise SystemExit("Original 七政动态宿界/分钟行源真值发生漂移")
 explain=json.loads((REPO/"web/src-tauri/test-data/qizheng-election-explain-original-source-oracle.json").read_text(encoding="utf8"))
 if len(explain["cases"])!=850 or explain["meta"]["sourceFunctions"]!=["explain_at","qizheng_sign_statuses"]:
  raise SystemExit("Original 七政 explain_at 逐叶说明源真值发生漂移")
 live=json.loads((REPO/"web/src-tauri/test-data/qizheng-election-full-live-swiss-original-oracle.json").read_text(encoding="utf8"))
 if not live["meta"]["realOriginalSwiss"] or len(live["cases"])!=206 or sum("explain" in c for c in live["cases"])!=56:
  raise SystemExit("Original 七政完整 Python+Swiss 实盘真值206组 / explain_at 56组发生漂移")
 secondary=json.loads((REPO/"web/src-tauri/test-data/secondary-techniques-original-js-oracle.json").read_text(encoding="utf8"))
 scoped=set((case["family"],case["method"]) for case in secondary["cases"])
 if len(secondary["cases"])!=2629 or len(scoped)!=14 or len(secondary["meta"]["sourceFiles"])!=5:
  raise SystemExit("Original 风水/太乙/奇门 14函数/2629原版JS金标发生漂移")
 astro=json.loads((REPO/"web/src-tauri/test-data/planetarium-astrodata-original-js-oracle.json").read_text(encoding="utf8"))
 astro_funcs=set((c["family"],c["method"]) for c in astro["cases"])
 inv=astro["meta"]["originalAstrodataAssetInventory"]
 if len(astro["cases"])!=3619 or len(astro_funcs)!=25 or len(inv)!=7:
  raise SystemExit("Original 天文馆/数据库 25源函数、3619源码样本或7离线资源登记漂移")
 if not all(x["originalHash"]==x["mobileHash"] for k,x in inv.items() if k!="index.html"):
  raise SystemExit("Original Astrodata SQLite/WASM/vocab assets no longer bitwise exact")
 jieqi=json.loads((REPO/"web/src-tauri/test-data/jieqi-cnyibu-original-source-oracle.json").read_text(encoding="utf8"))
 jieqi_scoped=set((c["family"],c["method"]) for c in jieqi["cases"])
 if len(jieqi["cases"])!=2341 or len(jieqi_scoped)!=20 or len(jieqi["meta"]["originalSourceHashes"])!=5:
  raise SystemExit("Original Jieqi/CnYiBu 20 source functions, 2341 original JS golden or 5 source files drift")
 enhanced=json.loads((REPO/"web/src-tauri/test-data/guice-xiaoliuren-original-source-oracle.json").read_text(encoding="utf8"))
 enhanced_const=json.loads((REPO/"web/src-tauri/test-data/guice-xiaoliuren-original-source-constants.json").read_text(encoding="utf8"))
 enhanced_funcs=set((c["family"],c["method"])for c in enhanced["cases"])
 if len(enhanced["cases"])!=2697 or len(enhanced_funcs)!=9 or len(enhanced["meta"]["originalFiles"])!=5:
  raise SystemExit("Original Guice Lishi/XiaoLiuRen complete 9 source algorithms and 2697 real JS results drift")
 if enhanced["meta"]["originalFiles"]!=enhanced_const["meta"]["originalFiles"]:
  raise SystemExit("Original divination constants SHA256 differ from golden source")
 qi_full=json.loads((REPO/"web/src-tauri/test-data/guice-qi-yanshu-dading-original-oracle.json").read_text(encoding="utf8"))
 qi_const=json.loads((REPO/"web/src-tauri/test-data/guice-qi-yanshu-dading-source-constants.json").read_text(encoding="utf8"))
 qi_methods={(c["family"],c["method"]) for c in qi_full["cases"]}
 if len(qi_methods)!=28 or len(qi_full["cases"])!=6585 or qi_full["meta"]["methodCount"]!=28:
  raise SystemExit("Original Guice qi/yan/dading 28 source algorithms 6585 Windows JS goldens changed")
 if len(qi_const["meta"]["originalFilesSha256"])!=6 or qi_full["meta"]["originalFilesSha256"]!=qi_const["meta"]["originalFilesSha256"]:
  raise SystemExit("Original Guice qi/yan/dading 6 Windows reference file hashes mismatch")
 panfull=json.loads((REPO/"web/src-tauri/test-data/guice-full-remainder-original-source-oracle.json").read_text(encoding="utf8"))
 panstatic=json.loads((REPO/"web/src-tauri/test-data/guice-full-remainder-original-source-constants.json").read_text(encoding="utf8"))
 panmethods={(c["family"],c["method"]) for c in panfull["cases"]}
 if len(panfull["cases"])!=6749 or len(panmethods)!=19 or panfull["meta"]["methodCount"]!=19:
  raise SystemExit("Guice original full pan/settings/AI snapshot 19 functions 6749 Windows source goldens changed")
 if len(panfull["meta"]["originalFiles"])!=14 or panfull["meta"]["originalFiles"]!=panstatic["meta"]["originalFiles"]:
  raise SystemExit("Guice full 14 source JavaScript files and original static reference SHA256 drift")
 feigong=json.loads((REPO/"web/src-tauri/test-data/feigong-original-source-oracle.json").read_text(encoding="utf8"))
 fgconst=json.loads((REPO/"web/src-tauri/test-data/feigong-original-source-constants.json").read_text(encoding="utf8"))
 fg_funcs={(c["family"],c["method"]) for c in feigong["cases"]}
 if len(feigong["cases"])!=3722 or len(fg_funcs)!=26 or feigong["meta"]["methodCount"]!=26:
  raise SystemExit("Feigong whole-technique original JS 26 functions 3722 golden cases drift")
 if len(feigong["meta"]["originalFiles"])!=4 or feigong["meta"]["originalFiles"]!=fgconst["meta"]["originalFiles"]:
  raise SystemExit("Feigong whole original Windows 4 source file SHA256 mismatch")
 fs3=json.loads((REPO/"web/src-tauri/test-data/fengshui-three-techniques-original-oracle.json").read_text(encoding="utf8"))
 fs3const=json.loads((REPO/"web/src-tauri/test-data/fengshui-three-techniques-original-constants.json").read_text(encoding="utf8"))
 fs3_funcs={(v["tech"],v["method"]) for v in fs3["cases"]}
 if len(fs3["cases"])!=1722 or len(fs3_funcs)!=9 or len(fs3["meta"]["originalFiles"])!=6:
  raise SystemExit("Fengshui three complete original-source techniques 9 functions/1722 original JS goldens or 6 source hashes drift")
 if fs3["meta"]["originalFiles"]!=fs3const["meta"]["originalFiles"]:
  raise SystemExit("Fengshui three techniques reference source SHA256 table does not match original oracles")
 jinhan=json.loads((REPO/"web/src-tauri/test-data/qimen-jinhan-windows-original-function-oracle.json").read_text(encoding="utf8"))
 jconst=json.loads((REPO/"web/src-tauri/test-data/qimen-jinhan-windows-original-source-tables.json").read_text(encoding="utf8"))
 if len(jinhan["cases"])!=240 or len(jconst["table"])!=60 or jinhan["meta"]["originalFiles"]!=jconst["meta"]["originalFiles"]:
  raise SystemExit("Qimen original 60 day signs, 240 full nine-palace goldens or Windows source hashes changed")
 jinhan_birth=json.loads((REPO/"web/src-tauri/test-data/qimen-jinhan-birth-original-source-oracle.json").read_text(encoding="utf8"))
 if len(jinhan_birth["cases"])!=322 or jinhan_birth["meta"]["caseCount"]!=322:
  raise SystemExit("Full Jinhan original birth chain 322 cases missing")
 if jinhan_birth["meta"]["originalFiles"]!=jconst["meta"]["originalFiles"]:
  raise SystemExit("Jinhan birth origin SHA256 mismatch versus original 60-record book source")
 if any(len(c["expected"]["cells"])!=9 or not c.get("snapshot") or c["expected"]["jinhan"]["menPai"]!=c["nativeInput"]["options"]["jinhanMenPai"] for c in jinhan_birth["cases"]):
  raise SystemExit("Jinhan complete source birth/palace/snapshot invariant violation")
 faq=json.loads((REPO/"web/src-tauri/test-data/qimen-fa-p1-original-windows-oracle.json").read_text(encoding="utf8"))
 faqt=json.loads((REPO/"web/src-tauri/test-data/qimen-fa-p1-original-windows-tables.json").read_text(encoding="utf8"))
 faqmethods={(c["family"],c["method"]) for c in faq["cases"]}
 if len(faq["cases"])!=4032 or len(faqmethods)!=10 or len(faq["meta"]["originalSourceSHA256"])!=2:
  raise SystemExit("Qimen Xunshuang Fa Qimen P1/P2 10 original functions / 4032 executed Windows goldens drift")
 if faq["meta"]["originalSourceSHA256"]!=faqt["meta"]["originalSourceSHA256"]:
  raise SystemExit("Qimen original FaCalc / FaDoc source SHA256 mismatch")
 p3=json.loads((REPO/"web/src-tauri/test-data/qimen-fa-p3-original-windows-oracle.json").read_text(encoding="utf8"))
 p3t=json.loads((REPO/"web/src-tauri/test-data/qimen-fa-p3-original-windows-tables.json").read_text(encoding="utf8"))
 p3methods={(c["family"],c["method"]) for c in p3["cases"]}
 if len(p3["cases"])!=5740 or len(p3methods)!=5 or p3["meta"]["caseCount"]!=len(p3["cases"]):
  raise SystemExit("Qimen Fa P3 five original source methods / 5740 independently executed cases drift")
 if p3["meta"]["originalSourceSHA256"]!=p3t["meta"]["originalSourceSHA256"] or p3["meta"]["originalSourceSHA256"]!=faq["meta"]["originalSourceSHA256"]:
  raise SystemExit("Qimen Fa P3 Windows source SHA256 mismatch versus P1/P2")
 qset=json.loads((REPO/"web/src-tauri/test-data/qimen-settings-source-windows-oracle.json").read_text(encoding="utf8"))
 qset_tables=json.loads((REPO/"web/src-tauri/test-data/qimen-settings-source-windows-tables.json").read_text(encoding="utf8"))
 qsetmethods={c["method"] for c in qset["cases"]}
 if len(qsetmethods)!=15 or len(qset["cases"])!=4247 or qset["meta"]["caseCount"]!=len(qset["cases"]) or set(qset["meta"]["methods"])!=qsetmethods:
  raise SystemExit("Qimen original DunJiaCalc.js 15 parameter exports or 4247 source goldens changed")
 if qset["meta"]["originalSourceSHA256"]!=qset_tables["meta"]["originalSourceSHA256"]:
  raise SystemExit("Qimen 15 functions source hash does not match original settings source table")
 with gzip.open(REPO/"web/src-tauri/test-data/qimen-all-families-original-module-oracle.json.gz","rt",encoding="utf8") as f:
  qimen_module=json.load(f)
 qimen_cases=qimen_module["cases"]
 qimen_family_counts={i:sum(c["inputs"]["options"]["paiPanType"]==i for c in qimen_cases) for i in range(7)}
 if (len(qimen_cases)!=1837 or qimen_module["meta"]["cases"]!=1837 or
     qimen_module["meta"]["skips"]!=0 or qimen_module["meta"]["differences"]!=0 or
     qimen_module["meta"]["originalSHA256"]!=qset["meta"]["originalSourceSHA256"] or
     qimen_family_counts!={0:330,1:495,2:330,3:165,4:330,5:165,6:22}):
  raise SystemExit("Qimen entire seven family source execution or complete chart/snapshot goldens have drifted")
 if any(len(c["expected"].get("cells",[]))!=9 or not c["snapshot"] or not c["expected"].get("ganzhi") for c in qimen_cases):
  raise SystemExit("Qimen whole-module original source golden contains non-nine-palace or blank snapshot")
 qimen_native_planes=json.loads((REPO/"web/src-tauri/test-data/qimen-original-native-nine-planes.json").read_text(encoding="utf8"))
 if len(qimen_native_planes["cases"])!=1837 or qimen_native_planes["meta"]["originalSourceSHA256"]!=qimen_module["meta"]["originalSHA256"]:
  raise SystemExit("Qimen Rust native nine-planes layer source golden counts / SHA drift")
 if any(len(c["expect"]["cells"])!=9 or (c["options"]["paiPanType"]!=6 and "paiPanYy" not in c) or (c["options"]["paiPanType"] in (0,1,2) and (not c.get("date") or not c.get("solstices"))) or (c["options"]["paiPanType"] in (3,4,5) and (not c.get("date") or not c.get("time") or not c.get("seeds") or not c.get("originalMeta"))) for c in qimen_native_planes["cases"]):
  raise SystemExit("Qimen original native core full source cells or derived yin-yang metadata changed")

 qimen_shensha=json.loads((REPO/"web/src-tauri/test-data/qimen-shensha-original-source-tables.json").read_text(encoding="utf8"))
 qimen_static_names=["QIMEN_SHENSHA_DAY_STEMS","QIMEN_SHENSHA_DAY_BRANCH","QIMEN_SHENSHA_MONTH_BRANCH",
                     "QIMEN_SHENSHA_YEAR_BRANCH","DayGuiDunJia","NightGuiDunJia","PAIPAN_OPTIONS"]
 if qimen_shensha["originalSHA256"]!=qimen_module["meta"]["originalSHA256"] or any(
     not qimen_shensha["values"].get(name) for name in qimen_static_names):
  raise SystemExit("Qimen original ShenSha/options source constants changed or source SHA drift")
 qimen_expected_fields=set(next(row["expected"] for row in qimen_cases if row["inputs"]["options"]["paiPanType"]==0).keys())
 qimen_complete=0
 for item in qimen_native_planes["cases"]:
  ty=item["options"]["paiPanType"]
  if ty in (0,1,2,3,4):
   source_fields=set(item["originalPanCore"].keys())
   if source_fields!=qimen_expected_fields:
    raise SystemExit("Qimen native full pan source fixture missing/extra full fields")
   if len(source_fields)!=53 or len(item["originalPanCore"]["options"])<45 or len(item["originalPanCore"]["shenSha"]["allItems"])<25:
    raise SystemExit("Qimen native pan incomplete source top-level/options/shensha")
   qimen_complete+=1
 if qimen_complete!=1650:
  raise SystemExit("Qimen 1650 public native pan full field source Goldens missing")
 rows=[]
 for name,key in matches:
  if key not in RUST:raise SystemExit(f"Unknown source family {key}")
  rust=[f"web/src-tauri/src/{n}.rs" for n in RUST[key] if (REPO/f"web/src-tauri/src/{n}.rs").is_file()]
  rows.append({"key":key,"label":name,"rustCandidates":rust,
    "historical20261005UnverifiedSubworkflows":[{"name":n,"currentStatus":"requires-source-and-UI-recheck"} for n in HISTORICAL.get(key,[])],
    "coverage":{"allAlgorithms":"not-exhaustively-verified",
      "allSourceParameters":"not-exhaustively-verified",
      "completeOriginalUI":"not-verified",
      "saveAndRestore":"not-verified",
      "webAndroidHarmony":"not-verified"},
    "fullParity":"not-verified"})
 details=[{"parent":"mingother","family":"策天飞星移语","sourceFunction":m,
   "realOriginalPythonGoldens":sum(c["method"]==m for c in original["cases"]),
   "rustPath":"web/src-tauri/src/cetian_yiyu.rs",
   "algorithmScope":"original-source-golden-covered",
   "completeWorkflow":"not-verified"} for m in methods]
 details.extend({"parent":"mingother","family":"策天十八飞星本命安星",
   "sourceFunction":m,"realOriginalPythonGoldens":sum(c["method"]==m for c in natal["cases"]),
   "rustPath":"web/src-tauri/src/cetian_natal.rs",
   "algorithmScope":"original-source-golden-covered",
   "completeWorkflow":"not-verified"} for m in natal["meta"]["methods"])

 details.extend({"parent":{"fengshui":"fengshui","nayin":"taiyi","shuli":"taiyi","geju":"taiyi","qimen":"dunjia"}[family],
   "family":{"fengshui":"风水罗盘几何","nayin":"太乙纳音","shuli":"太乙数理","geju":"太乙格局","qimen":"奇门门宫生克"}[family],
   "sourceFunction":method,"realOriginalJsGoldens":sum(c["family"]==family and c["method"]==method for c in secondary["cases"]),
   "rustPath":"web/src-tauri/src/secondary_source_kernels.rs","algorithmScope":"original-source-golden-covered",
   "completeWorkflow":"not-verified"} for family,method in sorted(scoped))
 details.extend({"parent":family,
   "family":"天文馆投影" if family=="planetarium" else "名盘数据库嵌入缩放",
   "sourceFunction":method,
   "realOriginalJsGoldens":sum(c["family"]==family and c["method"]==method for c in astro["cases"]),
   "rustPath":"web/src-tauri/src/planetarium_astrodata_original.rs",
   "algorithmScope":"original-source-golden-covered",
   "completeWorkflow":"not-verified"} for family,method in sorted(astro_funcs))
 details.extend({"parent":"jieqichart" if family=="jieqi" else "cnyibu",
   "family":{"jieqi":"节气盘行/四柱/页签原版","guice":"其他卜术皇极轨策卦变","xiaoliuren":"其他卜术小六壬六九宫"}[family],
   "sourceFunction":method,
   "realOriginalJsGoldens":sum(c["family"]==family and c["method"]==method for c in jieqi["cases"]),
   "rustPath":"web/src-tauri/src/jieqi_cnyibu_original.rs",
   "algorithmScope":"original-source-golden-covered",
   "completeWorkflow":"not-verified"} for family,method in sorted(jieqi_scoped))
 details.extend({"parent":"cnyibu",
   "family":"皇极轨策元会运世与值年辟卦" if family=="guice-lishi" else "小六壬六九宫原版全三传判读",
   "sourceFunction":method,
   "realOriginalJsGoldens":sum(c["family"]==family and c["method"]==method for c in enhanced["cases"]),
   "rustPath":"web/src-tauri/src/guice_xiaoliuren_source.rs",
   "algorithmScope":"complete-unmodified-source-function-golden-covered",
   "completeWorkflow":"not-verified"} for family,method in sorted(enhanced_funcs))
 details.extend({"parent":"cnyibu",
   "family":{"qigua":"皇极轨策十二起例源函数","yanshu":"皇极轨策策轨演数及384爻派生","dading":"皇极轨策四柱大定定数双版本"}[family],
   "sourceFunction":method,
   "realOriginalJsGoldens":sum(c["family"]==family and c["method"]==method for c in qi_full["cases"]),
   "rustPath":"web/src-tauri/src/guice_source_qigua.rs" if family=="qigua" else "web/src-tauri/src/guice_source_engine.rs",
   "algorithmScope":"exact-original-unmodified-source-28-functions",
   "completeWorkflow":"not-verified"} for family,method in sorted(qi_methods))
 details.extend({"parent":"cnyibu","family":{
   "duanfa":"皇极轨策断法全链","shiying":"皇极轨策三要十应","shifang":"皇极轨策时方与缺证标记",
   "pan":"皇极轨策原版全盘汇总","settings":"皇极轨策十开关与流派规范","snapshot":"皇极轨策原版结构化快照"}[family],
   "sourceFunction":method,"realOriginalJsGoldens":sum(c["family"]==family and c["method"]==method for c in panfull["cases"]),
   "rustPath":"web/src-tauri/src/guice_full_snapshot.rs" if family=="snapshot" else "web/src-tauri/src/guice_full_remainder.rs",
   "algorithmScope":"full-original-unmodified-source-execution","completeWorkflow":"native-unified-case-ui-tested-but-PC-full-pixel-platform-parity-not-verified"}
   for family,method in sorted(panmethods))
 details.extend({"parent":"cnyibu","family":{
    "ju":"飞宫小奇门起局排布命宫流年流月","duan":"飞宫小奇门宫位天星神煞应期断语",
    "snapshot":"飞宫小奇门整盘AI原版结构化快照"}[family],
   "sourceFunction":method,
   "realOriginalJsGoldens":sum(c["family"]==family and c["method"]==method for c in feigong["cases"]),
   "rustPath":"web/src-tauri/src/feigong_snapshot_native.rs" if family=="snapshot" else "web/src-tauri/src/feigong_original_native.rs",
   "algorithmScope":"full-original-unmodified-source-execution",
   "completeWorkflow":"native-eight-palace-user-controls-frozen-case-local-restore-source-goldens; PC-three-column/global-save/mobile-real-device-not-yet-verified"}
   for family,method in sorted(fg_funcs))
 details.extend({"parent":"fengshui","family":{
   "bazhai":"八宅派大游年·宅命·门主灶·三元阳宅",
   "daxuankong":"大玄空单盘挨星·阴阳宅·五运分半·八方环境",
   "shuifa":"三合十三水法原典正旺向·四局长生环"}[tech],
   "sourceFunction":method,
   "realOriginalJsGoldens":sum(x["tech"]==tech and x["method"]==method for x in fs3["cases"]),
   "rustPath":"web/src-tauri/src/fengshui_three_native.rs",
   "algorithmScope":"all-original-Windows-JS-exported-standalone-technique-functions",
   "completeWorkflow":"native-original-parameters-palace-UI-per-school-local-frozen-case; source-limited-shuifa13; PC-SVG-Kentang-global-save-Android-Harmony-not-verified"}
   for tech,method in sorted(fs3_funcs))
 details.append({"parent":"dunjia","family":"日家奇门·古籍金函系（独立局法）",
   "sourceFunction":"buildJinhanRiJiaPan",
   "realOriginalJsGoldens":len(jinhan["cases"]),
   "rustPath":"web/src-tauri/src/qimen_jinhan_native.rs",
   "algorithmScope":"240 original 60-JiaZi x yin-yang x 2 school sources plus 322 independent real civil birth+solstice/lateZi original-JS full chart+exact snapshot cases",
   "endToEndOriginalCivilBirthGoldens":len(jinhan_birth["cases"]),
   "completeWorkflow":"complete scoped Jinhan native birth->Swiss/lunar calendar->yin-yang->book/shun nine-palace->original reading and snapshot->local named case save/recalc restore; other Qimen schools, original PC full pixel UI and Android/Harmony device proof not validated"})
 details.append({"parent":"dunjia","family":"奇门全部排盘家完整计算主入口（源码级，而非Rust全模块完成）",
   "sourceFunction":"calcDunJia + buildDunJiaSnapshotText",
   "realOriginalJsGoldens":len(qimen_cases),
   "originalPCPublicFamilies":[0,1,2,3,4,6],
   "originalSourceEngineInternalHiddenFamily":[5],
   "sourceParityImplementation":"web/src/platform/qimen/DunJiaCalc.js",
   "nativeMainRustForNonJinhan":"NOT_IMPLEMENTED",
   "algorithmScope":"1837 complete unmodified Windows chart + full snapshot source JSON cases; 0 skipped/0 mobile JS differences",
   "completeWorkflow":"mobile JS source logic 1:1, dedicated native Rust calculation covers Jinhan only; full Rust for other families and real multi-device end-to-end still missing"})
 details.extend({"parent":"dunjia","family":"荀爽法奇门危险／五合／盘型／解化／保护／孤寡及原文干支物象",
   "sourceFunction":m,"realOriginalJsGoldens":sum(c["family"]==f and c["method"]==m for c in faq["cases"]),
   "rustPath":"web/src-tauri/src/qimen_fa_p1_original.rs",
   "algorithmScope":"original-unmodified-Windows-JavaScript-function-execution-with-independent-synthetic-pan-inputs",
   "completeWorkflow":"native-source-rules-applied-to-mobile-existing-pan-with-explicit-palace-number-conversion; original-Qimen-Fa-P3-and-all-mode-parity-not-verified"}
   for f,m in sorted(faqmethods))
 details.extend({"parent":"dunjia","family":"荀爽法奇门P3用神／财富／事业／婚恋及P1-P3总入口",
   "sourceFunction":m,"realOriginalJsGoldens":sum(c["family"]==f and c["method"]==m for c in p3["cases"]),
   "rustPath":"web/src-tauri/src/qimen_fa_p3_original.rs",
   "algorithmScope":"unmodified-original-Windows-JavaScript-five-real-functions-per-input-field-and-original-text-goldens",
   "completeWorkflow":"P1-P3-source-analysis-present-only-with-original-complete-four-pillars; birth-chart-origin-and-save-restore-not-fully-verified"}
   for f,m in sorted(p3methods))
 details.extend({"parent":"dunjia","family":"奇门起局设置/暗干/旺衰/路由/节气种子完整源码计算",
   "sourceFunction":m,"realOriginalJsGoldens":sum(c["method"]==m for c in qset["cases"]),
   "rustPath":"web/src-tauri/src/qimen_settings_source.rs",
   "algorithmScope":"15 unmodified original DunJiaCalc.js exports executed with offline unrelated-network-module isolation",
   "completeWorkflow":"mobile source settings lab with real displayed nine palaces and local inputs; original engine/PC global persistent UI and mobile physical device not yet fully verified"}
   for m in sorted(qsetmethods))
 matrix=json.loads((REPO/"docs/parity/pc-parity-matrix.json").read_text(encoding="utf8"))
 anchors=[{"id":e["id"],"sourceFile":e["source"]["path"],"sourceLine":e["source"].get("line"),
   "registeredKey":e["pc"].get("entry"),"sourceSubtechniqueLabel":e["pc"].get("subtechnique"),
   "fullParity":"not-verified"} for e in matrix["entries"] if e["kind"]=="navigation"]
 if len(anchors)!=693:raise SystemExit(f"Expected immutable PC source navigation anchors 693, got {len(anchors)}")
 return {"schema":1,"basis":{"originalSource":"astrostudyui/src/pages/index.js",
    "originalSourceSha256":hashlib.sha256(src.read_bytes()).hexdigest(),
    "originalBaseline":"Windows Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
    "latestStatus":"derived from local master files; no full-platform runtime evidence"},
   "count":{"topLevelMenus":27,"topLevelFullyVerified":0,
     "topLevelNotYetFullyVerified":27,
     "historicallyAuditedSubworkflows":sum(len(v) for v in HISTORICAL.values()),
     "historicalSubworkflowsAreCurrentMissingCount":False,
     "originalStaticAnchors":47059,"sourceNavigationAnchors":len(anchors),"staticAnchorsAreTechniques":False,
     "scopedNewOriginalFunctionGoldens":len(details),
     "originalSourceStandaloneGoldenCases":len(original["cases"])+len(natal["cases"]),
     "originalSourceHelperComposedLunarCases":len(lunar["cases"]),
     "qizhengMansionSourceGeometryCases":len(mansion["cases"]),
     "qizhengMinuteRowsUnmodifiedSourceCases":len(minute["cases"]),
     "qizhengOriginalExplainSourceCases":len(explain["cases"]),
     "qizhengOriginalExplainNestedGroupModes":4,
     "qizhengNativeSwissExplainAtAvailable":True,
     "qizhengOriginalDynamicLeafTypesImplemented":11,
     "qizhengOriginalFullSwissScannerGoldenVerified":True,
     "qizhengOriginalFullSwissScannerCases":len(live["cases"]),
     "qizhengOriginalFullSwissExplainCases":sum("explain" in c for c in live["cases"]),
     "qizhengOriginalFullSwissMinuteRowsAndExplainExact":True,
     "qizhengOriginalSwissEvalPointsDiagnosticDifferences":9,
     "qizhengOriginalSwissEvalPointsMaxAbsoluteDeviation":2,
     "secondaryFamiliesNewlyCovered":["fengshui","taiyi","dunjia"],
     "secondaryOriginalJsModules":len(secondary["meta"]["sourceFiles"]),
     "secondaryOriginalJsFunctions":len(scoped),
     "secondaryOriginalJsGoldenCases":len(secondary["cases"]),
     "secondaryTaiyiNativePageDerivedPanel":True,
     "planetariumAstrodataSourceFunctions":len(astro_funcs),
     "planetariumAstrodataJsSourceGoldenCases":len(astro["cases"]),
     "planetariumFullProjectionExportCount":sum(x[0]=="planetarium" for x in astro_funcs),
     "astrodataUnmodifiedOfflineAssetCount":sum(x["originalHash"]==x["mobileHash"] for x in inv.values()),
     "astrodataOriginalOfflinePersonRowsSqliteIntegrityOk":59199,
     "astrodataOriginalOfflineFtsRows":59199,
     "astrodataStableIFrameAndOriginGuardImplemented":True,
     "jieqiCnyibuNewOriginalSourceFunctions":len(jieqi_scoped),
     "jieqiCnyibuNewOriginalJsGoldenCases":len(jieqi["cases"]),
     "jieqiOriginalJieqiMethodCount":sum(f=="jieqi" for f,m in jieqi_scoped),
     "cnyibuOriginalGuiceGuaBianMethodCount":sum(f=="guice" for f,m in jieqi_scoped),
     "cnyibuOriginalXiaoliurenMethodCount":sum(f=="xiaoliuren" for f,m in jieqi_scoped),
     "jieqiSourceFourPillarsNativePanel":True,
     "cnyibuHistoryAndInterpretationSourceMethods":len(enhanced_funcs),
     "cnyibuHistoryAndInterpretationOriginalJsCases":len(enhanced["cases"]),
     "fenzhiSwissFullFourSeasonPlanetsHousesDynamicAspects":True,
     "fenzhiSwissReal24TermNativeRpc":True,
     "fenzhiCompleteOriginalSwissPythonEndToEndGolden":False,
     "cnyibuNativeInputPersistedSourcePanel":True,
     "cnyibuGuiceQiYanDadingRealWindowsSourceFunctions":len(qi_methods),
     "cnyibuGuiceQiYanDadingExactWindowsOracleCases":len(qi_full["cases"]),
     "cnyibuGuiceQiYanDadingCompleteChainNativePage":True,
     "cnyibuGuiceQiYanDadingNativeTwoJiaziTables":True,
     "cnyibuGuiceFullPanRestSourceFunctions":len(panmethods),
     "cnyibuGuiceFullPanOriginalJsGoldenCases":len(panfull["cases"]),
     "cnyibuGuiceWholeTechniqueCoreModulesGoldenCovered":True,
     "cnyibuGuiceFullInputAndNativeSnapshotPersisted":True,
     "cnyibuGuiceOriginalThreeColumnUiPixelExact":False,
     "cnyibuGuiceThreePlatformsNativeDeviceAcceptance":False,
     "cnyibuFeigongOriginalWholeTechniqueSourceFunctions":len(fg_funcs),
     "cnyibuFeigongOriginalFullJavascriptCases":len(feigong["cases"]),
     "cnyibuFeigongOriginalSourceFiles":len(feigong["meta"]["originalFiles"]),
     "cnyibuFeigongNativePalaceInteractionAndFrozenCase":True,
     "cnyibuFeigongAIOriginalSnapshotAndLocalRestore":True,
     "cnyibuFeigongOriginalPCThreeColumnPixelVerified":False,
     "cnyibuFeigongAndroidHarmonyNativeDeviceAccepted":False,
     "fengshuiThreeNewIndependentTechniqueFamilies":3,
     "fengshuiThreeOriginalJsExportedFunctions":len(fs3_funcs),
     "fengshuiThreeExactOriginalJsGoldens":len(fs3["cases"]),
     "fengshuiThreeOriginalSourceFiles":len(fs3["meta"]["originalFiles"]),
     "fengshuiThreeNativeAllSourceMethodsImplemented":True,
     "fengshuiThreeNativeSettingsNinePalaceAndLocalCases":True,
     "fengshuiThreeOriginalPCGlobalSaveComplete":False,
     "fengshuiThreeAndroidHarmonyRealDeviceChecked":False,
     "priorityFiveTopLevelFamilies":["astrochart","bazi","guolao","direction","dunjia"],
     "priorityFiveFullyVerified":0,
     "qimenJinhanOriginalFullNinePalaceFunctionGoldens":len(jinhan["cases"]),
     "qimenJinhanOriginalGanzhiRecords":len(jconst["table"]),
     "qimenJinhanUnmodifiedOriginalBirthFullPanAndSnapshotGoldens":len(jinhan_birth["cases"]),
     "qimenJinhanFullScopedWorkflowNativeUiCaseStoreAndRestore":True,
     "qimenJinhanOriginalPCPixelAndAndroidHarmonyDeviceFullProof":False,
     "qimenJinhanRealSwissBirthIntegrated":True,
     "qimenFaOriginalP1P2SourceFunctions":len(faqmethods),
     "qimenFaOriginalP1P2IndependentWindowsJSCases":len(faq["cases"]),
     "qimenFaP1P2NativeRustIntegratedCurrentPan":True,
     "qimenFaP3SourceMethods":len(p3methods),
     "qimenFaP3OriginalJsGoldenCases":len(p3["cases"]),
     "qimenFaCompleteP3AllMethodsNative":True,
     "qimenFaCompleteOriginalBirthChartEndToEndVerified":False,
     "qimenSettingsOriginalSourceFunctions":len(qsetmethods),
     "qimenSettingsOriginalWindowsJsCases":len(qset["cases"]),
     "qimenSettingsNativeBatchAndLocalInputRestore":True,
     "qimenSettingsFullOriginalRealBirthChartEndToEnd":False,
     "qimenEntireMainEntryOriginalWindowsFullNinePalaceAndSnapshotGoldens":len(qimen_cases),
     "qimenSevenOriginalInternalCalculationFamiliesSourceChecked":list(qimen_family_counts.keys()),
     "qimenOriginalPcPublicFamilyModes":[0,1,2,3,4,6],
     "qimenInternalMode5NotPubliclyCalibratedBySource":True,
     "qimenEntireMobileJsMainEntryMatchesOriginalWindowsGoldens":True,
     "qimenNativeRustThreeSchoolNinePalaceFullCellsOriginalGoldens":sum(c["options"]["paiPanType"]!=6 for c in qimen_native_planes["cases"]),
     "qimenNativeRustYearMonthDayJuPlusCompleteNinePalaceComposedSourceCases":sum(c["options"]["paiPanType"] in (0,1,2) for c in qimen_native_planes["cases"]),
     "qimenNativeRustYearMonthDayJuSchoolOptionsComposed":True,
     "qimenNativeRustShiKeAllFiveMethodsOriginalWindowsJuCases":sum(c["options"]["paiPanType"] in (3,4,5) for c in qimen_native_planes["cases"]),
     "qimenNativeRustAllFivePublicFamilyJuToCompleteNinePalaceComposedCases":sum(c["options"]["paiPanType"] in (0,1,2,3,4) for c in qimen_native_planes["cases"]),
     "qimenNativeRustExactOriginal24JieqiYearSeedVerified":True,
     "qimenNativeRustFivePublicFamiliesSourceBirthToJuAndNinePalaceGoldens":1370,
     "qimenNativeRustFiveFamiliesBirthCalendarNoJsDependency":True,
     "qimenNativeRustFivePublicFamiliesPrecomputedCalendarEntryVerified":True,
     "qimenNativeRustFullPanAll53OriginalSourceFieldsExactGoldens":qimen_complete,
     "qimenNativeRustOriginalShenshaAll28AndOptionLabelsGoldens":qimen_complete,
     "qimenOfficialProductionRouterSupportsAllSixPublishedFamilies":True,
     "qimenNativeRustSourceSnapshotTextFullyPorted":False,
     "qimenOriginalSnapshotTextAvailableForRealRustPanThroughJsPresentation":True,
     "qimenCrossPlatformPhysicalDeviceTestingExplicitlyExcluded":True,
     "qimenNativeRustFullBirthTimeCalendarToAllOutputFields":False,
     "qimenNativeRustEntireModuleAllBirthAndJuMethodsEndToEnd":False,
     "qimenFullRustMainEngineAllFamilyModesComplete":False,
     "qimenAllOriginalPcParamsSaveAndAndroidHarmonyValidated":False,
     "qimenOtherYearMonthDayHourKeFullyNative":False,
     "directionOriginalPrimaryDirectionsRustFullSolver":False,
     "directionOldSyntheticPrimaryDirectionsDisabled":True,
     "currentExactMissingSubtechniques":"not-established"},
   "menus":rows,"sourceNavigationIndex":anchors,"scopedVerifiedAlgorithms":details,
   "verificationRule":"Full parity requires all original calculations, all selectable settings, UI interactions, save/restore, original independent outputs, and eligible platform runs; file presence / a source-golden-only method is insufficient."}
def report(data):
 out=["# 星阙与玄语：全功能对齐覆盖台账","","此表从原版实际导航源码与最新本地源码重算，涵盖 27 个一级入口。源函数单独金标校验不自动升级为整技法完全对齐。","",
 "## 数量说明","","- 一级入口：27；目前有整技法全算法/参数/界面/存档/三端全部充分验收证据：0；待整体验收：27。",
 "- 10 月 5 日保守核实历史子流程缺口 36，随后已有多轮补齐，不能把历史 36 当作今日尚缺数量。",
 "- 已索引 47,059 个原版 AST 静态锚点，其中 693 个为菜单／页签／导航候选锚点（机器可读 JSON 逐项附原版文件和行号）；693 仍不是独立技法数，必须逐一排除管理页、帮助与嵌套重复。",
 "- 策天飞星移语 11 个源函数有 921 组真值，本命安星另有 16 个源函数 1,878 组真值；并有 84 组原版函数组合的农历输入宫表测试。27 个源函数属于同一策天流派家族，不是 27 个一级技法。",
 "- 七政择日 11 类原版动态叶条件均已接入 Rust Swiss；动态28宿两制的原版宿界几何共9,567组 source golden（岁差/黄赤交角为注入输入），逐分钟内缩/截窗/候选分钟原版 scan 函数共510组 source golden（星历区间为注入输入）。经本轮临时本地安装真实 pyswisseph v2.10.3.2 后，首次成功运行原版不改动的11叶/完整scan/explain_at AST 和 Swiss 天文计算，形成206组真实全链 scan 输出与56组 explain_at 输出，Rust 分钟行/原始判词完全一致；原版原始 Web HTTP 地理 guard 只在生成器内用经验证的合法坐标隔离，不等于全部 Web 宿主已验收。",
 "- 七政择日 explain_at 逐叶解释本轮新增850组直接运行原版 Python AST 的嵌套 AND/OR/NOT/XOR /11类判据/七态原文真值（天文位置与叶扫段为显式注入输入），Rust 已接入真实 Swiss 候选时刻及嵌套树可视编辑/高级树导入。独立 Python Swiss 全链样本已新增206组，但全历史参数、管理页面/存档恢复和Android/Harmony尚未全部验收；源evalPoints缓存诊断在9/206组有1–2次浮点取样差异（用户结果窗口/判词完全一致），此字段尚不能称作全字段零差异，亦不将本节视作七政整技法全验收。",
 "- 新增风水/太乙/奇门原版5个无改动JS模块14个真正 Rust 算法函数：风水罗盘几何4、太乙纳音4、太乙数理4、太乙格局1、奇门门宫关系1；独立Node直接执行原版 JS 生成2629组金标，Rust逐字段测试通过。太乙页面接真实 RPC 展示纳音/数理/格局，缺少字段禁止捏造、无原生引擎拒绝伪回退。**这不意味着原版全部风水门派、太乙局法和奇门盘法完备**。",
 "- **最新优先五板块**：占星、八字、七政四余、星运（direction）、奇门遁甲。本轮原版金函日家六十甲子、一百二十阴阳盘书表及一百二十门派变体，共240例九宫原版源函数真值、Rust逐字段一致；另有真实 Swiss 八字日干支／当地冬夏至分盘联动、独立金函九宫操作页。星运原有按年龄小步进仿造主限行／经纬度与伪极距全部停用，改在未补齐主限原算法时拒绝计算；Firdaria、129年和黄道释放已改接已有真实Rust本命时限接口。**五板块均尚未完成全源码/全部设置/PC逐屏和真机全项验收，不得将这次算作5/5**。",
 "- **本轮一批完成三个独立风水技法**：八宅派（大游年、宅命、三种法脉、静动变化宅、门主灶、六事）；大玄空单盘挨星（24山、9运含五运二元、阴阳宅、八宫正零神、五黄水口、合反局）；三合十三水法（四局十二长生环、全部13种原版传文水口及方向识别）。实际执行星阙Windows原版六份JS文件，全部9个纯源方法1722组独立真实输出，Rust逐字段一致。玄语现有风水一级页面增加三法切换原生工作台、原版参数控制、八宫点选、独立保存输入及结果、完整JSON。**三合只承认原版正旺向一路、火局原例与其余三局机械推演，不宣称三合全向法；风水一级其余流派、原版三栏像素和论堂统一存档以及Android/Harmony真机仍未核销**。",
 "- 天文馆一级模块原版纯投影文件完整22个导出已由Rust独立重算；数据库一级模块原版iframe缩放3函数及真实数据资产核对：原版JS直接执行合计25函数3619样本，源 SQLite 59199人物+59199全文索引、6件非HTML资源哈希完全相同，原始HTML因多主题及导入桥接而有受控扩展。页面已修复iframe来源验证、危险外链、主题切换反复重载约50MB、动态测量宿主缩放。两者整体仍缺完整Babylon 3D/真机与端到端动态档案存档核销，不得因此直接标记全模块完成。",
 "- 新增跨两个一级模块的20项原版真实函数：节气盘9项（节气行合并/四柱来源优先级/节气页签解析）、其他卜术皇极轨策卦变10项和小六壬主流六宫/道门九宫三传1项；独立Windows Node原版函数直接运行2341组黄金输出，Rust逐字段比对通过。节气盘在已有真实四柱输入时才显示原生Rust解释，旧页面四季大致行星假公式未自动替换，此项仍属显著未完成缺口。其他卜术14个流派子页亦未因此全部对齐。",
 "- 本轮原版其他卜术完整六九宫小六壬三传判读3函数及皇极轨策值年辟卦/元会运世6函数，直接执行原版完整WindowsJS模块及静态源常量，共9函数2697金标，真实Rust精准JSON对验，并提供原生独立起数/值年可复算且保存输入的UI。分至盘彻底取消静态月亮正弦拟合、固定宫位及相位假星盘，24节气时刻/四季原生行星Swiss真值动态调出，5种分宫、恒星/回归设置真实带入计算；因当前Windows Python缺pyswisseph，尚无未改动原版分至盘Python全链实盘 golden，也没有整模块原版28宿全局和Android/Harmony真机证据，不得称分至全功能完成。",
 "- 本批新增皇极轨策完整算法链：原版起卦14函数（涵盖十二起例与字占档）、策轨演数9函数（含384爻动态派生原版双制）、双版本六十甲子四柱大定5函数；独立运行六份原版Windows JavaScript/原版常量，28函数6585例逐字段真实金标全过。新增可保存输入的统一起卦→冻结本卦→演数→大定→互变错综 Rust 原生页面；大定依用户提交的真实四柱，未知柱不瞎造。原版其他卜术余下完整二级流派与分至完整原版Python Swiss独立真金标、PC原样UI及Android/Harmony真机回归仍需推进，不能据28源函数称一级模块全验收。",
 "- 皇极轨策本次按**完整独立技法**一次性推进，而不是仅导出一个小函数。已完成原版断法7、三要十应2、时方2、十开关联动6、统一盘1、原版AI结构化快照1共19个真实原版源函数，独立运行14份Windows原始文件产生6749条JSON真值；加前几轮起卦14/演数9/大定5/卦变10/历史6，皇极轨策核心计算全链已经逐原版函数独立对验。原生页面支持12种起例、冻结本卦、三套十应/手工记录、源流派预设、策轨/九畴/寄宫/大定双本/历史时方/神煞缺证、真实原版快照和本机案例保存恢复。但是星阙原版三栏工作台像素级交互、全平台案存数据库和Android/Harmony真机仍无证据，不虚报27一级入口其中任何一个100%。",
 "- 本次新增一个完整独立技法飞宫小奇门：原版飞宫小奇门4份JS源码中全部排局11函数、断法14函数及完整原版AI文字快照1函数共26个计算函数，真实Windows源代码独立直接运行3722组golden。Rust原生全量实现；同一个移动工作台已提供四法起局、九宫十全、十二原神/天星、八门、主客/命宫/流年流月/应期、河魁正传与异文切换、动态八宫交互、冻结起支后重算、完整原版快照、输入及本地案例恢复。未认证原版PC三栏和全局论堂存档、Android/Harmony真机，不把整个其他卜术一级模块算作100%。",
 "- **五板块优先下一批新增奇门荀爽法奇门P1/P2**：原版 DunJiaFaCalc/DunJiaFaDoc 10 个公开独立函数，真实 Windows 源未改动生成4032组金标。Rust逐字段实现九宫索引、六害排序、天盘五合/天地五合、伏反吟、孤寡、十干物象、逐宫解化、日时年干/主题意象/值符值使保护；当前九宫页面按原版Fa内部1=巽、2=离序号转换、逐宫展开解化与按主题重算，输入盘变更即清理旧断语。这一批P1/P2完成时尚无P3，现由下列续批补齐其5个源函数；其他奇门流派与五板块全参数/真机/全局存档仍缺，故仍为0/5一级全对齐。",
 "- **五板块奇门荀爽法奇门 P3 完整续接（2026-10-12）**：未修改的 Windows DunJiaFaCalc.js 五个完整公开导出（computeYongShen、computeWealth、computeCareer、computeRomance、buildFaQimenAnalysis）执行得到5,740例独立真实 JSON 金标；Rust 完整 P1/P2/P3 分论与总入口逐字段校验。移动端只有在原始盘同时提供完整四柱时才启用 P3 用神／财富／事业／婚恋展示，缺四柱只保留 P1/P2 而不伪造论断。**这属于同一个法奇门技法的5个原版函数，不是5个独立一级技法**；原始出生盘生成全链、原版PC像素UI、保存互通和Android/Harmony真实设备尚待验收。",
 "- **五板块奇门起局/暗干/寄宫原版 15 函数新批次（2026-10-12）**：从未改动 Windows DunJiaCalc.js 直接执行15项原版完整导出，涵盖暗干四法及暗支、八神预设、五档寄宫、九宫星门/天地干旺衰、数字用神、起局页签筛选、六组本地计算路由与节气种子；生成4247组原版独立 JSON 金标并由 Rust 逐字段核验。原九宫增加显式展开的原生参数工作台及本地试算设置恢复。源模块旧DVA/网关依赖仅在测试宿主隔离，未修改原函数字节；真实出生排局全链、PC全部参数设置/联动持久化与Android/Harmony真机仍未全验收。它们是15个源码函数，**不是15个一级技法**，五板块整体验收仍0/5。",
 "- **2026-10-13 整技法闭环单位：日家奇门·古籍金函系**。这一批不再移植孤立方法，而是打通真实时空及已验时界设置 → 瑞士/原版农历四柱 → 冬夏至阴阳盘 → 六十甲子传本+双门派整九宫 → 喜神/大吉方/原典 → 九宫交互/门派切换重新起局 → 完整盘文字导出/命名本地案例保存与重算恢复。旧240条六十甲子×阴阳×书表全顺九宫金标保留，新增从未修改星阙真实排盘及源快照运行生成 **322 条独立真实公历时间盘/完整原文**，Rust逐字段对比。**真太阳时全经度、PC全站案例库互通、像素级UI与 Android/Harmony 真机尚未验收**；仅称该金函子技法核心软件流程闭环，不称奇门一级模块全功能完成。",
 "- **2026-10-13 奇门一级模块全入口审查**：此批以整个奇门主入口而非孤立技法进行验证。直接执行未修改 Windows DunJiaCalc.js 的完整 calcDunJia+buildDunJiaSnapshotText，以及真实六壬贵人源依赖，生成1837组跨年、月、日、时、刻、隐藏综合、金函 7分支／置闰拆补茅山无闰数字报数／转飞混盘／寄宫暗干空亡驿马移星晚子时的全九宫及逐字全文金标；玄语 JavaScript 主引擎1837组全字段+全文对验，0差异、0跳过。原版PC仅公开0/1/2/3/4/6，隐藏综合5因注明未校准不新增暴露。页面补齐各家专属定局、金函门派、飞盘与混合层、晚子时设置及保存回传。**仍不能称奇门模块完整Rust移植：除金函外，原生主链依旧缺失；不把JS金标当成Rust已实现。三端真机/星阙全站存档完全互通也未全部验收。**",
 "- **2026-10-13 奇门 Rust 九宫主链集中实现**：在原版七分支1837份未修改 Windows 完整排盘真金标基础上，本轮实际新编写Rust本地九宫主核，所有非金函六分支1815组覆盖转盘/飞盘/混合三类、阴阳遁、九宫、天盘、地盘、门/星/神、飞门中宫、星门神顺逆飞、四层飞转混装、移星和重解值符值使、击刑/入墓/门迫/空亡/驿马/暗干暗支。原始Windows完整cells全对象逐字字段Rust校验，无用Golden查表返回。新增原生dunjia/native-nine-planes RPC但不会冒充完整出生排局。**上游输入公历/节气定局/完整原盘所有扩展字段及真机保存验收仍未移植完成**，完整奇门一级模块不得标已完成。",
 "- **2026-10-13 奇门元局→九宫 Rust 深度组合**：在六类非金函1815组原版九宫全字段源金标基础上，新增年家三元/逐年、月家符头/年支/逐月、日家至日三元/十日/一日及数字报数覆局的真实 Rust 源算法；以原始公历日期、原始四柱、冬夏至真实节气种子为输入，分别验证1155份Windows完整盘的局数/阴阳遁/元名，再**集中组合Rust定局→转/飞/混盘九宫**，1155份整链宫格对象全等。原生dunjia/native-year-month-day-composed RPC返回局数和完整宫格而非伪装PC整盘。仍缺时家/刻家的置闰无闰茅山等完整上游Rust定局、历法源与全部判词，一级模块暂不验收。",
 "- **2026-10-13 奇门时刻元局全源 Rust 主链**：新增 qimen_native_shike.rs 真正从24节气原始种子推演逐日置闰/无闰超接气（冬夏至锚定重复15日）、拆补、茅山足时辰三元、数字报数；刻家兼容子正/子初界、前夜子日柱还原、两种分遁、十二分钟刻次与刻柱。时/刻/内部隐藏综合共660组原版完整主入口金标逐字段比对局数三元阴阳定局节气刻序刻柱。正式公开年/月/日/时/刻五家共1650组真实Rust定局→完整九宫18字段整链源验通过，所有转盘飞盘混合及选项。隐藏综合未校准不公开，金函保留独立Rust。**仅从真实四柱+节气种子完成，出生时间直接到全部原盘/源快照+三端验收仍未完成，整个一级模块不能标全功能已验收。**",
 "- **2026-10-13 奇门五家公历→Rust原生整局九宫**：用户要求奇门整个一级模块，不再以孤立函数完成代替。现在年家/月家/日家/时家/刻家五种原版公开排盘家共1650组真实Windows 5起局法/转飞混3盘式 Rust 定局→九宫完整对象源金标全部通过。另已依据Windows原版lunar-javascript同源寿星天文系数真正用Rust还原每年24节气秒级时刻/日柱，逐源字段核验；新增公历日期+时区+经纬→Rust四柱→Rust24节气→Rust全部五家原生定局→Rust全九宫自动调用入口，原版独立1370组非含糊23h开关完整九宫+四柱等值，异常日期、无经度真太阳时、隐藏未校准综合盘均拒绝。金函保留独立完整原生。**非金函长篇原版完整盘顶层返回和判读快照、正式calculate_chart(qimen)自动显示/跨设备存档/全量真机还没有最终全功能验证，不得标本一级模块完成。**",
 "- **2026-10-13 奇门一级模块 pan 全源验证及正式生产入口**：在五家原生公历→定局→九宫基础上，新添 qimen_native_pan.rs 真 Rust 独立动态装配普通奇门原版pan完整52个顶层字段，并引用未修改Windows源直接抽取的全部28项神煞和47项选项标签静态法表；对全部五家1650组逐完整JSON对象与独立Windows金标严格相等，另有正式calculate_chart(qimen)六种公开家真Rust产出完整 pan/selected/ninePalaces及旧阴盘存档数报迁移、真太阳时专项。手机端原版盘文本可用 Windows 同源 JS 表现层根据Rust实盘实时生成并导出，不能声称这份全文组装已纯Rust。因此**全部原文快照纯Rust逐字、原版所有UI/案例交互终验仍未完结**。用户明确取消跨端实体设备测试；不应再将实机列为完成门槛，也不能声称实机测试通过。",
 "- 精确剩余子技法数：待逐子菜单重新核对算法、参数、真实 UI 和恢复证据。","",
 "## 27 项原版入口","","| 原版入口 | Rust 候选（不代表完整） | 2026-10-05 历史缺口项数 | 全功能验收 |",
 "|---|---|---:|---|"]
 for row in data["menus"]:
  files="、".join(x.rsplit("/",1)[-1] for x in row["rustCandidates"]) or "暂无独立证明"
  out.append(f'| {row["label"]} ({row["key"]}) | {files} | {len(row["historical20261005UnverifiedSubworkflows"])} | 待验收 |')
 out+=["","## 策天两批 27 个原版源函数，累计 2,799 组独立 Python 真值","","| 策天原版源函数 | 独立 Python 金标用例 | Rust 结果 | 完整页面 |",
 "|---|---:|---|---|"]
 for row in data["scopedVerifiedAlgorithms"]:
  goldens=row.get("realOriginalPythonGoldens",row.get("realOriginalJsGoldens",0))
  out.append(f'| {row["family"]} / {row["sourceFunction"]} | {goldens} | 逐字段金标覆盖 | 尚未完成整技法验收 |')
 out+=["","下一步：完善每个原版子页签完整清单，并为每项补输入选项、源端完整输出、Rust 实际重算、UI 操作、保存重载及平台证据。机器可读数据：docs/parity/2026-10-12-technique-coverage.json。脚本支持 --check；本表不冒充准确的现存子技法剩余数。",""]
 return "\n".join(out)
def main():
 a=argparse.ArgumentParser();a.add_argument("--check",action="store_true");a.add_argument("--original-root",type=Path,default=SOURCE)
 args=a.parse_args();d=build(args.original_root)
 p=REPO/"docs/parity/2026-10-12-technique-coverage.json";m=REPO/"docs/parity/2026-10-12-technique-coverage.md"
 j=json.dumps(d,ensure_ascii=False,indent=2)+"\n";t=report(d)
 if args.check:
  if p.read_text(encoding="utf8")!=j or m.read_text(encoding="utf8")!=t:raise SystemExit("Parity ledger diverged from source / Rust candidates")
 else:
  # Explicit LF output avoids Windows CR-at-EOL false whitespace errors in Git.
  with p.open('w',encoding='utf8',newline='\n') as f:f.write(j)
  with m.open('w',encoding='utf8',newline='\n') as f:f.write(t)
 print("Original PC menu:",len(d["menus"]),"source-scoped Cetian methods:",len(d["scopedVerifiedAlgorithms"]),"historical gaps:",d["count"]["historicallyAuditedSubworkflows"],"(not current missing count)")
if __name__=="__main__":main()
