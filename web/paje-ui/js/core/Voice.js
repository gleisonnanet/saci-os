const api = '/api/voice/'
async function request(path, options) {
  const r = await fetch(api+path,options)
  if (!r.ok) {
    const detail = (await r.json()).detail
    throw Error(typeof detail === 'string' ? detail : 'Confira os dados de voz.')
  }
  return r
}
export async function synthesize(text, speed=1, engine='piper', language='pt-BR') {
  const body = JSON.stringify({text,language,engine,settings:{speed},return_base64:false})
  return (await request('generate',{method:'POST',headers:{'Content-Type':'application/json'},body})).blob()
}
export async function transcribe(wav,language='pt',engine='vox',signal) {
  const data = new FormData()
  data.append('file',wav,'speech.wav')
  data.append('language',language)
  data.append('engine',engine)
  data.append('task','transcribe')
  return (await request('transcribe',{method:'POST',body:data,signal})).json()
}
const channels = new WeakMap()
const contexts = new WeakMap()
export async function listen(signal, status, language, onCandidate, session, echoFilter, recognizer='vox',onVoiceActivity) {
  if (!navigator.mediaDevices?.getUserMedia) throw Error('Microfone exige HTTPS ou acesso local.')
  const stream = session || await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}})
  let context, socket, source, node, timer
  const lifetime = new AbortController()
  try {
    signal.throwIfAborted()
    context = contexts.get(stream)
    if (!context) {
      context = new AudioContext({sampleRate:16000})
      if (session) {
        contexts.set(stream,context)
        signal.addEventListener('abort',()=>{contexts.delete(stream);context.close()},{once:true})
      }
      await context.audioWorklet.addModule(new URL('./VoicePCM.js?v=2',import.meta.url))
    }
    await context.resume()
    signal.throwIfAborted()
    node = new AudioWorkletNode(context,'tribo-pcm')
    source = context.createMediaStreamSource(stream)
    const url = new URL(api+'listen',location.href)
    if (session) url.searchParams.set('continuous','1')
    if (session) url.searchParams.set('conversation',crypto.randomUUID())
    if (recognizer==='whisper') url.searchParams.set('recognizer',recognizer)
    if (language) url.searchParams.set('language',language)
    url.protocol = location.protocol==='https:'?'wss:':'ws:'
    const channel = channels.get(stream)
    socket = channel || new WebSocket(url)
    if (session && !channel) {
      channels.set(stream,socket)
      signal.addEventListener('abort',()=>{channels.delete(stream);socket.close(1000)},{once:true})
    }
    return await new Promise((resolve,reject)=>{
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true,signal:lifetime.signal})
      const timeout=()=>reject(Error('O serviço de voz demorou para responder.'))
      timer=setTimeout(timeout,channel ? 8000 : 65000)
      if (!channel) {
        socket.onopen=()=>{clearTimeout(timer);timer=setTimeout(timeout,8000)}
        status('Conectando ao serviço de voz…')
      }
      socket.onclose = e=>reject(Error(e.code===1000?'Nenhuma fala detectada.':'Serviço de voz indisponível.'))
      socket.onmessage = ({data})=>{
        const event = JSON.parse(data)
        if (event.event==='ready') {
          clearTimeout(timer)
          stream.getAudioTracks().forEach(track=>track.enabled=true)
          status('Ouvindo…')
          node.port.onmessage = e=>{
            if (socket.readyState!==1 || signal.aborted) return
            const frame=echoFilter ? echoFilter.filter(e.data) : e.data
            if (onVoiceActivity) {
              const samples=new Int16Array(frame)
              let energy=0
              for (const sample of samples) energy+=sample*sample
              if (energy>samples.length*200*200) onVoiceActivity()
            }
            socket.send(frame)
          }
          source.connect(node).connect(context.destination)
        }
        if (event.event==='speech_start') status('Fala detectada…')
        if (event.event==='candidate') onCandidate?.(event.text)
        if (event.event==='partial') status(event.text)
        if (event.event==='speech_end' && language) {
          if (event.audio_base64 && recognizer==='whisper') {
            const audio=new Blob([Uint8Array.from(atob(event.audio_base64),c=>c.charCodeAt(0))],{type:'audio/wav'})
            return resolve({preview:event.text,audio,limitReached:event.limit_reached})
          }
          return resolve(event.text)
        }
        if (event.event==='speech_end') resolve(new Blob([Uint8Array.from(atob(event.audio_base64),c=>c.charCodeAt(0))],{type:'audio/wav'}))
      }
      if (channel) socket.send('resume')
    })
  } finally {
    clearTimeout(timer)
    lifetime.abort()
    source?.disconnect()
    node?.disconnect()
    node?.port.close()
    if (!session) stream.getTracks().forEach(track=>track.stop())
    if (!session) socket?.close(1000)
    if (socket) socket.onmessage = socket.onclose = null
    if (!session) await context?.close()
  }
}
