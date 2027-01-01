import { liveWith } from "@life-pulse/shared";
import { RealtimeClient } from "@supabase/realtime-js";

export const openLive = liveWith(RealtimeClient);
