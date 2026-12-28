import type { PluginContext } from "@paperclipai/plugin-sdk";
import { SLASH_COMMANDS } from "./commands.js";
import { postEmbed, type DiscordMessage } from "./discord-api.js";
import type { MessageCreateEvent } from "./gateway.js";

/**
 * Direct messages to the bot (issue #54).
 *
 * A DM gets a visible, non-destructive outcome: an info log line and a help
 * reply that points at the slash commands. It never creates an issue and never
 * routes the DM body to an agent. Who may drive Paperclip by DMing the bot is an
 * authorization question that needs its own design, so a DM carries no
 * authority here.
 */

/** True for a new DM: no guild, and not a reply to another message. */
export function isFreshDirectMessage(message: MessageCreateEvent): boolean {
  return !message.guild_id && !message.message_reference?.message_id;
}

/** The help reply, built from the registered slash command definitions. */
export function buildDirectMessageHelp(): DiscordMessage {
  const lines = SLASH_COMMANDS.map((command) => {
    // Type 1 is a subcommand; type 2 is a subcommand group whose own options
    // are subcommands, listed as "group sub" (for example `commands list`).
    const subcommands = (command.options ?? [])
      .flatMap((option) => {
        if (option.type === 1) return [option.name];
        if (option.type === 2) {
          return (option.options ?? [])
            .filter((child) => child.type === 1)
            .map((child) => `${option.name} ${child.name}`);
        }
        return [];
      })
      .map((name) => `\`${name}\``)
      .join(", ");
    const suffix = subcommands ? ` (${subcommands})` : "";
    return `- \`/${command.name}\`: ${command.description}${suffix}`;
  });

  return {
    content: [
      "I don't take requests over direct message. Use these slash commands in a server channel where I'm installed:",
      ...lines,
    ].join("\n"),
  };
}

/** Log a fresh DM and send the help reply to the DM channel. */
export async function handleFreshDirectMessage(
  ctx: PluginContext,
  token: string,
  message: MessageCreateEvent,
): Promise<boolean> {
  ctx.logger.info("Received Discord direct message; replying with command help", {
    channelId: message.channel_id,
    authorId: message.author.id,
    author: message.author.username,
  });
  return postEmbed(ctx, token, message.channel_id, buildDirectMessageHelp());
}
