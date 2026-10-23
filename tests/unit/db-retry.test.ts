import { describe, expect, it, vi } from "vitest";
import { isTransientDbError, withDbRetry } from "@/lib/prisma";

function prismaError(code: string, message = "boom") {
  return Object.assign(new Error(message), { code });
}

describe("isTransientDbError", () => {
  it("recognises dropped and unreachable connections", () => {
    expect(isTransientDbError(prismaError("P1017"))).toBe(true);
    expect(isTransientDbError(prismaError("P1001"))).toBe(true);
    expect(isTransientDbError(new Error("Invalid invocation:\n\nServer has closed the connection."))).toBe(true);
  });

  it("ignores query errors such as unique violations", () => {
    expect(isTransientDbError(prismaError("P2002"))).toBe(false);
    expect(isTransientDbError("not an error")).toBe(false);
  });
});

describe("withDbRetry", () => {
  it("retries a read once after a transient failure", async () => {
    const read = vi.fn().mockRejectedValueOnce(prismaError("P1017")).mockResolvedValueOnce("rows");
    await expect(withDbRetry(read)).resolves.toBe("rows");
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("does not retry non-transient errors", async () => {
    const read = vi.fn().mockRejectedValue(prismaError("P2002"));
    await expect(withDbRetry(read)).rejects.toThrow("boom");
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("gives up after a single retry", async () => {
    const read = vi.fn().mockRejectedValue(prismaError("P1001"));
    await expect(withDbRetry(read)).rejects.toThrow("boom");
    expect(read).toHaveBeenCalledTimes(2);
  });
});
