#ifndef SERVIDOR_H
#define SERVIDOR_H

#include <atomic>
#include <cstddef>
#include <filesystem>
#include <memory>
#include <netinet/in.h>
#include <string>

#include "base_datos.h"

class PeticionHTTP {
private:
    std::string metodo;
    std::string linea;
    std::string objetivo;
    std::string ruta;
    std::string cabeceras;
    std::string cuerpo;
    size_t finCabeceras;
    size_t inicioCuerpo;
    size_t longitudCuerpo;
    bool tieneLongitud;
    bool longitudValida;

    static std::string extraerMetodo(const std::string &linea);
    static std::string extraerRuta(const std::string &linea);
    static std::string normalizarRuta(std::string objetivo);

public:
    PeticionHTTP();

    bool parsear(const std::string &crudo);
    void establecerCuerpo(const std::string &cuerpo);

    const std::string &obtenerMetodo() const;
    const std::string &obtenerLinea() const;
    const std::string &obtenerObjetivo() const;
    const std::string &obtenerRuta() const;
    const std::string &obtenerCuerpo() const;
    size_t obtenerInicioCuerpo() const;
    size_t obtenerLongitudCuerpo() const;
    bool tieneLongitudCuerpo() const;
    bool longitudCuerpoValida() const;

    bool obtenerCabecera(const std::string &nombre, std::string &valor) const;
    bool esContentTypeJSON() const;
};

class RespuestaHTTP {
private:
    std::string estado;
    std::string tipoMIME;
    std::string contenido;
    std::string cabecerasExtra;

public:
    RespuestaHTTP(std::string estado, std::string tipoMIME, std::string contenido, std::string cabecerasExtra = "");

    std::string serializar() const;
    static RespuestaHTTP json(const std::string &estado, const std::string &contenido);
    static RespuestaHTTP errorJSON(const std::string &estado, const std::string &mensaje);
    static RespuestaHTTP errorHTML(const std::string &estado, const std::string &titulo, const std::string &mensaje);
    static std::string escaparJSON(const std::string &texto);
};

class Servidor {
private:
    int puerto;
    int socketServidor;
    std::string carpetaPublica;
    std::string nombreBaseDatos;
    std::filesystem::path raizPublica;
    std::unique_ptr<IBaseDatos> baseDatos;
    std::atomic<bool> activo{true};

    void preparar();
    bool crearSocket();
    void imprimirInicio() const;

    static bool aceptarCliente(int clienteSocket, const sockaddr_in &direccionCliente);
    void atenderCliente(int clienteSocket);
    bool leerPeticionCompleta(int cliente, std::string &peticion, size_t &finCabeceras) const;
    bool validarPeticion(int cliente, PeticionHTTP &peticion, std::string &peticionCruda) const;
    bool leerCuerpo(int cliente, std::string &peticion, size_t inicioCuerpo, size_t longitudCuerpo) const;
    static void enviarTodo(int cliente, const char *datos, size_t longitud);
    void enviar(int cliente, const RespuestaHTTP &respuesta) const;
    void enviarErrorHTML(int cliente, const std::string &estado, const std::string &titulo, const std::string &mensaje) const;
    void enviarErrorJSON(int cliente, const std::string &estado, const std::string &mensaje) const;

    void enrutar(int cliente, const PeticionHTTP &peticion);
    void procesarGET(int cliente, const PeticionHTTP &peticion);
    void procesarPOST(int cliente, const PeticionHTTP &peticion);
    void procesarPUT(int cliente, const PeticionHTTP &peticion);
    void procesarDELETE(int cliente, const PeticionHTTP &peticion);
    void manejarAPI(int cliente, const PeticionHTTP &peticion);
    void manejarHola(int cliente, const PeticionHTTP &peticion) const;
    void manejarVersion(int cliente, const PeticionHTTP &peticion) const;
    void manejarHora(int cliente, const PeticionHTTP &peticion) const;
    void manejarEstado(int cliente, const PeticionHTTP &peticion) const;
    void manejarAlumnosGET(int cliente, const PeticionHTTP &peticion);
    void manejarAlumnoGET(int cliente, const PeticionHTTP &peticion);
    void manejarAlumnosPOST(int cliente, const PeticionHTTP &peticion);
    void manejarAlumnoPUT(int cliente, const PeticionHTTP &peticion);
    void manejarAlumnoDELETE(int cliente, const PeticionHTTP &peticion);
    void manejarUsuariosGET(int cliente, const PeticionHTTP &peticion);
    void manejarUsuarioGET(int cliente, const PeticionHTTP &peticion);
    void manejarUsuariosPOST(int cliente, const PeticionHTTP &peticion);
    void manejarUsuarioPUT(int cliente, const PeticionHTTP &peticion);
    void manejarUsuarioDELETE(int cliente, const PeticionHTTP &peticion);
    void manejarMenusGET(int cliente, const PeticionHTTP &peticion);
    void servirArchivo(int cliente, const PeticionHTTP &peticion) const;

    static bool leerArchivo(const std::string &ruta, std::string &contenido);
    static std::string obtenerExtension(const std::string &ruta);
    static std::string obtenerMIME(const std::string &extension);
    bool resolverRutaPublica(const std::string &rutaRelativa, std::filesystem::path &rutaResuelta) const;
    static bool obtenerClaveRuta(const std::string &ruta, const std::string &prefijo, std::string &clave, std::string &error);

public:
    Servidor(int puerto, const std::string &carpetaPublica, std::unique_ptr<IBaseDatos> baseDatos,
             std::string nombreBaseDatos);
    ~Servidor();

    void ejecutar();
    void detener();
};

#endif
