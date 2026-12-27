import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { login, register, loginWithGoogle, TOKEN_KEY } from './api';
import { auth, googleProvider } from './firebase';
import { signInWithPopup } from 'firebase/auth';

const MotionDiv = motion.div;

const ERROS_GOOGLE = {
  'auth/popup-closed-by-user': 'Login com Google cancelado.',
  'auth/cancelled-popup-request': 'Login com Google cancelado.',
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Permita pop-ups e tente de novo.',
  'auth/network-request-failed': 'Falha de rede. Verifique sua conexão.',
};

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
  </svg>
);

export default function LoginBoard({ onLoginSuccess }) {
  const [isLogin, setIsLogin] = useState(true);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [loading, setLoading] = useState(false);

  const trocarModo = (login) => { setIsLogin(login); setErro(''); };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setErro('');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const idToken = await result.user.getIdToken();
      const data = await loginWithGoogle(idToken);
      localStorage.setItem(TOKEN_KEY, data.token);
      onLoginSuccess();
    } catch (err) {
      console.error(err);
      setErro(ERROS_GOOGLE[err.code] || err.message || 'Falha na autenticação com Google');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErro('');
    try {
      if (!isLogin) await register(nome.trim(), email.trim(), senha);
      const data = await login(email.trim(), senha);
      localStorage.setItem(TOKEN_KEY, data.token);
      onLoginSuccess();
    } catch (err) {
      setErro(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrapper">
      <MotionDiv
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="glass-panel-lite login-card"
      >
        <h1 style={{ marginBottom: '0.5rem', fontWeight: 300, letterSpacing: '2px' }}>ZEN <span style={{ fontWeight: 700 }}>GRID</span></h1>
        <p className="text-secondary" style={{ fontSize: '0.9rem', marginBottom: '1.5rem' }}>Organize suas tarefas pela Matriz de Eisenhower.</p>

        <div className="segmented" role="tablist" aria-label="Acesso" style={{ justifyContent: 'center', marginBottom: '2rem' }}>
          <button type="button" role="tab" aria-selected={isLogin} className={`segmented-btn ${isLogin ? 'active' : ''}`} onClick={() => trocarModo(true)}>Entrar</button>
          <button type="button" role="tab" aria-selected={!isLogin} className={`segmented-btn ${!isLogin ? 'active' : ''}`} onClick={() => trocarModo(false)}>Criar conta</button>
        </div>

        <form onSubmit={handleSubmit} className="form-stack">
          {!isLogin && (
            <input type="text" placeholder="Nome" value={nome} onChange={(e) => setNome(e.target.value)} required maxLength={80} autoComplete="name" aria-label="Nome" style={{ width: '100%' }} />
          )}
          <input type="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" aria-label="E-mail" style={{ width: '100%' }} />
          <input
            type="password"
            placeholder={isLogin ? 'Senha' : 'Senha (mín. 6 caracteres)'}
            value={senha} onChange={(e) => setSenha(e.target.value)} required
            minLength={isLogin ? undefined : 6}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            aria-label="Senha"
            style={{ width: '100%' }}
          />

          {erro && <p role="alert" style={{ color: 'var(--priority-urgent)', fontSize: '0.85rem' }}>{erro}</p>}

          <button type="submit" disabled={loading} className="btn btn-primary" style={{ padding: '1rem', marginTop: '0.5rem' }}>
            {loading ? 'Aguarde...' : isLogin ? 'Entrar' : 'Criar conta'}
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', margin: '0.5rem 0' }}>
            <div style={{ flex: 1, height: '1px', background: 'var(--glass-border-strong)' }}></div>
            <span className="text-secondary" style={{ fontSize: '0.8rem' }}>ou</span>
            <div style={{ flex: 1, height: '1px', background: 'var(--glass-border-strong)' }}></div>
          </div>

          <button type="button" onClick={handleGoogleLogin} disabled={loading} className="btn btn-ghost" style={{ padding: '0.8rem', gap: '10px' }}>
            <GoogleIcon />
            Continuar com Google
          </button>
        </form>
      </MotionDiv>
    </div>
  );
}
