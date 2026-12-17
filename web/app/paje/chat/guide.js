// Each entry matches a topic AND an intent. Keep answers separate from model history.
const topics = [
  ['Desktop · Ctrl + Space', /\b(apps?|aplicativos?|aplicaciones|programas?|applications?)\b/, /\b(abrir|abro|achar|encontro|encontrar|buscar|pesquisar|localizar|atalho|find|open|search|busco|encuentro)\b/,
    'Na área de trabalho, pressione Ctrl + Espaço. Digite o nome do aplicativo e selecione o ícone nos resultados.',
    'On the desktop, press Ctrl + Space. Type the app name and select its icon.',
    'En el escritorio, pulsa Ctrl + Espacio. Escribe el nombre de la aplicación y selecciona su icono.'],
  ['Desktop · Ctrl + ,', /\b(configuracoes|ajustes|settings|configuracion|preferencias)\b/, /\b(abrir|abro|onde|ficam|achar|encontro|acessar|atalho|find|open|where|donde|encuentro)\b/,
    'Clique na área de trabalho e pressione Ctrl + vírgula para abrir Configurações do Sistema.',
    'Click the desktop and press Ctrl + comma to open System Settings.',
    'Haz clic en el escritorio y pulsa Ctrl + coma para abrir Configuración del sistema.'],
  ['Chat Tribo · SQLite', /\b(frase|atalho|consulta|comando|phrase|shortcut|command|chat|tribo)\b/, /\b(ensinar|ensino|aprender|memorizar|cadastrar|teach|learn|ensenar|enseno)\b/,
    'Abra “Ensinar uma frase” abaixo da mensagem. Digite a frase, escolha a consulta e clique em Aplicar. A associação fica na sua conta. Cada uso consulta os dados atuais.',
    'Open “Ensinar uma frase”, enter your phrase, select a query and click Aplicar. Your account remembers the shortcut and retrieves fresh data each time.',
    'Abre “Ensinar uma frase”, escribe la frase, selecciona la consulta y pulsa Aplicar. Tu cuenta recuerda el atajo y consulta datos actuales cada vez.'],
  ['Chat Tribo · SQLite', /\b(frase|atalho|consulta|comando|phrase|shortcut|command)\b/, /\b(apagar|remover|excluir|esquecer|forget|remove|delete|borrar|olvidar)\b/,
    'Abra “Ensinar uma frase”, informe a frase salva, selecione “Esquecer frase” e clique em Aplicar. Iniciar uma nova conversa mantém os atalhos.',
    'In “Ensinar uma frase”, enter the saved phrase, choose “Esquecer frase” and click Aplicar. Starting a new conversation keeps shortcuts.',
    'En “Ensinar uma frase”, escribe la frase guardada, selecciona “Esquecer frase” y pulsa Aplicar. Una conversación nueva conserva tus atajos.'],
  ['Chat Tribo · /home', /\b(espaco|space|espacio|disco|disk)\b/, /\b(consultar|ver|vejo|conferir|check|see|consulto|revisar)\b/,
    'Em Conversa, pergunte “Quanto espaço livre tenho?”. O primeiro valor indica o espaço disponível em /home e o segundo indica o total, em GiB.',
    'In Conversa, ask “How much disk space is free?”. The first number is available space on /home and the second is total capacity in GiB.',
    'En Conversa, pregunta “¿Cuánto espacio libre tengo?”. El primer valor indica el espacio disponible en /home y el segundo la capacidad total en GiB.'],
  ['Chat Tribo · llama.cpp', /\b(chat|tribo|assistente|assistant|asistente)\b/, /\b(offline|internet|nuvem|cloud|conexion|rede)\b/,
    'O modelo roda na CPU do totem. O guia e as consultas locais funcionam sem internet. Para acessar pelo navegador de outro aparelho, mantenha a conexão com o totem.',
    'The model runs on the kiosk CPU. The guide and local queries work offline. A remote browser still needs a connection to the kiosk.',
    'El modelo se ejecuta en la CPU del equipo. La guía y las consultas locales funcionan sin internet. El navegador remoto necesita conexión con el equipo.']
]
export const guide = (text, strict=false) => {
  const q = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
  const lang = /¿|\b(donde|encuentro|busco|ensenar|ajustes del sistema|sin internet|como puedo)\b/.test(q) ? 2 :
    /\b(how|where|can|does|my|the|what|teach|open|find)\b/.test(q) ? 1 : 0
  const matches = topics.filter(([,topic,intent]) => topic.test(q) && intent.test(q))
  if (matches.length === 1 && !/\b(senha|password|contrasena|erro|error|falha|root|formatar|hack|instalar|install|desinstalar)\b/.test(q)) {
    return {source:matches[0][0], answer:matches[0][3+lang]}
  }
  if (!strict) return null
  return {source:'Guia Tribo',answer:[
    'Não encontrei uma resposta segura no guia. Pergunte sobre abrir aplicativos ou configurações, ensinar ou apagar frases, consultar espaço ou usar o chat offline.',
    'No verified answer found. Ask about opening apps or settings, teaching or removing shortcuts, checking disk space or using chat offline.',
    'No encontré una respuesta verificada. Pregunta por aplicaciones, ajustes, atajos del chat, espacio libre o uso sin internet.'
  ][lang]}
}
