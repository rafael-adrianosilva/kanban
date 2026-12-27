import React, { useState, useEffect } from 'react';
import { parseLocalDate } from './utils';

const calcular = (targetDate) => {
  const alvo = parseLocalDate(targetDate);
  if (!alvo) return '';
  const difference = alvo - new Date();
  if (difference <= 0) return 'Acontecendo agora ou já passou';

  const days = Math.floor(difference / (1000 * 60 * 60 * 24));
  const hours = Math.floor((difference / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((difference / 1000 / 60) % 60);
  const seconds = Math.floor((difference / 1000) % 60);

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  // Segundos só quando falta menos de 1 hora
  if (days === 0 && hours === 0) parts.push(`${seconds}s`);
  return parts.join(' ');
};

export default function MeetingTimer({ targetDate, isConcluida }) {
  // O texto é calculado no render; o intervalo só força um novo render por segundo
  const [, setTick] = useState(0);
  const ativo = !isConcluida && !!targetDate;

  useEffect(() => {
    if (!ativo) return;
    const timer = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(timer);
  }, [ativo]);

  const timeLeft = isConcluida ? 'Terminado' : calcular(targetDate);
  if (!timeLeft) return null;

  return (
    <div className="meeting-timer" aria-label={`Tempo para a reunião: ${timeLeft}`}>
      <span aria-hidden="true" style={{ fontSize: '1rem' }}>⏱</span> {timeLeft}
    </div>
  );
}
