import { describe, expect, it } from "vitest";
import type { Database } from "../../../src/ports/database.ts";
import { aPerson, minutesLater, noon } from "../../helpers/people.ts";
import { aPhotoOf } from "./people.contract.ts";

export function describeFiles(database: () => Database) {
  describe("files", () => {
    const files = () => database().repositories.files;
    const addPerson = async () => {
      const user = aPerson();
      await database().repositories.users.create(user);
      return user;
    };

    it("are found only by their owner", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const photo = aPhotoOf(tisha.id);
      await files().add(photo);
      expect(await files().find(tisha.id, photo.id)).toEqual(photo);
      expect(await files().find(rafi.id, photo.id)).toBeNull();
      expect(await files().totalSize()).toBe(100);
    });

    it("are on the list of files to remove until their row is saved", async () => {
      const photo = aPhotoOf((await addPerson()).id);
      await files().announce(photo.storageKey, minutesLater(60));
      expect(await files().listToRemove(noon, 10)).toEqual([]);
      expect(await files().listToRemove(minutesLater(60), 10)).toEqual([photo.storageKey]);
      await files().add(photo);
      expect(await files().listToRemove(minutesLater(60), 10)).toEqual([]);
    });

    it("go back on the list when their owner lets them go", async () => {
      const [tisha, rafi] = [await addPerson(), await addPerson()];
      const photo = aPhotoOf(tisha.id);
      await files().add(photo);
      await database().repositories.users.update(tisha.id, { photoFileId: photo.id });

      await files().release(rafi.id, photo.id, noon);
      expect(await files().find(tisha.id, photo.id)).toEqual(photo);

      await files().release(tisha.id, photo.id, noon);
      expect(await files().find(tisha.id, photo.id)).toBeNull();
      expect((await database().repositories.users.find(tisha.id))?.photoFileId).toBeNull();
      expect(await files().listToRemove(noon, 10)).toEqual([photo.storageKey]);

      await files().forgetRemoved([photo.storageKey, "photos/unknown"]);
      await files().forgetRemoved([]);
      expect(await files().listToRemove(noon, 10)).toEqual([]);
    });
  });
}
