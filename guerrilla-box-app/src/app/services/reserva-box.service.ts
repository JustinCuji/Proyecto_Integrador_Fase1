/* ==========================================================================
   GUERRILLA BOX - APLICACIÓN ANGULAR (FASE I)
   Archivo: src/app/services/reserva-box.service.ts
   Propósito: Gestionar el catálogo de clases (60 min, máx. 15 cupos),
   bloques horarios en America/Guayaquil, cupos/puestos, créditos y reservas
   persistidos en Cloud Firestore con caché reactiva local.
   ========================================================================== */

import { Injectable } from '@angular/core';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import { BehaviorSubject, Observable } from 'rxjs';
import { firestoreDb } from '../firebase.config';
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
  public readonly DURACION_MINUTOS = 60;
  public readonly CUPOS_POR_CLASE = 15;
  public readonly ZONA_HORARIA = 'America/Guayaquil';

  private readonly STORAGE_SERVICIOS_KEY = 'guerrilla_box_servicios_v1';
  private readonly STORAGE_RESERVAS_KEY = 'guerrilla_box_reservas_v1';

  private readonly COLECCION_CLASES = 'clases';
  private readonly COLECCION_RESERVAS = 'reservas';

  public readonly BLOQUES_HORARIOS: BloqueHorario[] = [
    { jornada: 'MAÑANA', inicio: '06:00', fin: '07:00' },
    { jornada: 'MAÑANA', inicio: '07:00', fin: '08:00' },
    { jornada: 'MAÑANA', inicio: '08:00', fin: '09:00' },
    { jornada: 'MAÑANA', inicio: '09:00', fin: '10:00' },
    { jornada: 'TARDE / NOCHE', inicio: '16:00', fin: '17:00' },
    { jornada: 'TARDE / NOCHE', inicio: '17:00', fin: '18:00' },
    { jornada: 'TARDE / NOCHE', inicio: '18:00', fin: '19:00' },
    { jornada: 'TARDE / NOCHE', inicio: '19:00', fin: '20:00' },
    { jornada: 'TARDE / NOCHE', inicio: '20:00', fin: '21:00' }
  ];

  private readonly serviciosIniciales: ServicioClase[] = [
    {
      id: 'srv-wod',
      nombre: 'CrossFit WOD',
      descripcion:
        'Entrenamiento funcional de alta intensidad con calentamiento, fuerza y WOD del día.',
      duracionMinutos: this.DURACION_MINUTOS,
      cuposMaximos: this.CUPOS_POR_CLASE,
      activo: true
    },
    {
      id: 'srv-weightlifting',
      nombre: 'Weightlifting & Técnica',
      descripcion:
        'Enfoque en levantamiento olímpico (Snatch, Clean & Jerk), postura y fuerza.',
      duracionMinutos: this.DURACION_MINUTOS,
      cuposMaximos: this.CUPOS_POR_CLASE,
      activo: true
    },
    {
      id: 'srv-metcon',
      nombre: 'MetCon & Conditioning',
      descripcion:
        'Acondicionamiento metabólico y resistencia cardiovascular por intervalos.',
      duracionMinutos: this.DURACION_MINUTOS,
      cuposMaximos: this.CUPOS_POR_CLASE,
      activo: true
    },
    {
      id: 'srv-openbox',
      nombre: 'Open Box / Fundamentos',
      descripcion:
        'Práctica guiada de movimientos base, movilidad y técnica individual.',
      duracionMinutos: this.DURACION_MINUTOS,
      cuposMaximos: this.CUPOS_POR_CLASE,
      activo: true
    }
  ];

  private readonly serviciosSubject = new BehaviorSubject<ServicioClase[]>(
    this.cargarServiciosCache()
  );
  private readonly reservasSubject = new BehaviorSubject<ReservaClase[]>(
    this.cargarReservasCache()
  );

  public readonly servicios$: Observable<ServicioClase[]> = this.serviciosSubject.asObservable();
  public readonly reservas$: Observable<ReservaClase[]> = this.reservasSubject.asObservable();

  constructor(private readonly authService: AuthBoxService) {
    this.recalcularCreditosUsuarioActivo();
    void this.inicializarSincronizacionFirestore();
  }

  private cargarServiciosCache(): ServicioClase[] {
    try {
      const raw = localStorage.getItem(this.STORAGE_SERVICIOS_KEY);
      if (!raw) {
        return [...this.serviciosIniciales];
      }
      const parsed = JSON.parse(raw) as ServicioClase[];
      return Array.isArray(parsed) && parsed.length > 0
        ? parsed
        : [...this.serviciosIniciales];
    } catch {
      return [...this.serviciosIniciales];
    }
  }

  private guardarServiciosCache(lista: ServicioClase[]): void {
    this.serviciosSubject.next(lista);
    try {
      localStorage.setItem(this.STORAGE_SERVICIOS_KEY, JSON.stringify(lista));
    } catch {
      // Mantiene en memoria si localStorage no está disponible
    }
  }

  private cargarReservasCache(): ReservaClase[] {
    try {
      const raw = localStorage.getItem(this.STORAGE_RESERVAS_KEY);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw) as ReservaClase[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private guardarReservasCache(lista: ReservaClase[]): void {
    this.reservasSubject.next(lista);
    try {
      localStorage.setItem(this.STORAGE_RESERVAS_KEY, JSON.stringify(lista));
    } catch {
      // Mantiene en memoria si localStorage no está disponible
    }
  }

  private async inicializarSincronizacionFirestore(): Promise<void> {
    try {
      const clasesCol = collection(firestoreDb, this.COLECCION_CLASES);
      const snapInicial = await getDocs(clasesCol);

      if (snapInicial.empty) {
        for (const srv of this.serviciosIniciales) {
          await setDoc(doc(firestoreDb, this.COLECCION_CLASES, srv.id), srv);
        }
      }

      onSnapshot(clasesCol, (snapshot) => {
        if (snapshot.empty) {
          return;
        }
        const lista = snapshot.docs.map((d) => ({
          ...(d.data() as ServicioClase),
          id: (d.data() as ServicioClase).id || d.id
        }));
        this.guardarServiciosCache(lista);
      });

      const reservasCol = collection(firestoreDb, this.COLECCION_RESERVAS);
      onSnapshot(reservasCol, (snapshot) => {
        const lista = snapshot.docs.map((d) => ({
          ...(d.data() as ReservaClase),
          id: (d.data() as ReservaClase).id || d.id
        }));
        this.guardarReservasCache(lista);
        this.recalcularCreditosUsuarioActivo();
      });
    } catch {
      // Si aún no hay permisos de lectura o no hay conexión, usa la caché local
    }
  }

  obtenerFechaHoyGuayaquil(): string {
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: this.ZONA_HORARIA,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());

    const year = partes.find((p) => p.type === 'year')?.value ?? '2026';
    const month = partes.find((p) => p.type === 'month')?.value ?? '01';
    const day = partes.find((p) => p.type === 'day')?.value ?? '01';
    return `${year}-${month}-${day}`;
  }

  esFechaPasada(fecha: string): boolean {
    if (!fecha) {
      return false;
    }
    return fecha < this.obtenerFechaHoyGuayaquil();
  }

  contarOcupadosEnBloque(fecha: string, inicio: string): number {
    return this.reservasSubject.value.filter(
      (r) =>
        r.fecha === fecha &&
        r.inicio === inicio &&
        (r.estado === 'CONFIRMADA' || r.estado === 'ATENDIDA')
    ).length;
  }

  obtenerCuposLibres(fecha: string, inicio: string): number {
    const ocupados = this.contarOcupadosEnBloque(fecha, inicio);
    return Math.max(0, this.CUPOS_POR_CLASE - ocupados);
  }

  private asignarSiguientePuestoLibre(fecha: string, inicio: string): string | null {
    const ocupadosSet = new Set(
      this.reservasSubject.value
        .filter(
          (r) =>
            r.fecha === fecha &&
            r.inicio === inicio &&
            (r.estado === 'CONFIRMADA' || r.estado === 'ATENDIDA')
        )
        .map((r) => r.puesto)
    );

    for (let i = 1; i <= this.CUPOS_POR_CLASE; i++) {
      const etiqueta = `Puesto #${String(i).padStart(2, '0')}`;
      if (!ocupadosSet.has(etiqueta)) {
        return etiqueta;
      }
    }
    return null;
  }

  recalcularCreditosUsuarioActivo(): void {
    const usuario = this.authService.getUsuarioActual();
    const usadas = this.reservasSubject.value.filter(
      (r) =>
        r.clienteEmail.toLowerCase() === usuario.email.toLowerCase() &&
        (r.estado === 'CONFIRMADA' || r.estado === 'ATENDIDA')
    ).length;

    const disponibles =
      usuario.creditosMensuales - usadas - usuario.descuentoDiasSinReserva;

    void this.authService.actualizarSaldosCreditos(usadas, disponibles);
  }

  async crearReserva(
    servicioId: string,
    fecha: string,
    inicio: string
  ): Promise<{ ok: boolean; mensaje: string }> {
    const usuario = this.authService.getUsuarioActual();
    const servicio = this.serviciosSubject.value.find((s) => s.id === servicioId);
    const bloque = this.BLOQUES_HORARIOS.find((b) => b.inicio === inicio);

    if (!servicio || !servicio.activo) {
      return { ok: false, mensaje: 'La clase seleccionada no está disponible.' };
    }

    if (!bloque) {
      return {
        ok: false,
        mensaje: 'Horario fuera de las franjas permitidas (06:00–10:00 o 16:00–21:00).'
      };
    }

    if (!fecha || this.esFechaPasada(fecha)) {
      return {
        ok: false,
        mensaje: `No se pueden hacer reservas en fechas pasadas (hoy en Guayaquil: ${this.obtenerFechaHoyGuayaquil()}).`
      };
    }

    const duplicada = this.reservasSubject.value.some(
      (r) =>
        r.clienteEmail.toLowerCase() === usuario.email.toLowerCase() &&
        r.fecha === fecha &&
        r.inicio === bloque.inicio &&
        (r.estado === 'CONFIRMADA' || r.estado === 'ATENDIDA')
    );

    if (duplicada) {
      return {
        ok: false,
        mensaje: `Ya tienes una reserva activa el ${fecha} en el bloque ${bloque.inicio} – ${bloque.fin}.`
      };
    }

    if (usuario.creditosDisponibles <= 0) {
      return {
        ok: false,
        mensaje: 'No tienes créditos disponibles en tu plan mensual para reservar.'
      };
    }

    const puesto = this.asignarSiguientePuestoLibre(fecha, bloque.inicio);
    if (!puesto) {
      return {
        ok: false,
        mensaje: `El bloque ${bloque.inicio} – ${bloque.fin} ya alcanzó el máximo de ${this.CUPOS_POR_CLASE} cupos.`
      };
    }

    const nuevaReserva: ReservaClase = {
      id: `res-${Date.now()}`,
      servicioId: servicio.id,
      servicioNombre: servicio.nombre,
      clienteId: usuario.id,
      clienteNombre: usuario.nombre,
      clienteEmail: usuario.email,
      fecha,
      inicio: bloque.inicio,
      fin: bloque.fin,
      puesto,
      estado: 'CONFIRMADA'
    };

    const actualizadas = [nuevaReserva, ...this.reservasSubject.value];
    this.guardarReservasCache(actualizadas);
    this.recalcularCreditosUsuarioActivo();

    try {
      await setDoc(
        doc(firestoreDb, this.COLECCION_RESERVAS, nuevaReserva.id),
        nuevaReserva
      );
    } catch {
      // Mantiene la reserva en caché si falla la red
    }

    return {
      ok: true,
      mensaje: `Reserva confirmada en ${servicio.nombre} (${fecha} · ${bloque.inicio}–${bloque.fin}) · ${puesto}. Se descontó 1 crédito.`
    };
  }

  async cancelarReserva(reservaId: string): Promise<{ ok: boolean; mensaje: string }> {
    const lista = this.reservasSubject.value;
    const objetivo = lista.find((r) => r.id === reservaId);

    if (!objetivo) {
      return { ok: false, mensaje: 'No se encontró la reserva indicada.' };
    }

    if (objetivo.estado !== 'CONFIRMADA') {
      return {
        ok: false,
        mensaje: `Solo se pueden cancelar reservas en estado CONFIRMADA (estado actual: ${objetivo.estado}).`
      };
    }

    const actualizadas = lista.map((r) =>
      r.id === reservaId ? { ...r, estado: 'CANCELADA' as EstadoReserva } : r
    );

    this.guardarReservasCache(actualizadas);
    this.recalcularCreditosUsuarioActivo();

    try {
      await updateDoc(doc(firestoreDb, this.COLECCION_RESERVAS, reservaId), {
        estado: 'CANCELADA'
      });
    } catch {
      // Mantiene en caché si falla la red
    }

    return {
      ok: true,
      mensaje: `Reserva ${objetivo.id} cancelada. Se liberó ${objetivo.puesto} y se reintegró 1 crédito.`
    };
  }

  async cambiarEstadoDesdeAdmin(
    reservaId: string,
    nuevoEstado: 'ATENDIDA' | 'CANCELADA'
  ): Promise<{ ok: boolean; mensaje: string }> {
    if (!this.authService.esAdmin()) {
      return {
        ok: false,
        mensaje: 'Acceso denegado: se requiere rol ADMIN para cambiar el estado de reservas.'
      };
    }

    const lista = this.reservasSubject.value;
    const objetivo = lista.find((r) => r.id === reservaId);

    if (!objetivo) {
      return { ok: false, mensaje: 'Reserva no encontrada.' };
    }

    if (objetivo.estado !== 'CONFIRMADA') {
      return {
        ok: false,
        mensaje: `La reserva ya está en estado ${objetivo.estado}.`
      };
    }

    const actualizadas = lista.map((r) =>
      r.id === reservaId ? { ...r, estado: nuevoEstado } : r
    );

    this.guardarReservasCache(actualizadas);
    this.recalcularCreditosUsuarioActivo();

    try {
      await updateDoc(doc(firestoreDb, this.COLECCION_RESERVAS, reservaId), {
        estado: nuevoEstado
      });
    } catch {
      // Mantiene en caché si falla la red
    }

    return {
      ok: true,
      mensaje: `Reserva actualizada a estado ${nuevoEstado}.`
    };
  }

  async agregarServicio(
    nombre: string,
    descripcion: string
  ): Promise<{ ok: boolean; mensaje: string }> {
    if (!this.authService.esAdmin()) {
      return {
        ok: false,
        mensaje: 'Acceso denegado: solo el rol ADMIN puede agregar clases.'
      };
    }

    const nombreLimpio = nombre.trim();
    const descLimpia = descripcion.trim();

    if (!nombreLimpio || !descLimpia) {
      return { ok: false, mensaje: 'Completa nombre y descripción de la clase.' };
    }

    const nuevaClase: ServicioClase = {
      id: `srv-${Date.now()}`,
      nombre: nombreLimpio,
      descripcion: descLimpia,
      duracionMinutos: this.DURACION_MINUTOS,
      cuposMaximos: this.CUPOS_POR_CLASE,
      activo: true
    };

    this.guardarServiciosCache([...this.serviciosSubject.value, nuevaClase]);

    try {
      await setDoc(doc(firestoreDb, this.COLECCION_CLASES, nuevaClase.id), nuevaClase);
    } catch {
      // Mantiene en caché si falla la red
    }

    return {
      ok: true,
      mensaje: `Clase "${nombreLimpio}" agregada al catálogo (60 min · máx. 15 cupos).`
    };
  }
}