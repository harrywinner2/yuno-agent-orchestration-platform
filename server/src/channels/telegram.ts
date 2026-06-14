import { Bot } from 'grammy';
import { config } from '../config.js';
import { Agents, Channels, Logs, Messages } from '../db/repo.js';
import { runAgentTurn } from '../engine/executor.js';

/**
 * Telegram channel (long-polling — no public webhook needed, works fully local).
 * Inbound human message → the agent bound to this channel runs a turn with its
 * own prompt/memory/tools → reply is sent back and persisted, so the exchange
 * shows up in live monitoring and the message trail.
 *
 * To add another channel (Slack/WhatsApp): implement the same shape — receive,
 * resolve the bound agent, runAgentTurn, send back, persist. See README.
 */
let bot: Bot | null = null;

export function telegramEnabled() {
  return config.telegramToken.length > 20;
}

export async function startTelegram() {
  if (!telegramEnabled()) {
    Channels.upsert({ type: 'telegram', name: 'Telegram', status: 'disconnected' });
    Logs.add('warn', 'Telegram token not set — channel disabled. Add TELEGRAM_BOT_TOKEN to enable.');
    return;
  }

  // bind to a sensible default agent if none chosen yet (first agent)
  let channel = Channels.byType('telegram');
  if (!channel) channel = Channels.upsert({ type: 'telegram', name: 'Telegram', status: 'disconnected' });
  if (!channel.bound_agent_id) {
    const first = Agents.list()[0];
    if (first) Channels.bind(channel.id, first.id);
    channel = Channels.byType('telegram');
  }

  bot = new Bot(config.telegramToken);

  bot.command('start', (ctx) =>
    ctx.reply("You're connected to a Yuno agent. Send a message and it'll respond using its configured personality, memory, and tools."),
  );

  bot.on('message:text', async (ctx) => {
    const text = ctx.message.text;
    const ch = Channels.byType('telegram');
    const agent = ch?.bound_agent_id ? Agents.get(ch.bound_agent_id) : undefined;

    Messages.add({
      channel_id: ch?.id ?? null,
      to_agent_id: agent?.id ?? null,
      direction: 'inbound',
      body: text,
      meta: { from: ctx.from?.username ?? ctx.from?.first_name ?? String(ctx.from?.id), chatId: ctx.chat.id },
    });

    if (!agent) {
      await ctx.reply('No agent is bound to this channel yet. Bind one from the Channels screen in the web UI.');
      return;
    }

    try {
      await ctx.replyWithChatAction('typing');
      const turn = await runAgentTurn({ agent, task: text, label: `telegram: ${agent.name}` });
      const reply = turn.text || '(no response)';
      await ctx.reply(reply);
      Messages.add({
        channel_id: ch.id,
        from_agent_id: agent.id,
        direction: 'outbound',
        body: reply,
        meta: { chatId: ctx.chat.id, cost: turn.cost },
      });
    } catch (e: any) {
      Logs.add('error', `Telegram turn failed: ${e?.message ?? e}`, { agent_id: agent.id });
      await ctx.reply('Sorry — I hit an error handling that. Check the platform logs.');
    }
  });

  bot.catch((err) => Logs.add('error', `Telegram bot error: ${err.message}`));

  // long-polling; don't await (it runs until stopped)
  bot.start({
    onStart: (info) => {
      Channels.setStatus(Channels.byType('telegram').id, 'connected');
      Logs.add('info', `Telegram connected as @${info.username}.`);
    },
  });
}

export async function stopTelegram() {
  if (bot) await bot.stop();
}
