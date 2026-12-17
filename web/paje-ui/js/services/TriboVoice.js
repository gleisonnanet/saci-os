// Apps supply audio or text. The desktop owns the authenticated model service.
export function requestVoice(operation, parameters) {
  const desktop = new URL(document.referrer || location.href);
  if (parent === window || !['https:', 'http:'].includes(desktop.protocol))
    return Promise.reject(Error('Abra o aplicativo pelo desktop Tribo.'));
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => finish(null,'O serviço de voz não respondeu.'), 90000);
    function finish(value, error) {
      clearTimeout(timeout);
      channel.port1.close();
      if (error) reject(Error(error)); else resolve(value);
    }
    channel.port1.onmessage = e => finish(e.data.value,e.data.error);
    parent.postMessage({type:'tribo:voice',operation,parameters},desktop.origin,[channel.port2]);
  });
}
