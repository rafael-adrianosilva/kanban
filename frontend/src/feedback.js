/* ------------------------------------------------------------------
 * Toasts e diálogos de confirmação (sem window.alert/confirm/prompt).
 * O <UIHost /> (ui.jsx) registra aqui as funções que exibem cada um.
 *   toast('Salvo!')            toast('Falhou', 'erro')
 *   if (await confirmar({ titulo, mensagem })) ...
 *   await confirmar({ ..., textoObrigatorio: 'desejo excluir' })
 * ------------------------------------------------------------------ */

let emitirToast = () => {};
let abrirConfirmacao = () => Promise.resolve(false);

export const registrarUI = (onToast, onConfirmar) => {
  emitirToast = onToast;
  abrirConfirmacao = onConfirmar;
  return () => {
    emitirToast = () => {};
    abrirConfirmacao = () => Promise.resolve(false);
  };
};

export const toast = (mensagem, tipo = 'sucesso') => emitirToast(mensagem, tipo);
export const toastErro = (err, padrao = 'Algo deu errado') => emitirToast(err?.message || padrao, 'erro');
export const confirmar = (opcoes) => abrirConfirmacao(opcoes);

/* Confirmação padrão para excluir tarefas (Reunião exige digitar o texto) */
export const confirmarExclusaoTarefa = (tarefa) =>
  tarefa?.categoria_nome === 'Reunião'
    ? confirmar({ titulo: 'Excluir reunião?', mensagem: `"${tarefa.titulo}" será removida permanentemente.`, textoObrigatorio: 'desejo excluir' })
    : confirmar({ titulo: 'Excluir tarefa?', mensagem: `"${tarefa.titulo}" será removida permanentemente.` });
