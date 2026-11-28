/* ==========================================================================
   GUERRILLA BOX - APLICACIÓN ANGULAR (FASE I)
   Archivo: src/app/app.ts
   Propósito: Componente raíz con flujo real de cliente (1. Acceso/Registro
   -> 2. Catálogo -> 3. Horarios -> 4. Reservar), Mis Reservas y Administración.
   ========================================================================== */

import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { Observable } from 'rxjs';
import {
  BloqueHorario,
  ReservaClase,
  RolUsuario,
  ServicioClase,
  UsuarioAtleta
} from './models/guerrilla.models';
import { AuthBoxService } from './services/auth-box.service';
import { ReservaBoxService } from './services/reserva-box.service';

type VistaActiva =
  | 'acceso'
  | 'catalogo'
  | 'disponibilidad'
  | 'reservar'
  | 'mis-reservas'
  | 'admin';

type FiltroJornada = 'TODAS' | 'MAÑANA' | 'TARDE';
type FiltroEstadoAdmin = 'TODAS' | 'CONFIRMADA' | 'ATENDIDA' | 'CANCELADA';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  public vistaActual: VistaActiva = 'acceso';
  public mensajeFeedback = '';
  public esErrorFeedback = false;

  public readonly usuario$: Observable<UsuarioAtleta>;
  public readonly servicios$: Observable<ServicioClase[]>;
  public readonly reservas$: Observable<ReservaClase[]>;
  public readonly bloquesHorarios: BloqueHorario[];
  public readonly fechaHoy: string;

  public fechaConsulta: string;
  public filtroJornada: FiltroJornada = 'TODAS';
  public filtroEstadoAdmin: FiltroEstadoAdmin = 'TODAS';
  public servicioSeleccionadoId = 'srv-wod';

  public reservaForm!: FormGroup;
  public accesoForm!: FormGroup;
  public registroForm!: FormGroup;
  public nuevaClaseForm!: FormGroup;

  constructor(
    private readonly fb: FormBuilder,
    public readonly authService: AuthBoxService,
    public readonly reservaService: ReservaBoxService
  ) {
    this.usuario$ = this.authService.usuario$;
    this.servicios$ = this.reservaService.servicios$;
    this.reservas$ = this.reservaService.reservas$;
    this.bloquesHorarios = this.reservaService.BLOQUES_HORARIOS;
    this.fechaHoy = this.reservaService.obtenerFechaHoyGuayaquil();
    this.fechaConsulta = this.fechaHoy;
  }

  ngOnInit(): void {
    this.reservaForm = this.fb.group({
      servicioId: ['srv-wod', Validators.required],
      fecha: [this.fechaHoy, Validators.required],
      inicio: ['18:00', Validators.required]
    });

    this.accesoForm = this.fb.group({
      email: ['atleta@guerrillabox.ec', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      rol: ['CLIENTE' as RolUsuario, Validators.required]
    });

    this.registroForm = this.fb.group({
      nombre: ['', [Validators.required, Validators.minLength(2)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]]
    });

    this.nuevaClaseForm = this.fb.group({
      nombre: ['', [Validators.required, Validators.minLength(3)]],
      descripcion: ['', [Validators.required, Validators.minLength(5)]]
    });
  }

  get bloquesFiltrados(): BloqueHorario[] {
    if (this.filtroJornada === 'TODAS') {
      return this.bloquesHorarios;
    }
    return this.bloquesHorarios.filter((b) =>
      b.jornada.toUpperCase().includes(this.filtroJornada)
    );
  }

  filtrarReservasAdmin(reservas: ReservaClase[]): ReservaClase[] {
    if (this.filtroEstadoAdmin === 'TODAS') {
      return reservas;
    }
    return reservas.filter((r) => r.estado === this.filtroEstadoAdmin);
  }

  obtenerNombreServicio(servicios: ServicioClase[] | null, id: string): string {
    if (!servicios) {
      return 'Clase Guerrilla Box';
    }
    return servicios.find((s) => s.id === id)?.nombre ?? 'Clase Guerrilla Box';
  }

  obtenerFinBloque(inicio: string): string {
    return this.bloquesHorarios.find((b) => b.inicio === inicio)?.fin ?? '';
  }

  irAVista(vista: VistaActiva): void {
    this.vistaActual = vista;
  }

  seleccionarClaseParaReservar(servicioId: string): void {
    this.servicioSeleccionadoId = servicioId;
    this.reservaForm.patchValue({ servicioId });
    this.irAVista('disponibilidad');
  }

  seleccionarBloqueParaReservar(fecha: string, inicio: string): void {
    this.reservaForm.patchValue({ fecha, inicio });
    this.irAVista('reservar');
  }

  async onSubmitReserva(): Promise<void> {
    if (this.reservaForm.invalid) {
      this.mostrarMensaje('Completa todos los campos obligatorios de la reserva.', true);
      return;
    }

    const { servicioId, fecha, inicio } = this.reservaForm.value;
    const res = await this.reservaService.crearReserva(servicioId, fecha, inicio);
    this.mostrarMensaje(res.mensaje, !res.ok);

    if (res.ok) {
      this.irAVista('mis-reservas');
    }
  }

  async onCancelarReserva(reservaId: string): Promise<void> {
    const res = await this.reservaService.cancelarReserva(reservaId);
    this.mostrarMensaje(res.mensaje, !res.ok);
  }

  async onCambiarEstadoAdmin(reservaId: string, estado: 'ATENDIDA' | 'CANCELADA'): Promise<void> {
    const res = await this.reservaService.cambiarEstadoDesdeAdmin(reservaId, estado);
    this.mostrarMensaje(res.mensaje, !res.ok);
  }

  async onRenovarPlanAdmin(): Promise<void> {
    const res = await this.authService.renovarPlanMensual();
    this.reservaService.recalcularCreditosUsuarioActivo();
    this.mostrarMensaje(res.mensaje, !res.ok);
  }

  async onSubmitAcceso(): Promise<void> {
    if (this.accesoForm.invalid) {
      this.mostrarMensaje('Ingresa un correo electrónico válido y tu contraseña (mín. 6 caracteres).', true);
      return;
    }

    const { email, password, rol } = this.accesoForm.value;
    const res = await this.authService.iniciarSesion(email, password, rol);
    this.reservaService.recalcularCreditosUsuarioActivo();
    this.mostrarMensaje(res.mensaje, !res.ok);

    if (res.ok) {
      this.irAVista('catalogo');
    }
  }

  async onSubmitRegistro(): Promise<void> {
    if (this.registroForm.invalid) {
      this.mostrarMensaje('Completa nombre, correo y una contraseña de al menos 6 caracteres.', true);
      return;
    }

    const { nombre, email, password } = this.registroForm.value;
    const res = await this.authService.registrarCliente(nombre, email, password);
    this.mostrarMensaje(res.mensaje, !res.ok);

    if (res.ok) {
      this.irAVista('catalogo');
    }
  }

  async onSubmitNuevaClase(): Promise<void> {
    if (this.nuevaClaseForm.invalid) {
      this.mostrarMensaje('Ingresa nombre y descripción para la nueva clase.', true);
      return;
    }

    const { nombre, descripcion } = this.nuevaClaseForm.value;
    const res = await this.reservaService.agregarServicio(nombre, descripcion);
    this.mostrarMensaje(res.mensaje, !res.ok);

    if (res.ok) {
      this.nuevaClaseForm.reset();
    }
  }

  private mostrarMensaje(texto: string, esError: boolean): void {
    this.mensajeFeedback = texto;
    this.esErrorFeedback = esError;
  }
}