import { useEffect, useRef } from 'react';

/* Fecha com Esc e prende o foco dentro do diálogo */
export function useDialogo(aberto, onClose) {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });
  useEffect(() => {
    if (!aberto) return;
    const anterior = document.activeElement;
    const el = ref.current;
    const focaveis = () => el ? [...el.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(n => !n.disabled) : [];
    const primeiro = el?.querySelector('[data-autofocus]') || focaveis()[0];
    primeiro?.focus();

    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current(); }
      if (e.key === 'Tab') {
        const lista = focaveis();
        if (lista.length === 0) return;
        const first = lista[0], last = lista[lista.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (anterior && anterior.focus) anterior.focus();
    };
  }, [aberto]);
  return ref;
}
