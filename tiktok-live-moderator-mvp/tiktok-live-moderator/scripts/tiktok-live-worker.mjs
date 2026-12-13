
import {
  TikTokLiveConnection,
  WebcastEvent,
  ControlEvent,
} from 'tiktok-live-connector';

import { createClient } from '@supabase/supabase-js';

const username = 'markin_silvah';
const accountId = '798e2913-e0b8-41fc-8749-095a27c9d14e';
const userId = '5b790478-b357-489e-bd2b-c3e2be4fe1c5';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);

const connection = new TikTokLiveConnection(username, {
  processInitialData: false,
  fetchRoomInfoOnConnect: true,
});

let liveId = null;
let stopping = false;
let connected = false;
let shutdownPromise = null;

async function updateAccountStatus(status) {
  const { error } = await supabase
    .from('monitored_accounts')
    .update({ connection_status: status })
    .eq('id', accountId)
    .eq('user_id', userId);

  if (error) {
    console.error('Erro ao atualizar conta:', error.message);
  }
}

async function finishLive() {
  if (!liveId) return;

  const { error } = await supabase
    .from('lives')
    .update({
      status: 'ended',
      ended_at: new Date().toISOString(),
    })
    .eq('id', liveId)
    .eq('user_id', userId);

  if (error) {
    console.error('Erro ao finalizar LIVE:', error.message);
  }

  liveId = null;
}

async function startWorker() {
  const { data: account, error } = await supabase
    .from('monitored_accounts')
    .select('id, user_id, username')
    .eq('id', accountId)
    .eq('user_id', userId)
    .eq('username', username)
    .eq('platform', 'tiktok')
    .single();

  if (error || !account) {
    throw new Error('Conta monitorada não encontrada ou associação inválida.');
  }

  console.log(`Conectando ao TikTok: @${username}`);

  const state = await connection.connect();

  if (!state.isConnected) {
    throw new Error('O TikTok não confirmou a conexão.');
  }

  connected = true;

  const { data: live, error: liveError } = await supabase
    .from('lives')
    .insert({
      user_id: userId,
      account_id: accountId,
      platform_room_id: String(connection.roomId ?? ''),
      status: 'live',
    })
    .select('id')
    .single();

  if (liveError || !live) {
    throw new Error(`Erro ao registrar LIVE: ${liveError?.message}`);
  }

  liveId = live.id;

  await updateAccountStatus('connected');

  console.log(`LIVE registrada no Supabase: ${liveId}`);
  console.log(`Monitoramento ativo para @${username}`);
}

connection.on(ControlEvent.CONNECTED, () => {
  console.log(`Conectado à LIVE de @${username}`);
});

connection.on(ControlEvent.DISCONNECTED, () => {
  console.log('Conexão TikTok encerrada.');
  connected = false;
  void updateAccountStatus('disconnected');
  void finishLive();
});

connection.on(ControlEvent.ERROR, (error) => {
  console.error('Erro do TikTok:', error);
});

connection.on(WebcastEvent.CHAT, async (message) => {
  const nickname = message.user?.nickname ?? 'Usuário';
  const uniqueId = message.user?.displayId ?? 'sem identificador';
  const content = message.content ?? '';

  if (!content.trim() || !liveId || stopping) return;

  const { error } = await supabase
    .from('chat_messages')
    .insert({
      user_id: userId,
      live_id: liveId,
      username: uniqueId,
      message: content,
    });

  if (error) {
    console.error('Erro ao salvar comentário:', error.message);
    return;
  }

  console.log(`[SALVO] ${nickname} (@${uniqueId}): ${content}`);
});

async function shutdown() {
  if (shutdownPromise) return shutdownPromise;

  stopping = true;

  shutdownPromise = (async () => {
    console.log('\nEncerrando worker...');

    if (connected) {
      try {
        await connection.disconnect();
      } catch (error) {
        console.error('Erro ao desconectar:', error.message ?? error);
      }
    }

    await finishLive();
    await updateAccountStatus('disconnected');

    console.log('Worker encerrado.');
  })();

  return shutdownPromise;
}

process.on('SIGINT', () => {
  void shutdown().finally(() => process.exit(0));
});

process.on('SIGTERM', () => {
  void shutdown().finally(() => process.exit(0));
});

try {
  await startWorker();
} catch (error) {
  console.error('Falha ao iniciar worker:', error.message ?? error);
  await shutdown();
  process.exitCode = 1;
}

