use serde::{Deserialize, Serialize};

pub(super) const MAX_SAFE_INTEGER: i64 = 9_007_199_254_740_991;

pub(super) fn valid_timestamp(value: i64) -> bool {
    (0..=MAX_SAFE_INTEGER).contains(&value)
}

#[derive(Deserialize, Serialize, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub(crate) struct BookTimestamps {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) last_opened_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) added_at: Option<i64>,
}

impl BookTimestamps {
    pub(super) fn valid(&self) -> bool {
        self.last_opened_at.is_none_or(valid_timestamp) && self.added_at.is_none_or(valid_timestamp)
    }
}
