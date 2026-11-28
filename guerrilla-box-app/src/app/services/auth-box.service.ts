/* ==========================================================================
   GUERRILLA BOX - APLICACIÓN ANGULAR (FASE I)
   Archivo: src/app/services/auth-box.service.ts
   Propósito: Gestionar sesión con Firebase Auth, perfil y créditos en Firestore
   con plan mensual fijo de 20 créditos y caché local de respaldo.
   ========================================================================== */

import { Injectable } from '@angular/core';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  User
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { BehaviorSubject, Observable } from 'rxjs';
import { firebaseAuth, firestoreDb } from '../firebase.config';
import { RolUsuario, UsuarioAtleta } from '../models/guerrilla.models';

@Injectable({
  providedIn: 'root'
})
export class AuthBoxService {
  public readonly CREDITOS_PLAN_MENSUAL = 20;
  private readonly STORAGE_KEY = 'guerrilla_box_usuario_v1';
  private readonly COLECCION_USUARIOS = 'usuarios';

  private readonly usuarioSubject = new BehaviorSubject<UsuarioAtleta>(
    this.cargarUsuarioCache()
  );

  public readonly usuario$: Observable<UsuarioAtleta> = this.usuarioSubject.asObservable();

  constructor() {
    this.escucharEstadoAuth();
  }

  private crearUsuarioPorDefecto(
    uid = 'usr-invitado',
    email = 'atleta@guerrillabox.ec',
    nombre = 'Atleta Guerrilla',
    rol: RolUsuario = 'CLIENTE'
  ): UsuarioAtleta {
    return {
      id: uid,
      nombre,
      email,
      rol,
      creditosMensuales: this.CREDITOS_PLAN_MENSUAL,
      creditosUsadosReserva: 0,
      descuentoDiasSinReserva: 0,
      creditosDisponibles: this.CREDITOS_PLAN_MENSUAL
    };
  }

  private normalizarUsuario(
    data: Partial<UsuarioAtleta>,
    fallback: UsuarioAtleta
  ): UsuarioAtleta {
    const creditosMensuales = this.CREDITOS_PLAN_MENSUAL;
    const usados = Math.max(0, Number(data.creditosUsadosReserva ?? fallback.creditosUsadosReserva ?? 0));
    const descuento = Math.max(0, Number(data.descuentoDiasSinReserva ?? fallback.descuentoDiasSinReserva ?? 0));
    const disponiblesCalculados =
      typeof data.creditosDisponibles === 'number'
        ? Math.max(0, data.creditosDisponibles)
        : Math.max(0, creditosMensuales - usados - descuento);

    return {
      ...fallback,
      ...data,
      id: data.id || fallback.id,
      nombre: (data.nombre || fallback.nombre).trim(),
      email: (data.email || fallback.email).trim().toLowerCase(),
      rol: data.rol === 'ADMIN' ? 'ADMIN' : 'CLIENTE',
      creditosMensuales,
      creditosUsadosReserva: usados,
      descuentoDiasSinReserva: descuento,
      creditosDisponibles: disponiblesCalculados
    };
  }

  private cargarUsuarioCache(): UsuarioAtleta {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      if (!raw) {
        return this.crearUsuarioPorDefecto();
      }
      const parsed = JSON.parse(raw) as Partial<UsuarioAtleta>;
      return this.normalizarUsuario(parsed, this.crearUsuarioPorDefecto());
    } catch {
      return this.crearUsuarioPorDefecto();
    }
  }

  private guardarCacheLocal(usuario: UsuarioAtleta): void {
    this.usuarioSubject.next(usuario);
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(usuario));
    } catch {
      // Ignora restricciones de almacenamiento local
    }
  }

  private escucharEstadoAuth(): void {
    onAuthStateChanged(firebaseAuth, async (firebaseUser: User | null) => {
      if (!firebaseUser) {
        return;
      }

      const fallback = this.crearUsuarioPorDefecto(
        firebaseUser.uid,
        firebaseUser.email || 'atleta@guerrillabox.ec',
        firebaseUser.displayName || (firebaseUser.email?.split('@')[0] ?? 'Atleta Guerrilla'),
        'CLIENTE'
      );

      try {
        const usuarioFirestore = await this.obtenerOCrearPerfilFirestore(firebaseUser.uid, fallback);
        this.guardarCacheLocal(usuarioFirestore);
      } catch {
        this.guardarCacheLocal(fallback);
      }
    });
  }

  private async obtenerOCrearPerfilFirestore(
    uid: string,
    base: UsuarioAtleta
  ): Promise<UsuarioAtleta> {
    const ref = doc(firestoreDb, this.COLECCION_USUARIOS, uid);
    const snap = await getDoc(ref);

    if (snap.exists()) {
      const normalizado = this.normalizarUsuario(snap.data() as Partial<UsuarioAtleta>, base);
      await setDoc(ref, normalizado, { merge: true });
      return normalizado;
    }

    await setDoc(ref, base);
    return base;
  }

  public getUsuarioActual(): UsuarioAtleta {
    return this.usuarioSubject.value;
  }

  public esAdmin(): boolean {
    return this.usuarioSubject.value.rol === 'ADMIN';
  }

  public async iniciarSesion(
    email: string,
    password: string,
    rolSolicitado?: RolUsuario
  ): Promise<{ ok: boolean; mensaje: string }> {
    const correoLimpio = email.trim().toLowerCase();

    if (!correoLimpio || !password) {
      return {
        ok: false,
        mensaje: 'Ingresa tu correo y contraseña para iniciar sesión.'
      };
    }

    try {
      const cred = await signInWithEmailAndPassword(firebaseAuth, correoLimpio, password);
      const nombreDerivado =
        cred.user.displayName || correoLimpio.split('@')[0] || 'Atleta Guerrilla';

      const base = this.crearUsuarioPorDefecto(
        cred.user.uid,
        correoLimpio,
        nombreDerivado,
        rolSolicitado ?? 'CLIENTE'
      );

      const perfil = await this.obtenerOCrearPerfilFirestore(cred.user.uid, base);
      const perfilFinal = rolSolicitado
        ? this.normalizarUsuario({ ...perfil, rol: rolSolicitado }, base)
        : perfil;

      await setDoc(doc(firestoreDb, this.COLECCION_USUARIOS, cred.user.uid), perfilFinal, {
        merge: true
      });
      this.guardarCacheLocal(perfilFinal);

      return {
        ok: true,
        mensaje: `Sesión iniciada como ${perfilFinal.rol} (${perfilFinal.nombre}) con plan mensual de ${this.CREDITOS_PLAN_MENSUAL} créditos.`
      };
    } catch (error: unknown) {
      return {
        ok: false,
        mensaje: this.traducirErrorAuth(error)
      };
    }
  }

  public async registrarCliente(
    nombre: string,
    email: string,
    password: string
  ): Promise<{ ok: boolean; mensaje: string }> {
    const nombreLimpio = nombre.trim();
    const correoLimpio = email.trim().toLowerCase();

    if (!nombreLimpio || !correoLimpio || password.length < 6) {
      return {
        ok: false,
        mensaje: 'Completa nombre, correo y una contraseña de al menos 6 caracteres.'
      };
    }

    try {
      const cred = await createUserWithEmailAndPassword(firebaseAuth, correoLimpio, password);
      const nuevoUsuario = this.crearUsuarioPorDefecto(
        cred.user.uid,
        correoLimpio,
        nombreLimpio,
        'CLIENTE'
      );

      await setDoc(doc(firestoreDb, this.COLECCION_USUARIOS, cred.user.uid), nuevoUsuario);
      this.guardarCacheLocal(nuevoUsuario);

      return {
        ok: true,
        mensaje: `Cuenta CLIENTE creada para ${nombreLimpio} con ${this.CREDITOS_PLAN_MENSUAL} créditos de plan mensual.`
      };
    } catch (error: unknown) {
      return {
        ok: false,
        mensaje: this.traducirErrorAuth(error)
      };
    }
  }

  public async actualizarSaldosCreditos(
    usadosReserva: number,
    disponibles: number
  ): Promise<void> {
    const actual = this.usuarioSubject.value;
    const actualizado = this.normalizarUsuario(
      {
        ...actual,
        creditosMensuales: this.CREDITOS_PLAN_MENSUAL,
        creditosUsadosReserva: usadosReserva,
        creditosDisponibles: disponibles
      },
      actual
    );

    this.guardarCacheLocal(actualizado);

    const uid = firebaseAuth.currentUser?.uid || actual.id;
    if (uid && uid !== 'usr-invitado') {
      try {
        await updateDoc(doc(firestoreDb, this.COLECCION_USUARIOS, uid), {
          creditosMensuales: this.CREDITOS_PLAN_MENSUAL,
          creditosUsadosReserva: actualizado.creditosUsadosReserva,
          creditosDisponibles: actualizado.creditosDisponibles
        });
      } catch {
        // Mantiene caché si aún no existe el documento
      }
    }
  }

  public async renovarPlanMensual(): Promise<{ ok: boolean; mensaje: string }> {
    const actual = this.usuarioSubject.value;
    const renovado: UsuarioAtleta = {
      ...actual,
      creditosMensuales: this.CREDITOS_PLAN_MENSUAL,
      creditosUsadosReserva: 0,
      descuentoDiasSinReserva: 0,
      creditosDisponibles: this.CREDITOS_PLAN_MENSUAL
    };

    this.guardarCacheLocal(renovado);

    const uid = firebaseAuth.currentUser?.uid || actual.id;
    if (uid && uid !== 'usr-invitado') {
      await setDoc(doc(firestoreDb, this.COLECCION_USUARIOS, uid), renovado, { merge: true });
    }

    return {
      ok: true,
      mensaje: `Plan mensual renovado para ${actual.nombre}: ${this.CREDITOS_PLAN_MENSUAL} créditos disponibles.`
    };
  }

  public async cerrarSesion(): Promise<void> {
    await signOut(firebaseAuth);
    const invitado = this.crearUsuarioPorDefecto();
    this.guardarCacheLocal(invitado);
  }

  private traducirErrorAuth(error: unknown): string {
    const err = error as { code?: string; message?: string };
    const code = err?.code ?? '';

    switch (code) {
      case 'auth/email-already-in-use':
        return 'Ese correo ya está registrado en Guerrilla Box.';
      case 'auth/invalid-credential':
      case 'auth/user-not-found':
      case 'auth/wrong-password':
        return 'Correo o contraseña incorrectos.';
      case 'auth/weak-password':
        return 'La contraseña debe tener al menos 6 caracteres.';
      case 'auth/password-does-not-meet-requirements':
        return 'La contraseña no cumple la política de seguridad configurada en Firebase (prueba con mayúscula, minúscula, número y símbolo).';
      case 'auth/invalid-email':
        return 'El formato del correo electrónico no es válido.';
      case 'auth/operation-not-allowed':
        return 'El acceso por correo y contraseña no está habilitado en Firebase Authentication.';
      default:
        return `Error Firebase (${code || 'sin-código'}): ${err?.message || 'No se pudo completar la autenticación.'}`;
    }
  }
}