const { createClient } = window.supabase;
import {
  SUPABASE_URL, SUPABASE_KEY, DOMINIO_USUARIOS, USUARIOS, CATEGORIAS, CLASES_CUENTA,
} from './config.js';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storageKey: 'lb188-auth', persistSession: true, autoRefreshToken: true },
});

const $app = document.getElementById('app');
const $modal = document.getElementById('modal');
const COLOR = { ingreso: '#B8862E', gasto: '#8F3F1E', marron: '#6B4528', texto2: '#7A6550', linea: '#EFE4D1' };

const estado = {
  yo: null,          // perfil propio
  pareja: null,      // perfil de la pareja
  cuentas: [],
  movs: [],
  vista: 'yo',       // 'yo' | 'pareja' | 'conjunta'
  mes: mesActual(),  // 'YYYY-MM'
  filtroTipo: 'todos',
  graficas: [],
};

// ---------------- utilidades ----------------
const fmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const dinero = (n) => fmt.format(Number(n) || 0);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function mesActual() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
function hoy() { const d = new Date(); return `${mesActual()}-${String(d.getDate()).padStart(2, '0')}`; }
function moverMes(m, delta) {
  const [y, mm] = m.split('-').map(Number);
  const d = new Date(y, mm - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function nombreMes(m, corto = false) {
  const [y, mm] = m.split('-').map(Number);
  const t = new Date(y, mm - 1, 1).toLocaleDateString('es-MX', corto ? { month: 'short' } : { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const fechaCorta = (f) => new Date(f + 'T12:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
const inicial = (n) => (n || '?').trim()[0].toUpperCase();

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('ver');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('ver'), 2600);
}

// ---------------- login ----------------
function pintarLogin(usuarioElegido = null, error = '') {
  destruirGraficas();
  if (!usuarioElegido) {
    const grupo = (p) => `
      <div class="pareja-grupo">
        <h3>Pareja ${p}</h3>
        <div class="personas">
          ${USUARIOS.filter((u) => u.pareja === p).map((u) => `
            <button class="persona" data-u="${u.usuario}">
              <span class="avatar ${p === 'B' ? 'b' : ''}">${inicial(u.nombre)}</span>${esc(u.nombre)}
            </button>`).join('')}
        </div>
      </div>`;
    $app.innerHTML = `
      <main class="login"><div class="login-caja">
        <div class="marca"><img src="icon.svg" alt=""><h1>LaBarranca188</h1></div>
        <p class="sub">Cuentas familiares · ¿Quién eres?</p>
        <div class="parejas">${grupo('A')}${grupo('B')}</div>
      </div></main>`;
    $app.querySelectorAll('.persona').forEach((b) => b.addEventListener('click', () => pintarLogin(b.dataset.u)));
    return;
  }
  const u = USUARIOS.find((x) => x.usuario === usuarioElegido);
  $app.innerHTML = `
    <main class="login"><div class="login-caja">
      <div class="marca"><img src="icon.svg" alt=""><h1>LaBarranca188</h1></div>
      <p class="sub">Cuentas familiares</p>
      <form class="pin-caja" id="f-pin">
        <span class="avatar ${u.pareja === 'B' ? 'b' : ''}">${inicial(u.nombre)}</span>
        <h2>Hola, ${esc(u.nombre)}</h2>
        <input class="pin-input num" id="pin" type="password" inputmode="numeric" pattern="[0-9]*"
          maxlength="6" autocomplete="current-password" placeholder="••••••" aria-label="PIN de 6 dígitos" required>
        <div class="error" id="err">${esc(error)}</div>
        <button class="btn bloque" id="entrar">Entrar</button>
        <button type="button" class="enlace" id="otro">No soy ${esc(u.nombre)}</button>
      </form>
    </div></main>`;
  const pin = document.getElementById('pin');
  pin.focus();
  document.getElementById('otro').onclick = () => pintarLogin();
  pin.addEventListener('input', () => { pin.value = pin.value.replace(/\D/g, ''); if (pin.value.length === 6) entrar(); });
  document.getElementById('f-pin').onsubmit = (e) => { e.preventDefault(); entrar(); };
  async function entrar() {
    const btn = document.getElementById('entrar');
    if (btn.disabled) return;
    btn.disabled = true; btn.textContent = 'Entrando…';
    const { error: e } = await sb.auth.signInWithPassword({
      email: `${u.usuario}@${DOMINIO_USUARIOS}`, password: pin.value,
    });
    if (e) { pintarLogin(u.usuario, 'PIN incorrecto. Intenta de nuevo.'); return; }
    await iniciar();
  }
}

// ---------------- datos ----------------
async function cargar() {
  const [c, m] = await Promise.all([
    sb.from('lb188_cuentas').select('*').order('es_conjunta', { ascending: false }).order('created_at'),
    sb.from('lb188_movimientos').select('*').order('fecha', { ascending: false }).order('created_at', { ascending: false }),
  ]);
  if (c.error || m.error) throw c.error || m.error;
  estado.cuentas = c.data; estado.movs = m.data;
}

async function iniciar() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return pintarLogin();
  const { data: perfiles, error } = await sb.from('lb188_perfiles').select('*');
  if (error || !perfiles?.length) { await sb.auth.signOut(); return pintarLogin(null, ''); }
  estado.yo = perfiles.find((p) => p.id === session.user.id);
  estado.pareja = perfiles.find((p) => p.id !== session.user.id) || null;
  if (!estado.yo) { await sb.auth.signOut(); return pintarLogin(); }
  try { await cargar(); } catch (e) { console.error(e); toast('No se pudieron cargar los datos'); }
  pintar();
}

// ---------------- vista ----------------
function cuentasDeVista() {
  const { vista, yo, pareja } = estado;
  return estado.cuentas.filter((c) => {
    if (vista === 'conjunta') return c.es_conjunta;
    if (vista === 'yo') return !c.es_conjunta && c.dueno_id === yo.id;
    return !c.es_conjunta && pareja && c.dueno_id === pareja.id;
  });
}
function saldoCuenta(c) {
  return estado.movs.filter((m) => m.cuenta_id === c.id)
    .reduce((s, m) => s + (m.tipo === 'ingreso' ? 1 : -1) * Number(m.monto), Number(c.saldo_inicial));
}
const nombrePersona = (id) => (id === estado.yo.id ? estado.yo.nombre : estado.pareja?.id === id ? estado.pareja.nombre : '—');

function pintar() {
  destruirGraficas();
  const { yo, pareja, vista, mes } = estado;
  const cuentas = cuentasDeVista();
  const ids = new Set(cuentas.map((c) => c.id));
  const movsVista = estado.movs.filter((m) => ids.has(m.cuenta_id));
  const movsMes = movsVista.filter((m) => m.fecha.startsWith(mes));
  const ing = movsMes.filter((m) => m.tipo === 'ingreso').reduce((s, m) => s + Number(m.monto), 0);
  const gas = movsMes.filter((m) => m.tipo === 'gasto').reduce((s, m) => s + Number(m.monto), 0);
  const saldoTotal = cuentas.reduce((s, c) => s + saldoCuenta(c), 0);
  const puedoEscribir = vista !== 'pareja';

  const nota = {
    yo: 'Tus cuentas personales. Lo que marques como privado solo lo ves tú.',
    pareja: pareja ? `Solo ves lo que ${esc(pareja.nombre)} comparte contigo; sus movimientos privados no aparecen.` : '',
    conjunta: `Cuenta${cuentas.length === 1 ? '' : 's'} de los dos: todo lo que hay aquí lo ven ${esc(yo.nombre)} y ${esc(pareja?.nombre || 'tu pareja')}.`,
  }[vista];

  const movsTabla = movsMes.filter((m) => estado.filtroTipo === 'todos' || m.tipo === estado.filtroTipo);

  $app.innerHTML = `
    <header class="barra"><div class="contenedor">
      <h1><img src="icon.svg" alt="">LaBarranca188</h1>
      <span class="hola">Hola, <strong>${esc(yo.nombre)}</strong> · Pareja ${yo.pareja}</span>
      <button class="btn sec chico" id="b-pin">Cambiar PIN</button>
      <button class="btn sec chico" id="b-salir">Salir</button>
    </div></header>
    <main class="contenedor">
      <div class="pestanas" role="tablist">
        ${pestana('yo', `${esc(yo.nombre)} (yo)`)}
        ${pareja ? pestana('pareja', esc(pareja.nombre)) : ''}
        ${pestana('conjunta', 'Conjunta')}
      </div>
      <p class="nota">${nota}</p>

      <div class="mes-nav">
        <button class="icono-btn" id="m-ant" aria-label="Mes anterior">◀</button>
        <strong>${nombreMes(mes)}</strong>
        <button class="icono-btn" id="m-sig" aria-label="Mes siguiente">▶</button>
        ${mes !== mesActual() ? '<button class="btn sec chico" id="m-hoy">Hoy</button>' : ''}
      </div>

      <section class="kpis">
        <div class="kpi"><div class="et"><span class="punto" style="background:${COLOR.ingreso}"></span>Ingresos del mes</div><div class="v num">${dinero(ing)}</div></div>
        <div class="kpi"><div class="et"><span class="punto" style="background:${COLOR.gasto}"></span>Gastos del mes</div><div class="v num">${dinero(gas)}</div></div>
        <div class="kpi"><div class="et">Balance del mes</div><div class="v num ${ing - gas < 0 ? 'negativo' : ''}">${dinero(ing - gas)}</div></div>
        <div class="kpi"><div class="et">${vista === 'pareja' ? 'Saldo visible' : 'Saldo en cuentas'}</div><div class="v num ${saldoTotal < 0 ? 'negativo' : ''}">${dinero(saldoTotal)}</div></div>
      </section>

      <section class="graficas">
        <div class="panel">
          <div class="cab"><div><h2>Ingresos vs gastos</h2><div class="sub">Últimos 6 meses</div></div>
            <div class="leyenda"><span><i class="punto" style="background:${COLOR.ingreso}"></i>Ingresos</span><span><i class="punto" style="background:${COLOR.gasto}"></i>Gastos</span></div>
          </div>
          <div class="lienzo"><canvas id="g-meses" aria-label="Ingresos y gastos de los últimos 6 meses"></canvas></div>
        </div>
        <div class="panel">
          <div class="cab"><div><h2>Gastos por categoría</h2><div class="sub">${nombreMes(mes)}</div></div></div>
          <div class="lienzo" id="w-cat"><canvas id="g-cat" aria-label="Gastos por categoría del mes"></canvas></div>
        </div>
        <div class="panel ancho">
          <div class="cab"><div><h2>Cuentas</h2><div class="sub">Saldo actual de cada cuenta</div></div>
            ${puedoEscribir ? '<button class="btn sec chico" id="b-cuenta">+ Nueva cuenta</button>' : ''}
          </div>
          ${cuentas.length ? `<div class="lienzo" style="height:${Math.max(90, cuentas.length * 44 + 30)}px"><canvas id="g-cuentas" aria-label="Saldo por cuenta"></canvas></div>
          <div class="cuentas" style="margin-top:12px">${cuentas.map(tarjetaCuenta).join('')}</div>`
    : `<div class="vacio">${vista === 'pareja' ? `${esc(pareja?.nombre || '')} todavía no comparte cuentas contigo.` : 'Aún no hay cuentas. Crea la primera con “+ Nueva cuenta”.'}</div>`}
        </div>
        <div class="panel ancho">
          <div class="cab"><div><h2>Movimientos</h2><div class="sub">${nombreMes(mes)} · ${movsTabla.length} registro${movsTabla.length === 1 ? '' : 's'}</div></div>
            <div class="filtros"><select id="f-tipo" aria-label="Filtrar por tipo">
              <option value="todos">Todos</option><option value="ingreso">Ingresos</option><option value="gasto">Gastos</option>
            </select></div>
          </div>
          ${movsTabla.length ? `<table class="movs"><thead><tr>
              <th>Fecha</th><th>Concepto</th><th class="col-cuenta">Cuenta</th><th class="monto">Monto</th><th></th>
            </tr></thead><tbody>${movsTabla.map(filaMov).join('')}</tbody></table>`
    : '<div class="vacio">Sin movimientos este mes.</div>'}
        </div>
      </section>
    </main>
    ${puedoEscribir ? '<button class="btn fab" id="b-mov">+ Movimiento</button>' : ''}`;

  // eventos
  $app.querySelectorAll('.pestana').forEach((b) => b.onclick = () => { estado.vista = b.dataset.v; pintar(); });
  document.getElementById('m-ant').onclick = () => { estado.mes = moverMes(estado.mes, -1); pintar(); };
  document.getElementById('m-sig').onclick = () => { estado.mes = moverMes(estado.mes, 1); pintar(); };
  document.getElementById('m-hoy')?.addEventListener('click', () => { estado.mes = mesActual(); pintar(); });
  document.getElementById('b-salir').onclick = async () => { await sb.auth.signOut(); estado.vista = 'yo'; pintarLogin(); };
  document.getElementById('b-pin').onclick = formPin;
  document.getElementById('b-cuenta')?.addEventListener('click', () => formCuenta());
  document.getElementById('b-mov')?.addEventListener('click', () => formMov());
  const ft = document.getElementById('f-tipo');
  ft.value = estado.filtroTipo; ft.onchange = () => { estado.filtroTipo = ft.value; pintar(); };
  $app.querySelectorAll('[data-editar-mov]').forEach((b) => b.onclick = () => formMov(estado.movs.find((m) => m.id === b.dataset.editarMov)));
  $app.querySelectorAll('[data-editar-cuenta]').forEach((b) => b.onclick = () => formCuenta(estado.cuentas.find((c) => c.id === b.dataset.editarCuenta)));

  graficaMeses(movsVista);
  graficaCategorias(movsMes);
  if (cuentas.length) graficaCuentas(cuentas);
}

function pestana(v, texto) {
  return `<button class="pestana" role="tab" data-v="${v}" aria-selected="${estado.vista === v}">${texto}</button>`;
}

function tarjetaCuenta(c) {
  const s = saldoCuenta(c);
  const editable = c.es_conjunta || c.dueno_id === estado.yo.id;
  return `<div class="cuenta">
    <div class="fila"><span class="nom">${esc(c.nombre)}</span>
      ${editable ? `<button class="icono-btn" data-editar-cuenta="${c.id}" aria-label="Editar cuenta ${esc(c.nombre)}">✎</button>` : ''}</div>
    <span class="saldo num ${s < 0 ? 'negativo' : ''}">${dinero(s)}</span>
    <span class="meta">${CLASES_CUENTA[c.clase] || c.clase}
      ${c.es_conjunta ? '<span class="etiqueta">Conjunta</span>'
    : c.visibilidad === 'privado' ? '<span class="etiqueta priv">🔒 Solo yo</span>' : '<span class="etiqueta">Compartida con pareja</span>'}
    </span></div>`;
}

function filaMov(m) {
  const cuenta = estado.cuentas.find((c) => c.id === m.cuenta_id);
  const mio = m.usuario_id === estado.yo.id;
  const autor = estado.vista === 'conjunta' ? ` · por ${esc(nombrePersona(m.usuario_id))}` : '';
  return `<tr>
    <td class="num">${fechaCorta(m.fecha)}</td>
    <td><div>${esc(m.categoria)} ${m.visibilidad === 'privado' ? '<span class="etiqueta priv">🔒 Privado</span>' : ''}</div>
      <div class="desc">${esc(m.descripcion || '')}${autor}</div></td>
    <td class="col-cuenta desc">${esc(cuenta?.nombre || '')}</td>
    <td class="monto num ${m.tipo === 'ingreso' ? 'signo-i' : 'signo-g'}">${m.tipo === 'ingreso' ? '+' : '−'}${dinero(m.monto)}</td>
    <td class="acc">${mio ? `<button class="icono-btn" data-editar-mov="${m.id}" aria-label="Editar movimiento">✎</button>` : ''}</td>
  </tr>`;
}

// ---------------- gráficas ----------------
function destruirGraficas() { estado.graficas.forEach((g) => g.destroy()); estado.graficas = []; }

const baseOpc = () => ({
  responsive: true, maintainAspectRatio: false, animation: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: '#4A2F1B', titleColor: '#F5EEE1', bodyColor: '#F5EEE1', padding: 10, cornerRadius: 10,
      callbacks: { label: (c) => ` ${c.dataset.label ? c.dataset.label + ': ' : ''}${dinero(c.raw)}` },
    },
  },
});
const ejes = (horizontal) => {
  const valor = {
    grid: { color: COLOR.linea }, border: { display: false },
    ticks: { color: COLOR.texto2, maxTicksLimit: 6, maxRotation: 0, callback: (v) => compacto(v) },
  };
  const cat = { grid: { display: false }, border: { color: '#E3D5BE' }, ticks: { color: COLOR.texto2 } };
  return horizontal ? { x: valor, y: cat } : { x: cat, y: valor };
};
function compacto(v) {
  const a = Math.abs(v);
  const s = v < 0 ? '−' : '';
  const r = (n) => (Number.isInteger(n) ? n : n.toFixed(1));
  if (a >= 1e6) return `${s}$${r(Math.round(a / 1e5) / 10)}M`;
  if (a >= 1e3) return `${s}$${r(Math.round(a / 100) / 10)}k`;
  return `${s}$${Math.round(a)}`;
}
const barra = { borderRadius: 4, borderSkipped: 'start', maxBarThickness: 34, borderColor: '#FFFBF4', borderWidth: 0 };

function graficaMeses(movs) {
  const meses = [...Array(6)].map((_, i) => moverMes(estado.mes, i - 5));
  const suma = (mes, tipo) => movs.filter((m) => m.tipo === tipo && m.fecha.startsWith(mes)).reduce((s, m) => s + Number(m.monto), 0);
  if (!meses.some((m) => suma(m, 'ingreso') || suma(m, 'gasto'))) {
    document.getElementById('g-meses').parentElement.innerHTML = '<div class="vacio">Sin movimientos en los últimos 6 meses.</div>';
    return;
  }
  estado.graficas.push(new Chart(document.getElementById('g-meses'), {
    type: 'bar',
    data: {
      labels: meses.map((m) => nombreMes(m, true)),
      datasets: [
        { label: 'Ingresos', data: meses.map((m) => suma(m, 'ingreso')), backgroundColor: COLOR.ingreso, ...barra },
        { label: 'Gastos', data: meses.map((m) => suma(m, 'gasto')), backgroundColor: COLOR.gasto, ...barra },
      ],
    },
    options: { ...baseOpc(), scales: ejes(false), datasets: { bar: { categoryPercentage: 0.7, barPercentage: 0.92 } }, interaction: { mode: 'index', intersect: false } },
  }));
}

function graficaCategorias(movsMes) {
  const tot = {};
  movsMes.filter((m) => m.tipo === 'gasto').forEach((m) => { tot[m.categoria] = (tot[m.categoria] || 0) + Number(m.monto); });
  const filas = Object.entries(tot).sort((a, b) => b[1] - a[1]);
  const w = document.getElementById('w-cat');
  if (!filas.length) { w.innerHTML = '<div class="vacio">Sin gastos este mes.</div>'; return; }
  w.style.height = `${Math.max(160, filas.length * 34 + 30)}px`;
  estado.graficas.push(new Chart(document.getElementById('g-cat'), {
    type: 'bar',
    data: { labels: filas.map((f) => f[0]), datasets: [{ label: 'Gasto', data: filas.map((f) => f[1]), backgroundColor: COLOR.gasto, ...barra, maxBarThickness: 22 }] },
    options: { ...baseOpc(), indexAxis: 'y', scales: ejes(true) },
  }));
}

function graficaCuentas(cuentas) {
  const datos = cuentas.map(saldoCuenta);
  if (datos.every((v) => v === 0)) { document.getElementById('g-cuentas').parentElement.remove(); return; }
  estado.graficas.push(new Chart(document.getElementById('g-cuentas'), {
    type: 'bar',
    data: {
      labels: cuentas.map((c) => c.nombre),
      datasets: [{ label: 'Saldo', data: datos, backgroundColor: datos.map((v) => (v < 0 ? '#A3341F' : COLOR.marron)), ...barra, maxBarThickness: 24 }],
    },
    options: { ...baseOpc(), indexAxis: 'y', scales: ejes(true) },
  }));
}

// ---------------- formularios ----------------
function abrirModal(html, alMontar) {
  $modal.innerHTML = html;
  $modal.showModal();
  $modal.querySelector('[data-cerrar]')?.addEventListener('click', () => $modal.close());
  alMontar?.($modal);
}
$modal.addEventListener('click', (e) => { if (e.target === $modal) $modal.close(); });

function cuentasEscribibles() {
  return estado.cuentas.filter((c) => c.es_conjunta || c.dueno_id === estado.yo.id);
}

function formMov(mov = null) {
  const cuentas = cuentasEscribibles();
  if (!cuentas.length) { toast('Primero crea una cuenta'); return; }
  const vistaIds = new Set(cuentasDeVista().map((c) => c.id));
  const cuentaDef = mov?.cuenta_id || cuentas.find((c) => vistaIds.has(c.id))?.id || cuentas[0].id;
  const tipo = mov?.tipo || 'gasto';
  const etiquetaCuenta = (c) => (c.es_conjunta ? `${c.nombre} (conjunta)` : c.nombre);
  abrirModal(`
    <form class="form" id="f-mov">
      <h2>${mov ? 'Editar movimiento' : 'Nuevo movimiento'}</h2>
      <div class="segmento" role="radiogroup" aria-label="Tipo">
        <label><input type="radio" name="tipo" value="gasto" ${tipo === 'gasto' ? 'checked' : ''}><span>Gasto</span></label>
        <label><input type="radio" name="tipo" value="ingreso" ${tipo === 'ingreso' ? 'checked' : ''}><span>Ingreso</span></label>
      </div>
      <div class="dos">
        <label class="campo"><span>Monto (MXN)</span><input name="monto" type="number" inputmode="decimal" step="0.01" min="0.01" required value="${mov?.monto ?? ''}" placeholder="0.00"></label>
        <label class="campo"><span>Fecha</span><input name="fecha" type="date" required value="${mov?.fecha || (estado.mes === mesActual() ? hoy() : estado.mes + '-01')}"></label>
      </div>
      <label class="campo"><span>Cuenta</span><select name="cuenta_id">
        ${cuentas.map((c) => `<option value="${c.id}" ${c.id === cuentaDef ? 'selected' : ''}>${esc(etiquetaCuenta(c))}</option>`).join('')}
      </select></label>
      <label class="campo"><span>Categoría</span><select name="categoria"></select></label>
      <label class="campo"><span>Descripción (opcional)</span><input name="descripcion" maxlength="140" value="${esc(mov?.descripcion || '')}" placeholder="Ej. Súper de la semana"></label>
      <div class="campo"><span>¿Quién lo puede ver?</span>
        <div class="segmento" role="radiogroup" aria-label="Visibilidad">
          <label><input type="radio" name="visibilidad" value="compartido" ${(mov?.visibilidad || 'compartido') === 'compartido' ? 'checked' : ''}><span>Mi pareja también</span></label>
          <label><input type="radio" name="visibilidad" value="privado" ${mov?.visibilidad === 'privado' ? 'checked' : ''}><span>🔒 Solo yo</span></label>
        </div>
        <span class="ayuda" id="ayuda-vis"></span>
      </div>
      <div class="error" id="err-mov"></div>
      <div class="acciones">
        ${mov ? '<button type="button" class="btn peligro" id="borrar" style="margin-right:auto">Borrar</button>' : ''}
        <button type="button" class="btn sec" data-cerrar>Cancelar</button>
        <button class="btn" id="guardar">Guardar</button>
      </div>
    </form>`, (m) => {
    const f = m.querySelector('#f-mov');
    const selCat = f.categoria;
    const pintarCats = () => {
      const t = f.tipo.value;
      const actual = mov?.tipo === t ? mov.categoria : null;
      const lista = [...CATEGORIAS[t]];
      if (actual && !lista.includes(actual)) lista.unshift(actual);
      selCat.innerHTML = lista.map((c) => `<option ${c === actual ? 'selected' : ''}>${esc(c)}</option>`).join('');
    };
    const ajustarVis = () => {
      const c = estado.cuentas.find((x) => x.id === f.cuenta_id.value);
      const forzado = c?.es_conjunta ? 'compartido' : c?.visibilidad === 'privado' ? 'privado' : null;
      f.querySelectorAll('input[name=visibilidad]').forEach((r) => {
        r.disabled = !!forzado; if (forzado) r.checked = r.value === forzado;
      });
      m.querySelector('#ayuda-vis').textContent = c?.es_conjunta ? 'En la cuenta conjunta todo es visible para los dos.'
        : forzado ? 'Esta cuenta es solo tuya, así que el movimiento es privado.' : '';
    };
    f.querySelectorAll('input[name=tipo]').forEach((r) => r.onchange = pintarCats);
    f.cuenta_id.onchange = ajustarVis;
    pintarCats(); ajustarVis();
    f.monto.focus();
    m.querySelector('#borrar')?.addEventListener('click', async () => {
      if (!confirm('¿Borrar este movimiento?')) return;
      const { error } = await sb.from('lb188_movimientos').delete().eq('id', mov.id);
      if (error) { m.querySelector('#err-mov').textContent = 'No se pudo borrar.'; return; }
      $modal.close(); await refrescar('Movimiento borrado');
    });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const btn = m.querySelector('#guardar'); btn.disabled = true;
      const vis = f.querySelector('input[name=visibilidad]:checked')?.value || 'compartido';
      const datos = {
        tipo: f.tipo.value, monto: Number(f.monto.value), fecha: f.fecha.value, cuenta_id: f.cuenta_id.value,
        categoria: selCat.value, descripcion: f.descripcion.value.trim() || null, visibilidad: vis,
      };
      const q = mov ? sb.from('lb188_movimientos').update(datos).eq('id', mov.id)
        : sb.from('lb188_movimientos').insert({ ...datos, usuario_id: estado.yo.id });
      const { error } = await q;
      if (error) { console.error(error); m.querySelector('#err-mov').textContent = 'No se pudo guardar.'; btn.disabled = false; return; }
      estado.mes = datos.fecha.slice(0, 7);
      $modal.close(); await refrescar(mov ? 'Movimiento actualizado' : 'Movimiento guardado');
    };
  });
}

function formCuenta(cuenta = null) {
  const conjunta = cuenta ? cuenta.es_conjunta : estado.vista === 'conjunta';
  abrirModal(`
    <form class="form" id="f-cuenta">
      <h2>${cuenta ? 'Editar cuenta' : conjunta ? 'Nueva cuenta conjunta' : 'Nueva cuenta'}</h2>
      <label class="campo"><span>Nombre</span><input name="nombre" required maxlength="60" value="${esc(cuenta?.nombre || '')}" placeholder="Ej. BBVA nómina"></label>
      <div class="dos">
        <label class="campo"><span>Tipo</span><select name="clase">
          ${Object.entries(CLASES_CUENTA).map(([k, v]) => `<option value="${k}" ${(cuenta?.clase || 'banco') === k ? 'selected' : ''}>${v}</option>`).join('')}
        </select></label>
        <label class="campo"><span>Saldo inicial (MXN)</span><input name="saldo_inicial" type="number" step="0.01" inputmode="decimal" value="${cuenta?.saldo_inicial ?? 0}"></label>
      </div>
      ${conjunta ? '<p class="ayuda">Las cuentas conjuntas las ven y usan los dos miembros de la pareja.</p>' : `
      <div class="campo"><span>¿Tu pareja puede ver esta cuenta?</span>
        <div class="segmento">
          <label><input type="radio" name="visibilidad" value="compartido" ${(cuenta?.visibilidad || 'compartido') === 'compartido' ? 'checked' : ''}><span>Sí, compartida</span></label>
          <label><input type="radio" name="visibilidad" value="privado" ${cuenta?.visibilidad === 'privado' ? 'checked' : ''}><span>🔒 Solo yo</span></label>
        </div>
        <span class="ayuda">Si es compartida, tu pareja verá la cuenta y los movimientos que no marques como privados.</span>
      </div>`}
      <div class="error" id="err-cta"></div>
      <div class="acciones">
        ${cuenta ? '<button type="button" class="btn peligro" id="borrar" style="margin-right:auto">Borrar</button>' : ''}
        <button type="button" class="btn sec" data-cerrar>Cancelar</button>
        <button class="btn" id="guardar">Guardar</button>
      </div>
    </form>`, (m) => {
    const f = m.querySelector('#f-cuenta');
    f.nombre.focus();
    m.querySelector('#borrar')?.addEventListener('click', async () => {
      const n = estado.movs.filter((x) => x.cuenta_id === cuenta.id).length;
      if (!confirm(`¿Borrar la cuenta "${cuenta.nombre}"${n ? ` y sus movimientos (${n} que puedes ver)` : ''}? No se puede deshacer.`)) return;
      const { error } = await sb.from('lb188_cuentas').delete().eq('id', cuenta.id);
      if (error) { m.querySelector('#err-cta').textContent = 'No se pudo borrar.'; return; }
      $modal.close(); await refrescar('Cuenta borrada');
    });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const btn = m.querySelector('#guardar'); btn.disabled = true;
      const datos = {
        nombre: f.nombre.value.trim(), clase: f.clase.value, saldo_inicial: Number(f.saldo_inicial.value) || 0,
        visibilidad: conjunta ? 'compartido' : f.querySelector('input[name=visibilidad]:checked').value,
      };
      const q = cuenta ? sb.from('lb188_cuentas').update(datos).eq('id', cuenta.id)
        : sb.from('lb188_cuentas').insert({ ...datos, es_conjunta: conjunta, dueno_id: conjunta ? null : estado.yo.id, pareja: estado.yo.pareja });
      const { error } = await q;
      if (error) { console.error(error); m.querySelector('#err-cta').textContent = 'No se pudo guardar.'; btn.disabled = false; return; }
      if (cuenta && !conjunta && datos.visibilidad === 'privado' && cuenta.visibilidad !== 'privado') {
        // al volver privada una cuenta, sus movimientos pasan a privados (al compartirla de nuevo siguen privados)
        await sb.from('lb188_movimientos').update({ visibilidad: 'privado' }).eq('cuenta_id', cuenta.id).eq('usuario_id', estado.yo.id);
      }
      $modal.close(); await refrescar(cuenta ? 'Cuenta actualizada' : 'Cuenta creada');
    };
  });
}

function formPin() {
  abrirModal(`
    <form class="form" id="f-npin">
      <h2>Cambiar PIN</h2>
      <label class="campo"><span>Nuevo PIN (6 dígitos)</span><input name="p1" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="new-password"></label>
      <label class="campo"><span>Repite el PIN</span><input name="p2" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="new-password"></label>
      <div class="error" id="err-pin"></div>
      <div class="acciones"><button type="button" class="btn sec" data-cerrar>Cancelar</button><button class="btn">Guardar</button></div>
    </form>`, (m) => {
    const f = m.querySelector('#f-npin');
    f.p1.focus();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const err = m.querySelector('#err-pin');
      if (!/^\d{6}$/.test(f.p1.value)) { err.textContent = 'El PIN debe tener 6 números.'; return; }
      if (f.p1.value !== f.p2.value) { err.textContent = 'Los PIN no coinciden.'; return; }
      const { error } = await sb.auth.updateUser({ password: f.p1.value });
      if (error) { err.textContent = /same|different/i.test(error.message) ? 'Ese ya es tu PIN actual.' : 'No se pudo cambiar el PIN.'; return; }
      $modal.close(); toast('PIN actualizado');
    };
  });
}

async function refrescar(msg) {
  try { await cargar(); } catch (e) { console.error(e); }
  pintar(); if (msg) toast(msg);
}

sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') pintarLogin(); });
iniciar();
