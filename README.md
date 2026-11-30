# Sistema escolar - Actividad 36

## ¿De qué trata este proyecto?

Este proyecto continúa el servidor de la **Actividad 35**, escrito en **C++17** con **sockets TCP** sobre Linux y escuchando en el puerto `8081`. La Actividad 36 añade **herencia y polimorfismo** a la jerarquía de usuarios, mantiene la composición del servidor con `IBaseDatos` y conserva la persistencia SQLite.

- `Servidor`: acepta conexiones, procesa peticiones HTTP y envía respuestas. Es la única clase que sabe de sockets y de rutas HTTP.
- `IBaseDatos`: contrato abstracto de persistencia. No sabe de HTTP ni de SQLite.
- `BaseDatosSQL`: implementación SQLite del contrato. Es el único componente que usa la API de SQLite.
- `BaseDatosEnMemoria`: implementación en memoria del contrato, pensada para pruebas.
- `Usuario`: clase base abstracta con método virtual puro `obtenerMenu()`.
- `Alumno`, `Maestro`, `Administrador` y `Bibliotecario`: clases derivadas con `override`.
- `Alumno` (modelo académico): modelo de datos independiente para `/api/alumnos`.

Todas las operaciones SQL usan **consultas preparadas** (`prepare`, `bind`, `step`, `finalize`), incluida la creación de tablas. No se concatenan valores de usuario en ninguna consulta.

Se conserva la interfaz HTTP anterior de `/api/alumnos` para que el frontend siga funcionando sin cambios. `/api/usuarios` ahora usa la jerarquía polimórfica y se añade `GET /api/menus` para demostrar el despacho dinámico.

## Arquitectura

El servidor sigue el principio de Responsabilidad Única (SRP).

- **Servidor**: protocolo HTTP + sockets. NO hace SQL.
- **IBaseDatos**: contrato de persistencia. NO hace HTTP.
- **BaseDatosSQL**: persistencia SQLite. NO hace HTTP.
- **BaseDatosEnMemoria**: persistencia temporal para pruebas. NO hace HTTP.
- **Usuario**: modelo de datos. NO hace HTTP ni SQL.

### Relación

```text
Servidor ◆— IBaseDatos —▷ Usuario*
                  △
                  │ herencia
      ┌───────────┼───────────┬───────────────┐
   Alumno      Maestro   Administrador   Bibliotecario
                  △
                  │ implementa
        ┌─────────┴──────────┐
        │                    │
 BaseDatosSQL      BaseDatosEnMemoria
```

`Servidor` **tiene un** `IBaseDatos` (composición con propiedad: `std::unique_ptr<IBaseDatos>`).
`BaseDatosSQL` **usa** `Usuario` polimórficamente (`unique_ptr<Usuario>`), reconstruyendo el tipo concreto según `rol`.

No se usa herencia entre `Servidor` y la base de datos porque:

- Un servidor NO es una base de datos.
- La herencia acoplaría los métodos de BD al servidor sin motivo.
- Composición permite cambiar `BaseDatosSQL` por otra implementación, como `BaseDatosEnMemoria`, sin tocar `Servidor`.

La justificación completa, el diagrama y la comprobación de dependencias están en [`docs/diseño.md`](docs/diseño.md).

### Composición y mini-reto

`Servidor` es dueño del `unique_ptr<IBaseDatos>`: lo recibe por el constructor desde `main` (inyección de dependencias), lo usa en todos los handlers y lo destruye automáticamente en su destructor. Eso mantiene el ciclo de vida atado al servidor sin que `Servidor` conozca SQLite.

`BaseDatosSQL` y `BaseDatosEnMemoria` implementan `IBaseDatos`. El polimorfismo permite sustituir el motor en tiempo de ejecución. `main` decide qué implementación se inyecta; en el modo normal crea `BaseDatosSQL` sobre `data/sistema.db`.

## Cambio de persistencia respecto a la Actividad 33

| Actividad 33 | Actividades 34-35 |
|--------------|-------------------|
| `data/usuarios.txt`, líneas `nombre|edad|matricula` | `data/sistema.db`, tablas `alumnos` y `usuarios` |
| Lista `vector<Alumno>` en memoria | Consultas a la base de datos en cada petición |
| Reescritura atómica del archivo tras cada cambio | `INSERT`, `UPDATE` y `DELETE` preparados sobre SQLite |

Las rutas, los códigos de estado y el cuerpo de las respuestas de `/api/alumnos` se mantienen. El archivo `data/usuarios.txt` ya no se usa: los datos se crean y persisten automáticamente en la base de datos.

## Esquema de la base de datos

La tabla se crea sola al arrancar con `CREATE TABLE IF NOT EXISTS`:

```sql
CREATE TABLE IF NOT EXISTS usuarios (
    usuario TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    contrasena TEXT NOT NULL,
    rol TEXT NOT NULL CHECK (rol IN ('alumno', 'maestro', 'admin', 'bibliotecario')),
    matricula TEXT,
    carrera TEXT,
    semestre TEXT,
    especialidad TEXT,
    numero_empleado TEXT,
    departamento TEXT,
    nivel_acceso TEXT,
    codigo TEXT,
    area TEXT
);

CREATE TABLE IF NOT EXISTS alumnos (
    matricula TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    edad INTEGER NOT NULL
);
```

## API

### Alumnos (interfaz conservada)

La matrícula es la clave única. El cuerpo de `POST` y `PUT` es JSON con `nombre`, `edad` y `matricula`.

| Operación | Método | Ruta | Respuesta correcta |
|-----------|--------|------|--------------------|
| Crear | `POST` | `/api/alumnos` | `201 Created` con el alumno creado |
| Listar | `GET` | `/api/alumnos` | `200 OK` con el arreglo completo |
| Consultar uno | `GET` | `/api/alumnos/{matricula}` | `200 OK` con el alumno |
| Actualizar | `PUT` | `/api/alumnos/{matricula}` | `200 OK` con el alumno actualizado |
| Eliminar | `DELETE` | `/api/alumnos/{matricula}` | `200 OK` con `{"ok":true}` |

### Usuarios

El nombre de usuario es la clave única. El cuerpo de `POST` y `PUT` es JSON con `nombre`, `usuario`, `contrasena` y `rol`; el rol debe ser `alumno`, `maestro`, `admin` o `bibliotecario`. Campos específicos opcionales: `matricula`, `carrera`, `semestre`, `especialidad`, `numeroEmpleado`, `departamento`, `nivelAcceso`, `codigo`, `area`.

| Operación | Método | Ruta | Respuesta correcta |
|-----------|--------|------|--------------------|
| Crear | `POST` | `/api/usuarios` | `201 Created` con el usuario creado |
| Listar | `GET` | `/api/usuarios` | `200 OK` con el arreglo completo |
| Consultar uno | `GET` | `/api/usuarios/{usuario}` | `200 OK` con el usuario |
| Actualizar | `PUT` | `/api/usuarios` | `200 OK` con el usuario actualizado |
| Eliminar | `DELETE` | `/api/usuarios/{usuario}` | `200 OK` con `{"ok":true}` |
| Menús polimórficos | `GET` | `/api/menus` | `200 OK` con usuario, rol y menú |

**La contraseña nunca aparece en ninguna respuesta HTTP.** Los JSON de usuario contienen `nombre`, `usuario`, `rol` y los campos específicos no vacíos del tipo concreto. Los mensajes de error tampoco incluyen contraseñas.

### Códigos de estado

| Código | Uso |
|--------|-----|
| `200` | `GET`, `PUT` y `DELETE` correctos |
| `201` | `POST` correcto |
| `400` | Datos inválidos o ruta incorrecta |
| `404` | El registro solicitado no existe |
| `405` | Método no permitido para esa ruta |
| `409` | Clave duplicada |
| `411` | Falta `Content-Length` en `POST` o `PUT` |
| `413` | El cuerpo supera 4096 bytes |
| `415` | `Content-Type` distinto de `application/json` |
| `500` | Error de base de datos |

Los errores de la API se devuelven como JSON con la forma `{"error":"mensaje"}`.

## ¿Cómo compilar el servidor?

En Linux con SQLite disponible:

```bash
sudo apt install libsqlite3-dev
g++ -std=c++17 -Wall -Wextra -pedantic -I<ruta-include-sqlite3> -L<ruta-lib-sqlite3> -o servidor servidor.cpp -lsqlite3
```

Instala SQLite3 con el gestor de paquetes de tu sistema o usa una instalación local. No se usan bibliotecas externas adicionales: solo C++17, `std::filesystem`, los sockets del sistema y SQLite. Los encabezados del proyecto (`utilidades.h`, `modelos.h`, `base_datos.h` y `servidor.h`) están junto a `servidor.cpp`.

## ¿Cómo ejecutar el servidor?

```bash
./servidor
```

Salida esperada:

```text
=== SERVIDOR WEB INICIADO ===
Escuchando en http://localhost:8081
Sirviendo archivos desde: /ruta/al/proyecto/public
Base de datos: data/sistema.db
Presiona Ctrl+C para detener
=============================
```

Al arrancar se crea `data/` si no existe, se abre o crea `data/sistema.db` y se comprueban las dos tablas. Los registros siguen disponibles después de detener y reiniciar el servidor.

El modo opcional `--dos-instancias` mantiene dos servidores independientes en los puertos `8080` y `8081`, cada uno con su propia base de datos SQLite en el directorio temporal del sistema:

```bash
./servidor --dos-instancias
```

El modo `--prueba-memoria` ejecuta las comprobaciones de `BaseDatosEnMemoria` a través de `IBaseDatos`, incluyendo polimorfismo y menús, sin sockets ni archivos:

```bash
./servidor --prueba-memoria
```

## Pruebas rápidas con curl

Crear un usuario:

```bash
curl -i -X POST -H "Content-Type: application/json" \
  -d '{"nombre":"Ana López","usuario":"ana_lopez","contrasena":"1234","rol":"alumno"}' \
  http://localhost:8081/api/usuarios
```

Crear el mismo usuario otra vez debe responder `409`:

```bash
curl -i -X POST -H "Content-Type: application/json" \
  -d '{"nombre":"Ana López","usuario":"ana_lopez","contrasena":"1234","rol":"alumno"}' \
  http://localhost:8081/api/usuarios
```

Listar y consultar usuarios:

```bash
curl -i http://localhost:8081/api/usuarios
curl -i http://localhost:8081/api/usuarios/ana_lopez
curl -i http://localhost:8081/api/menus
```

Actualizar un usuario:

```bash
curl -i -X PUT -H "Content-Type: application/json" \
  -d '{"nombre":"Ana López","usuario":"ana_lopez","contrasena":"5678","rol":"maestro"}' \
  http://localhost:8081/api/usuarios
```

Eliminar un usuario:

```bash
curl -i -X DELETE http://localhost:8081/api/usuarios/ana_lopez
```

Probar inyección SQL: el nombre se guarda como texto literal, no se interpreta como SQL, y la contraseña no aparece en la respuesta:

```bash
curl -i -X POST -H "Content-Type: application/json" \
  -d "{\"nombre\":\"' OR '1'='1\",\"usuario\":\"prueba_sql\",\"contrasena\":\"1234\",\"rol\":\"alumno\"}" \
  http://localhost:8081/api/usuarios
```

CRUD de alumnos, sin cambios respecto a la actividad anterior:

```bash
curl -i http://localhost:8081/api/alumnos
curl -i -X POST -H "Content-Type: application/json" \
  -d '{"nombre":"Ana","edad":20,"matricula":"A001"}' \
  http://localhost:8081/api/alumnos
curl -i http://localhost:8081/api/alumnos/A001
curl -i -X PUT -H "Content-Type: application/json" \
  -d '{"nombre":"Ana López","edad":21,"matricula":"A001"}' \
  http://localhost:8081/api/alumnos/A001
curl -i -X DELETE http://localhost:8081/api/alumnos/A001
```

Inspeccionar la base de datos:

```bash
sqlite3 data/sistema.db "SELECT usuario, nombre, rol FROM usuarios;"
sqlite3 data/sistema.db "SELECT matricula, nombre, edad FROM alumnos;"
```

Rutas estáticas y de seguridad:

```bash
curl -i http://localhost:8081/
curl -i 'http://localhost:8081/index.html?version=1'
curl -i http://localhost:8081/css/estilos.css
curl -i http://localhost:8081/js/app.js
curl -i http://localhost:8081/no-existe.html
curl --path-as-is -i http://localhost:8081/../servidor.cpp
curl --path-as-is -i 'http://localhost:8081/%2e%2e/servidor.cpp'
curl -i -X POST http://localhost:8081/
```

Validación del JavaScript:

```bash
node --check public/js/*.js
```

## Organización del código

El código se reparte en un archivo de implementación y cuatro encabezados:

- `utilidades.h`: conversiones, decodificación de URL, análisis de JSON y serialización.
- `modelos.h`: jerarquía `Usuario` abstracta con derivadas `Alumno`, `Maestro`, `Administrador`, `Bibliotecario`, y modelo académico `Alumno` para `/api/alumnos`.
- `base_datos.h`: `IBaseDatos`, `BaseDatosSQL` y `BaseDatosEnMemoria` con `unique_ptr<Usuario>`. Es el único encabezado que incluye `<sqlite3.h>`.
- `servidor.h`: `PeticionHTTP`, `RespuestaHTTP` y `Servidor`, con `std::unique_ptr<IBaseDatos>` como atributo.
- `servidor.cpp`: implementación de todas las clases, las pruebas en memoria y `main`.

`Servidor` delega la persistencia a `baseDatos->metodo(...)` y no ejecuta SQL. `BaseDatosSQL` no construye respuestas HTTP. Los modelos no contienen lógica de archivos, SQL ni HTTP. El servidor usa `Usuario*`/`unique_ptr<Usuario>` y llama `obtenerMenu()` sin `switch` por tipo.

## Estructura de carpetas

```text
github/trabajo final/actividad-36/
├── servidor.cpp          # Implementación del servidor web y de las bases de datos
├── utilidades.h
├── modelos.h
├── base_datos.h
├── servidor.h
├── servidor              # Ejecutable generado al compilar (ignorado por Git)
├── public/               # Archivos estáticos servidos por HTTP
├── data/                 # sistema.db se crea automáticamente (ignorado por Git)
├── docs/diseño.md        # Análisis de composición, herencia y SRP
├── .gitignore
└── README.md
```

## Seguridad y deuda técnica

- Las consultas preparadas evitan la inyección SQL; los valores se enlazan con `SQLITE_TRANSIENT`.
- Los errores de SQLite se registran en consola para desarrollo, pero nunca se envían al cliente.
- La ruta solicitada se decodifica y se valida con rutas canónicas para impedir accesos fuera de `public/`.
- En este proyecto académico las contraseñas se almacenan en texto plano para simplificar el ejercicio. En producción habría que guardar un hash con salt (bcrypt, argon2 o PBKDF2) en una clase de autenticación separada. Deuda técnica pendiente.

## Checklist de la Actividad 36

- [x] `Usuario` es abstracta (tiene al menos un método virtual puro).
- [x] `Usuario` tiene destructor virtual.
- [x] `Alumno`, `Maestro`, `Administrador` y `Bibliotecario` heredan y usan `override`.
- [x] Cada derivada implementa `obtenerMenu()`.
- [x] `listarUsuarios()` devuelve `vector<unique_ptr<Usuario>>`.
- [x] El servidor llama `u->obtenerMenu()` sin `if (rol == ...)`.
- [x] Reconstruir desde la BD usa `rol` para decidir el tipo.
- [x] Mini-reto: se añadió `Bibliotecario` con su propio menú.

## Tecnologías usadas

- **C++17**
- **SQLite3**
- **Sockets TCP** de Linux
- **std::filesystem** para resolver y validar rutas
- **JavaScript** y `fetch()` en el cliente

## Pendientes

- Autenticación real en `login.html` con contraseñas hasheadas.
- Gestión de materias.
- Fondo navideño.
