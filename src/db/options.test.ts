import { describe, expect, it } from "vitest";
import { getDbOptions } from "./options";

describe("getDbOptions", () => {
  it("uses defaults suited to a direct connection", () => {
    expect(getDbOptions({})).toEqual({ prepare: true, max: 5, connect_timeout: 10 });
  });

  it("reads pooler and serverless settings", () => {
    expect(getDbOptions({ DB_PREPARE: "false", DB_POOL_MAX: "1", DB_CONNECT_TIMEOUT_S: "5" })).toEqual({
      prepare: false,
      max: 1,
      connect_timeout: 5,
    });
  });

  it("treats empty values as unset", () => {
    expect(getDbOptions({ DB_PREPARE: "", DB_POOL_MAX: "" })).toEqual({ prepare: true, max: 5, connect_timeout: 10 });
  });

  it.each([
    ["DB_PREPARE", "no"],
    ["DB_PREPARE", "FALSE"],
    ["DB_POOL_MAX", "0"],
    ["DB_POOL_MAX", "51"],
    ["DB_POOL_MAX", "2.5"],
    ["DB_CONNECT_TIMEOUT_S", "-1"],
    ["DB_CONNECT_TIMEOUT_S", "abc"],
  ])("rejects %s=%s without echoing the value", (name, value) => {
    expect(() => getDbOptions({ [name]: value })).toThrow(new RegExp(`^${name} must`));
    try {
      getDbOptions({ [name]: value });
    } catch (err) {
      expect((err as Error).message).not.toContain(`"${value}"`);
    }
  });
});
