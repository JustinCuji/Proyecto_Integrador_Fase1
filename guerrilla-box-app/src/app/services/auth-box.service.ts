/* ==========================================================================
   GUERRILLA BOX - APLICACIÓN ANGULAR (FASE I)
   Archivo: src/app/services/auth-box.service.ts
   Propósito: Gestionar el estado de sesión y los roles ('CLIENTE' y 'ADMIN')
   en la aplicación de Guerrilla Box.

   Reglas clave de acceso:
   - Cualquier persona puede navegar sin iniciar sesión (vista de visitante).
   - El registro público crea únicamente cuentas con rol 'CLIENTE'.
   - Permite alternar o iniciar sesión con un perfil demostrativo para validar
     tanto las funciones de atleta ('CLIENTE') como las de gestión ('ADMIN').
   ========================================================================== */

import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { RolUsuario, UsuarioAtleta } from '../models/guerrilla.models';

@Injectable({
  providedIn: 'root'
})
export class AuthBoxService {
  // Perfil inicial de demostración para facilitar pruebas de reserva y créditos
  private readonly usuarioInicial: UsuarioAtleta = {
    id: 'usr-1',
    nombre: 'Juan Pérez',
    email: 'atleta@guerrillabox.ec',
    rol: 'CLIENTE',
    creditosMensuales: 24,
    creditosUsadosReserva: 0,
    descuentoDiasSinReserva: 2,
    creditosDisponibles: 22
  };

  private readonly usuarioSubject = new BehaviorSubject<UsuarioAtleta>(this.usuarioInicial);
  public readonly usuario$: Observable<UsuarioAtleta> = this.usuarioSubject.asObservable();

  /**
   * Retorna la instantánea actual del usuario activo.
   */
  getUsuarioActual(): UsuarioAtleta {
    return this.usuarioSubject.value;
  }

  /**
   * Indica si el usuario activo tiene permisos administrativos.
   */
  esAdmin(): boolean {
    return this.usuarioSubject.value.rol === 'ADMIN';
  }

  /**
   * Simula el inicio de sesión conservando el perfil activo y ajustando su rol
   * para pruebas de navegación y permisos en Fase I.
   */
  iniciarSesion(email: string, rol: RolUsuario): { ok: boolean; mensaje: string } {
    const actual = this.usuarioSubject.value;
    const correoLimpio = email.trim() || actual.email;

    const actualizado: UsuarioAtleta = {
      ...actual,
      email: correoLimpio,
      rol
    };

    this.usuarioSubject.next(actualizado);
    return {
      ok: true,
      mensaje: `Sesión iniciada como ${rol} (${actualizado.nombre}).`
    };
  }

  /**
   * Registra un nuevo atleta desde el flujo público.
   * Por regla de negocio, el registro público siempre asigna el rol 'CLIENTE'.
   */
  registrarCliente(
    nombre: string,
    email: string,
    creditosMensuales: number
  ): { ok: boolean; mensaje: string } {
    const nombreLimpio = nombre.trim();
    const emailLimpio = email.trim();
    const creditos = Number(creditosMensuales);

    if (!nombreLimpio || !emailLimpio || Number.isNaN(creditos) || creditos < 1) {
      return {
        ok: false,
        mensaje: 'Ingresa un nombre válido, correo y al menos 1 crédito mensual inicial.'
      };
    }

    const nuevoAtleta: UsuarioAtleta = {
      id: `usr-${Date.now()}`,
      nombre: nombreLimpio,
      email: emailLimpio,
      rol: 'CLIENTE',
      creditosMensuales: creditos,
      creditosUsadosReserva: 0,
      descuentoDiasSinReserva: 0,
      creditosDisponibles: creditos
    };

    this.usuarioSubject.next(nuevoAtleta);
    return {
      ok: true,
      mensaje: `Cuenta CLIENTE creada para ${nombreLimpio} con ${creditos} créditos.`
    };
  }

  /**
   * Actualiza los valores calculados de créditos del usuario activo cuando
   * cambia el número de reservas consumidas.
   */
  actualizarSaldosCreditos(
    creditosUsadosReserva: number,
    creditosDisponibles: number
  ): void {
    const actual = this.usuarioSubject.value;
    this.usuarioSubject.next({
      ...actual,
      creditosUsadosReserva,
      creditosDisponibles
    });
  }
}