/* ==========================================================================
   GUERRILLA BOX - APLICACIÓN ANGULAR (FASE I)
   Archivo: src/app/models/guerrilla.models.ts
   Propósito: Interfaces y tipos del dominio de reservas y créditos del box.
   ========================================================================== */

export type RolUsuario = 'CLIENTE' | 'ADMIN';

export type EstadoReserva = 'CONFIRMADA' | 'CANCELADA' | 'ATENDIDA';

export type JornadaBloque = 'MAÑANA' | 'TARDE / NOCHE';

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

export interface ServicioClase {
  id: string;
  nombre: string;
  descripcion: string;
  duracionMinutos: number;
  cuposMaximos: number;
  activo: boolean;
}

export interface BloqueHorario {
  jornada: JornadaBloque;
  inicio: string;
  fin: string;
}

export interface ReservaClase {
  id: string;
  servicioId: string;
  servicioNombre: string;
  clienteId: string;
  clienteNombre: string;
  clienteEmail: string;
  fecha: string;
  inicio: string;
  fin: string;
  puesto: string;
  estado: EstadoReserva;
}