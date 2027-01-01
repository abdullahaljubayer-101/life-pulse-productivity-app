import { guestPages } from "../../api/client.ts";

/** Loads the app again for the guest, so nothing of the main person is left in this tab. */
export const openGuestPage = (groupId: string): void => window.location.assign(`${guestPages}/groups/${groupId}/chat`);
