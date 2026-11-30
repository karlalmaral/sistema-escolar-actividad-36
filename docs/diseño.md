# Diseño de la Actividad 36: composición, herencia y polimorfismo

## Objetivo

Mantener la composición entre `Servidor` y la persistencia, y añadir **herencia/polimorfismo** en la jerarquía de usuarios, justificando el diseño y el SRP.

Regla de oro: **"es un"** → herencia; **"tiene un"** → composición; en caso de duda, composición.

## Justificación de la decisión

### A. ¿Es `Servidor` una `BaseDatosSQL`?

No. Un servidor acepta conexiones y sirve contenido; la base de datos es un componente que usa para persistir. Si se escribiera `class Servidor : public BaseDatosSQL`, el servidor heredaría `conectar()`, `guardarUsuario()` y demás operaciones que no son comportamientos suyos. La herencia no tiene sentido aquí.

### B. ¿Tiene `Servidor` una `BaseDatosSQL`?

Sí. En la Actividad 34 era un atributo por valor. En esta actividad, el mini-reto sustituye ese atributo por `std::unique_ptr<IBaseDatos>`, que el servidor posee y destruye. Sigue siendo composición: el contenido forma parte del contenedor y su ciclo de vida está atado al de `Servidor`.

### C. ¿Si `Servidor` se destruye, la base de datos también?

Sí. `unique_ptr` elimina el objeto contenido al destruirse el servidor. En `BaseDatosSQL`, el destructor llama a `desconectar()` y cierra la conexión SQLite automáticamente.

### D. ¿Sabe `BaseDatosSQL` que existe `Servidor`?

No. La base de datos no recibe referencias al servidor ni construye respuestas HTTP. Solo implementa el contrato `IBaseDatos`.

## Jerarquía de usuarios

```text
Usuario (abstracta)
├── Alumno
├── Maestro
├── Administrador
└── Bibliotecario
```

- `Usuario` define la interfaz común y `virtual string obtenerMenu() const = 0`.
- Las derivadas implementan `obtenerMenu()` con `override`.
- El servidor y la BD trabajan con `unique_ptr<Usuario>`; el menú se resuelve por despacho dinámico.

## Diagrama de relaciones

```text
┌──────────────────────────────┐
│           Servidor           │
│──────────────────────────────│
│ - puerto                     │
│ - socketServidor             │
│ - carpetaPublica             │
│ - baseDatos: IBaseDatos      │ ◆ composición
│──────────────────────────────│
│ + ejecutar()                 │
│ + detener()                  │
│ - procesarGET()              │
│ - procesarPOST()             │
│ - procesarPUT()              │
│ - procesarDELETE()           │
└───────────────┬──────────────┘
                │ ◆ posee
                ▼
┌──────────────────────────────┐
│         IBaseDatos           │
│──────────────────────────────│
│ + conectar()                 │
│ + desconectar()              │
│ + guardarUsuario()           │
│ + listarUsuarios()           │
│ + guardarAlumno()            │
│ + listarAlumnos()            │
└───────────────┬──────────────┘
                │ △ implementa
       ┌────────┴──────────┐
       │                   │
┌──────────────┐   ┌────────────────────┐
│ BaseDatosSQL │   │ BaseDatosEnMemoria │
│ - db         │   │ - usuarios         │
│ - rutaArchivo│   │ - alumnos          │
└──────┬───────┘   └────────────────────┘
       │ usa (dependencia)
       ▼
┌──────────────────────────────┐
│        Usuario* / Alumno     │
│──────────────────────────────│
│ - nombre                     │
│ - usuario / matricula        │
│ - contrasena / edad / rol    │
└──────────────────────────────┘
```

- Rombo relleno (◆) entre `Servidor` e `IBaseDatos`: composición fuerte con propiedad.
- `BaseDatosSQL` y `BaseDatosEnMemoria` implementan la interfaz, sin conocer al servidor.
- `BaseDatosSQL` recibe `Usuario` y `Alumno` como parámetros: dependencia en métodos, no composición.
- `Servidor` crea y procesa usuarios dentro de los handlers: dependencia temporal, no composición.

## Delegación

`Servidor` no escribe SQL. Cada handler llama a la interfaz:

```cpp
std::vector<Usuario> lista = baseDatos->listarUsuarios();
```

```cpp
if (baseDatos->existeUsuario(usuario.obtenerUsuario())) {
    enviarErrorJSON(cliente, "409 Conflict", "El usuario ya existe");
} else if (!baseDatos->guardarUsuario(usuario)) {
    enviarErrorJSON(cliente, "500 Internal Server Error", "No se pudo guardar el usuario");
}
```

Si `Servidor` empezara a ejecutar `INSERT` o `SELECT`, la composición estaría mal aplicada. La persistencia es responsabilidad exclusiva de la implementación inyectada.

## Encapsulación

| Clase | `private` | `public` |
|-------|-----------|----------|
| `Servidor` | `puerto`, `socketServidor`, `carpetaPublica`, `nombreBaseDatos`, `raizPublica`, `baseDatos`, handlers | Constructor, destructor, `ejecutar()`, `detener()` |
| `IBaseDatos` | sin estado | Contrato virtual puro y destructor virtual |
| `BaseDatosSQL` | `db`, `rutaArchivo`, `conectada`, consultas auxiliares | `conectar`, `desconectar`, CRUD |
| `BaseDatosEnMemoria` | `usuarios`, `alumnos` | `conectar`, `desconectar`, CRUD |
| `Usuario` | `nombre`, `usuario`, `contrasena`, `rol` | Getters, setters, validación y JSON |
| `Alumno` | `nombre`, `edad`, `matricula` | Getters, setters, validación y JSON |

## Sin dependencias circulares

- `base_datos.h` no incluye `servidor.h`.
- `modelos.h` no incluye `servidor.h` ni `base_datos.h`.
- Solo `Servidor` conoce la interfaz de persistencia.
- `main` conoce las implementaciones concretas y las inyecta.

## Verificación del diseño

1. ¿`Servidor` es una base de datos? No, no hay herencia.
2. ¿`Servidor` tiene una base de datos? Sí, mediante `unique_ptr<IBaseDatos>`.
3. ¿Si `Servidor` se destruye, la base de datos también? Sí.
4. ¿`IBaseDatos` sabe de `Servidor`? No.
5. ¿`Usuario` sabe de otras clases? No, es una clase de datos pura.
6. ¿`Servidor` accede directamente a `sqlite3*`? No, `<sqlite3.h>` solo aparece en `base_datos.h`.
7. ¿`BaseDatosSQL` construye respuestas HTTP? No.
8. ¿Respeta SRP? Sí: HTTP, persistencia y modelos tienen razones de cambio separadas.
9. ¿`Usuario` es abstracta y tiene destructor virtual? Sí.
10. ¿El servidor llama `obtenerMenu()` sin `switch` por tipo? Sí, mediante polimorfismo.

## Mini-reto: interfaz abstracta e inyección

`IBaseDatos` declara métodos virtuales puros para conectar, desconectar y realizar el CRUD de `Usuario` y `Alumno`. `BaseDatosSQL` los implementa con SQLite; `BaseDatosEnMemoria` los implementa con mapas en memoria.

`Servidor` solo depende de `IBaseDatos` y recibe la implementación por constructor:

```cpp
Servidor servidor(PUERTO, RUTA_PUBLICA, std::make_unique<BaseDatosSQL>(RUTA_DATOS), RUTA_DATOS);
```

En pruebas se puede inyectar `std::make_unique<BaseDatosEnMemoria>()` sin tocar el servidor. El modo `./servidor --prueba-memoria` comprueba el CRUD completo a través de la interfaz.

## Ventajas obtenidas

- Separación de responsabilidades: HTTP, persistencia y modelos.
- Reemplazabilidad: SQLite y memoria son intercambiables sin cambio en `Servidor`.
- Testabilidad: `BaseDatosEnMemoria` permite probar sin archivos ni sockets.
- Bajo acoplamiento: no hay dependencias circulares ni herencia artificial.
- Ciclo de vida claro: el servidor posee y destruye la implementación inyectada.
