'use client';

import { useEffect, useMemo, useState } from 'react';
import AuthGate from '@/components/auth-gate';
import { supabase } from '@/lib/supabase/client';
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  CircleHelp,
  Eye,
  Filter,
  MessageSquare,
  Radio,
  Settings,
  Shield,
  ShieldCheck,
  Users,
  Wifi,
  LogOut,
} from 'lucide-react';

type Risk = 'normal' | 'suspeito' | 'alto';

type MonitoredAccount = {
  id: string;
  platform: string;
  username: string;
  display_name: string | null;
  connection_status: string;
};

type ChatMessage = {

  id: number;
  user: string;
  text: string;
  time: string;
  risk: Risk;
};
type NavItem = {
  label: string;
  Icon: React.ComponentType<{ size?: number }>;
};

const navItems: NavItem[] = [
  { label: 'Visão geral', Icon: Activity },
  { label: 'Mensagens', Icon: MessageSquare },
  { label: 'Usuários', Icon: Users },
  { label: 'Contas', Icon: Wifi },
  { label: 'Filtros', Icon: Filter },
  { label: 'Configurações', Icon: Settings },
];

export default function Home() {

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [terms, setTerms] = useState('pix grátis, link na bio, ganhar dinheiro, clique no link');
  const [enabled, setEnabled] = useState(true);
  const [strict, setStrict] = useState('Médio');
  const [tab, setTab] = useState('Visão geral');
  const [notice, setNotice] = useState('');
  const [messageSearch, setMessageSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState('todos');
  const [userSearch, setUserSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState('');

  const [accounts, setAccounts] = useState<MonitoredAccount[]>([]);
  const [accountUsername, setAccountUsername] = useState('');
  const [accountLoading, setAccountLoading] = useState(false);

  const activeAccount = accounts[0] ?? null;
  const accountDisplay = activeAccount
    ? `@${activeAccount.username}`
    : 'Nenhuma conta cadastrada';

  const userStats = useMemo(() => {
    const grouped = new Map<string, ChatMessage[]>();

    messages.forEach((message) => {
      const history = grouped.get(message.user) || [];
      history.push(message);
      grouped.set(message.user, history);
    });
        return Array.from(grouped.entries())

      .map(([user, history]) => ({
        user,
        count: history.length,
        risk: history.some((m) => m.risk === 'alto')
          ? 'alto' as Risk
          : history.some((m) => m.risk === 'suspeito')
            ? 'suspeito' as Risk
            : 'normal' as Risk,
        latest: history[0]?.time || '',
        reviewed: blocked.includes(user),
      }))
      .filter((item) => item.user.toLowerCase().includes(userSearch.trim().toLowerCase()));
  }, [messages, blocked, userSearch]);

  const selectedUserMessages = messages.filter(
    (message) => message.user === selectedUser
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem('silvah-live-moderator-filters');
      if (!saved) return;

      const config = JSON.parse(saved);

      if (typeof config.enabled === 'boolean') setEnabled(config.enabled);
      if (['Baixo', 'Médio', 'Alto'].includes(config.strict)) setStrict(config.strict);
      if (typeof config.terms === 'string') setTerms(config.terms);
    } catch {
      console.error('Não foi possível carregar os filtros salvos.');
    }
  }, []);

  useEffect(() => {
  let active = true;

  async function loadAccounts() {
    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      if (active) setNotice('Não foi possível identificar o usuário autenticado.');
      return;
    }

    const { data, error } = await supabase
      .from('monitored_accounts')
      .select('id, platform, username, display_name, connection_status')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (!active) return;

    if (error) {
      setNotice('Erro ao carregar contas: ' + error.message);
      return;
    }

    setAccounts(data ?? []);
  }

  void loadAccounts();

  return () => {
    active = false;
  };
}, []);


  const termList = useMemo(
    () => terms.split(',').map((term) => term.trim().toLowerCase()).filter(Boolean),
    [terms],
  );
  const pending = messages.filter((message) => message.risk !== 'normal' && !blocked.includes(message.user));
  const visibleMessages = messages.filter((message) => {
    const search = messageSearch.trim().toLowerCase();
    const matchesSearch = !search || message.user.toLowerCase().includes(search) || message.text.toLowerCase().includes(search);
    const matchesRisk = riskFilter === 'todos' || message.risk === riskFilter;
    return matchesSearch && matchesRisk;
  });

  function classify(messageText: string): Risk {
    const normalized = messageText.toLowerCase();
    if (termList.some((term) => normalized.includes(term))) return 'alto';
    if (/(.)\1{5,}|https?:\/\//i.test(messageText)) return 'suspeito';
    return 'normal';
  }


useEffect(() => {
  let active = true;
  let channel: ReturnType<typeof supabase.channel> | null = null;

  async function loadLiveMessages() {
    if (!activeAccount?.id) {
      setMessages([]);
      return;
    }

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (!active || userError || !user) return;

    const { data: live, error: liveError } = await supabase
      .from('lives')
      .select('id')
      .eq('user_id', user.id)
      .eq('account_id', activeAccount.id)
      .eq('status', 'live')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!active) return;

    if (liveError) {
      setNotice('Erro ao localizar LIVE: ' + liveError.message);
      return;
    }

    if (!live) {
      setMessages([]);
      return;
    }

    function formatMessage(row: {
      id: number;
      username: string;
      message: string;
      created_at: string;
      risk_level: string | null;
    }): ChatMessage {
      const normalized = row.message.toLowerCase();
      const termsList = terms
        .split(',')
        .map((term) => term.trim().toLowerCase())
        .filter(Boolean);

      let risk: Risk = 'normal';

      if (row.risk_level === 'alto' || row.risk_level === 'suspeito') {
        risk = row.risk_level;
      } else if (termsList.some((term) => normalized.includes(term))) {
        risk = 'alto';
      } else if (/(.)\1{5,}|https?:\/\//i.test(row.message)) {
        risk = 'suspeito';
      }

      return {
        id: row.id,
        user: row.username.startsWith('@')
          ? row.username
          : '@' + row.username,
        text: row.message,
        time: new Date(row.created_at).toLocaleTimeString('pt-BR'),
        risk,
      };
    }

    channel = supabase
      .channel(`chat-${live.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
          filter: `live_id=eq.${live.id}`,
        },
        (payload) => {
          if (!active) return;

          const row = payload.new as {
            id: number;
            username: string;
            message: string;
            created_at: string;
            risk_level: string | null;
          };

          const newMessage = formatMessage(row);

          setMessages((current) => {
            if (current.some((item) => item.id === newMessage.id)) {
              return current;
            }

            return [newMessage, ...current].slice(0, 100);
          });
        },
      )
      .subscribe();

    const { data: rows, error: messagesError } = await supabase
      .from('chat_messages')
      .select('id, username, message, created_at, risk_level')
      .eq('user_id', user.id)
      .eq('live_id', live.id)
      .order('created_at', { ascending: false })
      .limit(100);

    if (!active) return;

    if (messagesError) {
      setNotice('Erro ao carregar comentários: ' + messagesError.message);
      return;
    }

    setMessages((rows ?? []).map(formatMessage));
  }

  void loadLiveMessages();

  return () => {
    active = false;
    if (channel) {
      void supabase.removeChannel(channel);
    }
  };
}, [activeAccount?.id, terms]);

  function simulate() {
    const examples: [string, string][] = [
      ['@novo_viewer', 'Cheguei agora na live'],
      ['@oferta_fake', 'clique no link para ganhar pix grátis'],
      ['@fã_da_live', 'manda um salve'],
    ];
    const [user, messageText] = examples[Math.floor(Math.random() * examples.length)];
    setMessages((oldMessages) => [
      {
        id: Date.now(),
        user,
        text: messageText,
        time: new Date().toLocaleTimeString('pt-BR'),
        risk: classify(messageText),
      },
      ...oldMessages,
    ].slice(0, 20));
  }

  function review(user: string) {
    setBlocked((oldUsers) => oldUsers.includes(user) ? oldUsers : [...oldUsers, user]);
    setNotice(`${user} marcado para revisão/moderação local.`);
  }

   async function addAccount() {
    const username = accountUsername.trim().replace(/^@/, '').toLowerCase();

    if (!username) {
      setNotice('Digite o usuário do TikTok.');
      return;
    }

    setAccountLoading(true);
    setNotice('');

    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      setNotice('Usuário não autenticado.');
      setAccountLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('monitored_accounts')
      .insert({
        user_id: user.id,
        platform: 'tiktok',
        username,
        connection_status: 'disconnected',
      })
      .select('id, platform, username, display_name, connection_status')
      .single();

    if (error) {
      setNotice(
        error.code === '23505'
          ? 'Essa conta já está cadastrada.'
          : 'Erro ao cadastrar: ' + error.message
      );
      setAccountLoading(false);
      return;
    }

    setAccounts((current) => [data, ...current]);
    setAccountUsername('');
    setNotice('Conta cadastrada com sucesso.');
    setAccountLoading(false);
  }

  async function deleteAccount(accountId: string) {
    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      setNotice('Usuário não autenticado.');
      return;
    }

    const { error } = await supabase
      .from('monitored_accounts')
      .delete()
      .eq('id', accountId)
      .eq('user_id', user.id);

    if (error) {
      setNotice('Erro ao excluir conta: ' + error.message);
      return;
    }

    setAccounts((current) => current.filter((account) => account.id !== accountId));
    setNotice('Conta excluída.');
  }

    function saveFilters() {
    try {
      localStorage.setItem(
        'silvah-live-moderator-filters',
        JSON.stringify({ enabled, strict, terms })
      );
      setNotice('Filtros salvos neste navegador.');
    } catch {
      setNotice('Não foi possível salvar os filtros.');
    }
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) setNotice('Não foi possível sair da conta.');
  }

  return (
    <AuthGate>
    <main className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><ShieldCheck size={21} /></div>
          <div><b>$ilvah</b><small>LIVE MODERATOR</small></div>
        </div>
        <div className="live-pill"><span /> MONITORAMENTO DEMO</div>
                  <nav>
            {navItems.map(({ label, Icon }) => (
              <button
                key={label}
                className={tab === label ? 'nav active' : 'nav'}
                onClick={() => setTab(label)}
              >
                <Icon size={17} />
                {label}
              </button>
            ))}
          </nav>

          <div className="side-bottom">
            <div className="account">
              <div className="avatar">
                {activeAccount ? activeAccount.username.charAt(0).toUpperCase() : '?'}
              </div>
              <div>
                <b>{accountDisplay}</b>
                <small>Conta monitorada</small>
              </div>
            </div>
            <small className="version">VERSÃO 0.1.0 · MVP</small>
          </div>
        </aside>

        <section className="main">
          <header className="topbar">
            <div>
              <div className="eyebrow">PAINEL DE CONTROLE / {tab.toUpperCase()}</div>
              <h1>{tab === 'Visão geral' ? 'Visão geral' : tab}</h1>
            </div>
            <div className="top-actions">
              <span className="status"><i /> Sistema local ativo</span>
              <button className="icon-btn" title="Ajuda"><CircleHelp size={18} /></button>
              <button className="secondary" onClick={signOut} title="Sair da conta"><LogOut size={16} /> Sair</button>
            </div>
          </header>

                  <div className="warning">
            <AlertTriangle size={18} />
            <div>
              <b>Modo demonstração — sem conexão real com o TikTok.</b>
              <span>As mensagens são fictícias. Nenhum usuário será silenciado ou banido na plataforma. A integração real depende de um provedor/API autorizado.</span>
            </div>
          </div>

          <div className="welcome">
            <div>
              <div className="eyebrow">SUA LIVE, SOB CONTROLE</div>
              <h2>Olá, <span>{activeAccount ? activeAccount.username : 'bem-vindo'}.</span></h2>
              <p>Acompanhe mensagens, identifique comportamentos suspeitos e revise alertas em um só lugar.</p>
            </div>
            <div className="live-card">
              <div className="live-card-icon"><Radio size={20} /></div>
              <div>
                <small>CONTA CONFIGURADA</small>
                <b>{accountDisplay}</b>
                <span><i /> {activeAccount ? 'Aguardando conexão autorizada' : 'Nenhuma conta selecionada'}</span>
              </div>
            </div>
          </div>

        <div className="stats">
          <article><div className="stat-head">Mensagens recebidas <MessageSquare size={17} /></div><strong>{messages.length.toString().padStart(2, '0')}</strong><small>Dados de demonstração</small></article>
          <article><div className="stat-head">Alertas pendentes <AlertTriangle size={17} /></div><strong>{pending.length.toString().padStart(2, '0')}</strong><small>Precisam de revisão</small></article>
          <article><div className="stat-head">Usuários revisados <Shield size={17} /></div><strong>{blocked.length.toString().padStart(2, '0')}</strong><small>Nesta sessão local</small></article>
          <article><div className="stat-head">Motor de regras <Bot size={17} /></div><strong className="green">{enabled ? 'ATIVO' : 'PAUSADO'}</strong><small>Classificação no navegador</small></article>
        </div>

        {tab === 'Contas' ? (
  <section className="panel" style={{ maxWidth: '900px', padding: '24px' }}>
    <div className="panel-title">
      <div>
        <h3>Contas monitoradas</h3>
        <p>Cadastre e gerencie suas contas do TikTok.</p>
      </div>
      <Wifi size={20} />
    </div>

    <div style={{ display: 'flex', gap: '12px', margin: '20px 0', flexWrap: 'wrap' }}>
      <input
        type="text"
        placeholder="@usuario_do_tiktok"
        value={accountUsername}
        onChange={(event) => setAccountUsername(event.target.value)}
        style={{ flex: 1, minWidth: '200px', padding: '12px' }}
      />
      <button
        onClick={addAccount}
        disabled={accountLoading}
        style={{ padding: '12px 20px', cursor: 'pointer' }}
      >
        {accountLoading ? 'Cadastrando...' : 'Adicionar conta'}
      </button>
    </div>

    {notice && <p style={{ marginBottom: '16px' }}>{notice}</p>}

    <h3>Suas contas ({accounts.length})</h3>

    {accounts.length === 0 ? (
      <p style={{ padding: '20px 0' }}>Nenhuma conta cadastrada.</p>
    ) : (
      accounts.map((account) => (
        <div
          key={account.id}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            padding: '16px 0',
            borderBottom: '1px solid #333',
          }}
        >
          <div>
            <strong>@{account.username}</strong>
            <p>{account.platform.toUpperCase()} · {account.connection_status}</p>
          </div>
          <button
            onClick={() => deleteAccount(account.id)}
            style={{ padding: '8px 12px', cursor: 'pointer' }}
          >
            Excluir
          </button>
        </div>
      ))
    )}
  </section>
) : tab === 'Filtros' ? (
          <section className="panel settings-panel" style={{ maxWidth: '900px' }}>
            <div className="panel-title">
              <div>
                <h3>Central de filtros</h3>
                <p>Configure as regras de identificação de mensagens suspeitas.</p>
              </div>
              <ShieldCheck size={20} />
            </div>

            <label className="toggle-line">
              <span>
                <b>Classificação automática</b>
                <small>Identificar mensagens que correspondam às regras.</small>
              </span>
              <button
                className={`switch ${enabled ? 'on' : ''}`}
                onClick={() => setEnabled(!enabled)}
                aria-label="Ativar classificação automática"
              ><i /></button>
            </label>

            <div className="field">
              <label>Nível de rigor</label>
              <select value={strict} onChange={(event) => setStrict(event.target.value)}>
                <option>Baixo</option>
                <option>Médio</option>
                <option>Alto</option>
              </select>
            </div>

            <div className="field">
              <label>Palavras e expressões proibidas ou suspeitas</label>
              <textarea
                value={terms}
                onChange={(event) => setTerms(event.target.value)}
                rows={7}
                placeholder="Ex.: spam, link suspeito, golpe..."
              />
              <small>Separe cada palavra ou expressão por vírgula.</small>
            </div>

            <div className="field">
              <label>Termos cadastrados: {termList.length}</label>
              <p>{termList.join(' • ') || 'Nenhum termo cadastrado.'}</p>
            </div>

            <button
              className="primary"
              onClick={saveFilters}
            >Salvar filtros</button>

            {notice && <p className="notice">{notice}</p>}

            <div className="rule-note">
              <Wifi size={16} />
              <span>Configurações locais de demonstração. Ainda não há persistência em banco de dados nem conexão com o TikTok.</span>
            </div>
          </section>
        ) : tab === 'Mensagens' ? (
          <section className="panel" style={{ margin: '18px 38px 25px' }}>
            <div className="panel-title">
              <div>
                <h3>Histórico de mensagens</h3>
                <p>{visibleMessages.length} mensagem(ns) encontrada(s).</p>
              </div>
              <button className="secondary" onClick={simulate}>+ Simular mensagem</button>
            </div>

            <div className="field">
              <label>Pesquisar usuário ou mensagem</label>
              <input
                value={messageSearch}
                onChange={(event) => setMessageSearch(event.target.value)}
                placeholder="Digite para pesquisar..."
                style={{ width: '100%', background: '#0d121a', color: '#dce4ee', border: '1px solid #303949', borderRadius: '7px', padding: '10px' }}
              />
            </div>

            <div className="field">
              <label>Filtrar por classificação</label>
              <select value={riskFilter} onChange={(event) => setRiskFilter(event.target.value)}>
                <option value="todos">Todas</option>
                <option value="normal">Normal</option>
                <option value="suspeito">Suspeito</option>
                <option value="alto">Alto risco</option>
              </select>
            </div>

            <div className="table-head" style={{ marginTop: '20px' }}>
              <span>USUÁRIO / MENSAGEM</span><span>HORÁRIO</span><span>STATUS</span><span>AÇÃO</span>
            </div>
            <div className="message-list">
              {visibleMessages.length ? visibleMessages.map((message) => (
                <div className="message-row" key={message.id}>
                  <div className="message-info">
                    <b>{message.user}</b><span>{message.text}</span>
                  </div>
                  <time>{message.time}</time>
                  <span className={`tag ${blocked.includes(message.user) ? 'done' : message.risk}`}>
                    {blocked.includes(message.user) ? 'Revisado' : message.risk === 'normal' ? 'Normal' : message.risk === 'alto' ? 'Alto risco' : 'Suspeito'}
                  </span>
                  <button className="review" onClick={() => review(message.user)} disabled={blocked.includes(message.user)}>
                    {blocked.includes(message.user) ? <Check size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              )) : <p className="notice">Nenhuma mensagem encontrada.</p>}
            </div>
            <div className="rule-note">
              <Wifi size={16} />
              <span>Dados fictícios. Nenhuma ação é executada no TikTok.</span>
            </div>
          </section>
        ) : tab === 'Usuários' ? (
          <section className="panel" style={{ margin: '18px 38px 25px' }}>
            <div className="panel-title">
              <div>
                <h3>Usuários identificados</h3>
                <p>{userStats.length} usuário(s) encontrado(s).</p>
              </div>
              <Users size={20} />
            </div>

            <div className="field">
              <label>Pesquisar usuário</label>
              <input
                value={userSearch}
                onChange={(event) => setUserSearch(event.target.value)}
                placeholder="Digite o nome do usuário..."
                style={{ width: '100%', background: '#0d121a', color: '#dce4ee', border: '1px solid #303949', borderRadius: '7px', padding: '10px' }}
              />
            </div>

            <div className="message-list">
              {userStats.length ? userStats.map((item) => (
                <div className="message-row" key={item.user}>
                  <div className="message-info">
                    <b>{item.user}</b>
                    <span>{item.count} mensagem(ns) • Última atividade: {item.latest}</span>
                  </div>
                  <span className={`tag ${item.reviewed ? 'done' : item.risk}`}>
                    {item.reviewed ? 'Revisado' : item.risk === 'alto' ? 'Alto risco' : item.risk === 'suspeito' ? 'Suspeito' : 'Normal'}
                  </span>
                  <button className="secondary" onClick={() => setSelectedUser(item.user)}>
                    Ver histórico
                  </button>
                  <button className="review" onClick={() => review(item.user)} disabled={item.reviewed}>
                    {item.reviewed ? <Check size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              )) : <p className="notice">Nenhum usuário encontrado.</p>}
            </div>

            {selectedUser && (
              <div className="settings-panel" style={{ marginTop: '24px' }}>
                <div className="panel-title">
                  <div>
                    <h3>Histórico de {selectedUser}</h3>
                    <p>{selectedUserMessages.length} mensagem(ns) registrada(s).</p>
                  </div>
                  <button className="secondary" onClick={() => setSelectedUser('')}>Fechar</button>
                </div>

                <div className="message-list">
                  {selectedUserMessages.map((message) => (
                    <div className="message-row" key={message.id}>
                      <div className="message-info">
                        <b>{message.text}</b>
                        <span>{message.time}</span>
                      </div>
                      <span className={`tag ${message.risk}`}>
                        {message.risk === 'alto' ? 'Alto risco' : message.risk === 'suspeito' ? 'Suspeito' : 'Normal'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rule-note">
              <Wifi size={16} />
              <span>Histórico demonstrativo. Revisões são locais e não bloqueiam usuários no TikTok.</span>
            </div>
          </section>
        ) : (
          <div className="content-grid">
          <section className="panel chat-panel">
            <div className="panel-title">
              <div><h3>Atividade do chat</h3><p>Mensagens recentes e classificação automática</p></div>
              <button className="secondary" onClick={simulate}>+ Simular mensagem</button>
            </div>
            <div className="table-head"><span>USUÁRIO / MENSAGEM</span><span>HORÁRIO</span><span>STATUS</span><span>AÇÃO</span></div>
            <div className="message-list">
              {messages.map((message) => (
                <div className="message-row" key={message.id}>
                  <div className="message-info"><b>{message.user}</b><span>{message.text}</span></div>
                  <time>{message.time}</time>
                  <span className={`tag ${blocked.includes(message.user) ? 'done' : message.risk}`}>
                    {blocked.includes(message.user) ? 'Revisado' : message.risk === 'normal' ? 'Normal' : message.risk === 'alto' ? 'Alto risco' : 'Suspeito'}
                  </span>
                  <button className="review" onClick={() => review(message.user)} disabled={blocked.includes(message.user)}>
                    {blocked.includes(message.user) ? <Check size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="panel settings-panel">
            <div className="panel-title"><div><h3>Regras de moderação</h3><p>Configuração do filtro local</p></div><ShieldCheck size={20} /></div>
            <label className="toggle-line">
              <span><b>Moderação automática</b><small>Classificar mensagens recebidas</small></span>
              <button className={`switch ${enabled ? 'on' : ''}`} onClick={() => setEnabled(!enabled)} aria-label="Ativar moderação"><i /></button>
            </label>
            <div className="field">
              <label>Nível de rigor</label>
              <select value={strict} onChange={(event) => setStrict(event.target.value)}>
                <option>Baixo</option><option>Médio</option><option>Alto</option>
              </select>
            </div>
            <div className="field">
              <label>Palavras e expressões sinalizadas</label>
              <textarea value={terms} onChange={(event) => setTerms(event.target.value)} rows={5} />
              <small>Separe os termos por vírgula.</small>
            </div>
            <button className="primary" onClick={() => setNotice('Regras locais atualizadas nesta sessão.')}>Salvar regras</button>
            {notice && <p className="notice">{notice}</p>}
            <div className="rule-note"><Wifi size={16} /><span>As regras atuais funcionam apenas nesta demonstração e não são salvas em banco de dados.</span></div>
          </section>
          </div>
        )}

        <footer><span>© 2026 $ilvah LIVE Moderator</span><span><span className="footer-dot" /> Ambiente de demonstração</span></footer>
      </section>
    </main>
    </AuthGate>
  );
}
