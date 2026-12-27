const API_URL = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ? 'http://localhost:3000'
  : ''; // Na Vercel as rotas são relativas (rewrites em vercel.json)

export const TOKEN_KEY = 'zengrid_token';
export const SESSAO_EXPIRADA_EVENT = 'zengrid:sessao-expirada';

export const apiFetch = async (endpoint, options = {}) => {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  let response;
  try {
    response = await fetch(`${API_URL}${endpoint}`, { ...options, headers });
  } catch {
    throw new Error('Sem conexão com o servidor. Verifique sua internet.');
  }

  // Token ausente/expirado em rota autenticada: encerra a sessão no app
  // (403 continua sendo "sem permissão" e não desloga)
  const rotaDeLogin = endpoint === '/auth/login' || endpoint === '/auth/google';
  // Só a primeira requisição que falhar dispara o evento (as paralelas encontram o token já removido)
  if (response.status === 401 && token && localStorage.getItem(TOKEN_KEY) === token && !rotaDeLogin && !endpoint.startsWith('/auth/me/senha')) {
    localStorage.removeItem(TOKEN_KEY);
    window.dispatchEvent(new Event(SESSAO_EXPIRADA_EVENT));
  }

  let data = null;
  const contentType = response.headers.get('content-type');

  if (response.status !== 204 && contentType && contentType.includes('application/json')) {
    data = await response.json();
  } else if (response.status !== 204) {
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`Erro ${response.status}: o servidor não retornou JSON.`);
    }
    data = { text };
  }

  if (!response.ok) {
    throw new Error(data?.erro || 'Erro na requisição');
  }

  return data;
};

export const register = (nome, email, senha) => apiFetch('/auth/registro', {
  method: 'POST',
  body: JSON.stringify({ nome, email, senha }),
});

export const login = (email, senha) => apiFetch('/auth/login', {
  method: 'POST',
  body: JSON.stringify({ email, senha }),
});

export const loginWithGoogle = (token) => apiFetch('/auth/google', {
  method: 'POST',
  body: JSON.stringify({ token }),
});

export const getMe = () => apiFetch('/auth/me');
export const updateAvatar = (foto_avatar) => apiFetch('/auth/me/avatar', { method: 'PUT', body: JSON.stringify({ foto_avatar }) });
export const updateEmail = (email) => apiFetch('/auth/me/email', { method: 'PUT', body: JSON.stringify({ email }) });
export const updateSenha = (senha_atual, nova_senha) => apiFetch('/auth/me/senha', { method: 'PUT', body: JSON.stringify({ senha_atual, nova_senha }) });
export const setPrimeiraSenha = (nova_senha) => apiFetch('/auth/me/primeira-senha', { method: 'POST', body: JSON.stringify({ nova_senha }) });

export const getCategorias = () => apiFetch('/categorias');
export const addCategoria = (categoria) => apiFetch('/categorias', { method: 'POST', body: JSON.stringify(categoria) });
export const deleteCategoria = (id) => apiFetch(`/categorias/${id}`, { method: 'DELETE' });
export const getEstatisticas = () => apiFetch('/estatisticas');
export const getTarefas = () => apiFetch('/tarefas');
export const addTarefa = (tarefa) => apiFetch('/tarefas', {
  method: 'POST',
  body: JSON.stringify(tarefa) // tarefa.tags expected to be string array
});
export const updateTarefa = (id, updates) => apiFetch(`/tarefas/${id}`, {
  method: 'PUT',
  body: JSON.stringify(updates)
});
export const deleteTarefa = (id) => apiFetch(`/tarefas/${id}`, {
  method: 'DELETE'
});

export const getHistoricoEstatisticas = (period = 'daily') => apiFetch(`/estatisticas/historico?period=${encodeURIComponent(period)}`);
