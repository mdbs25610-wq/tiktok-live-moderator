'use client';

import { FormEvent, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';

type Props = {
  children: React.ReactNode;
};

export default function AuthGate({ children }: Props) {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [forgotPassword, setForgotPassword] = useState(false);
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setAuthenticated(!!session);
        setRecovery(event === 'PASSWORD_RECOVERY');
        setLoading(false);
      }
    );

    supabase.auth.getSession().then(({ data }) => {
      setAuthenticated(!!data.session);
      setLoading(false);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');

    try {
      if (recovery) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;

        await supabase.auth.signOut();
        setAuthenticated(false);
        setRecovery(false);
        setPassword('');
        setMessage('Senha alterada com sucesso. Entre com sua nova senha.');
      } else if (forgotPassword) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/`,
        });

        if (error) throw error;

        setForgotPassword(false);
        setMessage('Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.');
      } else if (register) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/`,
          },
        });

        if (error) throw error;

        setMessage(
          data.session
            ? 'Cadastro realizado. Acesso liberado.'
            : 'Cadastro realizado. Verifique seu e-mail para confirmar a conta.'
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível concluir a operação.'
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#090e16', color: '#dce4ee' }}>
        Carregando sessão...
      </main>
    );
  }

  if (authenticated && !recovery) return <>{children}</>;

  const title = recovery
    ? 'Redefinir senha'
    : forgotPassword
      ? 'Recuperar acesso'
      : register
        ? 'Criar sua conta'
        : 'Acessar plataforma';

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: '#090e16', color: '#dce4ee' }}>
      <form
        onSubmit={handleSubmit}
        style={{ width: '100%', maxWidth: 420, padding: 32, background: '#111925', border: '1px solid #303949', borderRadius: 14 }}
      >
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <h1 style={{ margin: 0, fontSize: 30 }}>$ilvah</h1>
          <p style={{ color: '#94a3b8', marginTop: 6 }}>LIVE MODERATOR</p>
          <h2 style={{ marginTop: 24 }}>{title}</h2>
          <p style={{ color: '#94a3b8', fontSize: 13 }}>
            {recovery
              ? 'Digite sua nova senha para recuperar o acesso.'
              : forgotPassword
                ? 'Informe seu e-mail para receber o link de recuperação.'
                : 'Entre para acessar seu painel de moderação.'}
          </p>
        </div>

        <label style={{ display: 'block', marginBottom: 7 }}>E-mail</label>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="seu@email.com"
          style={{ width: '100%', boxSizing: 'border-box', padding: 12, marginBottom: 18, borderRadius: 7, border: '1px solid #303949', background: '#0d121a', color: '#fff' }}
        />

        {!forgotPassword && (
          <>
            <label style={{ display: 'block', marginBottom: 7 }}>
              {recovery ? 'Nova senha' : 'Senha'}
            </label>
            <input
              type="password"
              required
              minLength={6}
              autoComplete={recovery || register ? 'new-password' : 'current-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Mínimo de 6 caracteres"
              style={{ width: '100%', boxSizing: 'border-box', padding: 12, marginBottom: 18, borderRadius: 7, border: '1px solid #303949', background: '#0d121a', color: '#fff' }}
            />
          </>
        )}

        {message && (
          <p role="status" style={{ color: '#fbbf24', fontSize: 13, lineHeight: 1.5 }}>
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          style={{ width: '100%', padding: 13, border: 0, borderRadius: 7, background: '#16a36a', color: '#fff', fontWeight: 700, cursor: busy ? 'wait' : 'pointer' }}
        >
          {busy
            ? 'Aguarde...'
            : recovery
              ? 'Salvar nova senha'
              : forgotPassword
                ? 'Enviar link de recuperação'
                : register
                  ? 'Criar conta'
                  : 'Entrar'}
        </button>

        {!recovery && !forgotPassword && !register && (
          <button
            type="button"
            onClick={() => setForgotPassword(true)}
            style={{ width: '100%', marginTop: 12, padding: 10, border: 0, background: 'transparent', color: '#94bfff', cursor: 'pointer' }}
          >
            Esqueci minha senha
          </button>
        )}

        {!recovery && (
          <button
            type="button"
            onClick={() => {
              setForgotPassword(false);
              setRegister(!register);
              setMessage('');
            }}
            style={{ width: '100%', marginTop: 12, padding: 10, border: 0, background: 'transparent', color: '#94bfff', cursor: 'pointer' }}
          >
            {forgotPassword
              ? 'Voltar ao login'
              : register
                ? 'Já tenho conta — entrar'
                : 'Não tenho conta — cadastrar'}
          </button>
        )}
      </form>
    </main>
  );
}
