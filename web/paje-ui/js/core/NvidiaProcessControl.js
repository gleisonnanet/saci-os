const app = 'http://127.0.0.1:8001';
const local = 'http://127.0.0.1:8000';
const status = document.querySelector('#status');
const form = document.querySelector('#confirm-form');
const password = document.querySelector('#password');
const button = document.querySelector('#send');
let target = null;

async function call(path, data) {
  const response = await fetch('/api/nvidia-smi/' + path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(data),
    credentials: 'same-origin',
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : 'A operação foi recusada.');
  return result;
}

if (location.origin === local && parent !== window) {
  window.addEventListener('message', async event => {
    const data = event.data;
    if (event.origin !== app || event.source !== parent || target ||
        data?.type !== 'tribo:nvidia-control-target' || !Number.isSafeInteger(data.pid) ||
        typeof data.identity !== 'string' || !/^[a-f0-9]{64}$/.test(data.identity)) return;
    if (data.theme === 'light') document.documentElement.dataset.theme = 'light';
    target = {pid: data.pid, identity: data.identity};
    try {
      const process = await call('inspecionar', target);
      status.textContent = `${process.name} · PID ${process.pid} · ${process.owner}${process.elevated ? ' · autorização de administrador' : ''}`;
      form.hidden = false;
    } catch (error) {
      status.textContent = error.message || 'Não foi possível verificar o processo.';
    }
  });
  parent.postMessage({type: 'tribo:nvidia-control-ready'}, app);
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!target || button.disabled) return;
  const payload = {...target, action: document.querySelector('#action').value, password: password.value, confirmed: true};
  password.value = '';
  button.disabled = true;
  try {
    const result = await call('encerrar', payload);
    form.hidden = true;
    status.textContent = 'Sinal enviado ao PID ' + result.pid + '.';
    parent.postMessage({type: 'tribo:nvidia-control-sent', pid: result.pid}, app);
  } catch (error) {
    status.textContent = error.message || 'Não foi possível enviar o sinal.';
    form.querySelector('input[type=checkbox]').checked = false;
    button.disabled = false;
  }
});
