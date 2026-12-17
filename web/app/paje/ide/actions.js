// Runtime dos componentes não visuais. As ligações usam os IDs do registro.
export const connectActions = (components, endpoints, links, servico) => {
  for (const link of links) {
    const button = components[link.button];
    const input = components[link.input];
    const toast = components[link.toast];
    const dialog = components[link.dialog];
    const endpoint = endpoints[link.endpoint];
    if (!button || !input || !toast || (endpoint.method==='DELETE' && !dialog)) continue;
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true;
      try {
        const value = input.value.trim();
        if (!value) throw Error('Preencha o campo antes de continuar.');
        if (endpoint.type === 'integer' && !/^[1-9]\d*$/.test(value)) throw Error('Informe um ID inteiro positivo.');
        const deleting = endpoint.method === 'DELETE';
        if (deleting) {
          dialog.querySelector('p').textContent = link.question.replaceAll('{valor}', value);
          dialog.returnValue = '';
          const decision = new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue), {once:true}));
          dialog.showModal();
          if (await decision !== 'confirm') return;
        }
        const result = await servico.executar(endpoint,value);
        toast.dataset.state = 'success';
        toast.textContent = result[link.messageField] ?? 'Operação concluída.';
      } catch (error) {
        toast.dataset.state = 'error';
        toast.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    });
  }
};
