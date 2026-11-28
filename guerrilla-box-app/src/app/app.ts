/* ==========================================================================
   GUERRILLA BOX - APLICACIÓN ANGULAR (FASE I)
   Archivo: src/app/app.ts
   Propósito: Componente raíz que coordina la navegación entre vistas,
   el estado de sesión/rol, los formularios reactivos de reserva, acceso y
   administración, y la sincronización con ReservaBoxService y AuthBoxService.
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
  | 'catalogo'
  | 'disponibilidad'
  | 'reservar'
  | 'mis-reservas'
  | 'acceso'
  | 'admin';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  public vistaActual: VistaActiva = 'catalogo';
  public mensajeFeedback = '';
  public esErrorFeedback = false;

  public readonly usuario$: Observable<UsuarioAtleta>;
  public readonly servicios$: Observable<ServicioClase[]>;
  public readonly reservas$: Observable<ReservaClase[]>;
  public readonly bloquesHorarios: BloqueHorario[];
  public readonly fechaHoy: string;

  public fechaConsulta: string;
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
    // Formulario de reserva de clase (bloque de 1 hora, máx. 15 cupos, descuenta 1 crédito)
    this.reservaForm = this.fb.group({
      servicioId: ['srv-wod', Validators.required],
      fecha: [this.fechaHoy, Validators.required],
      inicio: ['18:00', Validators.required]
    });

    // Formulario de acceso y cambio de rol (CLIENTE / ADMIN)
    this.accesoForm = this.fb.group({
      email: ['atleta@guerrillabox.ec', [Validators.required, Validators.email]],
      rol: ['CLIENTE' as RolUsuario, Validators.required]
    });

    // Formulario de registro público (siempre asigna rol CLIENTE)
    this.registroForm = this.fb.group({
      nombre: ['', [Validators.required, Validators.minLength(2)]],
      email: ['', [Validators.required, Validators.email]],
      creditosMensuales: [20, [Validators.required, Validators.min(1)]]
    });

    // Formulario administrativo para agregar clases de 60 min / 15 cupos
    this.nuevaClaseForm = this.fb.group({
      nombre: ['', [Validators.required, Validators.minLength(3)]],
      descripcion: ['', [Validators.required, Validators.minLength(5)]]
    });
  }

  /**
   * Cambia la vista activa y limpia mensajes previos si corresponde.
   */
  irAVista(vista: VistaActiva): void {
    this.vistaActual = vista;
  }

  /**
   * Preselecciona una clase desde el catálogo y lleva al usuario a reservar.
   */
  seleccionarClaseParaReservar(servicioId: string): void {
    this.servicioSeleccionadoId = servicioId;
    this.reservaForm.patchValue({ servicioId });
    this.irAVista('reservar');
  }

  /**
   * Preselecciona fecha y hora desde disponibilidad y lleva a reservar.
   */
  seleccionarBloqueParaReservar(fecha: string, inicio: string): void {
    this.reservaForm.patchValue({ fecha, inicio });
    this.irAVista('reservar');
  }

  /**
   * Envía el formulario de reserva y muestra el resultado de validación.
   */
  onSubmitReserva(): void {
    if (this.reservaForm.invalid) {
      this.mostrarMensaje('Completa todos los campos obligatorios de la reserva.', true);
      return;
    }

    const { servicioId, fecha, inicio } = this.reservaForm.value;
    const res = this.reservaService.crearReserva(servicioId, fecha, inicio);
    this.mostrarMensaje(res.mensaje, !res.ok);

    if (res.ok) {
      this.irAVista('mis-reservas');
    }
  }

  /**
   * Cancela una reserva activa del atleta y reintegra su crédito.
   */
  onCancelarReserva(reservaId: string): void {
    const res = this.reservaService.cancelarReserva(reservaId);
    this.mostrarMensaje(res.mensaje, !res.ok);
  }

  /**
   * Actualiza estado de reserva desde administración (ATENDIDA o CANCELADA).
   */
  onCambiarEstadoAdmin(reservaId: string, estado: 'ATENDIDA' | 'CANCELADA'): void {
    const res = this.reservaService.cambiarEstadoDesdeAdmin(reservaId, estado);
    this.mostrarMensaje(res.mensaje, !res.ok);
  }

  /**
   * Procesa el inicio de sesión con rol CLIENTE o ADMIN.
   */
  onSubmitAcceso(): void {
    if (this.accesoForm.invalid) {
      this.mostrarMensaje('Ingresa un correo electrónico válido.', true);
      return;
    }

    const { email, rol } = this.accesoForm.value;
    const res = this.authService.iniciarSesion(email, rol);
    this.reservaService.recalcularCreditosUsuarioActivo();
    this.mostrarMensaje(res.mensaje, !res.ok);
  }

  /**
   * Registra un nuevo atleta con rol CLIENTE.
   */
  onSubmitRegistro(): void {
    if (this.registroForm.invalid) {
      this.mostrarMensaje('Completa nombre, correo y créditos iniciales (>= 1).', true);
      return;
    }

    const { nombre, email, creditosMensuales } = this.registroForm.value;
    const res = this.authService.registrarCliente(nombre, email, creditosMensuales);
    this.mostrarMensaje(res.mensaje, !res.ok);
  }

  /**
   * Agrega una nueva clase al catálogo desde administración.
   */
  onSubmitNuevaClase(): void {
    if (this.nuevaClaseForm.invalid) {
      this.mostrarMensaje('Ingresa nombre y descripción para la nueva clase.', true);
      return;
    }

    const { nombre, descripcion } = this.nuevaClaseForm.value;
    const res = this.reservaService.agregarServicio(nombre, descripcion);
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