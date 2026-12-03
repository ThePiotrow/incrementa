const sample = document.querySelector('#sample');
const form = document.querySelector('#action');
const result = document.querySelector('#result');

async function load(url) {
  const response = await fetch(url);
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error);
  return payload;
}

function row(title, value) {
  const term = document.createElement('dt');
  const description = document.createElement('dd');
  term.textContent = title;
  description.textContent = value;
  return [term, description];
}

try {
  const data = await load('/api/sample');
  sample.replaceChildren(
    ...row('Temps simulé', `${data.time / 1000} s`),
    ...row('Lingots', data.stock.bar),
    ...row('Minerai restant', data.stock.ore),
    ...row('Fontes terminées hors session', String(data.completions.length)),
  );
} catch (error) {
  sample.replaceChildren(...row('Erreur', error.message));
}

let request = 0;
form.addEventListener('submit', async event => {
  event.preventDefault();
  const id = ++request;
  result.textContent = 'Vérification…';
  try {
    const data = await load('/api/action?' + new URLSearchParams(new FormData(form)));
    if (id === request) result.textContent = data.allowed ? 'Action disponible' : `${data.code} : ${data.message}`;
  } catch (error) {
    if (id === request) result.textContent = error.message;
  }
});
