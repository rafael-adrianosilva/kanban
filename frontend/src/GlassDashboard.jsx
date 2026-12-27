import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    getEstatisticas, getTarefas, getMe, updateTarefa, addTarefa, deleteTarefa,
    getCategorias, addCategoria, deleteCategoria, updateEmail, updateSenha, setPrimeiraSenha,
    getHistoricoEstatisticas
} from './api';
import EisenhowerMatrix from './EisenhowerMatrix';
import TaskEditModal from './TaskEditModal';
import MeetingTimer from './MeetingTimer';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Filter, Home, CheckSquare, Layers, Settings, Plus, Clock,
    Trash2, Edit3, Check, Save, Palette, Mail, Lock, LogOut, BarChart2,
    Menu, X, AlertTriangle
} from 'lucide-react';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import { UserAvatar, ModalOverlay } from './ui';
import { useDialogo } from './useDialogo';
import { toast, toastErro, confirmarExclusaoTarefa } from './feedback';
import { formatarPrazo, estaAtrasada, ehReuniao, formatarRotuloGrafico, aplicarAparencia, aplicarCoresQuadrantes } from './utils';

const MotionDiv = motion.div;

const NOMES_SISTEMA = ['Casa', 'Estudos', 'Pessoal', 'Trabalho', 'Reunião'];
const ehCategoriaSistema = (c) => (c.sistema !== undefined ? c.sistema : NOMES_SISTEMA.includes(c.nome));

const enriquecerTarefas = (tasks, cats) => (tasks || []).map(t => {
    const cat = cats.find(c => String(c.id) === String(t.categoria_id));
    return { ...t, categoria_nome: cat ? cat.nome : null, categoria_cor: cat ? cat.cor : null };
});

// Busca inicial completa (não mexe em estado)
const buscarTudo = () => Promise.all([getEstatisticas(), getTarefas(), getMe(), getCategorias()]);

/* --- COMPONENTES AUXILIARES --- */

const StatBox = ({ title, value, color }) => (
  <div className="glass-panel-lite stat-box" style={{ borderTop: `4px solid ${color}` }}>
    <h4 className="stat-box-title">{title}</h4>
    <span className="stat-box-value">{value}</span>
  </div>
);

const SidebarItem = ({ icon, label, active, onClick }) => {
  const Icon = icon;
  return (
    <button type="button" onClick={onClick} className={`sidebar-item ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}>
        <Icon size={20} aria-hidden="true" />
        <span>{label}</span>
    </button>
  );
};

/* --- VIEWS --- */

// 1. Dashboard View (Matriz)
const DashboardView = ({ estatisticas, perfil, tarefas, categorias, refresh, setTarefaEditando, filtroPesquisa, setFiltroPesquisa, filtroCategoria, setFiltroCategoria, animacoesAtivas }) => {
    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return 'Bom dia';
        if (hour < 18) return 'Boa tarde';
        return 'Boa noite';
    };

    const termo = filtroPesquisa.trim().toLowerCase();
    const tarefasFiltradas = tarefas.filter(t => {
        const matchCategoria = filtroCategoria === 'todas' || String(t.categoria_id) === String(filtroCategoria);
        if (!matchCategoria) return false;
        if (!termo) return true;
        return (t.titulo || '').toLowerCase().includes(termo)
            || (t.descricao || '').toLowerCase().includes(termo)
            || (t.tags || []).some(tg => tg.toLowerCase().includes(termo));
    });

    const primeiroNome = perfil?.nome?.split(' ')[0];

    return (
        <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <header style={{ marginBottom: '2rem' }}>
                <h1 className="page-greeting">{getGreeting()}{primeiroNome && <>, <span style={{ fontWeight: 700 }}>{primeiroNome}</span></>}.</h1>
                <p className="text-secondary" style={{ fontSize: '1rem', marginTop: '0.5rem' }}>Veja como estão suas tarefas hoje.</p>
            </header>

            <div className="stats-grid">
                <StatBox title="Tarefas Totais" value={estatisticas.total || 0} color="var(--accent-color)" />
                <StatBox title="Concluídas (7 dias)" value={estatisticas.concluidas7Dias || 0} color="var(--priority-medium)" />
                <StatBox title="Concluídas Hoje" value={estatisticas.concluidasHoje || 0} color="var(--priority-low)" />
                <StatBox title="Atrasos" value={estatisticas.atrasadas || 0} color="var(--priority-urgent)" />
            </div>

            <div className="filter-bar">
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flex: '1 1 300px' }}>
                    <Filter size={20} color="var(--text-secondary)" aria-hidden="true" />
                    <input
                        type="search" placeholder="Pesquisar por título, descrição ou tag..." value={filtroPesquisa}
                        onChange={(e) => setFiltroPesquisa(e.target.value)}
                        aria-label="Pesquisar tarefas"
                        className="input-bare"
                    />
                </div>
                <div className="desktop-only filter-divider" />
                <select
                    value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}
                    aria-label="Filtrar por categoria"
                    className="input-bare" style={{ cursor: 'pointer', flex: '1 1 150px' }}
                >
                    <option value="todas">Todas as Categorias</option>
                    {categorias.map(c => (
                        <option key={c.id} value={c.id}>{c.nome}</option>
                    ))}
                </select>
            </div>

            <EisenhowerMatrix tarefas={tarefasFiltradas} onUpdate={refresh} onEditTask={setTarefaEditando} animacoesAtivas={animacoesAtivas} />
        </MotionDiv>
    );
};

// 2. Minhas Tarefas View (Lista Linear Colorida)
const TasksView = ({ tarefas, onUpdate, onEdit }) => {
    const getColor = (task) => {
        if (task.status === 'concluida') return 'var(--priority-done)';
        if (task.prioridade === 'urgente') return 'var(--priority-urgent)';
        if (task.prioridade === 'media') return 'var(--priority-medium)';
        if (task.prioridade === 'baixa') return 'var(--priority-low)';
        return 'var(--text-secondary)';
    };

    const getLabel = (task) => {
        if (task.status === 'concluida') return 'Concluída';
        if (task.prioridade === 'urgente') return 'Fazer Agora';
        if (task.prioridade === 'media') return 'Agendar / Focar';
        if (task.prioridade === 'baixa') return 'Delegar / Depois';
        return '';
    };

    const alternarStatus = async (t) => {
        try {
            await updateTarefa(t.id, { status: t.status === 'concluida' ? 'pendente' : 'concluida' });
            onUpdate();
        } catch (err) { toastErro(err, 'Erro ao atualizar a tarefa'); }
    };

    const excluir = async (t) => {
        if (!(await confirmarExclusaoTarefa(t))) return;
        try {
            await deleteTarefa(t.id);
            toast('Tarefa excluída');
            onUpdate();
        } catch (err) { toastErro(err, 'Erro ao excluir a tarefa'); }
    };

    // Cópia ordenada (não altera o estado): mais recentes primeiro
    const ordenadas = [...tarefas].sort((a, b) => (b.criado_em || '').localeCompare(a.criado_em || ''));

    return (
        <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <h2 className="page-title">Minhas <span style={{ fontWeight: 700 }}>Tarefas</span></h2>
            {ordenadas.length === 0 ? (
                <div className="glass-panel-lite empty-state">
                    <p>Você ainda não tem tarefas.</p>
                    <p className="text-secondary">Use o botão <strong>+</strong> no canto da tela para criar a primeira.</p>
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {ordenadas.map(t => {
                        const atrasada = estaAtrasada(t);
                        const reuniaoConcluida = ehReuniao(t) && t.status === 'concluida';
                        return (
                            <div key={t.id} className="glass-panel-lite task-row" style={{ borderLeft: `6px solid ${getColor(t)}`, opacity: t.status === 'concluida' ? 0.75 : 1 }}>
                                <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                                    <h4 className="task-title" style={{ fontSize: '1.1rem', textDecoration: t.status === 'concluida' ? 'line-through' : 'none' }}>{t.titulo}</h4>
                                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                        <span className="task-status-label" style={{ color: getColor(t) }}>{getLabel(t)}</span>
                                        {t.categoria_nome && <span className="text-secondary" style={{ fontSize: '0.75rem' }}>{t.categoria_nome}</span>}
                                        {t.data_limite && (
                                            <span className={`task-date ${atrasada ? 'task-date-late' : ''}`}>
                                                <Clock size={12} aria-hidden="true" /> {formatarPrazo(t.data_limite)}
                                            </span>
                                        )}
                                        {atrasada && <span className="late-badge"><AlertTriangle size={11} aria-hidden="true" /> Atrasada</span>}
                                        {ehReuniao(t) && t.data_limite && <MeetingTimer targetDate={t.data_limite} isConcluida={t.status === 'concluida'} />}
                                    </div>
                                </div>
                                {!reuniaoConcluida && (
                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                                        <button onClick={() => alternarStatus(t)} className={`round-btn round-btn-lg ${t.status === 'concluida' ? 'round-btn-success' : ''}`} title={t.status === 'concluida' ? 'Reabrir' : 'Concluir'} aria-label={t.status === 'concluida' ? `Reabrir "${t.titulo}"` : `Concluir "${t.titulo}"`}><Check size={18} /></button>
                                        <button onClick={() => onEdit(t)} className="round-btn round-btn-lg" title="Editar" aria-label={`Editar "${t.titulo}"`}><Edit3 size={18} /></button>
                                        <button onClick={() => excluir(t)} className="round-btn round-btn-lg round-btn-danger" title="Excluir" aria-label={`Excluir "${t.titulo}"`}><Trash2 size={18} /></button>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </MotionDiv>
    );
};

// 3. Categorias View
const CategoriesView = ({ categorias, setCategorias, loadCategories, onCategoriasAlteradas, setFiltroCategoria, setActiveView }) => {
    const [novoNome, setNovoNome] = useState('');
    const [novaCor, setNovaCor] = useState('#0ea5e9');
    const [catParaExcluir, setCatParaExcluir] = useState(null);
    const [naoPerguntarNovamente, setNaoPerguntarNovamente] = useState(localStorage.getItem('zengrid_skip_cat_confirm') === 'true');
    const fecharModal = useCallback(() => setCatParaExcluir(null), []);
    const modalRef = useDialogo(!!catParaExcluir, fecharModal);

    const handleAdd = async (e) => {
        e.preventDefault();
        const nome = novoNome.trim();
        if (!nome) return;
        if (categorias.some(c => c.nome.toLocaleLowerCase('pt-BR') === nome.toLocaleLowerCase('pt-BR'))) {
            toast(`A categoria "${nome}" já existe.`, 'erro');
            return;
        }

        // Atualização otimista
        const tempId = `temp-${Date.now()}`;
        const oldCats = categorias;
        setCategorias([...categorias, { id: tempId, nome, cor: novaCor, temp: true, sistema: false }]);
        setNovoNome('');

        try {
            await addCategoria({ nome, cor: novaCor });
            await loadCategories();
            toast('Categoria criada');
        } catch (err) {
            setCategorias(oldCats);
            toastErro(err, 'Erro ao adicionar categoria');
        }
    };

    const confirmDelete = async (id) => {
        const oldCats = categorias;
        setCategorias(categorias.filter(c => c.id !== id));
        setCatParaExcluir(null);

        try {
            await deleteCategoria(id);
            await loadCategories();
            onCategoriasAlteradas();
            toast('Categoria excluída');
        } catch (err) {
            setCategorias(oldCats);
            toastErro(err, 'Erro ao excluir categoria');
        }
    };

    const handleDeleteClick = (cat) => {
        if (naoPerguntarNovamente) confirmDelete(cat.id);
        else setCatParaExcluir(cat);
    };

    const toggleSkipConfirm = (val) => {
        setNaoPerguntarNovamente(val);
        localStorage.setItem('zengrid_skip_cat_confirm', val);
    };

    return (
        <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <h2 className="page-title">Gerenciar <span style={{ fontWeight: 700 }}>Categorias</span></h2>

            <form onSubmit={handleAdd} className="glass-panel-lite" style={{ padding: '2rem', marginBottom: '3rem', display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ flex: 2, minWidth: '200px' }}>
                    <label htmlFor="cat-nome" className="form-label">Nome da Categoria</label>
                    <input id="cat-nome" type="text" value={novoNome} onChange={(e) => setNovoNome(e.target.value)} placeholder="Ex: Projetos X" required maxLength={40} style={{ width: '100%' }} />
                </div>
                <div style={{ flex: 1, minWidth: '100px' }}>
                    <label htmlFor="cat-cor" className="form-label">Cor de Destaque</label>
                    <input id="cat-cor" type="color" value={novaCor} onChange={(e) => setNovaCor(e.target.value)} style={{ width: '100%', height: '52px', padding: '4px', cursor: 'pointer' }} />
                </div>
                <button type="submit" className="btn btn-primary" style={{ padding: '1rem 2rem' }}>Adicionar</button>
            </form>

            <div className="cards-grid">
                {categorias.map(c => (
                    <div key={c.id} className="glass-panel-lite category-card" style={{ opacity: c.temp ? 0.6 : 1 }}>
                        <button
                            type="button"
                            className="category-card-main"
                            onClick={() => { setFiltroCategoria(c.id); setActiveView('dashboard'); }}
                            title={`Ver tarefas de ${c.nome}`}
                        >
                            <span className="dot" style={{ width: 20, height: 20, background: c.cor }} />
                            <span className="category-label" style={{ fontWeight: 600 }}>{c.nome}</span>
                            {ehCategoriaSistema(c) && <span className="system-badge">Sistema</span>}
                        </button>
                        {!ehCategoriaSistema(c) && !c.temp && (
                            <button onClick={() => handleDeleteClick(c)} className="icon-btn icon-btn-danger" aria-label={`Excluir categoria ${c.nome}`}>
                                <Trash2 size={18} />
                            </button>
                        )}
                    </div>
                ))}
            </div>

            {catParaExcluir && (
                <ModalOverlay onClose={fecharModal} labelledBy="del-cat-title">
                    <MotionDiv ref={modalRef} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="glass-panel modal-box modal-box-sm" style={{ textAlign: 'center' }}>
                        <h3 id="del-cat-title" style={{ marginBottom: '1rem' }}>Excluir Categoria?</h3>
                        <p className="text-secondary" style={{ marginBottom: '1.5rem' }}>Isso removerá a categoria "<strong>{catParaExcluir.nome}</strong>". As tarefas vinculadas a ela não serão excluídas, apenas ficarão sem categoria.</p>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '2rem', justifyContent: 'center' }}>
                            <input type="checkbox" id="skipConfirm" checked={naoPerguntarNovamente} onChange={(e) => toggleSkipConfirm(e.target.checked)} style={{ cursor: 'pointer' }} />
                            <label htmlFor="skipConfirm" style={{ fontSize: '0.85rem', cursor: 'pointer' }}>Não perguntar novamente</label>
                        </div>

                        <div className="btn-row">
                            <button onClick={fecharModal} className="btn btn-ghost" data-autofocus>Cancelar</button>
                            <button onClick={() => confirmDelete(catParaExcluir.id)} className="btn btn-danger">Excluir</button>
                        </div>
                    </MotionDiv>
                </ModalOverlay>
            )}
        </MotionDiv>
    );
};

// 5. Gráficos View
const PERIODOS = [
    { id: 'semana', label: 'Semana' },
    { id: 'mes', label: 'Mês' },
    { id: 'ano', label: 'Ano' },
];

const ChartsView = () => {
    const [dados, setDados] = useState([]);
    const [periodo, setPeriodo] = useState('semana');
    const chartColor = localStorage.getItem('zengrid_chart_color') || 'var(--accent-color)';
    const chartStyle = localStorage.getItem('zengrid_chart_style') || 'column';

    const [loading, setLoading] = useState(true);
    const [erro, setErro] = useState(null);

    useEffect(() => {
        let ativo = true;
        getHistoricoEstatisticas(periodo === 'ano' ? 'monthly' : 'daily')
            .then(res => { if (ativo) { setDados(res || []); setErro(null); } })
            .catch(() => { if (ativo) setErro('Não foi possível carregar os dados.'); })
            .finally(() => { if (ativo) setLoading(false); });
        return () => { ativo = false; };
    }, [periodo]);

    const dataFiltrada = periodo === 'semana' ? dados.slice(-7) : dados;
    const semDados = dataFiltrada.every(d => !d.registradas && !d.concluidas && !d.atrasadas);
    const horizontal = chartStyle === 'bar';
    const raio = horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0];

    return (
        <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <h2 className="page-title">Análise de <span style={{ fontWeight: 700 }}>Produtividade</span></h2>

            <div className="glass-panel-lite chart-panel">
                <div className="segmented" role="tablist" aria-label="Período">
                    {PERIODOS.map(p => (
                        <button
                            key={p.id}
                            role="tab"
                            aria-selected={periodo === p.id}
                            onClick={() => { if (p.id !== periodo) { setLoading(true); setPeriodo(p.id); } }}
                            className={`segmented-btn ${periodo === p.id ? 'active' : ''}`}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>

                {loading ? (
                    <div className="chart-placeholder">Carregando dados...</div>
                ) : erro ? (
                    <div className="chart-placeholder" style={{ color: 'var(--priority-urgent)' }}>{erro}</div>
                ) : dataFiltrada.length === 0 || semDados ? (
                    <div className="chart-placeholder">Sem dados para o período selecionado.</div>
                ) : (
                    <div style={{ width: '100%', height: horizontal ? Math.max(400, dataFiltrada.length * 28) : 400 }}>
                        <ResponsiveContainer>
                            <BarChart data={dataFiltrada} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 20, right: 20, left: 0, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={horizontal} horizontal={!horizontal} stroke="var(--glass-border)" />
                                {horizontal
                                    ? <YAxis dataKey="data" type="category" stroke="var(--text-secondary)" tickFormatter={formatarRotuloGrafico} width={60} />
                                    : <XAxis dataKey="data" stroke="var(--text-secondary)" tickFormatter={formatarRotuloGrafico} minTickGap={10} />}
                                {horizontal
                                    ? <XAxis type="number" stroke="var(--text-secondary)" allowDecimals={false} />
                                    : <YAxis stroke="var(--text-secondary)" allowDecimals={false} />}
                                <Tooltip
                                    labelFormatter={formatarRotuloGrafico}
                                    contentStyle={{ background: 'var(--surface-solid)', border: '1px solid var(--glass-border)', borderRadius: '12px', color: 'var(--text-primary)' }}
                                    itemStyle={{ color: 'var(--text-primary)' }}
                                    cursor={{ fill: 'rgba(148, 163, 184, 0.15)' }}
                                />
                                <Legend />
                                <Bar dataKey="registradas" name="Registradas" fill={chartColor} radius={raio} />
                                <Bar dataKey="concluidas" name="Concluídas" fill="var(--priority-low)" radius={raio} />
                                <Bar dataKey="atrasadas" name="Atrasadas" fill="var(--priority-urgent)" radius={raio} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </div>
        </MotionDiv>
    );
};

// 4. Configurações View
const TEMAS = [
    { id: 'theme-original', label: 'Original' },
    { id: 'theme-dark', label: 'Dark' },
    { id: 'theme-nature', label: 'Natureza' },
    { id: 'theme-sakura', label: 'Sakura' },
];

const FONTES = [
    { id: 'font-inter', label: 'Inter', font: 'Inter' },
    { id: 'font-outfit', label: 'Outfit', font: 'Outfit' },
    { id: 'font-poppins', label: 'Poppins', font: 'Poppins' },
    { id: 'font-montserrat', label: 'Montserrat', font: 'Montserrat' },
    { id: 'font-playfair', label: 'Playfair', font: 'Playfair Display' },
    { id: 'font-mono', label: 'Fira Code', font: 'Fira Code' }
];

const PALETAS = [
    { name: 'Padrão', colors: ['#ef4444', '#f59e0b', '#10b981', '#0ea5e9'] },
    { name: 'Neon', colors: ['#ff006e', '#fb5607', '#06d6a0', '#3a86ff'] },
    { name: 'Pastel', colors: ['#e07a5f', '#f2cc8f', '#81b29a', '#3d405b'] },
    { name: 'Oceano', colors: ['#d62828', '#f77f00', '#2a9d8f', '#264653'] },
    { name: 'Roxo', colors: ['#e63946', '#a855f7', '#22d3ee', '#6366f1'] },
];

const SettingsView = ({ perfil, onLogout, animacoesQuadrantes, applyAnimacoes, onUpdateProfile }) => {
    const [email, setEmail] = useState(perfil?.email || '');
    const [senhaAtual, setSenhaAtual] = useState('');
    const [novaSenha, setNovaSenha] = useState('');
    const [tema, setTema] = useState(localStorage.getItem('zengrid_tema') || 'theme-original');
    const [fonte, setFonte] = useState(localStorage.getItem('zengrid_fonte') || 'font-inter');

    const [chartColor, setChartColor] = useState(localStorage.getItem('zengrid_chart_color') || '#0ea5e9');
    const [chartStyle, setChartStyle] = useState(localStorage.getItem('zengrid_chart_style') || 'column');

    const [cores, setCores] = useState({
        urgent: localStorage.getItem('zengrid_q_urgent') || '#ef4444',
        medium: localStorage.getItem('zengrid_q_medium') || '#f59e0b',
        low: localStorage.getItem('zengrid_q_low') || '#10b981',
        done: localStorage.getItem('zengrid_q_done') || '#0ea5e9',
    });

    // Atualiza o campo quando o e-mail do perfil muda (sem setState em useEffect)
    const [emailOrigem, setEmailOrigem] = useState(perfil?.email);
    if (emailOrigem !== perfil?.email) {
        setEmailOrigem(perfil?.email);
        setEmail(perfil?.email || '');
    }

    const handleUpdateEmail = async (e) => {
        e.preventDefault();
        if (email.trim().toLowerCase() === (perfil?.email || '').toLowerCase()) {
            toast('Esse já é o seu e-mail atual.', 'erro');
            return;
        }
        try {
            await updateEmail(email);
            toast('E-mail atualizado!');
            if (onUpdateProfile) onUpdateProfile();
        } catch (err) { toastErro(err, 'Falha ao atualizar e-mail'); }
    };

    const handleUpdateSenha = async (e) => {
        e.preventDefault();
        try {
            await updateSenha(senhaAtual, novaSenha);
            toast('Senha alterada!');
            setSenhaAtual(''); setNovaSenha('');
        } catch (err) { toastErro(err, 'Falha ao alterar a senha'); }
    };

    const handleCreatePrimeiraSenha = async (e) => {
        e.preventDefault();
        try {
            await setPrimeiraSenha(novaSenha);
            toast('Senha criada com sucesso!');
            setNovaSenha('');
            if (onUpdateProfile) onUpdateProfile();
        } catch (err) { toastErro(err, 'Falha ao criar a senha'); }
    };

    const applyTheme = (t) => {
        setTema(t);
        localStorage.setItem('zengrid_tema', t);
        aplicarAparencia();
    };

    const applyFont = (f) => {
        setFonte(f);
        localStorage.setItem('zengrid_fonte', f);
        aplicarAparencia();
    };

    const applyChartColor = (c) => { setChartColor(c); localStorage.setItem('zengrid_chart_color', c); };
    const applyChartStyle = (s) => { setChartStyle(s); localStorage.setItem('zengrid_chart_style', s); };

    const applyQuadrantColor = (key, color) => {
        localStorage.setItem(`zengrid_q_${key}`, color);
        aplicarCoresQuadrantes();
        setCores(c => ({ ...c, [key]: color }));
    };

    const quadrantesCores = [
        { key: 'urgent', label: 'Fazer Agora', icon: '🔥' },
        { key: 'medium', label: 'Agendar', icon: '📅' },
        { key: 'low', label: 'Delegar', icon: '📋' },
        { key: 'done', label: 'Concluídas', icon: '✅' },
    ];

    return (
        <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <h2 className="page-title">Configurações do <span style={{ fontWeight: 700 }}>Sistema</span></h2>

            <div className="settings-grid">
                {/* Aparência */}
                <div className="glass-panel-lite" style={{ padding: '2rem' }}>
                    <h3 className="section-title"><Palette size={20} aria-hidden="true" /> Personalização</h3>

                    <div style={{ marginBottom: '2rem' }}>
                        <p className="settings-label">Tema Visual</p>
                        <div className="option-grid">
                            {TEMAS.map(t => (
                                <button key={t.id} onClick={() => applyTheme(t.id)} className={`option-btn ${tema === t.id ? 'active-solid' : ''}`} aria-pressed={tema === t.id}>
                                    {t.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div style={{ marginBottom: '2rem' }}>
                        <p className="settings-label">Gráficos: Estilo e Cor</p>
                        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                            <button onClick={() => applyChartStyle('column')} className={`option-btn ${chartStyle === 'column' ? 'active' : ''}`} style={{ flex: 1 }} aria-pressed={chartStyle === 'column'}>Colunas</button>
                            <button onClick={() => applyChartStyle('bar')} className={`option-btn ${chartStyle === 'bar' ? 'active' : ''}`} style={{ flex: 1 }} aria-pressed={chartStyle === 'bar'}>Barras</button>
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            {['#0ea5e9', '#10b981', '#f59e0b', '#ec4899'].map(c => (
                                <button
                                    key={c}
                                    onClick={() => applyChartColor(c)}
                                    className={`color-swatch ${chartColor === c ? 'selected' : ''}`}
                                    style={{ background: c }}
                                    aria-label={`Cor do gráfico ${c}`}
                                    aria-pressed={chartColor === c}
                                />
                            ))}
                        </div>
                    </div>

                    <div>
                        <p className="settings-label">Fonte do Sistema</p>
                        <div className="option-grid">
                            {FONTES.map(f => (
                                <button key={f.id} onClick={() => applyFont(f.id)} className={`option-btn ${fonte === f.id ? 'active' : ''}`} style={{ fontFamily: f.font }} aria-pressed={fonte === f.id}>
                                    {f.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div style={{ marginTop: '2rem' }}>
                        <p className="settings-label">Cores dos Quadrantes</p>

                        <div className="option-grid" style={{ marginBottom: '1.5rem' }}>
                            {quadrantesCores.map(q => {
                                const valor = cores[q.key];
                                return (
                                    <label key={q.key} className="quadrant-color-card" style={{ '--qc': valor }}>
                                        <span className="quadrant-color-dot" />
                                        <span style={{ fontSize: '0.75rem', fontWeight: 600, textAlign: 'center', lineHeight: '1.2' }}>
                                            {q.icon} {q.label}
                                        </span>
                                        <input
                                            type="color" value={valor}
                                            onChange={(e) => applyQuadrantColor(q.key, e.target.value)}
                                            aria-label={`Cor do quadrante ${q.label}`}
                                            className="quadrant-color-input"
                                        />
                                    </label>
                                );
                            })}
                        </div>

                        <p className="settings-label" style={{ fontSize: '0.8rem' }}>Paletas Prontas</p>
                        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                            {PALETAS.map(p => (
                                <button
                                    key={p.name}
                                    onClick={() => {
                                        applyQuadrantColor('urgent', p.colors[0]);
                                        applyQuadrantColor('medium', p.colors[1]);
                                        applyQuadrantColor('low', p.colors[2]);
                                        applyQuadrantColor('done', p.colors[3]);
                                    }}
                                    title={p.name}
                                    className="palette-btn"
                                >
                                    {p.colors.map((c, i) => (
                                        <span key={i} className="dot" style={{ width: 14, height: 14, background: c }} />
                                    ))}
                                    <span style={{ fontSize: '0.7rem', marginLeft: '6px', color: 'var(--text-secondary)', fontWeight: 500 }}>{p.name}</span>
                                </button>
                            ))}
                        </div>

                        <button
                            type="button"
                            role="switch"
                            aria-checked={animacoesQuadrantes}
                            onClick={() => applyAnimacoes(!animacoesQuadrantes)}
                            className={`switch-row ${animacoesQuadrantes ? 'on' : ''}`}
                        >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <span aria-hidden="true" style={{ fontSize: '1.1rem' }}>✨</span>
                                <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>Animações de Brilho</span>
                            </span>
                            <span className="switch-track"><span className="switch-thumb" /></span>
                        </button>
                    </div>
                </div>

                {/* Segurança */}
                <div className="glass-panel-lite" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                    <div>
                        <h3 className="section-title"><Mail size={20} aria-hidden="true" /> Alterar E-mail</h3>
                        <form onSubmit={handleUpdateEmail} style={{ display: 'flex', gap: '0.5rem' }}>
                            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required aria-label="Novo e-mail" style={{ flex: 1, minWidth: 0 }} />
                            <button type="submit" className="btn btn-primary" style={{ padding: '0 1.5rem' }} aria-label="Salvar e-mail"><Save size={20} /></button>
                        </form>
                    </div>

                    <div style={{ borderTop: '1px solid var(--glass-border)', paddingTop: '2rem' }}>
                        {perfil?.googleUser && !perfil?.temSenha ? (
                            <>
                                <h3 className="section-title"><Lock size={20} aria-hidden="true" /> Criar uma Senha</h3>
                                <p className="text-secondary" style={{ fontSize: '0.8rem', marginBottom: '1rem' }}>
                                    Como você entrou pelo Google, você pode criar uma senha para acessar sua conta diretamente.
                                </p>
                                <form onSubmit={handleCreatePrimeiraSenha} className="form-stack">
                                    <input type="password" placeholder="Nova senha (mín. 6 caracteres)" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} required minLength={6} autoComplete="new-password" aria-label="Nova senha" />
                                    <button type="submit" className="btn btn-contrast">Criar Senha</button>
                                </form>
                            </>
                        ) : perfil?.temSenha ? (
                            <>
                                <h3 className="section-title"><Lock size={20} aria-hidden="true" /> Alterar Senha</h3>
                                <form onSubmit={handleUpdateSenha} className="form-stack">
                                    <input type="password" placeholder="Senha atual" value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} required autoComplete="current-password" aria-label="Senha atual" />
                                    <input type="password" placeholder="Nova senha (mín. 6 caracteres)" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} required minLength={6} autoComplete="new-password" aria-label="Nova senha" />
                                    <button type="submit" className="btn btn-contrast">Trocar Senha</button>
                                </form>
                            </>
                        ) : (
                            <p className="text-secondary" style={{ fontSize: '0.8rem' }}>Configurações de segurança não aplicáveis.</p>
                        )}
                    </div>

                    <div style={{ marginTop: 'auto' }}>
                        <button onClick={onLogout} className="btn btn-danger-outline" style={{ width: '100%' }}>
                            <LogOut size={20} aria-hidden="true" /> Encerrar Sessão
                        </button>
                    </div>
                </div>
            </div>
        </MotionDiv>
    );
};

/* --- MAIN DASHBOARD COMPONENT --- */

export default function GlassDashboard({ onNavigateToProfile, onLogout }) {
  const [activeView, setActiveView] = useState('dashboard');
  const [estatisticas, setEstatisticas] = useState({ total: 0, concluidasHoje: 0, atrasadas: 0, concluidas7Dias: 0 });
  const [tarefas, setTarefas] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [perfil, setPerfil] = useState(null);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [erroCarga, setErroCarga] = useState(null);

  const [filtroCategoria, setFiltroCategoria] = useState('todas');
  const [filtroPesquisa, setFiltroPesquisa] = useState('');

  const [tarefaEditando, setTarefaEditando] = useState(null);
  const [isNewTaskModalOpen, setIsNewTaskModalOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [animacoesQuadrantes, setAnimacoesQuadrantes] = useState(localStorage.getItem('zengrid_anim_quad') === 'true');

  // Mantém as categorias atuais acessíveis em callbacks sem recriá-los
  const categoriasRef = useRef(categorias);
  useEffect(() => { categoriasRef.current = categorias; }, [categorias]);

  const applyAnimacoes = (val) => {
    setAnimacoesQuadrantes(val);
    localStorage.setItem('zengrid_anim_quad', val);
  };

  const loadCategories = useCallback(async () => {
    try {
      const cats = await getCategorias();
      setCategorias(cats);
      categoriasRef.current = cats;
      return cats;
    } catch (e) { console.error('Erro ao carregar categorias:', e); return categoriasRef.current; }
  }, []);

  const loadProfile = useCallback(async () => {
    try {
      setPerfil(await getMe());
    } catch (e) { console.error('Erro ao carregar perfil:', e); }
  }, []);

  // Atualização leve após ações em tarefas: só estatísticas + tarefas
  const refresh = useCallback(async () => {
    try {
      const [stats, tasks] = await Promise.all([getEstatisticas(), getTarefas()]);
      setEstatisticas(stats);
      setTarefas(enriquecerTarefas(tasks, categoriasRef.current));
    } catch (e) { console.error(e); }
  }, []);

  // Busca tudo (sem tocar no estado) e depois aplica: assim o useEffect inicial
  // só dispara a requisição, e o setState acontece no callback da Promise.
  const aplicarDados = useCallback(([stats, tasks, dataPerfil, cats]) => {
    setEstatisticas(stats);
    setPerfil(dataPerfil);
    setCategorias(cats);
    categoriasRef.current = cats;
    setTarefas(enriquecerTarefas(tasks, cats));
    setErroCarga(null);
  }, []);

  const aplicarErro = useCallback((e) => {
    console.error(e);
    setErroCarga(e.message || 'Não foi possível carregar seus dados.');
  }, []);

  const loadData = useCallback(() => {
    buscarTudo().then(aplicarDados, aplicarErro);
  }, [aplicarDados, aplicarErro]);

  useEffect(() => {
    aplicarAparencia();
    aplicarCoresQuadrantes();
    let ativo = true;
    buscarTudo()
      .then(d => { if (ativo) aplicarDados(d); }, e => { if (ativo) aplicarErro(e); })
      .finally(() => { if (ativo) setIsInitialLoad(false); });
    return () => { ativo = false; };
  }, [aplicarDados, aplicarErro]);

  // Fecha o menu lateral com Esc no mobile
  useEffect(() => {
    if (!isSidebarOpen) return;
    const onKey = (e) => { if (e.key === 'Escape') setIsSidebarOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isSidebarOpen]);

  const handleSaveModal = async (taskData) => {
    try {
        if (taskData.id) {
            await updateTarefa(taskData.id, taskData);
            toast('Tarefa atualizada');
        } else {
            if (!taskData.titulo) {
                toast('O título da tarefa é obrigatório', 'erro');
                return;
            }
            await addTarefa(taskData);
            toast('Tarefa criada');
        }
        setTarefaEditando(null);
        setIsNewTaskModalOpen(false);
        refresh();
    } catch (err) {
        toastErro(err, 'Erro ao salvar tarefa');
    }
  };

  const fecharEdicao = useCallback(() => setTarefaEditando(null), []);
  const fecharNova = useCallback(() => setIsNewTaskModalOpen(false), []);

  const irPara = (view) => { setActiveView(view); setIsSidebarOpen(false); };

  if (isInitialLoad) return <div className="loading-screen" role="status">Carregando suas tarefas...</div>;

  return (
    <div className="dashboard-container">

        {tarefaEditando && <TaskEditModal tarefa={tarefaEditando} categorias={categorias} onClose={fecharEdicao} onSave={handleSaveModal} />}
        {isNewTaskModalOpen && <TaskEditModal tarefa={{}} categorias={categorias} onClose={fecharNova} onSave={handleSaveModal} />}

        {/* Mobile Header */}
        <div className="mobile-header">
            <button onClick={() => setIsSidebarOpen(true)} className="icon-btn" aria-label="Abrir menu" aria-expanded={isSidebarOpen}>
                <Menu size={24} />
            </button>
            <h2 className="brand brand-sm">
                <span className="brand-dot" />
                Zen Grid
            </h2>
            <div style={{ width: 24 }} />
        </div>

        <div className={`sidebar-overlay ${isSidebarOpen ? 'open' : ''}`} onClick={() => setIsSidebarOpen(false)} aria-hidden="true" />

        {/* --- SIDEBAR --- */}
        <aside className={`sidebar glass-panel ${isSidebarOpen ? 'open' : ''}`} aria-label="Menu principal">
            <div style={{ padding: '2.5rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 className="brand">
                    <span className="brand-dot brand-dot-lg" />
                    Zen Grid
                </h2>
                <button className="mobile-only icon-btn" onClick={() => setIsSidebarOpen(false)} aria-label="Fechar menu">
                    <X size={24} />
                </button>
            </div>

            <nav style={{ flex: 1, padding: '0 1.2rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <SidebarItem icon={Home} label="Dashboard" active={activeView === 'dashboard'} onClick={() => irPara('dashboard')} />
                <SidebarItem icon={CheckSquare} label="Minhas Tarefas" active={activeView === 'tasks'} onClick={() => irPara('tasks')} />
                <SidebarItem icon={BarChart2} label="Gráficos" active={activeView === 'charts'} onClick={() => irPara('charts')} />
                <SidebarItem icon={Layers} label="Categorias" active={activeView === 'categories'} onClick={() => irPara('categories')} />
                <SidebarItem icon={Settings} label="Configurações" active={activeView === 'settings'} onClick={() => irPara('settings')} />
            </nav>

            <div style={{ padding: '1.5rem', borderTop: '1px solid var(--glass-border)' }}>
                <button type="button" onClick={onNavigateToProfile} className="profile-chip hover-highlight" aria-label="Abrir perfil">
                    <UserAvatar src={perfil?.foto_avatar} name={perfil?.nome} size="48px" />
                    <span style={{ flex: 1, overflow: 'hidden', textAlign: 'left' }}>
                        <span className="truncate" style={{ display: 'block', fontSize: '0.95rem', fontWeight: 700 }}>{perfil?.nome}</span>
                        <span className="truncate text-secondary" style={{ display: 'block', fontSize: '0.75rem' }}>{perfil?.email}</span>
                    </span>
                </button>
            </div>
        </aside>

        {/* --- MAIN CONTENT --- */}
        <main className="main-content">
            {erroCarga && (
                <div className="glass-panel-lite error-banner" role="alert">
                    <span>{erroCarga}</span>
                    <button className="btn btn-ghost btn-sm" onClick={loadData}>Tentar novamente</button>
                </div>
            )}
            <AnimatePresence mode="wait">
                {activeView === 'dashboard' && (
                    <DashboardView
                        key="v-dash"
                        estatisticas={estatisticas} perfil={perfil} tarefas={tarefas}
                        categorias={categorias}
                        refresh={refresh} setTarefaEditando={setTarefaEditando}
                        filtroPesquisa={filtroPesquisa} setFiltroPesquisa={setFiltroPesquisa}
                        filtroCategoria={filtroCategoria} setFiltroCategoria={setFiltroCategoria}
                        animacoesAtivas={animacoesQuadrantes}
                    />
                )}
                {activeView === 'tasks' && (
                    <TasksView key="v-tasks" tarefas={tarefas} onUpdate={refresh} onEdit={setTarefaEditando} />
                )}
                {activeView === 'charts' && (
                    <ChartsView key="v-charts" />
                )}
                {activeView === 'categories' && (
                    <CategoriesView
                        key="v-cats"
                        categorias={categorias}
                        setCategorias={setCategorias}
                        loadCategories={loadCategories}
                        onCategoriasAlteradas={refresh}
                        setFiltroCategoria={setFiltroCategoria}
                        setActiveView={setActiveView}
                    />
                )}
                {activeView === 'settings' && (
                    <SettingsView
                        key="v-sett"
                        perfil={perfil}
                        onLogout={onLogout}
                        animacoesQuadrantes={animacoesQuadrantes}
                        applyAnimacoes={applyAnimacoes}
                        onUpdateProfile={loadProfile}
                    />
                )}
            </AnimatePresence>

            <button onClick={() => setIsNewTaskModalOpen(true)} title="Nova Tarefa" aria-label="Nova tarefa" className="fab">
                <Plus size={32} />
            </button>
        </main>
    </div>
  );
}
