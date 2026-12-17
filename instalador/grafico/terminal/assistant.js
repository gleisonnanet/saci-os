// Widget demonstrativo. A interface recebe somente um contexto local e uma
// ação de seleção. Não possui acesso à rede, ao PTY ou à API de execução.
class TerminalAssistant {
  constructor(container, {getContext, onSelect}) {
    this.container = container;
    const t = key => TerminalI18n.t(key);
    this.getContext = getContext;
    this.onSelect = onSelect;
    container.innerHTML = `
      <div class="assistant-heading"><strong data-i18n="Assistente">Assistente</strong><nav class="paje-tab-group" aria-label="Assistente" data-i18n-aria-label="Assistente">
      <button type="button" class="paje-tab-tool" data-tab="chat" aria-selected="true" data-i18n="Conversa">Conversa</button>
      <button type="button" class="paje-tab-tool" data-tab="config" aria-selected="false" data-i18n="Conexão">Conexão</button>
      </nav></div>
      <div class="assistant-chat"><div class="assistant-transcript" role="log" aria-live="polite"></div>
      <form class="assistant-compose"><label><input type="checkbox" name="context"> <span data-i18n="Incluir contexto da sessão">Incluir contexto da sessão</span></label>
      <textarea class="paje-input" aria-label="Mensagem" data-i18n-aria-label="Mensagem" placeholder="Pergunte sobre a sessão..." data-i18n-placeholder="Pergunte sobre a sessão..." required></textarea>
      <button class="paje-btn paje-btn-primary" type="submit" data-i18n="Enviar">Enviar</button></form></div>
      <form class="assistant-config" hidden><label><span data-i18n="Provedor">Provedor</span><select class="paje-input" name="provider"><option>Ollama</option><option value="Personalizado" data-i18n="Personalizado">Personalizado</option></select></label>
      <label>URL<input class="paje-input" type="url" name="url" placeholder="http://localhost:11434" required></label>
      <button class="paje-btn paje-btn-primary" data-i18n="Salvar conexão">Salvar conexão</button><p class="paje-text-muted" role="status" data-i18n="Modo demonstração">Modo demonstração</p></form>`;
    TerminalI18n.apply(container);
    const query = selector => container.querySelector(selector);
    this.log = query('.assistant-transcript');
    this.message('assistant',t('Olá! Como posso ajudar com a sua sessão?'));
    const config = query('.assistant-config');
    const chat = query('.assistant-chat');
    for (const button of container.querySelectorAll('[data-tab]')) {
      button.onclick = () => {
        const showConfig = button.dataset.tab === 'config';
        config.hidden = !showConfig;
        chat.hidden = showConfig;
        for (const tab of container.querySelectorAll('[data-tab]')) tab.setAttribute('aria-selected', String(tab === button));
      };
    }
    const saved = JSON.parse(localStorage.getItem('paje.terminal.assistant') || '{}');
    config.elements.provider.value = saved.provider || 'Ollama';
    config.elements.url.value = saved.url || '';
    config.onsubmit = event => {
      event.preventDefault();
      const url = new URL(config.elements.url.value);
      if (!['http:','https:'].includes(url.protocol)) {config.querySelector('[role=status]').textContent=t('Use HTTP ou HTTPS.');return;}
      localStorage.setItem('paje.terminal.assistant',JSON.stringify({provider:config.elements.provider.value,url:url.href}));
      config.querySelector('[role=status]').textContent=t('Configuração salva · demonstração');
    };
    query('.assistant-compose').onsubmit = event => {
      event.preventDefault();
      const form=event.currentTarget, input=form.querySelector('textarea');
      if (!input.value.trim()) return;
      const context=form.elements.context.checked ? this.getContext() : '';
      this.message('user',input.value.trim());
      input.value='';
      // Resposta simulada estruturada, independente do conteúdo do usuário.
      this.renderResponse({message: context ? t('Contexto disponível nesta sessão. Aqui está uma sugestão de leitura.') : t('Posso ajudar a explorar o terminal. Experimente uma destas consultas.'), choices:[{label:t('Ver diretório atual'),command:'pwd'},{label:t('Listar arquivos'),command:'ls -lah'}]});
    };
  }
  message(role,text) {
    const block=document.createElement('div');
    block.className='assistant-message';block.dataset.role=role;block.textContent=text;
    this.log.append(block);this.log.scrollTop=this.log.scrollHeight;return block;
  }
  renderResponse(response) {
    const block=this.message('assistant',response.message);
    for (const choice of response.choices) {
      const button=document.createElement('button');
      button.type='button';button.className='paje-btn paje-btn-secondary paje-btn-sm';
      button.textContent=choice.label+' · '+choice.command;
      button.onclick=()=>this.onSelect(choice.command);
      block.append(document.createElement('br'),button);
    }
    this.log.scrollTop=this.log.scrollHeight;
  }
}
