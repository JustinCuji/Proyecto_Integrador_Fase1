/* ==========================================================================
   GUERRILLA BOX - PROTOTIPO INICIAL (HTML + CSS + JS)
   Archivo: app.js
   Propósito: Simular de forma interactiva el flujo completo de gestión de
   clases, cupos, créditos mensuales y reservas para el box de CrossFit
   "Guerrilla Box" en Gualaceo, Ecuador, antes de trasladar la solución a
   Angular y Cloud Firestore en los siguientes pasos de la Fase I.

   Reglas de negocio implementadas en este prototipo:
   1. Zona horaria oficial: America/Guayaquil (UTC-5).
   2. Cada clase dura 60 minutos (1 hora) y tiene un tope de 15 cupos/puestos.
   3. Franjas horarias permitidas: mañana (06:00 a 10:00) y tarde/noche (16:00 a 21:00).
   4. Créditos mensuales: cada reserva confirmada consume 1 crédito; además, se
      descuenta 1 crédito por cada día transcurrido sin reserva dentro del ciclo.
      Si el saldo llega a 0, se bloquean nuevas reservas.
   5. Estados de reserva: CONFIRMADA, CANCELADA y ATENDIDA.
   ========================================================================== */

// --------------------------------------------------------------------------
// 1. CONFIGURACIÓN GENERAL Y BLOQUES HORARIOS DE 1 HORA
// Centralizamos aquí los parámetros del negocio para evitar repetir números
// mágicos en distintas funciones y facilitar su migración a Angular.
// --------------------------------------------------------------------------
const CONFIG = {
  timezone: "America/Guayaquil", // Zona horaria de Gualaceo (UTC-5)
  cuposPorClase: 15,             // Máximo de 15 atletas/puestos por bloque de 1 hora
  duracionMinutos: 60,           // Cada clase dura exactamente 1 hora (60 min)
  bloquesManana: [
    { inicio: "06:00", fin: "07:00" },
    { inicio: "07:00", fin: "08:00" },
    { inicio: "08:00", fin: "09:00" },
    { inicio: "09:00", fin: "10:00" }
  ],
  bloquesTarde: [
    { inicio: "16:00", fin: "17:00" },
    { inicio: "17:00", fin: "18:00" },
    { inicio: "18:00", fin: "19:00" },
    { inicio: "19:00", fin: "20:00" },
    { inicio: "20:00", fin: "21:00" }
  ]
};

// Unimos ambos arreglos en una sola lista de 9 bloques diarios de 1 hora
const TODOS_LOS_BLOQUES = [...CONFIG.bloquesManana, ...CONFIG.bloquesTarde];

// --------------------------------------------------------------------------
// 2. ESTADO INICIAL DE DATOS FICTICIOS (Servicios, Atleta y Reservas)
// Representa los datos de prueba en memoria para validar la interfaz y las
// reglas antes de conectar Cloud Firestore en el Paso 6.
// --------------------------------------------------------------------------
const state = {
  rolActual: "CLIENTE", // Roles previstos en el dominio: CLIENTE y ADMIN
  usuarioActivo: {
    id: "usr-1",
    nombre: "Juan Pérez",
    email: "atleta@guerrillabox.ec",
    rol: "CLIENTE",
    creditosTotales: 24,          // Créditos asignados en el plan mensual
    creditosPorReserva: 0,        // Se calcula dinámicamente según reservas activas/atendidas
    descuentoDiasSinReserva: 2,   // Créditos descontados por días transcurridos sin reserva
    creditosDisponibles: 22       // Saldo final disponible para reservar
  },
  servicios: [
    {
      id: "srv-wod",
      nombre: "CrossFit WOD",
      descripcion: "Entrenamiento funcional de alta intensidad con calentamiento, fuerza y WOD del día.",
      duracion: 60,
      activo: true
    },
    {
      id: "srv-wl",
      nombre: "Weightlifting & Técnica",
      descripcion: "Enfoque en técnica de levantamiento olímpico (Snatch, Clean & Jerk) y fuerza.",
      duracion: 60,
      activo: true
    },
    {
      id: "srv-metcon",
      nombre: "MetCon & Conditioning",
      descripcion: "Acondicionamiento metabólico y resistencia cardiovascular por intervalos.",
      duracion: 60,
      activo: true
    },
    {
      id: "srv-open",
      nombre: "Open Box / Fundamentos",
      descripcion: "Práctica guiada de movimientos base, movilidad y trabajo específico.",
      duracion: 60,
      activo: true
    }
  ],
  reservas: [
    {
      id: "res-101",
      clienteId: "usr-1",
      clienteNombre: "Juan Pérez",
      servicioId: "srv-wod",
      servicioNombre: "CrossFit WOD",
      fecha: obtenerFechaHoyGuayaquil(), // Fecha actual en zona horaria de Gualaceo
      inicio: "18:00",
      fin: "19:00",
      puesto: "Puesto #01",
      estado: "CONFIRMADA"
    }
  ]
};

// --------------------------------------------------------------------------
// 3. UTILIDADES DE FECHA, HORA Y MENSAJES ACCESIBLES
// Garantizan que todas las validaciones de fecha usen la zona horaria de
// Gualaceo y que el usuario reciba retroalimentación clara y visible.
// --------------------------------------------------------------------------

/**
 * Obtiene la fecha actual en formato YYYY-MM-DD forzada a la zona horaria
 * "America/Guayaquil" (UTC-5), evitando desfases por la configuración local
 * del sistema operativo o del navegador.
 */
function obtenerFechaHoyGuayaquil() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: CONFIG.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const y = partes.find((p) => p.type === "year").value;
  const m = partes.find((p) => p.type === "month").value;
  const d = partes.find((p) => p.type === "day").value;
  return `${y}-${m}-${d}`;
}

/**
 * Muestra un mensaje de estado en el contenedor #global-alert.
 * @param {string} mensaje - Texto explicativo para el usuario.
 * @param {"ok"|"warn"|"err"} tipo - Estilo visual según éxito, advertencia o error.
 */
function mostrarAlerta(mensaje, tipo = "ok") {
  const alerta = document.getElementById("global-alert");
  alerta.textContent = mensaje;
  alerta.className = `alert alert-${tipo}`;
}

/**
 * Verifica si una fecha (YYYY-MM-DD) es anterior al día de hoy en Gualaceo.
 * Si es anterior, se considera pasada y no se permite reservar en ella.
 */
function esFechaPasada(fechaStr) {
  return fechaStr < obtenerFechaHoyGuayaquil();
}

/**
 * Comprueba que la hora de inicio seleccionada corresponda a uno de los
 * bloques autorizados de 1 hora (06:00-10:00 o 16:00-21:00).
 */
function esBloqueValido(inicioStr) {
  return TODOS_LOS_BLOQUES.some((b) => b.inicio === inicioStr);
}

// --------------------------------------------------------------------------
// 4. REGLAS DE CUPOS (MÁX. 15) Y CRÉDITOS MENSUALES
// Aquí se concentra la lógica central del dominio: controlar que no se
// superen los 15 cupos por hora, asignar un puesto libre y calcular los
// créditos restantes del atleta.
// --------------------------------------------------------------------------

/**
 * Devuelve todas las reservas en estado CONFIRMADA para una fecha y hora exactas.
 * Solo las reservas CONFIRMADA ocupan cupo en la clase.
 */
function reservasActivasEnBloque(fechaStr, inicioStr) {
  return state.reservas.filter(
    (r) => r.fecha === fechaStr && r.inicio === inicioStr && r.estado === "CONFIRMADA"
  );
}

/**
 * Busca el primer puesto disponible del #01 al #15 en el bloque horario
 * indicado. Si los 15 puestos están ocupados, retorna null.
 */
function asignarSiguientePuestoLibre(fechaStr, inicioStr) {
  const ocupados = new Set(reservasActivasEnBloque(fechaStr, inicioStr).map((r) => r.puesto));
  for (let i = 1; i <= CONFIG.cuposPorClase; i++) {
    const etiqueta = `Puesto #${String(i).padStart(2, "0")}`;
    if (!ocupados.has(etiqueta)) return etiqueta;
  }
  return null;
}

/**
 * Recalcula los créditos del atleta activo:
 * - Resta 1 crédito por cada reserva suya que no esté CANCELADA.
 * - Resta los créditos acumulados por días transcurridos sin reserva.
 * - Nunca permite que el saldo baje de 0.
 */
function recalcularCreditosUsuario() {
  const u = state.usuarioActivo;
  const reservasConsumidas = state.reservas.filter(
    (r) => r.clienteId === u.id && r.estado !== "CANCELADA"
  ).length;

  u.creditosPorReserva = reservasConsumidas;
  const restante = u.creditosTotales - reservasConsumidas - u.descuentoDiasSinReserva;
  u.creditosDisponibles = Math.max(0, restante);
}

// --------------------------------------------------------------------------
// 5. RENDERIZADO DE CATÁLOGO, DISPONIBILIDAD, RESERVAS Y ADMIN
// Estas funciones toman el estado actual (`state`) y actualizan el DOM
// (las tarjetas, bloques de horario, resumen de créditos y tablas).
// --------------------------------------------------------------------------

/**
 * Pinta las tarjetas de clases activas en la sección #catalogo y enlaza
 * el botón "Ver detalle" de cada una.
 */
function renderCatalogo() {
  const grid = document.getElementById("servicios-grid");
  grid.innerHTML = "";

  state.servicios
    .filter((s) => s.activo)
    .forEach((srv) => {
      const card = document.createElement("article");
      card.className = "service-card";
      card.innerHTML = `
        <div>
          <h3>${srv.nombre}</h3>
          <p>${srv.descripcion}</p>
        </div>
        <div>
          <p><strong>Duración:</strong> ${srv.duracion} min · <strong>Cupos:</strong> ${CONFIG.cuposPorClase}</p>
          <button type="button" class="btn btn-outline btn-sm" data-detalle="${srv.id}">
            Ver detalle
          </button>
        </div>
      `;
      grid.appendChild(card);
    });

  grid.querySelectorAll("[data-detalle]").forEach((btn) => {
    btn.addEventListener("click", () => mostrarDetalleServicio(btn.dataset.detalle));
  });
}

/**
 * Muestra el cuadro de detalle de la clase elegida y permite saltar
 * directamente a consultar su disponibilidad.
 */
function mostrarDetalleServicio(servicioId) {
  const srv = state.servicios.find((s) => s.id === servicioId);
  if (!srv) return;

  const box = document.getElementById("detalle-servicio");
  document.getElementById("detalle-nombre").textContent = `${srv.nombre} (${srv.duracion} minutos)`;
  document.getElementById("detalle-descripcion").textContent = srv.descripcion;
  document.getElementById("btn-ir-disponibilidad").onclick = () => {
    document.getElementById("disp-servicio").value = srv.id;
    document.getElementById("res-servicio").value = srv.id;
    renderDisponibilidad();
    document.getElementById("disponibilidad").scrollIntoView();
  };
  box.classList.remove("hidden");
}

/**
 * Carga las opciones de clases activas y los bloques horarios de 1 hora
 * en los `<select>` de disponibilidad, reserva y administración.
 */
function llenarSelectoresServiciosYBloques() {
  const activos = state.servicios.filter((s) => s.activo);
  const selectDispSrv = document.getElementById("disp-servicio");
  const selectResSrv = document.getElementById("res-servicio");

  [selectDispSrv, selectResSrv].forEach((sel) => {
    const valorPrevio = sel.value;
    sel.innerHTML = activos
      .map((s) => `<option value="${s.id}">${s.nombre} (${s.duracion} min)</option>`)
      .join("");
    if (valorPrevio && activos.some((s) => s.id === valorPrevio)) {
      sel.value = valorPrevio;
    }
  });

  const selectResBloque = document.getElementById("res-bloque");
  const selectAdminBloque = document.getElementById("admin-bloque");
  const opcionesBloques = TODOS_LOS_BLOQUES.map(
    (b) => `<option value="${b.inicio}">${b.inicio} - ${b.fin}</option>`
  ).join("");

  if (!selectResBloque.innerHTML) selectResBloque.innerHTML = opcionesBloques;
  if (!selectAdminBloque.innerHTML) selectAdminBloque.innerHTML = opcionesBloques;
}

/**
 * Renderiza los bloques de 1 hora de la mañana (06:00-10:00) y de la tarde
 * (16:00-21:00) para la fecha seleccionada, mostrando cuántos de los 15 cupos
 * siguen libres y habilitando o bloqueando el botón de reserva.
 */
function renderDisponibilidad() {
  const fecha = document.getElementById("disp-fecha").value || obtenerFechaHoyGuayaquil();
  const mananaCont = document.getElementById("slots-manana");
  const tardeCont = document.getElementById("slots-tarde");

  const pintarLista = (bloques, contenedor) => {
    contenedor.innerHTML = "";
    bloques.forEach((b) => {
      const ocupados = reservasActivasEnBloque(fecha, b.inicio).length;
      const libres = Math.max(0, CONFIG.cuposPorClase - ocupados);
      const lleno = libres === 0;

      const item = document.createElement("div");
      item.className = "slot-item";
      item.innerHTML = `
        <span class="slot-time">${b.inicio} - ${b.fin}</span>
        <span class="slot-cupos ${lleno ? "slot-full" : ""}">
          ${lleno ? "0/15 LLENO" : `${libres}/${CONFIG.cuposPorClase} libres`}
        </span>
        <button type="button" class="btn btn-primary btn-sm" ${lleno ? "disabled" : ""} data-slot="${b.inicio}">
          ${lleno ? "Sin cupo" : "Reservar"}
        </button>
      `;
      contenedor.appendChild(item);
    });

    // Al pulsar "Reservar" en un bloque libre, precarga fecha y hora en el formulario
    contenedor.querySelectorAll("[data-slot]:not([disabled])").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("res-fecha").value = fecha;
        document.getElementById("res-bloque").value = btn.dataset.slot;
        document.getElementById("reservar").scrollIntoView();
      });
    });
  };

  pintarLista(CONFIG.bloquesManana, mananaCont);
  pintarLista(CONFIG.bloquesTarde, tardeCont);
}

/**
 * Actualiza el banner de créditos, las tarjetas resumen del plan mensual y la
 * tabla "Mis Reservas" del atleta activo, permitiendo cancelar reservas futuras
 * que estén en estado CONFIRMADA.
 */
function renderCreditosYMisReservas() {
  recalcularCreditosUsuario();
  const u = state.usuarioActivo;

  document.getElementById("estado-creditos-banner").innerHTML =
    `Atleta activo: <strong>${u.nombre}</strong> (${u.rol}) · Créditos disponibles: <strong>${u.creditosDisponibles}</strong>`;

  document.getElementById("credits-summary").innerHTML = `
    <div class="stat-box"><span class="stat-label">Créditos Plan Mensual</span><span class="stat-value">${u.creditosTotales}</span></div>
    <div class="stat-box"><span class="stat-label">Usados por Reservas</span><span class="stat-value">${u.creditosPorReserva}</span></div>
    <div class="stat-box"><span class="stat-label">Descuento Días sin Reserva</span><span class="stat-value">-${u.descuentoDiasSinReserva}</span></div>
    <div class="stat-box"><span class="stat-label">Créditos Disponibles</span><span class="stat-value">${u.creditosDisponibles}</span></div>
  `;

  const tbody = document.getElementById("tabla-mis-reservas");
  const mias = state.reservas.filter((r) => r.clienteId === u.id);

  if (mias.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6">Aún no tienes reservas registradas.</td></tr>`;
    return;
  }

  tbody.innerHTML = mias
    .map(
      (r) => `
      <tr>
        <td>${r.fecha}</td>
        <td>${r.inicio} - ${r.fin}</td>
        <td>${r.servicioNombre}</td>
        <td>${r.puesto}</td>
        <td><span class="status-pill st-${r.estado}">${r.estado}</span></td>
        <td>
          ${
            r.estado === "CONFIRMADA" && !esFechaPasada(r.fecha)
              ? `<button type="button" class="btn btn-outline btn-sm" data-cancelar="${r.id}">Cancelar</button>`
              : "—"
          }
        </td>
      </tr>
    `
    )
    .join("");

  tbody.querySelectorAll("[data-cancelar]").forEach((btn) => {
    btn.addEventListener("click", () => cancelarReserva(btn.dataset.cancelar));
  });
}

/**
 * Renderiza la vista administrativa para una fecha y bloque de 1 hora:
 * muestra cuántos atletas de los 15 cupos están confirmados, la lista de
 * inscritos y los botones para marcar como ATENDIDA o CANCELAR.
 */
function renderAdmin() {
  const fecha = document.getElementById("admin-fecha").value || obtenerFechaHoyGuayaquil();
  const inicio = document.getElementById("admin-bloque").value || "06:00";
  const bloqueObj = TODOS_LOS_BLOQUES.find((b) => b.inicio === inicio) || TODOS_LOS_BLOQUES[0];

  const lista = state.reservas.filter((r) => r.fecha === fecha && r.inicio === bloqueObj.inicio);
  const confirmadas = lista.filter((r) => r.estado === "CONFIRMADA").length;

  document.getElementById("admin-cupo-contador").textContent =
    `Bloque ${bloqueObj.inicio} - ${bloqueObj.fin} (${fecha}) · Cupos confirmados: ${confirmadas}/${CONFIG.cuposPorClase}`;

  const tbody = document.getElementById("tabla-admin-reservas");
  if (lista.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6">No hay atletas registrados en este bloque horario.</td></tr>`;
    return;
  }

  tbody.innerHTML = lista
    .map(
      (r) => `
      <tr>
        <td>${r.puesto}</td>
        <td>${r.clienteNombre}</td>
        <td>${r.servicioNombre}</td>
        <td>${r.inicio} - ${r.fin}</td>
        <td><span class="status-pill st-${r.estado}">${r.estado}</span></td>
        <td>
          ${
            r.estado === "CONFIRMADA"
              ? `
                <button type="button" class="btn btn-outline btn-sm" data-atendida="${r.id}">Marcar ATENDIDA</button>
                <button type="button" class="btn btn-primary btn-sm" data-admin-cancel="${r.id}">Cancelar</button>
              `
              : "Estado final"
          }
        </td>
      </tr>
    `
    )
    .join("");

  tbody.querySelectorAll("[data-atendida]").forEach((btn) => {
    btn.addEventListener("click", () => cambiarEstadoAdmin(btn.dataset.atendida, "ATENDIDA"));
  });

  tbody.querySelectorAll("[data-admin-cancel]").forEach((btn) => {
    btn.addEventListener("click", () => cambiarEstadoAdmin(btn.dataset.admin-cancel, "CANCELADA"));
  });
}

// --------------------------------------------------------------------------
// 6. ACCIONES DE RESERVA, CANCELACIÓN Y ADMINISTRACIÓN
// Registra los eventos de los formularios y ejecuta las validaciones antes
// de modificar el estado o mostrar mensajes al usuario.
// --------------------------------------------------------------------------
function registrarEventos() {
  // Refresca la disponibilidad cada vez que cambia fecha o clase en el filtro
  document.getElementById("form-filtro-disp").addEventListener("change", renderDisponibilidad);

  // Envío del formulario de reserva: valida fecha, bloque, créditos, duplicados y cupos (15)
  document.getElementById("form-reserva").addEventListener("submit", (e) => {
    e.preventDefault();
    recalcularCreditosUsuario();

    const servicioId = document.getElementById("res-servicio").value;
    const fecha = document.getElementById("res-fecha").value;
    const inicio = document.getElementById("res-bloque").value;
    const srv = state.servicios.find((s) => s.id === servicioId);
    const bloque = TODOS_LOS_BLOQUES.find((b) => b.inicio === inicio);

    if (!srv || !fecha || !bloque || !esBloqueValido(inicio)) {
      mostrarAlerta("Completa una clase, fecha y franja horaria válida (06:00-10:00 o 16:00-21:00).", "err");
      return;
    }

    if (esFechaPasada(fecha)) {
      mostrarAlerta("No se permiten reservas en fechas pasadas (zona horaria America/Guayaquil).", "err");
      return;
    }

    if (state.usuarioActivo.creditosDisponibles <= 0) {
      mostrarAlerta("No tienes créditos disponibles en tu mensualidad para confirmar esta reserva.", "err");
      return;
    }

    const yaReservoHora = state.reservas.some(
      (r) =>
        r.clienteId === state.usuarioActivo.id &&
        r.fecha === fecha &&
        r.inicio === bloque.inicio &&
        r.estado === "CONFIRMADA"
    );
    if (yaReservoHora) {
      mostrarAlerta("Ya tienes una reserva confirmada en este mismo bloque horario.", "warn");
      return;
    }

    const puesto = asignarSiguientePuestoLibre(fecha, bloque.inicio);
    if (!puesto) {
      mostrarAlerta("Este bloque horario ya alcanzó su límite de 15 cupos.", "err");
      return;
    }

    state.reservas.push({
      id: `res-${Date.now()}`,
      clienteId: state.usuarioActivo.id,
      clienteNombre: state.usuarioActivo.nombre,
      servicioId: srv.id,
      servicioNombre: srv.nombre,
      fecha,
      inicio: bloque.inicio,
      fin: bloque.fin,
      puesto,
      estado: "CONFIRMADA"
    });

    mostrarAlerta(
      `Reserva CONFIRMADA en ${srv.nombre} (${fecha} ${bloque.inicio}-${bloque.fin}) · ${puesto}. Se descontó 1 crédito.`,
      "ok"
    );
    actualizarTodo();
  });

  // Simulación de inicio de sesión cambiando rol de demostración (CLIENTE / ADMIN)
  document.getElementById("form-login").addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const rol = document.getElementById("login-rol").value;
    state.usuarioActivo.email = email || state.usuarioActivo.email;
    state.usuarioActivo.rol = rol;
    mostrarAlerta(`Sesión iniciada como ${rol} (${state.usuarioActivo.nombre}).`, "ok");
    actualizarTodo();
  });

  // Registro público: siempre crea un usuario con rol CLIENTE y sus créditos iniciales
  document.getElementById("form-registro").addEventListener("submit", (e) => {
    e.preventDefault();
    const nombre = document.getElementById("reg-nombre").value.trim();
    const email = document.getElementById("reg-email").value.trim();
    const creditos = Number(document.getElementById("reg-creditos").value);

    if (!nombre || !email || creditos < 1) {
      mostrarAlerta("Ingresa nombre, correo y créditos iniciales válidos.", "err");
      return;
    }

    state.usuarioActivo = {
      id: `usr-${Date.now()}`,
      nombre,
      email,
      rol: "CLIENTE",
      creditosTotales: creditos,
      creditosPorReserva: 0,
      descuentoDiasSinReserva: 0,
      creditosDisponibles: creditos
    };

    mostrarAlerta(`Cuenta CLIENTE creada para ${nombre} con ${creditos} créditos mensuales.`, "ok");
    actualizarTodo();
  });

  // Alta rápida de una nueva clase de 60 minutos desde el panel de administración
  document.getElementById("form-nuevo-servicio").addEventListener("submit", (e) => {
    e.preventDefault();
    const nombre = document.getElementById("srv-nombre").value.trim();
    const descripcion = document.getElementById("srv-desc").value.trim();
    if (!nombre || !descripcion) return;

    state.servicios.push({
      id: `srv-${Date.now()}`,
      nombre,
      descripcion,
      duracion: CONFIG.duracionMinutos,
      activo: true
    });

    e.target.reset();
    mostrarAlerta(`Clase "${nombre}" (60 min) agregada al catálogo.`, "ok");
    actualizarTodo();
  });

  // Actualiza la lista de atletas por fecha y hora en administración
  document.getElementById("admin-fecha").addEventListener("change", renderAdmin);
  document.getElementById("admin-bloque").addEventListener("change", renderAdmin);
}

/**
 * Cancela una reserva confirmada: pasa su estado a CANCELADA, libera el cupo
 * en ese bloque horario y permite que recalcularCreditosUsuario() devuelva
 * el crédito descontado por esa reserva.
 */
function cancelarReserva(reservaId) {
  const res = state.reservas.find((r) => r.id === reservaId);
  if (!res || res.estado !== "CONFIRMADA") return;

  res.estado = "CANCELADA";
  mostrarAlerta("Reserva cancelada: se liberó el cupo y se reintegró el crédito de la reserva.", "warn");
  actualizarTodo();
}

/**
 * Cambia el estado de una reserva desde administración (ATENDIDA o CANCELADA).
 */
function cambiarEstadoAdmin(reservaId, nuevoEstado) {
  const res = state.reservas.find((r) => r.id === reservaId);
  if (!res || res.estado !== "CONFIRMADA") return;

  res.estado = nuevoEstado;
  mostrarAlerta(`Reserva marcada como ${nuevoEstado}.`, "ok");
  actualizarTodo();
}

/**
 * Re-renderiza todas las vistas para mantener sincronizados los selectores,
 * el catálogo, los 15 cupos por bloque, los créditos y las tablas.
 */
function actualizarTodo() {
  llenarSelectoresServiciosYBloques();
  renderCatalogo();
  renderDisponibilidad();
  renderCreditosYMisReservas();
  renderAdmin();
}

// --------------------------------------------------------------------------
// 7. ARRANQUE INICIAL
// Inicializa las fechas con el día de hoy en Gualaceo, registra eventos y
// dibuja la aplicación en cuanto carga el HTML.
// --------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
  const hoy = obtenerFechaHoyGuayaquil();
  document.getElementById("disp-fecha").value = hoy;
  document.getElementById("res-fecha").value = hoy;
  document.getElementById("admin-fecha").value = hoy;

  registrarEventos();
  actualizarTodo();
});