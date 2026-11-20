const form = document.querySelector('#login-form');
const message = document.querySelector('#login-message');

async function updateSession(input) {
  const response = await fetch('/api/session',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  location.replace('/');
}

document.querySelector('#logout').onclick = async () => {
  try { await updateSession({logout:true}); }
  catch { window.alert('Não foi possível sair. Tente novamente.'); }
};

const response = await fetch('/api/course').catch(()=>null);
if (response?.ok) {
  document.body.dataset.auth = 'app';
  document.querySelector('#logout').hidden = false;
  await import('/app.js');
} else {
  document.body.dataset.auth = 'login';
  if (response?.status !== 401) {
    const data = await response?.json().catch(()=>null);
    message.textContent = data?.error ?? 'Não foi possível conectar à trilha.';
  }
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector('button');
    submit.disabled = true;
    try {
      await updateSession({
        role:document.querySelector('#login-role').value,
        password:document.querySelector('#login-password').value
      });
    } catch (error) {
      message.textContent = error.message;
      submit.disabled = false;
    }
  };
}
