/**
 * benchmark-examen.js — Mide latencia con autenticación JWT para Actividad F
 * Uso: node benchmark-examen.js <URL> [numero_de_peticiones] [metodo] [bodyJSON]
 */

const url = process.argv[2];
const n = Number(process.argv[3]) || 200;
const metodo = (process.argv[4] || 'GET').toUpperCase();
const bodyFile = process.argv[5];

if (!url) {
  console.error('Falta la URL.\n   Uso: node benchmark-examen.js <URL> [numero_de_peticiones] [metodo] [bodyFile.json]');
  process.exit(1);
}

let bodyJson = null;
if (bodyFile) {
  const fs = require('fs');
  bodyJson = fs.readFileSync(bodyFile, 'utf8');
  console.log('Body JSON leído de archivo:', bodyFile);
}

async function getToken() {
  const res = await fetch('http://localhost:3000/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin' }),
  });
  const data = await res.json();
  return data.access_token;
}

function percentil(valoresOrdenados, p) {
  const idx = Math.ceil((p / 100) * valoresOrdenados.length) - 1;
  return valoresOrdenados[Math.max(0, idx)];
}

(async () => {
  const token = await getToken();
  console.log(`\n▶️  Midiendo ${metodo} ${url}  (${n} peticiones)\n`);
  console.log(`Token obtenido: ${token.substring(0, 20)}...\n`);

  const tiempos = [];
  let errores = 0;

  const fetchOptions = {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  };
  if (bodyJson) {
    fetchOptions.body = bodyJson;
  }

  for (let i = 0; i < n; i++) {
    const inicio = Date.now();
    try {
      const res = await fetch(url, fetchOptions);
      await res.text();
      if (!res.ok) {
        errores++;
        console.log(`Error en petición ${i + 1}: status ${res.status}`);
      }
    } catch (e) {
      errores++;
      console.log(`Excepción en petición ${i + 1}: ${e.message}`);
    }
    tiempos.push(Date.now() - inicio);
    if ((i + 1) % 50 === 0) process.stdout.write(`  ${i + 1}/${n}\r`);
  }

  tiempos.sort((a, b) => a - b);
  const suma = tiempos.reduce((s, t) => s + t, 0);
  const prom = suma / tiempos.length;

  console.log('\n──────────── RESULTADOS ────────────');
  console.log(`Peticiones        : ${n}`);
  console.log(`Latencia promedio : ${prom.toFixed(2)} ms`);
  console.log(`Latencia p95      : ${percentil(tiempos, 95).toFixed(2)} ms`);
  console.log(`Latencia máx      : ${tiempos[tiempos.length - 1].toFixed(2)} ms`);
  console.log(`Errores           : ${errores}`);
  console.log('────────────────────────────────────');
  console.log('\n Fila para el README:');
  console.log(`| ${url} | ${prom.toFixed(2)} | ${percentil(tiempos, 95).toFixed(2)} | ${tiempos[tiempos.length - 1].toFixed(2)} |\n`);
})();
