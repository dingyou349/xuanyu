//! Final natal and predictive HTTP observations from the pinned reference release.
use super::reference_release_replay::{replay, Replay};

macro_rules! source_case {
    ($name:ident, $action:literal, $count:literal) => {
        #[tokio::test]
        async fn $name() {
            replay($action, $count, Replay::ChartPredict).await;
        }
    };
}
source_case!(main_chart_final_protocol, "chart", 262);
source_case!(thirteenth_chart_final_protocol, "chart13", 218);
source_case!(twelfth_chart_final_protocol, "chart12", 218);
source_case!(primary_direction_final_protocol, "predict/pd", 348);
source_case!(term_direction_final_protocol, "predict/td", 88);
source_case!(zodiacal_release_final_protocol, "predict/zr", 246);
source_case!(profection_final_protocol, "predict/profection", 148);
source_case!(solar_arc_final_protocol, "predict/solararc", 134);
source_case!(planetary_arc_final_protocol, "predict/planetaryarc", 108);
source_case!(poles_final_protocol, "predict/pdpoles", 120);
source_case!(persian_chart_final_protocol, "predict/persianchart", 94);
source_case!(age_point_final_protocol, "predict/agepoint", 334);
source_case!(distributions_final_protocol, "predict/dist", 394);
source_case!(dice_final_protocol, "predict/dice", 144);
source_case!(transits_final_protocol, "predict/givenyear", 78);
source_case!(lunar_return_final_protocol, "predict/lunarreturn", 78);
source_case!(primary_sky_final_protocol, "predict/pd3d", 78);
source_case!(directed_chart_final_protocol, "predict/pdchart", 78);
source_case!(solar_return_final_protocol, "predict/solarreturn", 78);
