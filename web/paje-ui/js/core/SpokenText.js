// The transcript stays intact. Only ordinary prose goes to the speakers.
export function spokenText(raw, lang='pt') {
  const text=raw.trim()
  const disk=text.match(/^(.+?) · ([\d.]+) \/ [\d.]+ GiB/)
  if (disk) return disk[1]+', '+disk[2].replace('.',lang==='en'?'.':',')+' gibibytes.'
  const clock=text.match(/^(.+?) · (\d\d:\d\d):\d\d · \d\d\/\d\d\/\d{4}$/)
  if (clock) return (clock[1]==='local'?'':clock[1]+', ')+clock[2]+'.'
  return text
    .replace(/<(think|analysis|tool_call|tool_result)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,' ')
    .replace(/```[\s\S]*?(?:```|$)|`[^`]*(?:`|$)/g,' ')
    .replace(/\{[\s\S]*$|\[\s*(?=["\d])[\s\S]*$/g,' ')
    .replace(/!?\[([^\]]+)\]\([^)]*\)/g,'$1')
    .replace(/https?:\/\/\S+|www\.\S+|<[^>]*(?:>|$)/gi,' ')
    .replace(/^(?:system|tool|developer|assistant|sistema|ferramenta)\s*:.*$/gim,'')
    .replace(/[*#_~|]+/g,' ').replace(/\s+/g,' ').trim()
}
