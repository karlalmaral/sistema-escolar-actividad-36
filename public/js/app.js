const tbody = document.querySelector("#tabla-alumnos tbody");
const tablaEstado = document.querySelector("#tabla-estado");
const btnActualizar = document.querySelector("#btn-actualizar");
const resultado = document.querySelector("#resultado-api");
const formulario = document.querySelector("#formulario-registro");
const resultadoFormulario = document.querySelector("#resultado-formulario");
let ultimaPeticion = 0;
let modoEdicion = false;
let matriculaEditando = null;
let btnCancelar = null;

async function cargarAlumnos() {
    if (!tbody) {
        return;
    }

    if (tablaEstado) {
        tablaEstado.textContent = "Cargando...";
    }
    if (btnActualizar) {
        btnActualizar.disabled = true;
    }

    try {
        const respuesta = await fetch("/api/alumnos");
        if (!respuesta.ok) {
            throw new Error("HTTP " + respuesta.status);
        }

        const lista = await respuesta.json();
        renderizarTabla(lista);
        actualizarResumenDesdeServidor(lista);

        if (tablaEstado) {
            tablaEstado.textContent = lista.length + " alumno(s)";
        }
    } catch (error) {
        if (tablaEstado) {
            tablaEstado.textContent = "Error al cargar: " + error.message;
        }
        console.error(error);
    } finally {
        if (btnActualizar) {
            btnActualizar.disabled = false;
        }
    }
}

function renderizarTabla(lista) {
    if (!tbody) {
        return;
    }

    tbody.replaceChildren();

    if (!lista || lista.length === 0) {
        const fila = document.createElement("tr");
        const celda = document.createElement("td");
        celda.colSpan = 4;
        celda.className = "vacio";
        celda.textContent = "Sin alumnos registrados";
        fila.appendChild(celda);
        tbody.appendChild(fila);
        return;
    }

    lista.forEach((alumno) => {
        const fila = document.createElement("tr");
        fila.dataset.matricula = alumno.matricula;

        const celdaMatricula = document.createElement("td");
        celdaMatricula.textContent = alumno.matricula;

        const celdaNombre = document.createElement("td");
        celdaNombre.textContent = alumno.nombre;

        const celdaEdad = document.createElement("td");
        celdaEdad.textContent = alumno.edad;

        const celdaAcciones = document.createElement("td");
        celdaAcciones.className = "acciones";

        const botonEditar = document.createElement("button");
        botonEditar.type = "button";
        botonEditar.textContent = "Editar";
        botonEditar.dataset.accion = "editar";
        botonEditar.dataset.matricula = alumno.matricula;

        const botonEliminar = document.createElement("button");
        botonEliminar.type = "button";
        botonEliminar.textContent = "Eliminar";
        botonEliminar.dataset.accion = "eliminar";
        botonEliminar.dataset.matricula = alumno.matricula;

        celdaAcciones.appendChild(botonEditar);
        celdaAcciones.appendChild(botonEliminar);

        fila.appendChild(celdaMatricula);
        fila.appendChild(celdaNombre);
        fila.appendChild(celdaEdad);
        fila.appendChild(celdaAcciones);
        tbody.appendChild(fila);
    });
}

function actualizarResumenDesdeServidor(lista) {
    const total = document.querySelector("#total-alumnos");
    const promedio = document.querySelector("#promedio-general");
    const ultimo = document.querySelector("#ultimo-alumno");
    if (!total || !promedio || !ultimo) {
        return;
    }

    total.textContent = lista.length;

    if (lista.length === 0) {
        promedio.textContent = "—";
        ultimo.textContent = "—";
        return;
    }

    const sumaEdades = lista.reduce((acumulado, alumno) => acumulado + Number(alumno.edad), 0);
    promedio.textContent = (sumaEdades / lista.length).toFixed(1);
    ultimo.textContent = lista[lista.length - 1].nombre;
}

function mostrarMensajeFormulario(texto, esError) {
    if (!resultadoFormulario) {
        return;
    }

    resultadoFormulario.textContent = texto;
    resultadoFormulario.classList.toggle("error", esError);
}

function mostrarBotonCancelar(visible) {
    if (!formulario) {
        return;
    }

    if (!btnCancelar) {
        btnCancelar = document.querySelector("#btn-cancelar-edicion");

        if (!btnCancelar) {
            btnCancelar = document.createElement("button");
            btnCancelar.type = "button";
            btnCancelar.id = "btn-cancelar-edicion";
            btnCancelar.textContent = "Cancelar";
            btnCancelar.style.marginLeft = "0.5rem";

            const botonEnviar = formulario.querySelector("button[type=submit]");
            if (botonEnviar) {
                botonEnviar.insertAdjacentElement("afterend", btnCancelar);
            } else {
                formulario.appendChild(btnCancelar);
            }

            btnCancelar.addEventListener("click", () => {
                formulario.reset();
                salirModoEdicion();
                if (tablaEstado) {
                    tablaEstado.textContent = "Edición cancelada.";
                }
            });
        }
    }

    btnCancelar.style.display = visible ? "inline-block" : "none";
}

function salirModoEdicion() {
    modoEdicion = false;
    matriculaEditando = null;

    const matriculaInput = document.querySelector("#matricula");
    if (matriculaInput) {
        matriculaInput.readOnly = false;
    }

    const botonEnviar = formulario ? formulario.querySelector("button[type=submit]") : null;
    if (botonEnviar) {
        botonEnviar.textContent = "Registrar";
    }

    mostrarBotonCancelar(false);
}

function editarAlumno(matricula) {
    if (!tbody || !formulario) {
        return;
    }

    const fila = [...tbody.querySelectorAll("tr")].find(
        (tr) => tr.children[0]?.textContent === matricula
    );
    if (!fila) {
        return;
    }

    const nombreInput = document.querySelector("#nombre");
    const edadInput = document.querySelector("#edad");
    const matriculaInput = document.querySelector("#matricula");
    if (!nombreInput || !edadInput || !matriculaInput) {
        return;
    }

    nombreInput.value = fila.children[1].textContent;
    edadInput.value = fila.children[2].textContent;
    matriculaInput.value = matricula;

    const correoInput = document.querySelector("#correo");
    if (correoInput) {
        correoInput.value = "";
    }

    modoEdicion = true;
    matriculaEditando = matricula;

    const botonEnviar = formulario.querySelector("button[type=submit]");
    if (botonEnviar) {
        botonEnviar.textContent = "Guardar cambios";
    }

    matriculaInput.readOnly = true;
    mostrarBotonCancelar(true);
}

async function eliminarAlumno(matricula) {
    if (!confirm("¿Eliminar al alumno con matrícula " + matricula + "?")) {
        return;
    }

    try {
        const respuesta = await fetch("/api/alumnos/" + encodeURIComponent(matricula), {
            method: "DELETE"
        });
        if (!respuesta.ok) {
            throw new Error("HTTP " + respuesta.status);
        }
        await cargarAlumnos();
    } catch (error) {
        console.error(error);
        if (tablaEstado) {
            tablaEstado.textContent = "Error al eliminar: " + error.message;
        }
    }
}

async function consultarApi(boton) {
    const peticionActual = ++ultimaPeticion;
    const endpoint = boton.dataset.endpoint;

    boton.disabled = true;
    if (resultado) {
        resultado.textContent = "Cargando…";
    }

    try {
        const respuesta = await fetch(endpoint, { method: "GET" });
        if (!respuesta.ok) {
            throw new Error("Error: HTTP " + respuesta.status);
        }

        const texto = await respuesta.text();
        if (peticionActual !== ultimaPeticion) {
            return;
        }

        if (resultado) {
            resultado.textContent = texto;
        }
    } catch (error) {
        if (peticionActual !== ultimaPeticion) {
            return;
        }

        if (resultado) {
            resultado.textContent = error.message;
        }
    } finally {
        boton.disabled = false;
    }
}

if (tbody) {
    tbody.addEventListener("click", (evento) => {
        const boton = evento.target.closest("button[data-accion]");
        if (!boton) {
            return;
        }

        const matricula = boton.dataset.matricula;
        const accion = boton.dataset.accion;

        if (accion === "editar") {
            editarAlumno(matricula);
        }
        if (accion === "eliminar") {
            eliminarAlumno(matricula);
        }
    });
}

if (formulario) {
    formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        const datos = {
            nombre: document.querySelector("#nombre").value.trim(),
            edad: Number(document.querySelector("#edad").value),
            matricula: document.querySelector("#matricula").value.trim()
        };

        if (!datos.nombre || !Number.isInteger(datos.edad) || datos.edad <= 0 || !datos.matricula) {
            mostrarMensajeFormulario("Completa nombre, edad y matrícula.", true);
            return;
        }

        const url = modoEdicion
            ? "/api/alumnos/" + encodeURIComponent(matriculaEditando)
            : "/api/alumnos";
        const method = modoEdicion ? "PUT" : "POST";
        const botonEnviar = formulario.querySelector("button[type=submit]");

        if (botonEnviar) {
            botonEnviar.disabled = true;
            botonEnviar.textContent = "Guardando...";
        }
        mostrarMensajeFormulario("Guardando...", false);

        try {
            const respuesta = await fetch(url, {
                method: method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(datos)
            });

            const texto = await respuesta.text();
            if (!respuesta.ok) {
                throw new Error(texto || "HTTP " + respuesta.status);
            }

            mostrarMensajeFormulario("Servidor respondió: " + texto, false);
            salirModoEdicion();
            formulario.reset();
            await cargarAlumnos();
        } catch (error) {
            mostrarMensajeFormulario("Error: " + error.message, true);
        } finally {
            if (botonEnviar) {
                botonEnviar.disabled = false;
                if (modoEdicion) {
                    botonEnviar.textContent = "Guardar cambios";
                }
            }
        }
    });
}

if (btnActualizar) {
    btnActualizar.addEventListener("click", cargarAlumnos);
}

document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-js]").forEach((elemento) => {
        elemento.textContent = "JavaScript cargado correctamente.";
    });

    document.querySelectorAll("[data-endpoint]").forEach((boton) => {
        boton.addEventListener("click", () => consultarApi(boton));
    });
});

if (tbody) {
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", cargarAlumnos);
    } else {
        cargarAlumnos();
    }
}
