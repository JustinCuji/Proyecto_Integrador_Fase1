# Guerrilla Box — Plataforma Web de Servicios y Reservas (Fase I)

Aplicación web desarrollada en **Angular** con autenticación y persistencia en **Firebase** (`guerrillabox`) para la gestión de servicios, disponibilidad y reservas de un box/centro deportivo enfocado en entrenamiento funcional y WODs, correspondiente a la **Fase I** del proyecto integrador de *Programación y Plataformas Web* (Universidad Politécnica Salesiana — Sede Cuenca).

## Contexto y Propósito

Centraliza el catálogo de servicios y puestos/recursos reservables, la consulta de horarios y la gestión de reservas persistentes en **Cloud Firestore**, evitando registros manuales dispersos y cruces de horarios.

- **Proyecto Firebase:** `guerrillabox`
- **Colecciones principales en Firestore:** `usuarios` y `reservas` (además de servicios/disponibilidad según el módulo activo).
- **Estado actual de la aplicación:** La compilación de producción (`npx ng build`) genera el paquete en `dist/guerrilla-box-app` y la conexión con Firebase Authentication y Cloud Firestore está operativa para registro, inicio de sesión y persistencia de reservas.

## Alcance Funcional Actual

### Roles y Flujos
- **Visitante:** Explora servicios y disponibilidad; puede registrarse o iniciar sesión para realizar reservas.
- **Cliente (Atleta):**
  - Registro público (asigna perfil de cliente y créditos iniciales configurados, por ejemplo 20 créditos).
  - Inicio y cierre de sesión con Firebase Authentication.
  - Consulta de servicios, selección de recurso/puesto y horario, creación de reservas y gestión de sus reservas.
- **Administrador:**
  - Gestión administrativa de servicios, disponibilidad y reservas desde la aplicación.

### Estructura de Datos Observada en Firestore (`reservas`)
Cada documento de reserva persiste información vinculada al usuario y al turno, por ejemplo:
- `clienteId`: identificador del usuario que realiza la reserva.
- `clienteNombre` y `clienteEmail`: datos identificativos del cliente (por ejemplo, `atleta1` / `atleta@guerrillabox.ec`).
- `servicioId`: identificador del servicio reservado (por ejemplo, `srv-wod`).
- `puesto`: recurso o espacio asignado (por ejemplo, `Puesto #01`).
- `fecha`, `inicio` y `fin`: fecha y franja horaria de la reserva (por ejemplo, `2026-11-28`, `06:00` a `07:00`).
- `estado`: estado del registro (por ejemplo, `CONFIRMADA`, `CANCELADA`, `ATENDIDA`).

## Tecnologías Utilizadas

- **Frontend:** Angular y TypeScript, HTML5, CSS3.
- **Backend / Persistencia / Autenticación (Fase I):** Firebase Authentication y Cloud Firestore.
- **Control de versiones y despliegue:** Git / GitHub y plataforma de alojamiento web `[completar: URL de despliegue]`.

## Requisitos Previos

- **Node.js** y **npm** instalados (versiones compatibles con el proyecto Angular utilizado en clase).
- Acceso a un proyecto de Firebase configurado con **Authentication** (proveedor de correo/contraseña habilitado) y **Cloud Firestore**.

## Instalación y Ejecución Local

1. Clonar el repositorio y entrar al directorio de la aplicación:
   ```bash
   git clone [completar: URL_DEL_REPOSITORIO]
   cd guerrilla-box-app