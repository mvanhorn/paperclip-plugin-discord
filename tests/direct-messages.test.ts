import { describe, it, expect, vi } from "vitest";
import type { PluginContext } from "@paperclipai/plugin-sdk";
import {
  buildDirectMessageHelp,
  handleFreshDirectMessage,
  isFreshDirectMessage,
} from "../src/direct-messages.js";
import type { MessageCreateEvent } from "../src/gateway.js";

function dm(overrides: Partial<MessageCreateEvent> = {}): MessageCreateEvent {
  return {
    id: "m1",
    channel_id: "dm-1",
    content: "hello",
    author: { id: "u1", username: "alice" },
    ...overrides,
  };
}

describe("isFreshDirectMessage", () => {
  it("is true for a DM that is not a reply", () => {
    expect(isFreshDirectMessage(dm())).toBe(true);
  });

  it("is false for a guild message", () => {
    expect(isFreshDirectMessage(dm({ guild_id: "g1" }))).toBe(false);
  });

  it("is false for a DM reply, which keeps the existing reply routing", () => {
    expect(
      isFreshDirectMessage(dm({ message_reference: { message_id: "m0", channel_id: "dm-1" } })),
    ).toBe(false);
  });
});

describe("buildDirectMessageHelp", () => {
  it("lists /clip and /acp with their subcommands", () => {
    const { content } = buildDirectMessageHelp();
    expect(content).toContain("`/clip`");
    expect(content).toContain("`/acp`");
    expect(content).toContain("`status`");
    expect(content).toContain("`spawn`");
  });

  it("lists the subcommands inside a subcommand group", () => {
    const { content } = buildDirectMessageHelp();
    for (const sub of ["import", "list", "run", "delete"]) {
      expect(content).toContain(`\`commands ${sub}\``);
    }
    expect(content).not.toContain("`commands`,");
  });
});

describe("handleFreshDirectMessage", () => {
  it("logs at info and posts the help to the DM channel", async () => {
    const fetch = vi.fn(async () => ({ ok: true, text: async () => "" }));
    const ctx = {
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
      http: { fetch },
      metrics: { write: vi.fn() },
    } as unknown as PluginContext;

    const sent = await handleFreshDirectMessage(ctx, "bot-token", dm());

    expect(sent).toBe(true);
    expect(ctx.logger.info).toHaveBeenCalledWith(
      expect.stringContaining("direct message"),
      expect.objectContaining({ channelId: "dm-1", authorId: "u1", author: "alice" }),
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/channels\/dm-1\/messages$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body)).content).toContain("/clip");
  });
});
