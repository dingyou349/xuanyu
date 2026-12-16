//! Public Draconic chart entry using the current AstroExtra Java response.

use crate::{calculate_engine_error, map_arguments, ContractError, Validated};
use serde_json::Value;

pub fn draconic(v: &Validated) -> Result<Value, ContractError> {
    crate::astroextra_reference_api::calculate_java("draconic", &map_arguments(v))
        .map_err(calculate_engine_error)
}
