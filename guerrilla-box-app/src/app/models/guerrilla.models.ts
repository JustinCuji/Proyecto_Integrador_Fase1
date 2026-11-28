/* ==========================================================================
   GUERRILLA BOX - APLICACIÓN ANGULAR (FASE I)
   Archivo: src/app/models/guerrilla.models.ts
   Propósito: Definir las interfaces y tipos del dominio de CrossFit /
   entrenamiento funcional para "Guerrilla Box" en Gualaceo, Ecuador
   (zona horaria America/Guayaquil, UTC-5).
   ========================================================================== */

/**
 * Roles previstos en Guerrilla Box.
 * El registro público solo crea cuentas con rol 'CLIENTE'.
 */
export type RolUsuario = 'CLIENTE' | 'ADMIN';

/**
 * Estados oficiales de una reserva:
 * - CONFIRMADA: ocupa 1 de los 15 cupos del bloque de 1 hora y descuenta 1 crédito.
 * - CANCELADA: libera el cupo y reintegra el crédito consumido por la reserva.
 * - ATENDIDA: marcada por administración cuando el atleta asistió a la clase.
 */
export type EstadoReserva = 'CONFIRMADA' | 'CANCELADA' | 'ATENDIDA';

/**
 * Bloque horario de 60 minutos (1 hora) en franjas de mañana (06:00-10:00)
 * o tarde/noche (16:00-21:00).
 */
export interface BloqueHorario {
  inicio: string; // Ej. "06:00", "18:00"
  fin: string;    // Ej. "07:00", "19:00"
  jornada: 'MANANA' | 'TARDE';
}

/**
 * Clase o servicio del catálogo de Guerrilla Box (60 min, máx. 15 cupos).
 */
export interface ServicioClase {
  id: string;
  nombre: string;
  descripcion: string;
  duracionMinutos: number;
  cuposMaximos: number;
  activo: boolean;
}

/**
 * Atleta o administrador activo y control de sus créditos mensuales.
 * Cada reserva no cancelada resta 1 crédito, y los días transcurridos sin
 * reserva descuentan 1 crédito diario.
 */
export interface UsuarioAtleta {
  id: string;
  nombre: string;
  email: string;
  rol: RolUsuario;
  creditosMensuales: number;
  creditosUsadosReserva: number;
  descuentoDiasSinReserva: number;
  creditosDisponibles: number;
}

/**
 * Reserva de un atleta en una fecha y bloque horario de 1 hora.
 */
export interface ReservaClase {
  id: string;
  clienteId: string;
  clienteNombre: string;
  servicioId: string;
  servicioNombre: string;
  fecha: string;          // YYYY-MM-DD (America/Guayaquil)
  inicio: string;         // Hora inicio (HH:mm)
  fin: string;            // Hora fin (HH:mm)
  puesto: string;         // "Puesto #01" a "Puesto #15"
  estado: EstadoReserva;
}