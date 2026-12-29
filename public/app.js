const $ = (id) => document.getElementById(id);
const POINTS = { clean: 10, hinted: 8, gaveUp: 0 };
async function call(route, body) {
  const options = body && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
  const res = await fetch(route, options);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}
