import {
  TikTokLiveConnection,
  WebcastEvent,
  ControlEvent,
} from 'tiktok-live-connector';

const username = 'markin_silvah';

const connection = new TikTokLiveConnection(username, {
  processInitialData: false,
  fetchRoomInfoOnConnect: true,
});

const keepAlive = setInterval(() => {}, 1000);

connection.on(ControlEvent.CONNECTED, () => {
  console.log(`Conectado à LIVE de @${username}`);
});

connection.on(ControlEvent.DISCONNECTED, () => {
  console.log('Conexão encerrada.');
});

connection.on(ControlEvent.ERROR, (error) => {
  console.error('Erro do conector:', error);
});

connection.on(WebcastEvent.CHAT, (message) => {
  const nickname = message.user?.nickname ?? 'Usuário';
  const uniqueId = message.user?.displayId ?? 'sem identificador';
  const content = message.content ?? '';

  console.log(`[CHAT] ${nickname} (@${uniqueId}): ${content}`);
});

console.log(`Tentando conectar à LIVE de @${username}...`);

try {
  const state = await connection.connect();
  console.log('Conexão iniciada. Estado:', state);
} catch (error) {
  console.error('Não foi possível conectar:', error.message ?? error);
  clearInterval(keepAlive);
  process.exitCode = 1;
}

process.on('SIGINT', async () => {
  console.log('\nEncerrando teste...');
  clearInterval(keepAlive);
  await connection.disconnect();
  process.exit(0);
});
