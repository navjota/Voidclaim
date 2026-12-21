import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Single-row save for Voidclaim Tycoon. The whole versioned game state
// (schema v2, see client/src/game/data.ts) lives as JSON in state_json;
// the server stamps updated_at and lastSeenEpochMs inside the state so
// offline earnings are computed from server time, grant-once.
export const gameSave = sqliteTable("game_save", {
  id: integer("id").primaryKey(),
  stateJson: text("state_json").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// SX-04 rolling backup: prior primary stateJson snapshots (newest last ~5),
// written by save_state before the primary row is overwritten. Only payloads
// that parse are ever stored here.
export const saveBackup = sqliteTable("save_backup", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  stateJson: text("state_json").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// SX-01 quarantine: raw unparseable primary payloads, preserved verbatim and
// never overwritten or deleted by later saves.
export const saveQuarantine = sqliteTable("save_quarantine", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  payload: text("payload").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// SX-06 save ordering metadata (single row, id=1): the reset generation and
// the last applied client save sequence. Lives OUTSIDE the game state JSON
// (schema stays v2) and survives reset_game — reset bumps the generation,
// which is what invalidates pre-reset in-flight saves. last_seq never
// decreases and is not reset by reset_game, so a client's monotonic
// sequence stays meaningful across generations.
export const saveMeta = sqliteTable("save_meta", {
  id: integer("id").primaryKey(),
  generation: integer("generation").notNull().default(0),
  lastSeq: integer("last_seq").notNull().default(0),
});
