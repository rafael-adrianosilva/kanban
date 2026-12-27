import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { ModalOverlay } from './ui';
import { useDialogo } from './useDialogo';

const MotionDiv = motion.div;

// "AAAA-MM-DD HH:mm" -> "AAAA-MM-DDTHH:mm" (formato do input datetime-local)
const paraInput = (valor) => {
  if (!valor) return '';
  const v = valor.replace(' ', 'T');
  return /T\d{2}:\d{2}/.test(v) ? v.slice(0, 16) : `${v.slice(0, 10)}T09:00`;
};

export default function TaskEditModal({ tarefa = {}, categorias = [], onClose, onSave }) {
  const isEditing = !!tarefa.id;
  const [titulo, setTitulo] = useState(tarefa.titulo || '');
  const [descricao, setDescricao] = useState(tarefa.descricao || '');
  const [prioridade, setPrioridade] = useState(tarefa.prioridade || 'media');
  const [categoriaId, setCategoriaId] = useState(() => {
    if (tarefa.categoria_id && categorias.some(c => String(c.id) === String(tarefa.categoria_id))) return tarefa.categoria_id;
    if (isEditing) return '';
    return categorias.length > 0 ? categorias[0].id : '';
  });
  const [tagsInput, setTagsInput] = useState(tarefa.tags ? tarefa.tags.join(', ') : '');
  const [dataLimite, setDataLimite] = useState(paraInput(tarefa.data_limite));
  const [salvando, setSalvando] = useState(false);

  const dialogRef = useDialogo(true, onClose);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!titulo.trim() || salvando) return;
    const tagsArray = [...new Set(tagsInput.split(',').map(t => t.trim()).filter(Boolean))];
    setSalvando(true);
    try {
      await onSave({
        id: tarefa.id,
        titulo: titulo.trim(),
        descricao,
        prioridade,
        categoria_id: categoriaId || null,
        tags: tagsArray,
        data_limite: dataLimite ? dataLimite.replace('T', ' ') : null
      });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <ModalOverlay onClose={onClose} labelledBy="task-modal-title">
      <MotionDiv
        ref={dialogRef}
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="glass-panel modal-box"
      >
        <div className="modal-header">
          <h2 id="task-modal-title" style={{ fontWeight: 300 }}>{isEditing ? 'Editar' : 'Nova'} <span style={{ fontWeight: 700 }}>Tarefa</span></h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar"><X size={20} /></button>
        </div>

        <form onSubmit={handleSave} className="form-stack">
          <div>
            <label htmlFor="task-titulo" className="form-label">Título</label>
            <input id="task-titulo" data-autofocus type="text" placeholder="O que precisa ser feito?" value={titulo} onChange={(e) => setTitulo(e.target.value)} required maxLength={200} style={{ width: '100%' }} />
          </div>

          <div>
            <label htmlFor="task-prazo" className="form-label">Prazo</label>
            <input id="task-prazo" type="datetime-local" value={dataLimite} onChange={(e) => setDataLimite(e.target.value)} style={{ width: '100%' }} />
          </div>

          <div>
            <label htmlFor="task-desc" className="form-label">Descrição</label>
            <textarea id="task-desc" placeholder="Detalhes da tarefa..." value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={2000} style={{ width: '100%', minHeight: '80px' }} />
          </div>

          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 140px' }}>
              <label htmlFor="task-prioridade" className="form-label">Prioridade</label>
              <select id="task-prioridade" value={prioridade} onChange={(e) => setPrioridade(e.target.value)} style={{ width: '100%' }}>
                <option value="urgente">Urgente</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
              </select>
            </div>

            <div style={{ flex: '1 1 140px' }}>
              <label htmlFor="task-categoria" className="form-label">Categoria</label>
              <select id="task-categoria" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} style={{ width: '100%' }}>
                <option value="">Sem categoria</option>
                {categorias.map(c => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="task-tags" className="form-label">Tags</label>
            <input id="task-tags" type="text" placeholder="Separadas por vírgula" value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} style={{ width: '100%' }} />
          </div>

          <div className="btn-row" style={{ marginTop: '0.5rem' }}>
            <button type="button" onClick={onClose} className="btn btn-ghost">Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={salvando}>{salvando ? 'Salvando...' : isEditing ? 'Salvar' : 'Criar'}</button>
          </div>
        </form>
      </MotionDiv>
    </ModalOverlay>
  );
}
