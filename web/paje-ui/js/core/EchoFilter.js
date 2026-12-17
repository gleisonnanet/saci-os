// PCM16 microphone frames and a short rolling reference from local playback.
// Match waveform shape despite gain and an unknown HDMI / room delay.
export class EchoFilter {
  clips=[]
  async prepare(blob) {
    const ctx=new OfflineAudioContext(1,1,16000)
    return (await ctx.decodeAudioData(await blob.arrayBuffer())).getChannelData(0)
  }
  start(samples) {
    this.clips=this.clips.filter(c=>performance.now()-c.start<c.samples.length/16+1200)
    this.clips.push({samples,start:performance.now()})
  }
  filter(buffer) {
    const frame=new Int16Array(buffer)
    const now=performance.now()
    if(!this.clips.length) return buffer
    let power=0
    for(let i=0;i<frame.length;i+=6) power+=frame[i]*frame[i]
    if(power<frame.length*100) return buffer
    this.clips=this.clips.filter(c=>now-c.start<c.samples.length/16+1200)
    for(const clip of this.clips) {
      const ref=clip.samples
      const center=Math.round((now-clip.start)*16)-frame.length
      const low=Math.max(0,center-9600)
      const high=Math.min(ref.length-frame.length,center+800)
      // Coarse scan, then verify candidate correlation across the full frame.
      let best=.24, lag=-1, gain=0
      for(let offset=low;offset<=high;offset+=2) {
        let dot=0,energy=0
        for(let i=0;i<frame.length;i+=6) {
          const r=ref[offset+i]
          dot+=frame[i]*r
          energy+=r*r
        }
        if(energy<1e-6 || dot*dot<.24*energy*power) continue
        let xy=0,xx=0,yy=0
        for(let i=0;i<frame.length;i++) {
          const x=frame[i],y=ref[offset+i]
          xy+=x*y
          xx+=x*x
          yy+=y*y
        }
        const similarity=xy*xy/(xx*yy)
        if(similarity>best) {best=similarity;lag=offset;gain=xy/yy}
      }
      if(lag>=0) {
        // Subtract only the matched projection. Preserve simultaneous speech.
        const result=new Int16Array(frame.length)
        for(let i=0;i<frame.length;i++) {
          result[i]=Math.max(-32768,Math.min(32767,Math.round(frame[i]-gain*ref[lag+i])))
        }
        return result.buffer
      }
    }
    return buffer
  }
}
