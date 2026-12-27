/* --- Datas ---
 * data_limite é salvo como horário LOCAL no formato "AAAA-MM-DD HH:mm" (ou "AAAA-MM-DD").
 * Nunca usar new Date(string) direto nem timeZone:'UTC' para exibir: isso desloca o dia.
 */
export const parseLocalDate = (valor) => {
  if (!valor || typeof valor !== 'string') return null;
  const m = valor.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (!m) return null;
  const [, a, mes, d, h = '00', min = '00'] = m;
  return new Date(Number(a), Number(mes) - 1, Number(d), Number(h), Number(min));
};

export const temHorario = (valor) => typeof valor === 'string' && /[ T]\d{2}:\d{2}/.test(valor);

export const formatarPrazo = (valor) => {
  const d = parseLocalDate(valor);
  if (!d) return '';
  const data = d.toLocaleDateString('pt-BR');
  return temHorario(valor) ? `${data} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : data;
};

const pad = (n) => String(n).padStart(2, '0');
export const hojeLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// Atrasada = pendente e o dia do prazo já passou (mesma regra do backend)
export const estaAtrasada = (tarefa) =>
  tarefa.status === 'pendente' && !!tarefa.data_limite && tarefa.data_limite.slice(0, 10) < hojeLocal();

// "2026-12-25" -> "25/12" ; "2026-12" -> "12/2026"
export const formatarRotuloGrafico = (valor) => {
  if (typeof valor !== 'string') return valor;
  const dia = valor.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dia) return `${dia[3]}/${dia[2]}`;
  const mes = valor.match(/^(\d{4})-(\d{2})$/);
  if (mes) return `${mes[2]}/${mes[1]}`;
  return valor;
};

/* --- Cores --- */
// Retorna texto escuro ou claro conforme o brilho da cor de fundo (#rrggbb)
export const corTextoContraste = (hex) => {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return '#ffffff';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminancia = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminancia > 0.6 ? '#1e293b' : '#ffffff';
};

/* --- Categorias --- */
export const ehReuniao = (tarefa) => tarefa?.categoria_nome === 'Reunião';

/* --- Aparência (lida do localStorage e aplicada no <body>/<html>) --- */
export const aplicarAparencia = () => {
  const tema = localStorage.getItem('zengrid_tema') || 'theme-original';
  const fonte = localStorage.getItem('zengrid_fonte') || 'font-inter';
  document.body.className = `${tema} ${fonte}`;
};

const CORES_PADRAO = { urgent: '#ef4444', medium: '#f59e0b', low: '#10b981', done: '#0ea5e9' };
export const aplicarCoresQuadrantes = () => {
  Object.entries(CORES_PADRAO).forEach(([k, padrao]) => {
    document.documentElement.style.setProperty(`--priority-${k}`, localStorage.getItem(`zengrid_q_${k}`) || padrao);
  });
};
