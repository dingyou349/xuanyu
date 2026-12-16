import { useEffect, useState } from "react";
import { TAIYI_ACCUM_BEFORE_EPOCH_REASON, extractTaiyiEpochRefusal } from "../../platform/taiyi/compute";
import type { TaiyiBackendRequest } from "../../platform/taiyi/backendRequest";
import { publicApi } from "../../api";
import { isRecord } from "./taiyiTypes";

export interface UseTaiyiBackendFetchArgs {
  requestKey: string;
  backendRequest: TaiyiBackendRequest;
  hasDate: boolean;
  restoredCase: boolean;
  corruptCase: boolean;
}

export function useTaiyiBackendFetch({
  requestKey,
  backendRequest,
  hasDate,
  restoredCase,
  corruptCase,
}: UseTaiyiBackendFetchArgs) {
  const [backendState, setBackendState] = useState<{
    key: string;
    result: Record<string, unknown> | null;
    error?: string;
    reason?: string;
  } | null>(null);

  useEffect(() => {
    if (!hasDate || restoredCase || corruptCase) return;
    let alive = true;
    publicApi<Record<string, unknown>>("/charts/calculate", "POST", backendRequest)
      .then((data) => {
        const res = isRecord(data) && data.result !== undefined ? data.result : data;
        const refusal = extractTaiyiEpochRefusal(res);
        if (alive && refusal) {
          setBackendState({ key: requestKey, result: null, reason: TAIYI_ACCUM_BEFORE_EPOCH_REASON, error: refusal });
          return;
        }
        if (alive) setBackendState({ key: requestKey, result: isRecord(res) ? res : null });
      })
      .catch((failure) => {
        const refusal = extractTaiyiEpochRefusal(failure);
        if (alive) {
          setBackendState({
            key: requestKey,
            result: null,
            reason: refusal ? TAIYI_ACCUM_BEFORE_EPOCH_REASON : undefined,
            error: refusal || (failure instanceof Error ? failure.message : "太乙结果读取失败"),
          });
        }
      });
    return () => {
      alive = false;
    };
  }, [requestKey, backendRequest, hasDate, restoredCase, corruptCase]);

  return {
    backendResult: backendState?.key === requestKey ? backendState.result : null,
    backendPending: backendState?.key !== requestKey,
    backendRefusedEpoch: backendState?.key === requestKey && backendState.reason === TAIYI_ACCUM_BEFORE_EPOCH_REASON,
    backendError: backendState?.key === requestKey ? backendState.error : undefined,
  };
}
