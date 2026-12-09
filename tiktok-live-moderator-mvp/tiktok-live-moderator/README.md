# $ilvah — TikTok LIVE Moderator (MVP)

Painel web inicial para monitoramento e revisão de mensagens de uma LIVE.

## Requisitos
- Node.js 20.9 ou superior
- npm

## Executar localmente
```bash
npm install
npm run dev
```
Abra http://localhost:3000.

## Estado atual
- Interface responsiva em Next.js + TypeScript.
- Dados de chat fictícios para demonstração.
- Classificação local por palavras/expressões configuradas.
- Revisão local de usuários e controles de demonstração.
- Sem banco de dados, autenticação ou conexão real ao TikTok.
- Nenhum mute/ban é executado na plataforma.

## Próxima fase
Definir uma fonte autorizada para receber eventos de TikTok LIVE e confirmar quais ações de moderação ela permite. Só então implementar integração, persistência e autenticação. Não inserir cookies, tokens pessoais ou credenciais no repositório.
