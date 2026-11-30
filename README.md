# Guerrilla Box

Sistema de reservas para **CrossFit Guerrilla**, un box en Gualaceo (Ecuador).
Proyecto Integrador · Fase I · Programación y Plataformas Web, Universidad Politécnica Salesiana.

Hoy el box no tiene un sistema de reservas: los atletas llegan y en algunas horas el espacio se llena. Con esta app cada atleta elige su clase y su horario, ve cuántos cupos quedan y lleva la cuenta de los créditos de su mensualidad. El coach, desde el panel de administración, ve quién viene y registra la asistencia.

![Catálogo de clases](docs/img/catalogo.png)

---

## Qué hace

- Registro e inicio de sesión con correo y contraseña.
- Catálogo de clases: CrossFit WOD, Weightlifting & Técnica, MetCon & Conditioning y Open Box / Fundamentos.
- Disponibilidad por fecha y bloque, con filtro por jornada.
- Reserva con asignación automática de puesto (#01 a #15).
- Créditos mensuales: cada reserva descuenta 1 y una cancelación lo devuelve.
- Panel de administración para crear clases, marcar asistencia, cancelar reservas y renovar planes.

### Reglas del box

| Regla | Valor |
| --- | --- |
| Duración de cada clase | 60 minutos |
| Cupo por bloque | 15 atletas |
| Jornada mañana | 06:00 – 10:00 |
| Jornada tarde / noche | 16:00 – 21:00 |
| Plan mensual | 20 créditos |
| Zona horaria | America/Guayaquil (UTC-5) |

Además, no se puede reservar en fechas pasadas ni tener dos reservas activas en el mismo bloque.

---

## Capturas

**Disponibilidad** — los nueve bloques del día con los cupos libres de cada uno.

![Disponibilidad](docs/img/horarios.png)

**Reservar** — el formulario resume la clase, la fecha, el bloque y los créditos.

![Reservar](docs/img/reservar.png)

**Mis reservas** — puesto asignado, estado y saldo de créditos.

![Mis reservas](docs/img/mis-reservas.png)

**Validaciones** — si ya tienes una reserva en ese bloque, no te deja reservar otra.

![Reserva duplicada](docs/img/reserva-duplicada.png)

**Administración** — control de asistencia, alta de clases y renovación del plan.

![Administración](docs/img/admin.png)

<details>
<summary>Más capturas</summary>

**Acceso y registro**

![Acceso](docs/img/acceso.png)

**Vista en el celular**

<img src="docs/img/movil.png" alt="Vista móvil" width="480">

**Prototipo en HTML, CSS y JS**

![Prototipo](docs/img/prototipo.png)

</details>

---

## Cómo está hecho

| | |
| --- | --- |
| Frontend | Angular 22 (componentes standalone, formularios reactivos, RxJS) |
| Autenticación | Firebase Authentication |
| Base de datos | Cloud Firestore |
| Despliegue | Vercel |

```mermaid
flowchart TD
    A[Componente App<br/>6 vistas] --> B[AuthBoxService]
    A --> C[ReservaBoxService]
    C --> B
    B --> D[(Firebase Auth)]
    B --> E[(Firestore)]
    C --> E
```

La vista no habla directo con Firebase: todo pasa por dos servicios.

- `AuthBoxService`: registro, sesión, perfil del atleta y créditos.
- `ReservaBoxService`: clases, bloques, cupos, puestos y reservas.

Firestore se escucha en tiempo real con `onSnapshot`, así que si alguien reserva, los cupos se actualizan en las pantallas abiertas. Si no hay conexión, los datos se leen de una copia en `localStorage`.

### Colecciones

| Colección | Qué guarda |
| --- | --- |
| `usuarios` | nombre, correo, rol y créditos del atleta |
| `clases` | nombre, descripción, duración y cupos |
| `reservas` | clase, atleta, fecha, bloque, puesto y estado (CONFIRMADA, CANCELADA, ATENDIDA) |

---

## Estructura

```
Proyecto_Integrador_Fase1/
├── prototipo_html_css_js/      prototipo inicial, sin framework
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── guerrilla-box-app/          aplicación Angular
│   ├── src/app/
│   │   ├── models/             tipos de datos
│   │   ├── services/           auth-box y reserva-box
│   │   ├── firebase.config.ts
│   │   ├── app.ts
│   │   └── app.html
│   ├── src/environments/       configuración de Firebase
│   └── vercel.json
└── docs/img/                   capturas del README
```

---

## Correrlo en local

Necesitas Node.js 22.22 o superior (o la 24).

```bash
git clone https://github.com/JustinCuji/Proyecto_Integrador_Fase1.git
cd Proyecto_Integrador_Fase1/guerrilla-box-app
npm install
npm start
```

Luego abre `http://localhost:4200`.

La configuración de Firebase está en `src/environments/environment.ts`. Si quieres usar tu propio proyecto, crea uno en la consola de Firebase, activa Authentication (correo y contraseña) y Firestore, y reemplaza esos valores.

El prototipo no necesita instalación: basta con abrir `prototipo_html_css_js/index.html` en el navegador.

### Build y despliegue

```bash
npm run build
```

El resultado queda en `dist/guerrilla-box-app/browser`. En Vercel el proyecto usa `guerrilla-box-app` como carpeta raíz, y `vercel.json` redirige todas las rutas a `index.html`.

---

## Pendiente para la Fase II

- Rutas con guards por rol en lugar de cambiar de vista con una variable.
- Reglas de seguridad en Firestore y asignación del rol ADMIN desde el servidor.
- Mostrar en "Mis reservas" solo las reservas del atleta que inició sesión.
- Asignar el puesto con una transacción para evitar choques.
- Ajustar los bloques a los horarios reales del box (06:00 – 09:00 y 17:00 – 21:00).
- Renovar el plan en la fecha de inscripción de cada atleta.
- Backend propio en Spring Boot.

---

## Equipo

- Justin Cuji — [@JustinCuji](https://github.com/JustinCuji)
- Daniel Sánchez
