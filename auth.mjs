const byId = id => document.getElementById(id);
const form = byId('login-form');
const message = byId('login-message');
const role = byId('login-role');
const username = byId('login-user');
const firstAccess = byId('first-access');
const changeForm = byId('first-access-form');
const changeMessage = byId('first-access-message');
const newPassword = byId('new-password');
const confirmation = byId('confirm-password');

async function api(path, input) {
  const response = await fetch('/api/' + path, input && {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(input)
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), {status:response.status});
  return data;
}

function setLoginFields() {
  const student = role.value === 'estudante';
  byId('login-user-field').hidden = !student;
  username.required = student;
  message.textContent = '';
}
role.onchange = setLoginFields;
setLoginFields();

function submit(form, message, action) {
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    message.textContent = '';
    try { await action(); }
    catch (error) { message.textContent = error.message || 'Tente novamente.'; }
    finally { button.disabled = false; }
  };
}

submit(form, message, async () => {
  await api('session', {role:role.value, username:username.value, password:byId('login-password').value});
  location.reload();
});

submit(changeForm, changeMessage, async () => {
  if (newPassword.value !== confirmation.value) throw new Error('As senhas precisam ser iguais.');
  await api('session', {action:'change-password', password:newPassword.value});
  location.reload();
});

async function logout() {
  const button = this;
  button.disabled = true;
  try {
    await api('session', {action:'logout'});
    location.replace('/');
  } catch {
    window.alert('Não foi possível sair. Tente novamente.');
    button.disabled = false;
  }
}
byId('logout').onclick = logout;
byId('first-access-exit').onclick = logout;

function enableStudentPanel() {
  const panel = byId('students-panel');
  const list = byId('student-list');
  const status = byId('students-message');
  const credentials = byId('student-credentials');
  const credentialText = byId('credential-text');
  const newStudent = byId('student-form');
  const resetForm = byId('student-reset-form');
  const resetPassword = byId('student-reset-password');
  let resetTarget = null;
  function cancelReset() {
    resetTarget = null;
    resetForm.reset();
    resetForm.hidden = true;
  }
  byId('student-reset-cancel').onclick = cancelReset;
  const clearCredentials = () => { credentials.hidden = true; credentialText.value = ''; };
  const showCredentials = ({student, password}) => {
    if (!panel.open) return;
    credentialText.value = 'Usuário: ' + student.username + '\nSenha temporária: ' + password + '\nAcesse: ' + location.origin;
    credentials.hidden = false;
    credentialText.focus();
    credentialText.select();
  };

  async function refresh() {
    const {students} = await api('students');
    list.replaceChildren();
    for (const student of students) {
      const row = document.createElement('li');
      const label = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = student.name;
      const info = document.createElement('div');
      info.className = 'muted';
      const state = student.temporaryExpired ? 'Senha temporária expirada' : student.temporary ? 'Aguardando primeiro acesso' : 'Acesso ativo';
      info.textContent = student.username + ' · ' + state;
      label.append(name, info);
      const reset = document.createElement('button');
      reset.textContent = 'Redefinir senha';
      reset.setAttribute('aria-label', 'Redefinir senha de ' + student.name + ' (' + student.username + ')');
      reset.onclick = () => {
        cancelReset();
        clearCredentials();
        resetTarget = student;
        byId('student-reset-title').textContent = 'Redefinir senha de ' + student.name;
        resetForm.hidden = false;
        resetPassword.focus();
      };
      const remove = document.createElement('button');
      remove.textContent = 'Excluir aluno';
      remove.className = 'danger-action';
      remove.setAttribute('aria-label', 'Excluir aluno ' + student.name + ' (' + student.username + ')');
      remove.onclick = async () => {
        if (!window.confirm('Excluir a conta de ' + student.name + ' (' + student.username + ')? O acesso e todo o progresso serão apagados.')) return;
        status.textContent = '';
        clearCredentials();
        cancelReset();
        remove.disabled = true;
        try {
          await api('students', {action:'delete', username:student.username, id:student.id});
          row.remove();
          await refresh();
          status.textContent = 'Conta excluída.';
        } catch (error) { status.textContent = error.message; }
        finally { remove.disabled = false; }
      };
      const actions = document.createElement('div');
      actions.className = 'student-actions';
      actions.append(reset, remove);
      row.append(label, actions);
      list.append(row);
    }
    if (!students.length) {
      const empty = document.createElement('li');
      empty.textContent = 'Nenhum aluno cadastrado.';
      list.append(empty);
    }
  }

  submit(newStudent, status, async () => {
    const password = byId('student-password').value;
    const result = await api('students', {
      action:'create', name:byId('student-name').value, username:byId('student-username').value, password
    });
    newStudent.reset();
    showCredentials({...result, password});
    await refresh();
    status.textContent = 'Acesso criado.';
  });

  submit(resetForm, status, async () => {
    const target = resetTarget;
    if (!target) return;
    const password = resetPassword.value;
    const result = await api('students', {action:'reset', username:target.username, id:target.id, password});
    cancelReset();
    showCredentials({...result, password});
    await refresh();
    status.textContent = 'Senha redefinida.';
  });

  panel.addEventListener('close', () => {
    clearCredentials();
    cancelReset();
    newStudent.reset();
  });
  const opener = byId('students');
  opener.hidden = false;
  opener.onclick = async () => {
    list.replaceChildren();
    status.textContent = 'Carregando alunos…';
    panel.showModal();
    try { await refresh(); status.textContent = ''; }
    catch (error) { status.textContent = error.message; }
  };
}

try {
  const session = await api('session');
  document.body.dataset.role = session.role;
  if (session.temporary) {
    document.body.dataset.auth = 'first-access';
    firstAccess.hidden = false;
    newPassword.focus();
  } else {
    document.body.dataset.auth = 'app';
    byId('logout').hidden = false;
    if (session.role === 'dev') enableStudentPanel();
    await import('/app.js');
  }
} catch (error) {
  document.body.dataset.auth = 'login';
  if (error.status !== 401) message.textContent = error.message;
}
