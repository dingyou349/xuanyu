use xuanyu_contract::kinds::b_vendor_python::xianqin::xianqin_native;
use serde_json::{json, Value};

fn request(gender: &str) -> Value {
    json!({"date":"1988-04-30","time":"10:00:00","zone":"+08:00","gender":gender})
}

#[test]
fn source_3132_main_chart_uses_the_supplied_gender() {
    // Upstream v3.13.2 WanHuaXianQin.build_chart(1988, 3, 15, 10, M/F),
    // where 1988-04-30 is lunar 1988-03-15. See upstream test_chinstar.py.
    let male = xianqin_native(&request("male")).unwrap();
    let female = xianqin_native(&request("female")).unwrap();
    assert_eq!(male["lunar"]["month"], 3);
    assert_eq!(male["lunar"]["day"], 15);
    assert_eq!(male["xianqin"]["stars"]["ming_xing"], "角木蛟");
    assert_eq!(male["xianqin"]["stars"]["yuanchen_xing"], "氐土貉");
    assert_eq!(male["xianqin"]["dayun"]["start_age"], 3);
    assert_eq!(male["xianqin"]["dayun"]["forward"], true);
    assert_eq!(female["xianqin"]["dayun"]["forward"], false);
    assert_eq!(male["xianqin"]["dayun"]["limits"][1]["palace_branch"], "酉");
    assert_eq!(female["xianqin"]["dayun"]["limits"][1]["palace_branch"], "未");
    assert_eq!(female["gender"], "女");
    assert_eq!(female["xianqin"]["liunian"][0]["qin"], female["xianqin"]["stars"]["tai_xing"]);
    for title in ["三星·元辰", "大限", "流年小限", "神煞·待校"] {
        assert!(female["sections"].as_array().unwrap().iter().any(|section| section["title"] == title), "{title}");
    }
}

#[test]
fn native_requires_real_valid_inputs() {
    for params in [
        json!({}),
        json!({"date":"1988-02-30","time":"10:00:00","zone":"+08:00","gender":"female"}),
        json!({"date":"1988-04-30","time":"25:00:00","zone":"+08:00","gender":"female"}),
        json!({"date":"1988-04-30","time":"10:00:00","zone":"+18:00","gender":"female"}),
        json!({"date":"1988-04-30","time":"10:00:00","zone":"+08:00","gender":"unknown"}),
    ] {
        assert!(xianqin_native(&params).is_err(), "{params}");
    }
}
