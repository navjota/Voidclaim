// useSavePipeline — the save machinery, extracted from App.tsx as ONE
// intact block (CANNIBALISE-PLAN refactor step 1: highest-risk
// extraction, moved verbatim, not rewritten). Owns the dirty flag,
// the SX-06 seq/generation ordering guards, the single scheduled
// retry, and the SX-01 damage hold.
import { useCallback, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../api";
import { derive } from "../game/logic";
import type { GameState } from "../game/data";

// SX-06: the save sequence is mirrored to localStorage so it survives a
// reload even before get_state answers; the server's last-applied
// sequence (returned by get_state) is adopted on load and the higher of
// the two wins. Storage may be unavailable in some webviews — the
// server adoption alone still keeps the sequence monotonic.
const SEQ_STORAGE_KEY = "voidclaim.saveSeq";
export function readStoredSeq(): number {
  try {
    const n = Number(window.localStorage.getItem(SEQ_STORAGE_KEY));
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}
function writeStoredSeq(n: number) {
  try {
    window.localStorage.setItem(SEQ_STORAGE_KEY, String(n));
  } catch {
    // storage unavailable — server-side adoption covers the next load
  }
}

// SX-06: one save_state call's envelope. `version` is the dirty-version
// the snapshot was taken at; `isRetry` marks the single scheduled retry
// so its failure can be reported honestly instead of looping.
interface SaveVars {
  state: GameState;
  seq: number;
  gen: number;
  version: number;
  isRetry: boolean;
}

export function useSavePipeline(opts: {
  gameRef: { current: GameState | null };
  setSaveNote: (note: string) => void;
}) {
  const { gameRef, setSaveNote } = opts;
  const dirtyRef = useRef(false);
  const lastSaveRef = useRef(0);
  // SX-06 save ordering: a monotonic sequence stamped on every save_state
  // (persisted via localStorage + adopted from the server on load), the
  // reset generation this session saves under, a version counter bumped
  // by every change (so a save's success only clears the dirty flag when
  // nothing newer is pending), and the one scheduled retry timer.
  const saveSeqRef = useRef(0);
  const saveGenRef = useRef(0);
  const dirtyVersionRef = useRef(0);
  const saveRetryRef = useRef<number | null>(null);
  // SX-01 damaged-save state: while set, autosave is fully blocked so
  // nothing can overwrite the corrupt primary row or its quarantine copy.
  const damagedRef = useRef(false);

  // SX-06: every change marks dirty AND bumps the change version, so a
  // save that lands later can tell whether the state it carried is still
  // the newest (only then may its success clear the dirty flag).
  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    dirtyVersionRef.current += 1;
  }, []);

  // SX-06: the dirty flag clears ONLY when a save succeeds (or the server
  // answers "stale" — a newer save has already landed, so this snapshot
  // is resolved). On failure the state stays dirty and exactly ONE retry
  // is scheduled a few seconds out; if that retry also fails, the note
  // says plainly that the next change or the 15 s heartbeat will save
  // again — which is true, because both re-send while dirty. A save from
  // a superseded reset generation is ignored entirely: the fresh company
  // owns the save path now.
  const saveMutation = useMutation({
    mutationFn: (v: SaveVars) =>
      api.save_state({ state: v.state as unknown as Record<string, unknown>, seq: v.seq, gen: v.gen }),
    onSuccess: (res, v) => {
      if (typeof res.generation === "number" && res.generation > saveGenRef.current) {
        saveGenRef.current = res.generation;
      }
      if (v.gen !== saveGenRef.current) return; // superseded by a reset
      lastSaveRef.current = Date.now();
      if (v.seq === saveSeqRef.current) {
        // The newest save attempt landed: saving is healthy again, so a
        // pending retry is unnecessary and the failure note clears. (An
        // older save landing late must not clear a newer failure's note.)
        if (saveRetryRef.current !== null) {
          window.clearTimeout(saveRetryRef.current);
          saveRetryRef.current = null;
        }
        setSaveNote("");
      }
      // Dirty clears only when nothing changed after this snapshot —
      // the idle tick mutates constantly, so a heartbeat save usually
      // carries the flag forward instead.
      if (v.version === dirtyVersionRef.current) dirtyRef.current = false;
    },
    onError: (_err, v) => {
      dirtyRef.current = true; // a failed save never clears dirty
      if (v.gen !== saveGenRef.current) return; // superseded by a reset — stay silent
      if (saveRetryRef.current !== null) {
        // A retry is already scheduled; the hiccup copy stays truthful.
        setSaveNote("Save hiccup — retrying once in a few seconds. Your candles are safe.");
      } else if (!v.isRetry) {
        setSaveNote("Save hiccup — retrying once in a few seconds. Your candles are safe.");
        saveRetryRef.current = window.setTimeout(() => {
          saveRetryRef.current = null;
          saveNowRef.current(true, true);
        }, 4000);
      } else {
        setSaveNote("Save failed — your progress is kept on this device and will save again at the next change or heartbeat.");
      }
    },
  });
  const saveNow = useCallback((force = false, isRetry = false) => {
    // SX-01: while a damaged save is being held, no save may be written —
    // the corrupt primary and its quarantine copy stay untouched.
    if (damagedRef.current) return;
    const s = gameRef.current;
    if (!s) return;
    if (!force && !dirtyRef.current) return;
    const d = derive(s);
    s.idleRatePerSec = d.idlePerSec * ((s.flags.overtimeUntil ?? 0) > Date.now() ? 1 : 1);
    s.settings.offlineCapHours = d.offlineCapHours;
    // SX-06: dirty is NOT cleared here — only the mutation's success (or
    // stale) path may clear it, and only if nothing newer is pending.
    lastSaveRef.current = Date.now();
    saveSeqRef.current += 1;
    writeStoredSeq(saveSeqRef.current);
    saveMutation.mutate({
      state: JSON.parse(JSON.stringify(s)) as GameState,
      seq: saveSeqRef.current,
      gen: saveGenRef.current,
      version: dirtyVersionRef.current,
      isRetry,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The retry timer fires long after this render; it calls the latest
  // saveNow through a ref so the callback identity never matters.
  const saveNowRef = useRef(saveNow);
  saveNowRef.current = saveNow;

  // SX-06: a reset voids everything in flight — the pending retry timer
  // is cancelled and the session adopts the server's new generation, so
  // any pre-reset save still travelling is answered stale by the server
  // and ignored by the response handlers above (generation mismatch).
  const adoptResetGeneration = useCallback((generation?: number) => {
    if (saveRetryRef.current !== null) {
      window.clearTimeout(saveRetryRef.current);
      saveRetryRef.current = null;
    }
    if (typeof generation === "number") saveGenRef.current = generation;
    setSaveNote("");
  }, []);

  return {
    dirtyRef, lastSaveRef, saveSeqRef, saveGenRef, damagedRef,
    markDirty, saveNow, saveNowRef, adoptResetGeneration,
  };
}
