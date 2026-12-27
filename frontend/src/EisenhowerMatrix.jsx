import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { updateTarefa, deleteTarefa } from './api';
import { Check, Trash2, Edit3, Move, Clock, AlertTriangle } from 'lucide-react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import MeetingTimer from './MeetingTimer';
import { confirmar, confirmarExclusaoTarefa, toast, toastErro } from './feedback';
import { formatarPrazo, estaAtrasada, ehReuniao, parseLocalDate, corTextoContraste } from './utils';

const LIMITE_CONCLUIDAS = 10;

const QUADRANTES = [
  { id: 'Fazer Agora', desc: 'Alta prioridade. Impacto imediato.', color: 'var(--priority-urgent)', prioridade: 'urgente' },
  { id: 'Agendar / Focar', desc: 'Média prioridade. Estratégico.', color: 'var(--priority-medium)', prioridade: 'media' },
  { id: 'Delegar / Depois', desc: 'Baixa prioridade. Menos impacto.', color: 'var(--priority-low)', prioridade: 'baixa' },
  { id: 'Concluídas', desc: 'Sucesso e histórico recente.', color: 'var(--priority-done)', concluida: true },
];

const getPriorityColor = (tarefa) => {
  if (tarefa.status === 'concluida') return 'var(--priority-done)';
  switch (tarefa.prioridade) {
    case 'urgente': return 'var(--priority-urgent)';
    case 'media': return 'var(--priority-medium)';
    case 'baixa': return 'var(--priority-low)';
    default: return 'var(--text-secondary)';
  }
};

const TaskCardVisual = React.forwardRef(({ tarefa, onAlterar, onExcluir, onEdit, provided, snapshot }, ref) => {
  const isReuniaoConcluida = ehReuniao(tarefa) && tarefa.status === 'concluida';
  const atrasada = estaAtrasada(tarefa);
  const [showMoveMenu, setShowMoveMenu] = useState(false);
  const menuRef = useRef(null);

  // Fecha o menu "Mover" ao clicar fora ou apertar Esc
  useEffect(() => {
    if (!showMoveMenu) return;
    const fechar = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setShowMoveMenu(false); };
    const esc = (e) => { if (e.key === 'Escape') setShowMoveMenu(false); };
    document.addEventListener('mousedown', fechar);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fechar); document.removeEventListener('keydown', esc); };
  }, [showMoveMenu]);

  const toggleStatus = () => onAlterar(tarefa, { status: tarefa.status === 'pendente' ? 'concluida' : 'pendente' });

  const moveTask = (novaPrioridade, novoStatus) => {
    setShowMoveMenu(false);
    onAlterar(tarefa, { prioridade: novaPrioridade, status: novoStatus });
  };

  const classes = ['task-card', snapshot.isDragging && 'dragging-task', tarefa.status === 'concluida' && 'task-card-done'].filter(Boolean).join(' ');

  return (
    <div
      ref={ref}
      {...provided.draggableProps}
      {...provided.dragHandleProps}
      className={classes}
      style={{ borderLeft: `6px solid ${getPriorityColor(tarefa)}`, ...provided.draggableProps.style }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ flex: 1, paddingRight: '1rem', minWidth: 0 }}>
          <h4 className="task-title" style={{ textDecoration: tarefa.status === 'concluida' ? 'line-through' : 'none' }}>
            {tarefa.titulo}
          </h4>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', marginBottom: '0.6rem' }}>
            {tarefa.categoria_nome && (
              <span className="category-label category-chip" style={{ background: tarefa.categoria_cor, color: corTextoContraste(tarefa.categoria_cor) }}>
                {tarefa.categoria_nome}
              </span>
            )}
            {tarefa.tags && tarefa.tags.map((tg, idx) => (
              <span key={idx} className="tag-chip">#{tg}</span>
            ))}
          </div>

          {tarefa.descricao && <p className="task-desc">{tarefa.descricao}</p>}

          <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {tarefa.data_limite && (
              <span className={`task-date ${atrasada ? 'task-date-late' : ''}`}>
                <Clock size={12} aria-hidden="true" /> {formatarPrazo(tarefa.data_limite)}
              </span>
            )}
            {atrasada && (
              <span className="late-badge"><AlertTriangle size={11} aria-hidden="true" /> Atrasada</span>
            )}
            {ehReuniao(tarefa) && tarefa.data_limite && (
              <MeetingTimer targetDate={tarefa.data_limite} isConcluida={tarefa.status === 'concluida'} />
            )}
          </div>
        </div>

        {!isReuniaoConcluida && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <button
              onClick={toggleStatus}
              className={`round-btn ${tarefa.status === 'concluida' ? 'round-btn-success' : ''}`}
              title={tarefa.status === 'concluida' ? 'Reabrir' : 'Concluir'}
              aria-label={tarefa.status === 'concluida' ? `Reabrir "${tarefa.titulo}"` : `Concluir "${tarefa.titulo}"`}
            >
              <Check size={16} />
            </button>
            <button onClick={() => onEdit(tarefa)} className="round-btn" title="Editar" aria-label={`Editar "${tarefa.titulo}"`}>
              <Edit3 size={15} />
            </button>
            <div style={{ position: 'relative' }} ref={menuRef}>
              <button
                onClick={() => setShowMoveMenu(v => !v)}
                className="round-btn round-btn-accent"
                title="Mover para..."
                aria-label={`Mover "${tarefa.titulo}"`}
                aria-haspopup="menu"
                aria-expanded={showMoveMenu}
              >
                <Move size={15} />
              </button>
              {showMoveMenu && (
                <div className="glass-panel move-menu" role="menu">
                  <p className="move-menu-title">Mover para:</p>
                  {QUADRANTES.filter(q => !q.concluida).map(q => (
                    <button key={q.id} role="menuitem" className="move-menu-item" onClick={() => moveTask(q.prioridade, 'pendente')}>
                      <span className="dot" style={{ background: q.color }} /> {q.id}
                    </button>
                  ))}
                  <button role="menuitem" className="move-menu-item" onClick={() => moveTask(tarefa.prioridade, 'concluida')}>
                    <Check size={14} color="var(--priority-low)" /> Concluir
                  </button>
                </div>
              )}
            </div>
            <button onClick={() => onExcluir(tarefa)} className="round-btn round-btn-danger" title="Excluir" aria-label={`Excluir "${tarefa.titulo}"`}>
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
TaskCardVisual.displayName = 'TaskCardVisual';

function TaskCard({ tarefa, index, ...acoes }) {
  const isReuniaoConcluida = ehReuniao(tarefa) && tarefa.status === 'concluida';

  return (
    <Draggable draggableId={tarefa.id.toString()} index={index} isDragDisabled={isReuniaoConcluida}>
      {(provided, snapshot) => {
        const child = (
          <TaskCardVisual tarefa={tarefa} {...acoes} provided={provided} snapshot={snapshot} ref={provided.innerRef} />
        );
        return snapshot.isDragging ? ReactDOM.createPortal(child, document.body) : child;
      }}
    </Draggable>
  );
}

// Definido FORA do componente principal: assim não é recriado a cada render
function Quadrant({ quadrante, tasks, total, animacoesAtivas, rodape, ...acoes }) {
  const { id, desc, color } = quadrante;
  return (
    <Droppable droppableId={id}>
      {(provided, snapshot) => (
        <section
          className={`glass-panel-lite quadrant-container ${snapshot.isDraggingOver ? 'quadrant-active' : ''} ${animacoesAtivas ? 'animate-glow' : ''}`}
          style={{ '--glow-color': color }}
          aria-label={`${id}: ${total} tarefa(s)`}
        >
          <div style={{ marginBottom: '1.5rem', position: 'relative', zIndex: 1 }}>
            <h3 className="quadrant-title" style={{ color }}>
              <span className="dot dot-lg" style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
              {id}
              <span className="quadrant-count">{total}</span>
            </h3>
            <p className="quadrant-desc">{desc}</p>
          </div>
          <div ref={provided.innerRef} {...provided.droppableProps} className="quadrant-drop">
            {tasks.map((t, idx) => (
              <TaskCard key={t.id.toString()} index={idx} tarefa={t} {...acoes} />
            ))}
            {provided.placeholder}
            {tasks.length === 0 && !snapshot.isDraggingOver && (
              <p className="quadrant-empty">Solte tarefas aqui.</p>
            )}
          </div>
          {rodape}
        </section>
      )}
    </Droppable>
  );
}

export default function EisenhowerMatrix({ tarefas: tarefasProp, onUpdate, onEditTask, animacoesAtivas }) {
  const [tarefas, setTarefas] = useState(tarefasProp);
  const [tarefasOrigem, setTarefasOrigem] = useState(tarefasProp);
  const [verTodasConcluidas, setVerTodasConcluidas] = useState(false);

  // Sincroniza com as tarefas do pai durante o render (padrão recomendado pelo React,
  // evita o setState dentro de useEffect)
  if (tarefasOrigem !== tarefasProp) {
    setTarefasOrigem(tarefasProp);
    setTarefas(tarefasProp);
  }

  // Atualização otimista + sincronização com o servidor
  const alterarTarefa = async (tarefa, mudancas) => {
    const anteriores = tarefas;
    setTarefas(ts => ts.map(t => t.id === tarefa.id ? { ...t, ...mudancas, ...(mudancas.status === 'concluida' && t.status !== 'concluida' ? { concluido_em: new Date().toISOString() } : {}) } : t));
    try {
      await updateTarefa(tarefa.id, mudancas);
      onUpdate();
    } catch (err) {
      setTarefas(anteriores);
      toastErro(err, 'Erro ao atualizar a tarefa');
    }
  };

  const excluirTarefa = async (tarefa) => {
    if (!(await confirmarExclusaoTarefa(tarefa))) return;
    const anteriores = tarefas;
    setTarefas(ts => ts.filter(t => t.id !== tarefa.id));
    try {
      await deleteTarefa(tarefa.id);
      toast('Tarefa excluída');
      onUpdate();
    } catch (err) {
      setTarefas(anteriores);
      toastErro(err, 'Erro ao excluir a tarefa');
    }
  };

  const pendentes = (prioridade) => tarefas.filter(t => t.prioridade === prioridade && t.status !== 'concluida');
  const concluidas = tarefas
    .filter(t => t.status === 'concluida')
    .sort((a, b) => (b.concluido_em || '').localeCompare(a.concluido_em || ''));
  const concluidasVisiveis = verTodasConcluidas ? concluidas : concluidas.slice(0, LIMITE_CONCLUIDAS);

  const onDragEnd = async (result) => {
    if (!result.destination) return;
    const { source, destination, draggableId } = result;
    if (source.droppableId === destination.droppableId) return;

    const tarefaTarget = tarefas.find(t => t.id.toString() === draggableId);
    if (!tarefaTarget) return;

    const destino = QUADRANTES.find(q => q.id === destination.droppableId);
    if (!destino) return;

    if (destino.concluida) {
      if (ehReuniao(tarefaTarget) && tarefaTarget.data_limite) {
        const inicio = parseLocalDate(tarefaTarget.data_limite);
        const diffMinutos = inicio ? (inicio - new Date()) / (1000 * 60) : 0;
        if (diffMinutos > 5) {
          const ok = await confirmar({
            titulo: 'Concluir reunião?',
            mensagem: `Faltam ${Math.round(diffMinutos)} minutos para a reunião começar. Deseja concluí-la agora?`,
            confirmarTexto: 'Concluir',
            perigo: false,
          });
          if (!ok) return;
        }
      }
      alterarTarefa(tarefaTarget, { status: 'concluida', prioridade: tarefaTarget.prioridade });
    } else {
      alterarTarefa(tarefaTarget, { status: 'pendente', prioridade: destino.prioridade });
    }
  };

  const acoes = { onAlterar: alterarTarefa, onExcluir: excluirTarefa, onEdit: onEditTask, animacoesAtivas };

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="matrix-grid">
        {QUADRANTES.map(q => {
          if (q.concluida) {
            return (
              <Quadrant
                key={q.id}
                quadrante={q}
                tasks={concluidasVisiveis}
                total={concluidas.length}
                {...acoes}
                rodape={concluidas.length > LIMITE_CONCLUIDAS && (
                  <button className="btn btn-ghost btn-sm" style={{ marginTop: '0.5rem' }} onClick={() => setVerTodasConcluidas(v => !v)}>
                    {verTodasConcluidas ? 'Mostrar só as recentes' : `Ver todas (${concluidas.length})`}
                  </button>
                )}
              />
            );
          }
          const lista = pendentes(q.prioridade);
          return <Quadrant key={q.id} quadrante={q} tasks={lista} total={lista.length} {...acoes} />;
        })}
      </div>
    </DragDropContext>
  );
}
