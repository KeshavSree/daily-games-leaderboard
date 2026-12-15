import "server-only";
import { admin, configured } from "./supabase";
import type {
  LiveOffer,
  PartyGame,
  PlayDuration,
  Round,
  Seat,
  TieWheel,
  SetupDuration,
} from "./party";

export const roomLifetime = 12 * 60 * 60 * 1000;

export type PartyState = {
  code: string;
  expiresAt: number;
  host: string;
  finished: boolean;
  wheel?: TieWheel;
  winnerId?: string;
  lineup?: PartyGame[];
  playSeconds?: PlayDuration[];
  setupSeconds?: SetupDuration;
  players: (Seat & { credential: string })[];
  rounds: (Round & { offers: LiveOffer[]; puzzleKey?: string })[];
};
type VersionedRoom = { version: number; state: PartyState };
const local = globalThis as typeof globalThis & {
  dailyPartyRooms?: Map<string, VersionedRoom>;
};

function localRooms() {
  if (process.env.NODE_ENV === "production")
    throw new Error("Party storage requires Supabase.");
  return (local.dailyPartyRooms ??= new Map());
}

export async function insertRoom(state: PartyState) {
  if (configured()) {
    const db = admin();
    const { error } = await db.from("party_rooms").insert({
      code: state.code,
      state,
      expires_at: new Date(state.expiresAt).toISOString(),
    });
    if (error?.code === "23505") return false;
    if (error) throw error;
    if (Math.random() < 0.05) {
      const { error: cleanupError } = await db
        .from("party_rooms")
        .delete()
        .lt("expires_at", new Date().toISOString());
      if (cleanupError)
        console.error("Party expiration cleanup failed", cleanupError.code);
    }
    return true;
  }
  const rooms = localRooms();
  for (const [code, room] of rooms) {
    if (room.state.expiresAt <= Date.now()) rooms.delete(code);
  }
  if (rooms.has(state.code)) return false;
  if (rooms.size >= 500) throw new Error("Local party capacity reached.");
  rooms.set(state.code, { version: 0, state });
  return true;
}

export async function readRoom(code: string): Promise<VersionedRoom | null> {
  if (!configured()) return localRooms().get(code) ?? null;
  const { data, error } = await admin()
    .from("party_rooms")
    .select("version,state")
    .eq("code", code)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveRoom(state: PartyState, version: number) {
  if (configured()) {
    const { data, error } = await admin()
      .from("party_rooms")
      .update({ state, version: version + 1 })
      .eq("code", state.code)
      .eq("version", version)
      .select("version")
      .maybeSingle();
    if (error) throw error;
    return data !== null;
  }
  const rooms = localRooms();
  if (rooms.get(state.code)?.version !== version) return false;
  rooms.set(state.code, { state, version: version + 1 });
  return true;
}
