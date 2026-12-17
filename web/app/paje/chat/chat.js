import {spokenText} from '/paje-ui/js/core/SpokenText.js'
import {guide} from './guide.js'
const $ = selector => document.querySelector(selector)
const model = $('#model')
model.value = localStorage.getItem('tribo.chat.model') === 'lfm2' ? 'lfm2' : 'qwen'
model.onchange = () => localStorage.setItem('tribo.chat.model',model.value)
const history = []
const language = text => {
  if (/\b(quanto|livre|tenho|ligado|horas|disco rígido|meu|tempo)\b/i.test(text)) return 'pt'
  if (/¿|\b(cuánto|espacio|libre|tiempo|encendido|tengo)\b/i.test(text)) return 'es'
  if (/\b(free|space|time|how|what|disk|uptime)\b/i.test(text)) return 'en'
  return 'pt'
}
const input = $('form input:not([type=file])')
const main = $('main')
const post = async (path, data) => {
  const res = await fetch('/api/ai/' + path, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)})
  const result = await res.json()
  if (!res.ok) throw Error(typeof result.detail === 'string' ? result.detail : 'Confira os campos.')
  return result
}
const bubble = (text, mine=false) => {
  const el = document.createElement('article')
  el.textContent = text
  if (mine) {
    el.className = 'me'
    const edit = document.createElement('button')
    edit.textContent = 'Corrigir'
    edit.onclick = () => {
      if (input.disabled || $('#send').disabled) return
      input.value = text
      input.focus()
      input.select()
    }
    el.append(edit)
  }
  main.append(el)
  main.scrollTop = main.scrollHeight
  return el
}
const reset = () => {
  history.length = 0
  main.replaceChildren()
  $('#phrase').value = $('output').textContent = input.value = ''
  bubble('Olá! Posso consultar este computador. Para tirar dúvidas sobre o Tribo, selecione Guia offline.')
}
$('#clear').onclick = reset
reset()
const examples = () => {
  const strict = $('#mode').value === 'guide'
  $('#examples').replaceChildren()
  $('details').hidden = strict
  input.placeholder = strict ? 'Pergunte sobre o Tribo' : 'Escreva uma mensagem'
  for (const question of strict ? ['Como abrir aplicativos?', 'Como ensinar uma frase?', 'O chat funciona offline?'] : ['Quanto espaço livre tenho?', 'Que horas são em Lisboa?', 'Há quanto tempo está ligado?']) {
  const button = document.createElement('button')
  button.textContent = question
  button.onclick = () => {if (recording) return; input.value = question; $('form').requestSubmit()}
  $('#examples').append(button)
}
}
$('#mode').onchange = examples
examples()
$('form').onsubmit = async event => {
  event.preventDefault()
  await sendMessage(false)
}
async function sendMessage(speak,job) {
  const text = input.value.trim()
  if (!text || $('#send').disabled) return

  $('#clear').disabled = $('#send').disabled = true
  input.value = ''
  $('#phrase').value = text.length <= 160 ? text : ''
  $('output').textContent = ''
  bubble(text,true)
  const message = bubble('Consultando…')
  try {
    const local = $('#mode').value === 'guide' ? guide(text, true) : null
    if (local) {
      message.textContent = local.answer
      const source = document.createElement('small')
      source.textContent = local.source + ' · Offline · 0 tokens'
      message.append(source)
      await addSpeech(message,local.answer,speak,job)
      return
    }
    if (speak) {
      await speakStream(text,message,job)
      return
    }
    const r = await post('chat',{model:model.value,text,history:history.slice(-6),language:language(text)})
    message.textContent = r.answer
    const info = document.createElement('small')
    info.textContent = [r.source === 'memory' ? 'Memória' : r.source, r.action, r.ms+' ms', r.usage.total_tokens != null ? r.usage.total_tokens+' tokens' : r.source === 'Qwen3' ? 'local' : '0 tokens'].join(' · ')
    message.append(info)
    showChoices(message,r.choices)
    await addSpeech(message,r.answer,speak)
    history.push({role:'user',content:text},{role:'assistant',content:r.answer})
    history.splice(0,Math.max(0,history.length-6))
  } catch(err) { if (err.name!=='AbortError') {message.textContent = err.message; input.value ||= text}}
  finally {$('#clear').disabled = $('#send').disabled = !!recording; main.scrollTop = main.scrollHeight; input.focus()}
}
$('#save').onclick = async () => {
  try {
    const r = await post('learn',{text:$('#phrase').value.trim(),action:$('details select').value})
    $('output').textContent = r.action ? 'Frase memorizada.' : 'Frase removida.'
  } catch(err) {$('output').textContent = err.message}
}

import {listen, synthesize, transcribe} from '/paje-ui/js/core/Voice.js?v=18'
import {VoiceMonitor,openMicrophone} from '/paje-ui/js/core/VoiceMonitor.js?v=5'
import {EchoFilter} from '/paje-ui/js/core/EchoFilter.js?v=3'
let echoFilter
let recording, player, session, responseJob, monitor
let voiceQueue = Promise.resolve()
const clips = new Map()
function generateSpeech(text,engine,lang,signal) {
  const pending=voiceQueue.then(()=>{
    signal.throwIfAborted()
    if (engine !== 'kokoro') return synthesize(text,1,engine,lang)
    const key = JSON.stringify([lang,text])
    if (clips.has(key)) return clips.get(key)
    return synthesize(text,1.08,engine,lang).then(blob=>{
      signal.throwIfAborted()
      if (clips.size >= 20) clips.delete(clips.keys().next().value)
      clips.set(key,blob)
      return blob
    })
  })
  voiceQueue=pending.catch(()=>{})
  return pending
}
function interrupt() {
  if (player) monitor?.ended()
  responseJob?.abort()
  responseJob=null
  stopAudio()
}
function preview(text) {
  if (monitor?.decide(text,!!responseJob)==='interrupt') {
    interrupt()
    status('Fala detectada…')
  }
}
function respond(text) {
  interrupt()
  const job=responseJob=new AbortController()
  input.value=text
  $('#send').disabled=false
  status('Consultando…')
  sendMessage(true,job).finally(()=>{
    if (responseJob!==job) return
    responseJob=null
    status('Ouvindo…')
  })
}
function status(value) {
  const active = recording && !recording.signal.aborted
  const duplex = active && !!session
  const hearing = duplex || active && ['Ouvindo…','Fala detectada…'].includes(value)
  const phase = hearing ? 'listen' : active ? 'paused' : 'idle'
  $('.conversation').dataset.phase = phase
  $('#phase').textContent = duplex && player ? 'Falando e ouvindo' : hearing ? 'Ouvindo agora' : active ? 'Iniciando microfone' : 'Microfone desligado'
  $('#voice').textContent = value==='Ouvindo…' ? 'Pode falar.' :
    value==='Falando…' ? 'Diga “pare” ou faça outra pergunta.' :
    value || (active ? 'Preparando a próxima escuta…' : $('#talk').checked ?
      'Fale quando quiser. Para interromper, diga “pare”.' : 'Dite uma mensagem e revise antes de enviar.')
}
// Vox can finalize several segments during one spoken question.
let confirmedParts = []
let endOfQuestion
let lastVoiceActivity = 0
function clearQuestion() {
  clearTimeout(endOfQuestion)
  confirmedParts = []
}
function queueQuestion(part) {
  if (part.trim()) confirmedParts.push(part.trim())
  if (!confirmedParts.length) return
  clearTimeout(endOfQuestion)
  const full = confirmedParts.join(' ')
  $('#voice').textContent = full
  const finish = () => {
    const quietFor = performance.now()-lastVoiceActivity
    if (quietFor<1200) {
      endOfQuestion=setTimeout(finish,1200-quietFor)
      return
    }
    clearQuestion()
    if (!recording || recording.signal.aborted) return
    if (full.length > 600) {
      finishConversation()
      input.value = full
      status('Revise a transcrição antes de enviar.')
    } else respond(full)
  }
  endOfQuestion=setTimeout(finish,1200)
}
function listeningStatus(value) {
  if (confirmedParts.length) {
    if (value==='Ouvindo…' || value==='Conectando ao serviço de voz…') return
    clearTimeout(endOfQuestion)
    // Resume the deadline if the VAD later rejects a brief noise.
    endOfQuestion = setTimeout(()=>queueQuestion(''), 1800)
    if (value==='Fala detectada…') {monitor?.started();return}
    $('#voice').textContent = confirmedParts.join(' ')+' '+value
    return
  }
  if(value==='Fala detectada…' && session) monitor.started()
  if (value==='Conectando ao serviço de voz…') {$('#voice').textContent=value;return}
  if (value==='Ouvindo…' && (responseJob || pendingTranscript)) return
  if (value!=='Ouvindo…' && value!=='Fala detectada…') {
    preview(value)
    if(responseJob) return
  }
  if (['Ouvindo…','Fala detectada…'].includes(value)) return status(value)
  status('Fala detectada…')
  $('#voice').textContent = value
}
function stopAudio() {
  if (!player) return
  player.pause()
  URL.revokeObjectURL(player.src)
  player = null
}

$('#clear').addEventListener('click',()=>{clips.clear();stopAudio();status('')})
function beginResponse(text,lang,signal) {
  return fetch('/api/ai/stream',{method:'POST',signal,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({model:model.value,text,language:lang,history:history.slice(-6)})})
}
const mic = $('#mic')
const talk = $('#talk')
const asr = $('#asr')
const recognizerKey='tribo.chat.recognizer'
let pendingTranscript
function updateRecognizer() {
  $('#asr-info').hidden=asr.value!=='whisper'
}
if (localStorage.getItem(recognizerKey)==='whisper') asr.value='whisper'
updateRecognizer()
asr.onchange=()=>{localStorage.setItem(recognizerKey,asr.value);updateRecognizer()}
fetch('/api/voice/health').then(r=>r.json()).then(h=>{
  if (h.recognizers && !h.recognizers.includes('whisper')) {
    asr.querySelector('[value=whisper]').disabled=true
    asr.value='vox'
    updateRecognizer()
  }
}).catch(()=>{})

function checkedText(raw) {
  const text = raw.trim()
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []
  if (!words.length || /(?:^| )((?:[^ ]+ ){1,8})\1{3}/u.test(words.join(' ')+' ')) {
    throw Error('Transcrição inconclusiva. Repita a pergunta.')
  }
  return text
}
async function decodeWhisper(audio,signal) {
  status('Transcrevendo com Whisper…')
  const result=await transcribe(audio,$('#spoken').value,'whisper',signal)
  signal.throwIfAborted()
  return checkedText(result.text)
}
let decoding = Promise.resolve()
function transcribeTurn(segment) {
  const overlap = monitor.overlap || performance.now() <= monitor.until
  const busy=!!responseJob
  const decision=monitor.finish(segment.preview,busy)
  if (decision==='stop') {interrupt();return}
  if ((busy || overlap) && decision==='ignore') return
  if (decision==='answer') interrupt()
  pendingTranscript?.abort()
  const job=pendingTranscript=new AbortController()
  decoding=decoding.then(async()=>{
    job.signal.throwIfAborted()
    status("Transcrevendo com Whisper…")
    const result=await transcribe(segment.audio,$('#spoken').value,'whisper')
    job.signal.throwIfAborted()
    return checkedText(result.text)
  }).then(text=>{
    if (pendingTranscript!==job || !text || text.length>600) return
    const action=monitor.finish(text,!!responseJob)
    if (action==='answer') respond(text)
    if (action==='stop') interrupt()
  }).catch(e=>{if(!job.signal.aborted)status(e.message)})
    .finally(()=>{if(pendingTranscript===job)pendingTranscript=null})
}
function finishConversation() {
  clearQuestion()
  pendingTranscript?.abort()
  pendingTranscript=null
  interrupt()
  recording?.abort()
  session?.getTracks().forEach(track=>track.stop())
  session = null
  stopAudio()
}
window.addEventListener('pagehide',finishConversation)
talk.onchange = () => {if (!talk.checked && recording) finishConversation(); else status('')}
mic.onclick = async () => {
  if (recording) return finishConversation()
  if ($('#send').disabled) return
  stopAudio()
  const continuous = talk.checked && !input.value.trim()
  const controller = recording = new AbortController()
  const {signal} = controller
  mic.querySelector('span').textContent = continuous ? 'Encerrar conversa' : 'Cancelar ditado'
  mic.setAttribute('aria-pressed','true')
  $('#wav').disabled = input.disabled = model.disabled = asr.disabled = $('#mode').disabled = $('#engine').disabled = $('#spoken').disabled = true
  status('Preparando microfone…')
  try {
    if (continuous) {
      monitor=new VoiceMonitor()
      echoFilter=new EchoFilter()
      session=await openMicrophone()
      session.getAudioTracks().forEach(track=>{track.onended=()=>controller.abort()})
    }
    while (!signal.aborted) {
      $('#send').disabled = $('#clear').disabled = true
      const segment = await listen(signal,listeningStatus,$('#spoken').value,continuous?preview:null,session,continuous?echoFilter:null,asr.value,continuous && asr.value==='vox' ? ()=>{lastVoiceActivity=performance.now()} : undefined)
      signal.throwIfAborted()
      if (segment.limitReached) {
        input.value=await decodeWhisper(segment.audio,signal)
        finishConversation()
        status('Limite de 30 segundos. Revise o texto antes de enviar.')
        break
      }
      if (continuous && segment.audio) {transcribeTurn(segment);continue}
      const text=segment.audio ? await decodeWhisper(segment.audio,signal) : segment
      signal.throwIfAborted()
      if (!continuous || text.length>600) {
        input.value = [input.value,text].filter(Boolean).join(' ')
        finishConversation()
        status(text?'Revise o texto antes de enviar.':'Não entendi a fala.')
        break
      }
      const action=monitor.finish(text,!!responseJob)
      if (action==='stop') {clearQuestion();interrupt()}
      if (action==='answer') {
        if (responseJob) interrupt()
        queueQuestion(text)
      }
    }
  } catch(e) {
    finishConversation()
    status(e.name==='AbortError'?'':e.name==='NotAllowedError'?'Permita o acesso ao microfone no Firefox.':e.message)
  } finally {
    finishConversation()
    recording = null
    mic.querySelector('span').textContent = 'Iniciar microfone'
    mic.setAttribute('aria-pressed','false')
    status($('.conversation').dataset.phase==='idle' ? $('#voice').textContent : '')
    model.disabled = asr.disabled = $('#mode').disabled = $('#engine').disabled = $('#spoken').disabled = false
    $('#wav').disabled = $('#send').disabled = $('#clear').disabled = input.disabled = false
    input.focus()
  }
}
async function addSpeech(message,text,speak,job) {
  text = spokenText(text,$('#spoken').value)
  if (!text) return
  const button = document.createElement('button')
  button.textContent = 'Ouvir'
  button.style.fontSize = '12px'
  button.onclick = async () => {
    if (recording) return
    if (player) {stopAudio();status('');return}
    button.disabled = true
    status('Gerando voz…')
    try {
      const audio = await synthesize(text,1,$('#engine').value,$('#spoken').value)
      if (!message.isConnected || recording) return
      stopAudio()
      player = new Audio(URL.createObjectURL(audio))
      player.onended = stopAudio
      player.onpause = ()=>{button.textContent='Ouvir'}
      await player.play()
      button.textContent = 'Parar'
      status('')
    } catch(e) {stopAudio();status(e.message)}
    finally {button.disabled=false}
  }
  message.append(button)
  if (!speak) return
  const {signal} = job
  signal.throwIfAborted()
  status('Gerando voz…')
  const audio = await generateSpeech(text,$('#engine').value,$('#spoken').value,signal)
  signal.throwIfAborted()
  await playClip(audio,signal,text)
}
$('#wav').onclick = () => {if (!$('#send').disabled) $('#upload').click()}
$('#upload').onchange = async event => {
  const file = event.target.files[0]
  if (!file || recording || $('#send').disabled) return
  event.target.value = ''
  if (file.size>6000000) return status('Use um WAV de até 6 MB e 30 segundos.')
  $('#mic').disabled = $('#wav').disabled = $('#send').disabled = $('#clear').disabled = input.disabled = true
  status('Transcrevendo no totem…')
  try {
    const {text} = await transcribe(file,$('#spoken').value,asr.value)
    if(text) checkedText(text)
    input.value = [input.value,text].filter(Boolean).join(' ')
    status(text?'Revise o texto antes de enviar.':'Nenhuma fala detectada.')
  } catch(e) {status(e.message)}
  finally {
    $('#mic').disabled = $('#wav').disabled = $('#send').disabled = $('#clear').disabled = input.disabled = false
    input.focus()
  }
}

async function playClip(audio,signal,phrase) {
  signal.throwIfAborted()
  const reference = await echoFilter.prepare(audio)
  signal.throwIfAborted()
  const clip = new Audio(URL.createObjectURL(audio))
  player = clip
  clip.onplaying=()=>echoFilter.start(reference)
  monitor.playing(phrase)
  status('Falando…')
  const lifetime = new AbortController()
  try {
    await new Promise((resolve,reject)=>{
      clip.onended = resolve
      clip.onerror = ()=>reject(Error('Falha na reprodução.'))
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true,signal:lifetime.signal})
      clip.play().catch(reject)
    })
  } finally {lifetime.abort(); if (player===clip) {monitor.ended();stopAudio()}}
}

async function speakStream(text,message,controller) {
  const lang = $('#spoken').value
  const engine = $('#engine').value
  const {signal} = controller
  let choices
  let firstPhrase = true
  let speech = Promise.resolve()
  let synthesis = Promise.resolve()
  let answer = '', pending = '', source = 'Qwen3', error
  const enqueue = phrase => {
    if (!phrase.trim()) return
    phrase=spokenText(phrase,lang)
    if (!phrase) return
    firstPhrase = false
    const prepared = synthesis.then(async()=>{
      signal.throwIfAborted()
      return generateSpeech(phrase.trim(),engine,lang,signal)
    })
    synthesis = prepared.catch(e=>{error=e})
    speech = speech.then(async()=>{
      const audio = await prepared
      signal.throwIfAborted()
      await playClip(audio,signal,phrase)
    }).catch(e=>{error=e})
  }
  try {
    const response = await beginResponse(text,lang,signal)
    if (!response.ok) throw Error('Falha ao iniciar a conversa.')
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = '', finished = false
    while (!finished) {
      const {value,done} = await reader.read()
      if (done) throw Error('Resposta interrompida.')
      buffer += value
      const lines = buffer.split('\n')
      buffer = lines.pop()
      for (const line of lines) {
        if (!line) continue
        const event = JSON.parse(line)
        if (event.error) throw Error(event.error)
        if (event.done) {finished=true;break}
        if (event.source) source=event.source
        if (event.choices) choices=event.choices
        if (!event.text) continue
        answer += event.text
        pending += event.text
        message.textContent = answer
        main.scrollTop = main.scrollHeight
        // Preserve sentence prosody. Only split a long clause at a word boundary.
        // A short opening clause lets Kokoro start while the next one is produced.
        // Wait for closing markup before splitting a structured block.
        if (/[<{[`]/.test(pending) || /https?:|www\./i.test(pending)) continue
        const opening = firstPhrase && engine==='kokoro' && pending.match(/^(.{9,36}?)\s+(?=(?:para|que|porque|quando|com|mas|e|ou|por|em)\s)/iu)
        const cut = opening || (engine==='kokoro' && pending.match(/^[\s\S]{12,}?[,:;]\s+/)) || pending.match(/^[\s\S]*?[.!?]\s+/) ||
          pending.match(/^[\s\S]{35,}?[;:,]\s+/) ||
          pending.match(/^[\s\S]{90,115}\s/)
        if (cut) {
          enqueue(cut[0])
          pending=pending.slice(cut[0].length)
        }
      }
    }
    enqueue(pending)
    if (!answer.trim()) throw Error('Resposta vazia.')

    const info=document.createElement('small')
    info.textContent=source+' · '+$('#engine').selectedOptions[0].textContent
    message.append(info)
    showChoices(message,choices)
    await speech
    signal.throwIfAborted()
    if (error) throw error
    history.push({role:'user',content:text},{role:'assistant',content:answer})
    history.splice(0,Math.max(0,history.length-6))
    status('')
  } catch(e) {
    controller.abort()
    const note=document.createElement('small')
    note.textContent=e.name==='AbortError'?'Resposta interrompida':e.message
    if (!answer) message.textContent=''
    message.append(note)
  } finally {
    if (answer) addSpeech(message,answer,false)
    main.scrollTop=main.scrollHeight
  }
}

function showChoices(message,choices) {
  if (!choices?.length) return
  const group=document.createElement('div')
  group.className='choices'
  for (const [label,question] of choices) {
    const option=document.createElement('button')
    option.textContent=label
    option.onclick=()=>{
      if (input.disabled || $('#send').disabled) return
      input.value=question
      input.focus()
      input.setSelectionRange(question.length,question.length)
    }
    group.append(option)
  }
  message.append(group)
}
