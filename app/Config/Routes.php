<?php

use CodeIgniter\Router\RouteCollection;

/** @var RouteCollection $routes */

// Portal publico
$routes->get('/', 'PublicController::index');
$routes->get('/buscar-empleo', 'PublicController::buscarEmpleo');
$routes->get('/vacante/(:segment)', 'PublicController::verVacante/$1');
$routes->post('/vacante/(:num)/reaccion', 'PublicController::reaccionar/$1');
$routes->post('/vacante/(:num)/compartir', 'PublicController::compartir/$1');
$routes->get('/servicios', 'PublicController::buscarServicios');
$routes->get('/servicios/p/(:num)', 'PublicController::verPrestador/$1');
$routes->post('/servicios/(:num)/contacto', 'PublicController::contactarPrestador/$1');
$routes->post('/servicios/(:num)/reporte', 'PublicController::reportarPrestador/$1');
$routes->get('/planes', 'PublicController::planes');
$routes->get('/nosotros', 'PublicController::nosotros');
$routes->get('/politica-privacidad', 'PublicController::privacidad');
$routes->get('/privacidad', 'PublicController::privacidad');
$routes->get('/eliminar-cuenta', 'PublicController::eliminarCuenta');
$routes->post('/eliminar-cuenta', 'PublicController::procesarEliminarCuenta');
$routes->get('/descargar', 'PublicController::descargarApp');
$routes->get('/app', 'PublicController::descargarApp');
$routes->get('/descargar-app', 'PublicController::descargarApp');
$routes->get('/descargar-apk', 'PublicController::descargarApk');
$routes->get('/descargar/apk', 'PublicController::descargarApk');
$routes->get('/descargas/conex-latest.apk', 'PublicController::descargarApk');
$routes->get('/noticias', 'NoticiaController::listar');
$routes->get('/noticias/(:segment)', 'NoticiaController::ver/$1');

// Autenticacion
$routes->get('/login', 'AuthController::login');
$routes->post('/login', 'AuthController::attemptLogin');
$routes->get('/registro', 'AuthController::registro');
$routes->post('/registro', 'AuthController::attemptRegistro');
$routes->get('/logout', 'AuthController::logout');
$routes->get('/auth/google', 'AuthController::googleRedirect');
$routes->get('/auth/google/callback', 'AuthController::googleCallback');
$routes->get('/verificar/(:segment)', 'AuthController::verificar/$1');
$routes->get('/recuperar', 'AuthController::recuperarForm');
$routes->post('/recuperar', 'AuthController::enviarRecuperacion');
$routes->get('/restaurar/(:segment)', 'AuthController::restaurarForm/$1');
$routes->post('/restaurar/(:segment)', 'AuthController::procesarRestaurar/$1');

// Panel candidato
$routes->get('/candidato', 'CandidatoController::index');
$routes->get('/candidato/perfil', 'CandidatoController::perfil');
$routes->post('/candidato/perfil', 'CandidatoController::guardarPerfil');
$routes->post('/candidato/experiencia', 'CandidatoController::guardarExperiencia');
$routes->post('/candidato/educacion', 'CandidatoController::guardarEducacion');
$routes->post('/candidato/habilidades', 'CandidatoController::guardarHabilidades');
$routes->post('/candidato/idiomas', 'CandidatoController::guardarIdiomas');
$routes->post('/candidato/cv/upload', 'CandidatoController::subirCV');
$routes->post('/candidato/cv/eliminar', 'CandidatoController::eliminarCV');
$routes->post('/candidato/cv/analizar', 'CandidatoController::analizarCV');
$routes->post('/candidato/cv/aplicar', 'CandidatoController::aplicarAnalisis');
$routes->get('/candidato/cv/analisis/(:num)', 'CandidatoController::obtenerAnalisis/$1');
$routes->get('/candidato/postulaciones', 'CandidatoController::postulaciones');
$routes->get('/candidato/buscar-empleo', 'CandidatoController::buscarEmpleo');
$routes->get('/candidato/vacante/(:any)', 'CandidatoController::verVacante/$1');
$routes->get('/candidato/servicios', 'CandidatoController::misServicios');
$routes->post('/candidato/servicios/config', 'CandidatoController::configurarServicios');
$routes->post('/candidato/servicios/guardar', 'CandidatoController::guardarServicio');
$routes->post('/candidato/servicios/estado/(:num)', 'CandidatoController::estadoServicio/$1');
$routes->post('/candidato/servicios/eliminar/(:num)', 'CandidatoController::eliminarServicio/$1');
$routes->get('/candidato/solicitudes', 'CandidatoController::solicitudesServicio');
$routes->post('/candidato/solicitudes/(:num)', 'CandidatoController::responderSolicitud/$1');
$routes->post('/candidato/postularse/(:num)', 'CandidatoController::postularse/$1');
// Mensajeria interna web (paridad con la app: srv_contacto + srv_contacto_mensaje)
$routes->get('/chat/(:num)', 'ChatController::ver/$1');
$routes->get('/chat/(:num)/mensajes', 'ChatController::mensajesJson/$1');
$routes->post('/chat/(:num)/mensaje', 'ChatController::enviar/$1');
$routes->post('/chat/(:num)/finalizar', 'ChatController::finalizar/$1');
$routes->get('/empresa/chat', 'ChatController::index');
$routes->post('/empresa/chat/iniciar/(:num)', 'ChatController::iniciarPostulante/$1');
$routes->get('/candidato/mensajes', 'ChatController::index');
$routes->get('/notificaciones', 'NotificacionesController::index');
$routes->post('/notificaciones/leer', 'NotificacionesController::leer');

$routes->get('/candidato/info', 'CandidatoController::info');
$routes->get('/candidato/planes', 'CandidatoController::planes');
$routes->post('/candidato/subir-documento', 'CandidatoController::subirDocumento');

// Panel empresa
$routes->get('/empresa', 'EmpresaController::index');
$routes->get('/empresa/vacantes', 'EmpresaController::vacantes');
$routes->get('/empresa/vacante/ver/(:num)', 'EmpresaController::verVacante/$1');
$routes->get('/empresa/vacante/crear', 'EmpresaController::crearVacante');
$routes->post('/empresa/vacante/crear', 'EmpresaController::guardarVacante');
$routes->post('/empresa/vacante/sugerir', 'EmpresaController::sugerirVacante');
$routes->get('/empresa/vacante/cerrar/(:num)', 'EmpresaController::cerrarVacante/$1');
$routes->get('/empresa/postulantes', 'EmpresaController::postulantes');
$routes->get('/empresa/postulante/ver/(:num)', 'EmpresaController::verPostulante/$1');
$routes->post('/empresa/postulante/estado/(:num)', 'EmpresaController::cambiarEstadoPostulante/$1');
$routes->get('/empresa/cv/(:num)', 'EmpresaController::descargarCv/$1');
$routes->get('/empresa/perfil', 'EmpresaController::perfil');
$routes->post('/empresa/perfil', 'EmpresaController::guardarPerfil');
$routes->get('/empresa/atencion', 'EmpresaController::atencionCliente');
$routes->post('/empresa/atencion/guardar', 'EmpresaController::guardarIncidencia');
$routes->get('/empresa/encuestas', 'EmpresaController::encuestas');
$routes->get('/empresa/encuestas/form/(:num)', 'EmpresaController::obtenerEncuestaForm/$1');
$routes->post('/empresa/encuestas/guardar/(:num)', 'EmpresaController::guardarEncuesta/$1');
$routes->get('/empresa/info', 'EmpresaController::info');
$routes->get('/empresa/planes', 'EmpresaController::planes');

// Preflight CORS para la API (el WebView de Capacitor envia OPTIONS)
$routes->options('api/(:any)', function () {
    return service('response')->setStatusCode(204);
});

// ============================================
// API REST v1 (app Ionic)
// ============================================
// Auth publica (rate limit estricto anti fuerza bruta)
$routes->post('api/login', 'Api\AuthController::login', ['filter' => 'apiRate:5,60']);
$routes->post('api/register', 'Api\AuthController::register', ['filter' => 'apiRate:5,60']);
$routes->post('api/auth/google', 'Api\AuthController::googleLogin', ['filter' => 'apiRate:10,60']);
$routes->post('api/auth/recuperar', 'Api\AuthController::recuperar', ['filter' => 'apiRate:5,60']);
$routes->post('api/auth/restaurar-password', 'Api\AuthController::restaurarPassword', ['filter' => 'apiRate:8,60']);

// Rutas autenticadas con Bearer token (120 req/min por IP+endpoint)
$routes->group('api', ['filter' => ['apiAuth', 'apiRate:120,60']], function ($routes) {
    $routes->post('logout', 'Api\AuthController::logout');
    $routes->get('me', 'Api\AuthController::me');
    $routes->post('auth/reenviar-verificacion', 'Api\AuthController::reenviarVerificacion');
    $routes->post('auth/verificar-email', 'Api\AuthController::verificarEmail');
    $routes->post('usuario/eliminar-cuenta', 'Api\AuthController::eliminarCuenta');

    // CV descarga (candidato dueno o empresa con postulacion)
    $routes->get('cv/(:num)', 'Api\CvController::descargar/$1');
    $routes->post('admin/usuarios/(:num)/reset-password', 'Api\AuthController::adminResetPassword/$1');

    // Vacantes (ambos roles)
    $routes->get('vacantes', 'Api\VacanteController::index');
    $routes->get('vacantes/meta/filtros', 'Api\VacanteController::filtros');

    // Servicios (directorio publico de prestadores)
    $routes->get('servicios', 'Api\ServicioController::index');
    $routes->get('servicios/(:num)', 'Api\ServicioController::show/$1');
    $routes->post('servicios/(:num)/contacto', 'Api\ServicioController::contactar/$1');
    $routes->post('vacantes/(:num)/reaccion', 'Api\VacanteController::reaccionar/$1');
    $routes->post('vacantes/(:num)/compartir', 'Api\VacanteController::compartir/$1');
    $routes->get('vacantes/(:segment)', 'Api\VacanteController::show/$1');

    // Candidato
    $routes->get('candidato/perfil', 'Api\CandidatoController::perfil');
    $routes->post('candidato/perfil', 'Api\CandidatoController::actualizarPerfil');
    $routes->post('candidato/avatar', 'Api\CandidatoController::subirAvatar');
    $routes->get('candidato/dashboard', 'Api\CandidatoController::dashboard');
    $routes->post('candidato/disponibilidad', 'Api\CandidatoController::disponibilidad');
    $routes->get('candidato/cvs', 'Api\CandidatoController::cvs');
    $routes->post('candidato/cv', 'Api\CandidatoController::subirCv');
    $routes->delete('candidato/cv/(:num)', 'Api\CandidatoController::eliminarCv/$1');
    $routes->post('candidato/cv/(:num)/eliminar', 'Api\CandidatoController::eliminarCv/$1');
    $routes->post('candidato/habilidades', 'Api\CandidatoController::guardarHabilidades');
    $routes->post('candidato/experiencia', 'Api\CandidatoController::guardarExperiencia');
    $routes->delete('candidato/experiencia/(:num)', 'Api\CandidatoController::eliminarExperiencia/$1');
    $routes->post('candidato/experiencia/(:num)/eliminar', 'Api\CandidatoController::eliminarExperiencia/$1');
    $routes->post('candidato/educacion', 'Api\CandidatoController::guardarEducacion');
    $routes->delete('candidato/educacion/(:num)', 'Api\CandidatoController::eliminarEducacion/$1');
    $routes->post('candidato/educacion/(:num)/eliminar', 'Api\CandidatoController::eliminarEducacion/$1');
    $routes->post('candidato/idiomas', 'Api\CandidatoController::guardarIdiomas');
    $routes->post('candidato/servicios', 'Api\CandidatoController::guardarServicio');
    $routes->post('candidato/servicios/guardar', 'Api\CandidatoController::guardarServicio');
    $routes->delete('candidato/servicios/(:num)', 'Api\CandidatoController::eliminarServicio/$1');
    $routes->post('candidato/servicios/(:num)/eliminar', 'Api\CandidatoController::eliminarServicio/$1');
    $routes->get('candidato/solicitudes', 'Api\CandidatoController::solicitudes');
    $routes->get('candidato/solicitudes/(:num)', 'Api\CandidatoController::solicitudDetalle/$1');
    $routes->post('candidato/solicitudes/(:num)', 'Api\CandidatoController::responderSolicitud/$1');
    $routes->get('candidato/postulaciones', 'Api\CandidatoController::postulaciones');
    $routes->post('candidato/postularse/(:num)', 'Api\CandidatoController::postularse/$1');
    $routes->post('candidato/iniciar-chat-empresa', 'Api\CandidatoController::iniciarChatEmpresa');

    // Empresa
    $routes->get('empresa/perfil', 'Api\EmpresaController::perfil');
    $routes->post('empresa/perfil', 'Api\EmpresaController::actualizarPerfil');
    $routes->get('empresa/vacantes', 'Api\EmpresaController::vacantes');
    $routes->get('empresa/vacantes/(:num)', 'Api\EmpresaController::vacanteDetalle/$1');
    $routes->post('empresa/vacantes', 'Api\EmpresaController::crearVacante');
    $routes->put('empresa/vacantes/(:num)', 'Api\EmpresaController::actualizarVacante/$1');
    $routes->post('empresa/vacantes/(:num)', 'Api\EmpresaController::actualizarVacante/$1');
    $routes->delete('empresa/vacantes/(:num)', 'Api\EmpresaController::eliminarVacante/$1');
    $routes->get('empresa/vacantes/(:num)/postulaciones', 'Api\EmpresaController::postulaciones/$1');
    $routes->get('empresa/postulantes', 'Api\EmpresaController::todosPostulantes');
    $routes->post('empresa/postulaciones/(:num)/estado', 'Api\EmpresaController::cambiarEstadoPostulacion/$1');
    $routes->post('empresa/iniciar-chat-postulante', 'Api\EmpresaController::iniciarChatPostulante');

    // Notificaciones y Push FCM
    $routes->get('notificaciones', 'Api\AuthController::notificaciones');
    $routes->post('notificaciones/leer', 'Api\AuthController::leerNotificaciones');
    $routes->post('notificaciones/device-token', 'Api\AuthController::registrarDeviceToken');
    $routes->delete('notificaciones/device-token', 'Api\AuthController::eliminarDeviceToken');
    $routes->post('notificaciones/device-token/eliminar', 'Api\AuthController::eliminarDeviceToken');
});

// Panel admin
$routes->get('/admin', 'AdminController::index');
$routes->get('/admin/usuarios', 'AdminController::usuarios');
$routes->get('/admin/usuarios/crear', 'AdminController::crearUsuario');
$routes->post('/admin/usuarios/crear', 'AdminController::guardarUsuario');
$routes->post('/admin/usuarios/asignar-lead/(:num)', 'AdminController::asignarLead/$1');
$routes->get('/admin/usuarios/perfil/(:num)', 'AdminController::perfilUsuario/$1');
$routes->get('/admin/usuarios/api-detalle/(:num)', 'AdminController::apiDetalleUsuario/$1');
$routes->post('/admin/usuarios/reset-password/(:num)', 'AdminController::resetPassword/$1');
$routes->get('/admin/vacantes', 'AdminController::vacantes');
$routes->get('/admin/vacantes/crear', 'AdminController::crearVacante');
$routes->post('/admin/vacantes/guardar', 'AdminController::guardarVacante');
$routes->get('/admin/vacantes/editar/(:num)', 'AdminController::editarVacante/$1');
$routes->post('/admin/vacantes/actualizar/(:num)', 'AdminController::actualizarVacante/$1');
$routes->post('/admin/vacantes/estado/(:num)', 'AdminController::cambiarEstadoVacante/$1');
$routes->get('/admin/postulantes', 'AdminController::postulantes');
$routes->get('/admin/postulantes/ver/(:num)', 'AdminController::verificarPostulante/$1');
$routes->get('/admin/postulantes/perfil/(:num)', 'AdminController::perfilPostulante/$1');
$routes->post('/admin/proceso/iniciar', 'AdminController::iniciarProceso');
$routes->post('/admin/proceso/avanzar', 'AdminController::avanzarPaso');
$routes->post('/admin/proceso/retroceder', 'AdminController::retrocederPaso');
$routes->post('/admin/proceso/evaluacion', 'AdminController::guardarEvaluacion');
$routes->post('/admin/proceso/recalcular', 'AdminController::recalcularEvaluacion');
$routes->post('/admin/proceso/presentar', 'AdminController::asignarPresentacion');
$routes->post('/admin/documentos/subir', 'AdminController::subirDocumento');
$routes->post('/admin/documentos/verificar/(:num)', 'AdminController::verificarDocumento/$1');
$routes->get('/admin/info', 'AdminController::info');
$routes->get('/admin/config', 'AdminController::config');
$routes->post('/admin/config/empresa', 'AdminController::guardarConfigEmpresa');
$routes->post('/admin/config/ia', 'AdminController::guardarIaModelo');
$routes->get('/admin/config/ia/eliminar/(:num)', 'AdminController::eliminarIaModelo/$1');
$routes->get('/admin/noticias', 'NoticiaController::adminListar');
$routes->get('/admin/noticias/crear', 'NoticiaController::adminCrear');
$routes->post('/admin/noticias/guardar', 'NoticiaController::adminGuardar');
$routes->get('/admin/noticias/editar/(:num)', 'NoticiaController::adminEditar/$1');
$routes->post('/admin/noticias/actualizar/(:num)', 'NoticiaController::adminActualizar/$1');
$routes->get('/admin/noticias/eliminar/(:num)', 'NoticiaController::adminEliminar/$1');

// CRM
$routes->get('/admin/crm', 'CrmController::pipeline');
$routes->post('/admin/crm/crear', 'CrmController::crearLead');
$routes->get('/admin/crm/lead/(:num)', 'CrmController::detalleLead/$1');
$routes->post('/admin/crm/actualizar/(:num)', 'CrmController::actualizarLead/$1');
$routes->post('/admin/crm/cambiar-estado/(:num)', 'CrmController::cambiarEstadoLead/$1');
$routes->post('/admin/crm/seguimiento/(:num)', 'CrmController::agregarSeguimiento/$1');
$routes->post('/admin/crm/servicio/(:num)', 'CrmController::agregarServicio/$1');
$routes->post('/admin/crm/convertir/(:num)', 'CrmController::convertirLead/$1');

// Portal de Agentes / Asesores
$routes->get('/agente', 'AgenteController::index');
$routes->get('/agente/captar', 'AgenteController::captar');
$routes->post('/agente/captar/guardar', 'AgenteController::guardarLead');
$routes->get('/agente/verificacion', 'AgenteController::verificacion');
$routes->get('/agente/registro-campo', 'AgenteController::registroCampo');
$routes->post('/agente/registro-campo/guardar', 'AgenteController::guardarCandidatoCampo');
$routes->get('/agente/prestadores', 'AgenteController::prestadores');
$routes->post('/agente/prestadores/verificar/(:num)', 'AgenteController::verificarPrestador/$1');
