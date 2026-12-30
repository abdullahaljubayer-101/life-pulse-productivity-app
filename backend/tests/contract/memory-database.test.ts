import { createMemoryDatabase } from "../../src/adapters/memory/database.ts";
import { describeDatabase } from "./database.contract.ts";

describeDatabase("The database in memory", () => Promise.resolve(createMemoryDatabase()));
