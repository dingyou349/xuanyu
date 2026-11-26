//! PerChart timing adapter. The shared implementation lives in horosa-western.
use crate::PerChart;

pub fn timer_star(base: &PerChart) -> Result<String, String> {
    horosa_western::perchart_timing::timer_star(base.params(), base.chart())
}
pub fn sun_rise_time(base: &PerChart) -> Result<String, String> {
    horosa_western::perchart_timing::sun_rise_time(base.params(), base.chart())
}
pub fn sun_set_time(base: &PerChart) -> Result<String, String> {
    horosa_western::perchart_timing::sun_set_time(base.params(), base.chart())
}
