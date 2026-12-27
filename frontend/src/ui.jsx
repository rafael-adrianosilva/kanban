import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { registrarUI } from './feedback';
import { useDialogo } from './useDialogo';

/* Fundo escuro do modal: fecha ao clicar fora do conteúdo */
export function ModalOverlay({ onClose, children, labelledBy }) {
  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
    >
      {children}
    </div>
  );
}

function ConfirmDialog({ opcoes, onResolve }) {
  const [texto, setTexto] = useState('');
  const cancelar = () => onResolve(false);
  const ref = useDialogo(true, cancelar);
  const precisaTexto = !!opcoes.textoObrigatorio;
  const liberado = !precisaTexto || texto.trim() === opcoes.textoObrigatorio;

  return (
    <ModalOverlay onClose={cancelar} labelledBy="confirm-title">
      <div ref={ref} className="glass-panel modal-box modal-box-sm">
        <h3 id="confirm-title" style={{ marginBottom: '1rem' }}>{opcoes.titulo || 'Tem certeza?'}</h3>
        {opcoes.mensagem && <p className="text-secondary" style={{ marginBottom: '1.5rem' }}>{opcoes.mensagem}</p>}
        {precisaTexto && (
          <form onSubmit={(e) => { e.preventDefault(); if (liberado) onResolve(true); }}>
            <label htmlFor="confirm-text" className="form-label">Digite <strong>{opcoes.textoObrigatorio}</strong> para confirmar</label>
            <input id="confirm-text" data-autofocus value={texto} onChange={(e) => setTexto(e.target.value)} style={{ width: '100%', marginBottom: '1.5rem' }} autoComplete="off" />
          </form>
        )}
        <div className="btn-row">
          <button type="button" className="btn btn-ghost" onClick={cancelar} data-autofocus={precisaTexto ? undefined : true}>Cancelar</button>
          <button type="button" className={`btn ${opcoes.perigo === false ? 'btn-primary' : 'btn-danger'}`} disabled={!liberado} onClick={() => onResolve(true)}>
            {opcoes.confirmarTexto || 'Excluir'}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}

export function UIHost() {
  const [toasts, setToasts] = useState([]);
  const [dialogo, setDialogo] = useState(null);

  useEffect(() => registrarUI(
    (mensagem, tipo) => {
      const id = Date.now() + Math.random();
      setToasts(t => [...t, { id, mensagem, tipo }]);
      setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), tipo === 'erro' ? 5000 : 3000);
    },
    (opcoes) => new Promise(resolve => setDialogo({ opcoes, resolve }))
  ), []);

  const resolver = (valor) => {
    dialogo?.resolve(valor);
    setDialogo(null);
  };

  return (
    <>
      <div className="toast-container" role="status" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={`toast toast-${t.tipo}`}>
            <span>{t.mensagem}</span>
            <button type="button" aria-label="Fechar aviso" onClick={() => setToasts(ts => ts.filter(x => x.id !== t.id))}><X size={14} /></button>
          </div>
        ))}
      </div>
      {dialogo && <ConfirmDialog opcoes={dialogo.opcoes} onResolve={resolver} />}
    </>
  );
}

/* Avatar com fallback para a inicial do nome */
export function UserAvatar({ src, name, size = '48px', borda = 2 }) {
  // Guarda qual src falhou: se o src mudar, a nova imagem é tentada de novo
  const [srcComErro, setSrcComErro] = useState(null);
  const error = srcComErro === src;
  const initial = name ? name.charAt(0).toUpperCase() : '?';
  const base = { width: size, height: size, borderRadius: '50%', border: `${borda}px solid var(--accent-color)`, flexShrink: 0 };

  if (!src || error) {
    return (
      <div aria-hidden="true" style={{ ...base, background: 'var(--accent-color)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: `calc(${size} / 2)`, fontWeight: 700 }}>
        {initial}
      </div>
    );
  }
  return <img src={src} alt={name ? `Avatar de ${name}` : 'Avatar'} onError={() => setSrcComErro(src)} style={{ ...base, objectFit: 'cover', background: 'rgba(255,255,255,0.8)' }} />;
}
