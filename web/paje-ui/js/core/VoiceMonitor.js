// Shared microphone constraints and local, low-latency speech arbitration.
export async function openMicrophone() {
  let selected
  if (location.hostname==='127.0.0.1' || location.hostname==='localhost') {
    // Pulse may restart on idle. Restore the kiosk user's output and input
    // before Firefox opens its streams. A remote browser uses its own devices.
    try {
      const r=await fetch('/api/audio',{cache:'no-store',signal:AbortSignal.timeout(2500)})
      if (r.ok) selected=(await r.json()).find(d=>d.kind==='source' && d.default)
    } catch { /* Allow browser capture without PulseAudio. */ }
  }
  const constraints={
    channelCount:1, echoCancellation:true, noiseSuppression:true, autoGainControl:false
  }
  const capture=()=>navigator.mediaDevices.getUserMedia({audio:constraints})
  const stream=await capture()
  if (!selected) return stream
  const matches=(await navigator.mediaDevices.enumerateDevices().catch(()=>[]))
    .filter(d=>d.kind==='audioinput' && d.label===selected.label)
  if (matches.length!==1 || matches[0].deviceId===stream.getAudioTracks()[0].getSettings().deviceId) return stream
  constraints.deviceId={exact:matches[0].deviceId}
  try {
    const preferred=await capture()
    stream.getTracks().forEach(t=>t.stop())
    return preferred
  } catch {return stream}
}

const clean = s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const stop = /^(?:por favor |pode )?(?:pare|para ai|parar|pausa|pause|espere|espera|aguarde|silencio|cancele|cancelar|chega|deixa eu falar|stop|wait|detente|espera un momento)\b/
const question = /^(?:que horas|o que|qual|quais|quanto|quanta|quantos|como|onde|quando|quem|por que|me diga|me explica|agora quero|what|where|when|how|why|who|donde|que hora|cuanto|cual)\b/

export class VoiceMonitor {
  constructor() {
    this.reference = ''
    this.until = 0
    this.interrupted = false
  }
  started() {
    this.overlap=performance.now()<=this.until
  }
  playing(text) {
    this.reference = (this.reference+' '+clean(text)).slice(-500)
    this.until = Infinity
  }
  ended() {this.until = performance.now()+900}
  echo(text) {
    if(performance.now()>this.until || !this.reference) return false
    if((' '+this.reference+' ').includes(' '+text+' ')) return true
    const tokens=text.split(' ')
    const known=new Set(this.reference.split(' '))
    return tokens.length>=3 && tokens.filter(t=>known.has(t)).length/tokens.length>=0.8
  }
  decide(raw, busy, final=false) {
    const text=clean(raw)
    if(/^(?:o|a|e|de|do|da|um|uma|em|que|para|por|com|as|os|mas|ao|no|na)$/.test(text)) return 'ignore'
    if(!text || this.echo(text)) return 'ignore'
    const command=stop.exec(text)
    if(command && (busy || this.interrupted)) {
      if(!final) {this.interrupted=true;return 'interrupt'}
      return text.slice(command[0].length).trim().replace(/^por favor$/,'') ? 'answer' : 'stop'
    }
    if(!busy && !this.overlap && performance.now()>this.until) return final?'answer':'wait'
    if(/^(?:sim|ok|certo|aham|uhum|entendi|legal|obrigado|obrigada|yes|si|ta bom)$/.test(text)) return 'ignore'
    if(question.test(text) && (final || text.split(' ').length>=3)) {
      this.interrupted=true
      return final?'answer':'interrupt'
    }
    if(final && /^(?:tribo|por favor|mude|troque|conte|explique|quero|agora|preciso|na verdade|nao era)\b/.test(text)) return 'answer'
    return 'ignore'
  }
  finish(raw,busy) {
    const action=this.decide(raw,busy,true)
    this.interrupted=false
    this.overlap=false
    return action
  }
}
