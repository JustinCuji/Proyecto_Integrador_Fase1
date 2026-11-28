/* ==========================================================================
   GUERRILLA BOX - APLICACIÓN ANGULAR (FASE I)
   Archivo: src/app/services/reserva-box.service.ts
   Propósito: Centralizar toda la lógica de negocio del box de CrossFit
   "Guerrilla Box" (Gualaceo, Ecuador - America/Guayaquil UTC-5):
   1. Catálogo de clases de 60 minutos (1 hora) y gestión administrativa.
   2. Bloques horarios fijos: mañana (06:00-10:00) y tarde/noche (16:00-21:00).
   3. Control de capacidad máxima: 15 cupos/puestos por bloque de 1 hora.
   4. Cálculo de créditos mensuales:
      - Descuenta 1 crédito por cada reserva no cancelada.
      - Descuenta 1 crédito por cada día transcurrido sin reserva.
      - Bloquea nuevas reservas si los créditos disponibles llegan a 0.
   5. Estados de reserva: CONFIRMADA, CANCELADA y ATENDIDA.
   ========================================================================== */

import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import {
  BloqueHorario,
  EstadoReserva,
  ReservaClase,
  ServicioClase
} from '../models/guerrilla.models';
import { AuthBoxService } from './auth-box.service';

@Injectable({
  providedIn: 'root'
})
export class ReservaBoxService {
  // Parámetros fijos de operación de Guerrilla Box
  public readonly TIMEZONE = 'America/Guayaquil';
  public readonly CUPOS_POR_CLASE = 15;
  public readonly DURACION_MINUTOS = 60;

  // 9 bloques diarios de exactamente 1 hora (4 en la mañana, 5 en la tarde/noche)
  public readonly BLOQUES_HORARIOS: BloqueHorario[] = [
    { inicio: '06:00', fin: '07:00', jornada: 'MANANA' },
    { inicio: '07:00', fin: '08:00', jornada: 'MANANA' },
    { inicio: '08:00', fin: '09:00', jornada: 'MANANA' },
    { inicio: '09:00', fin: '10:00', jornada: 'MANANA' },
    { inicio: '16:00', fin: '17:00', jornada: 'TARDE' },
    { inicio: '17:00', fin: '18:00', jornada: 'TARDE' },
    { inicio: '18:00', fin: '19:00', jornada: 'TARDE' },
    { inicio: '19:00', fin: '20:00', jornada: 'TARDE' },
    { inicio: '20:00', fin: '21:00', jornada: 'TARDE' }
  ];

  // Catálogo inicial de clases ofrecidas en el box
  private readonly serviciosSubject = new BehaviorSubject<ServicioClase[]>([
    {
      id: 'srv-wod',
      nombre: 'CrossFit WOD',
      descripcion: 'Entrenamiento funcional de alta intensidad con calentamiento, fuerza y WOD del día.',
      duracionMinutos: 60,
      cuposMaximos: 15,
      activo: true
    },
    {
      id: 'srv-wl',
      nombre: 'Weightlifting & Técnica',
      descripcion: 'Enfoque en levantamiento olímpico (Snatch, Clean & Jerk), postura y fuerza.',
      duracionMinutos: 60,
      cuposMaximos: 15,
      activo: true
    },
    {
      id: 'srv-metcon',
      nombre: 'MetCon & Conditioning',
      descripcion: 'Acondicionamiento metabólico y resistencia cardiovascular por intervalos.',
      duracionMinutos: 60,
      cuposMaximos: 15,
      activo: true
    },
    {
      id: 'srv-open',
      nombre: 'Open Box / Fundamentos',
      descripcion: 'Práctica guiada de movimientos base, movilidad y técnica individual.',
      duracionMinutos: 60,
      cuposMaximos: 15,
      activo: true
    }
  ]);

  // Reservas iniciales de ejemplo en fecha actual de Gualaceo
  private readonly reservasSubject = new BehaviorSubject<ReservaClase[]>([
    {
      id: 'res-101',
      clienteId: 'usr-1',
      clienteNombre: 'Juan Pérez',
      servicioId: 'srv-wod',
      servicioNombre: 'CrossFit WOD',
      fecha: this.obtenerFechaHoyGuayaquil(),
      inicio: '18:00',
      fin: '19:00',
      puesto: 'Puesto #01',
      estado: 'CONFIRMADA'
    }
  ]);

  public readonly servicios$: Observable<ServicioClase[]> = this.serviciosSubject.asObservable();
  public readonly reservas$: Observable<ReservaClase[]> = this.reservasSubject.asObservable();

  constructor(private readonly authService: AuthBoxService) {
    // Sincronizamos el saldo de créditos del usuario desde el arranque
    this.recalcularCreditosUsuarioActivo();
  }

  // ------------------------------------------------------------------------
  // UTILIDADES DE FECHA Y HORARIO (America/Guayaquil, UTC-5)
  // ------------------------------------------------------------------------

  /**
   * Obtiene la fecha actual (YYYY-MM-DD) forzada a America/Guayaquil (UTC-5).
   */
  obtenerFechaHoyGuayaquil(): string {
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: this.TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());

    const y = partes.find((p) => p.type === 'year')?.value ?? '2026';
    const m = partes.find((p) => p.type === 'month')?.value ?? '01';
    const d = partes.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  }

  /**
   * Comprueba si una fecha YYYY-MM-DD es anterior a hoy en Gualaceo.
   */
  esFechaPasada(fecha: string): boolean {
    return fecha < this.obtenerFechaHoyGuayaquil();
  }

  // ------------------------------------------------------------------------
  // CONSULTA DE CUPOS (MÁX. 15) Y CRÉDITOS MENSUALES
  // ------------------------------------------------------------------------

  /**
   * Devuelve cuántas reservas CONFIRMADA ocupan cupo en una fecha y hora exactas.
   */
  contarOcupadosEnBloque(fecha: string, inicio: string): number {
    return this.reservasSubject.value.filter(
      (r) => r.fecha === fecha && r.inicio === inicio && r.estado === 'CONFIRMADA'
    ).length;
  }

  /**
   * Calcula cuántos cupos quedan disponibles (de 0 a 15) en un bloque horario.
   */
  obtenerCuposLibres(fecha: string, inicio: string): number {
    const ocupados = this.contarOcupadosEnBloque(fecha, inicio);
    return Math.max(0, this.CUPOS_POR_CLASE - ocupados);
  }

  /**
   * Busca el primer puesto disponible ("Puesto #01" a "Puesto #15") en el bloque.
   * Retorna null si los 15 cupos ya están ocupados.
   */
  private asignarSiguientePuestoLibre(fecha: string, inicio: string): string | null {
    const ocupados = new Set(
      this.reservasSubject.value
        .filter((r) => r.fecha === fecha && r.inicio === inicio && r.estado === 'CONFIRMADA')
        .map((r) => r.puesto)
    );

    for (let i = 1; i <= this.CUPOS_POR_CLASE; i++) {
      const etiqueta = `Puesto #${String(i).padStart(2, '0')}`;
      if (!ocupados.has(etiqueta)) {
        return etiqueta;
      }
    }
    return null;
  }

  /**
   * Recalcula los créditos disponibles del atleta activo:
   * - 1 crédito descontado por cada reserva suya con estado != CANCELADA.
   * - 1 crédito descontado por cada día transcurrido sin reserva.
   */
  recalcularCreditosUsuarioActivo(): void {
    const usuario = this.authService.getUsuarioActual();
    const consumidos = this.reservasSubject.value.filter(
      (r) => r.clienteId === usuario.id && r.estado !== 'CANCELADA'
    ).length;

    const disponibles = Math.max(
      0,
      usuario.creditosMensuales - consumidos - usuario.descuentoDiasSinReserva
    );

    this.authService.actualizarSaldosCreditos(consumidos, disponibles);
  }

  // ------------------------------------------------------------------------
  // OPERACIONES DE RESERVA, CANCELACIÓN Y GESTIÓN ADMIN
  // ------------------------------------------------------------------------

  /**
   * Valida todas las reglas de Guerrilla Box y crea una reserva CONFIRMADA.
   */
  crearReserva(
    servicioId: string,
    fecha: string,
    inicio: string
  ): { ok: boolean; mensaje: string } {
    this.recalcularCreditosUsuarioActivo();
    const usuario = this.authService.getUsuarioActual();
    const servicio = this.serviciosSubject.value.find((s) => s.id === servicioId && s.activo);
    const bloque = this.BLOQUES_HORARIOS.find((b) => b.inicio === inicio);

    if (!servicio || !fecha || !bloque) {
      return {
        ok: false,
        mensaje: 'Selecciona una clase activa, una fecha válida y un bloque horario permitido.'
      };
    }

    if (this.esFechaPasada(fecha)) {
      return {
        ok: false,
        mensaje: 'No se permiten reservas en fechas pasadas (zona horaria America/Guayaquil).'
      };
    }

    if (usuario.creditosDisponibles <= 0) {
      return {
        ok: false,
        mensaje: 'No tienes créditos disponibles en tu mensualidad para confirmar la reserva.'
      };
    }

    const yaTieneReservaEnBloque = this.reservasSubject.value.some(
      (r) =>
        r.clienteId === usuario.id &&
        r.fecha === fecha &&
        r.inicio === bloque.inicio &&
        r.estado === 'CONFIRMADA'
    );

    if (yaTieneReservaEnBloque) {
      return {
        ok: false,
        mensaje: 'Ya cuentas con una reserva confirmada en este mismo bloque horario.'
      };
    }

    const puesto = this.asignarSiguientePuestoLibre(fecha, bloque.inicio);
    if (!puesto) {
      return {
        ok: false,
        mensaje: 'Este bloque horario ya alcanzó su límite máximo de 15 cupos.'
      };
    }

    const nuevaReserva: ReservaClase = {
      id: `res-${Date.now()}`,
      clienteId: usuario.id,
      clienteNombre: usuario.nombre,
      servicioId: servicio.id,
      servicioNombre: servicio.nombre,
      fecha,
      inicio: bloque.inicio,
      fin: bloque.fin,
      puesto,
      estado: 'CONFIRMADA'
    };

    this.reservasSubject.next([...this.reservasSubject.value, nuevaReserva]);
    this.recalcularCreditosUsuarioActivo();

    return {
      ok: true,
      mensaje: `Reserva CONFIRMADA en ${servicio.nombre} (${fecha} ${bloque.inicio}-${bloque.fin}) · ${puesto}. Se descontó 1 crédito.`
    };
  }

  /**
   * Cancela una reserva CONFIRMADA: libera el cupo y reintegra el crédito.
   */
  cancelarReserva(reservaId: string): { ok: boolean; mensaje: string } {
    const lista = this.reservasSubject.value;
    const existe = lista.find((r) => r.id === reservaId);

    if (!existe || existe.estado !== 'CONFIRMADA') {
      return {
        ok: false,
        mensaje: 'Solo se pueden cancelar reservas que estén en estado CONFIRMADA.'
      };
    }

    const actualizada = lista.map((r) =>
      r.id === reservaId ? { ...r, estado: 'CANCELADA' as EstadoReserva } : r
    );

    this.reservasSubject.next(actualizada);
    this.recalcularCreditosUsuarioActivo();

    return {
      ok: true,
      mensaje: 'Reserva CANCELADA: se liberó el puesto y se reintegró el crédito de la reserva.'
    };
  }

  /**
   * Cambia el estado de una reserva desde administración (ATENDIDA o CANCELADA).
   */
  cambiarEstadoDesdeAdmin(
    reservaId: string,
    nuevoEstado: 'ATENDIDA' | 'CANCELADA'
  ): { ok: boolean; mensaje: string } {
    const lista = this.reservasSubject.value;
    const existe = lista.find((r) => r.id === reservaId);

    if (!existe || existe.estado !== 'CONFIRMADA') {
      return {
        ok: false,
        mensaje: 'La reserva ya tiene un estado final o no existe.'
      };
    }

    const actualizada = lista.map((r) =>
      r.id === reservaId ? { ...r, estado: nuevoEstado } : r
    );

    this.reservasSubject.next(actualizada);
    this.recalcularCreditosUsuarioActivo();

    return {
      ok: true,
      mensaje: `Reserva actualizada a estado ${nuevoEstado}.`
    };
  }

  /**
   * Permite al administrador registrar una nueva clase de 60 minutos y 15 cupos.
   */
  agregarServicio(nombre: string, descripcion: string): { ok: boolean; mensaje: string } {
    const nombreLimpio = nombre.trim();
    const descLimpia = descripcion.trim();

    if (!nombreLimpio || !descLimpia) {
      return {
        ok: false,
        mensaje: 'Completa el nombre y la descripción de la clase.'
      };
    }

    const nuevo: ServicioClase = {
      id: `srv-${Date.now()}`,
      nombre: nombreLimpio,
      descripcion: descLimpia,
      duracionMinutos: this.DURACION_MINUTOS,
      cuposMaximos: this.CUPOS_POR_CLASE,
      activo: true
    };

    this.serviciosSubject.next([...this.serviciosSubject.value, nuevo]);
    return {
      ok: true,
      mensaje: `Clase "${nombreLimpio}" (60 min · 15 cupos) agregada al catálogo.`
    };
  }
}