import React, { useState, useEffect, useCallback } from 'react';
import { signOut } from 'firebase/auth';
import LavaLamp from './LavaLamp';
import LoginBoard from './LoginBoard';
import GlassDashboard from './GlassDashboard';
import Profile from './Profile';
import { UIHost } from './ui';
import { toast } from './feedback';
import { aplicarAparencia } from './utils';
import { auth } from './firebase';
import { TOKEN_KEY, SESSAO_EXPIRADA_EVENT } from './api';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { Analytics } from '@vercel/analytics/react';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(() => !!localStorage.getItem(TOKEN_KEY));
  const [currentView, setCurrentView] = useState('dashboard'); // 'dashboard' ou 'profile'

  useEffect(() => { aplicarAparencia(); }, []);

  // Logout único: remove só o token (preferências de tema/cores continuam) e sai do Firebase
  const handleLogout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    signOut(auth).catch(() => {});
    setIsAuthenticated(false);
    setCurrentView('dashboard');
  }, []);

  useEffect(() => {
    const onExpirada = () => {
      toast('Sua sessão expirou. Entre novamente.', 'erro');
      handleLogout();
    };
    window.addEventListener(SESSAO_EXPIRADA_EVENT, onExpirada);
    return () => window.removeEventListener(SESSAO_EXPIRADA_EVENT, onExpirada);
  }, [handleLogout]);

  const handleLoginSuccess = () => {
    setIsAuthenticated(true);
    setCurrentView('dashboard');
  };

  return (
    <>
      <SpeedInsights />
      <Analytics />
      <LavaLamp />
      <UIHost />

      {isAuthenticated ? (
        <div className="animate-fade-in">
          {currentView === 'profile' ? (
            <Profile
              onBackToDashboard={() => setCurrentView('dashboard')}
              onLogout={handleLogout}
            />
          ) : (
            <GlassDashboard
              onNavigateToProfile={() => setCurrentView('profile')}
              onLogout={handleLogout}
            />
          )}
        </div>
      ) : (
        <LoginBoard onLoginSuccess={handleLoginSuccess} />
      )}
    </>
  );
}

export default App;
