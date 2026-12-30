/* perfil-personal.js · «Mi perfil» del personal (pedido de Liber del 15/12/2026): quién entró, con qué perfil y lo que
   ese perfil le permite hacer, sólo para consultar. Se llega desde el nombre en el menú lateral. En la etapa 3 los datos
   y el perfil los da el acceso del SIA (P27). Lo que puede hacer cada perfil sigue la matriz del mapa del trámite
   («Perfiles y lo que puede hacer cada uno») y lo que revisa la base. */
(function () {
  'use strict';
  const global = window;
  const $ = (s, r = document) => r.querySelector(s);
  // Al día con las decisiones del 15/12/2026 (bloque 149): la persona instructora ya no cancela ni entrega credenciales
  // repuestas; la administración del sistema puede hacerlo todo, también cancelar y cargar facturas
  // Completas desde el 30/12/2026 (auditoría 2026-12-29, C5-11): lo mismo que la tabla de permisos de docs/PROCESO-Y-REGLAS.md
  const PUEDE = {
    revision_cotejo: ['Revisar las solicitudes y validarlas con la cita de cotejo documental', 'Atender las citas de cotejo documental: identidad, originales y pago',
      'Cambiar la fecha de una cita antes de su día', 'Corregir un dato que la persona registró mal', 'Cancelar una solicitud, con su causa',
      'Armar los grupos e inscribir a las personas', 'Entregar la credencial y atender las reposiciones', 'Consultar trámites, grupos y acreditaciones'],
    instructor: ['Capturar la asistencia de sus grupos', 'Pasar lista el último día y aplicar el examen'],
    capacitacion: ['Asignar la persona instructora y confirmar los grupos', 'Cambiar la semana de un grupo por confirmar', 'Ajustar, con motivo, el cupo y la hora del examen de un grupo',
      'Subir y publicar el material de estudio', 'Cambiar los horarios y lugares del curso y del examen', 'Consultar los grupos terminados y la configuración'],
    directivo: ['Consultar acreditaciones, trámites, grupos y configuración', 'Cancelar una acreditación, con motivo y fundamento', 'Cancelar una solicitud, con su causa',
      'Cambiar la fecha de una cita antes de su día', 'Reabrir una solicitud que se cerró por error', 'Regresar un cotejo documental o deshacer una entrega registrados por error',
      'Desbloquear una cuenta cuando se aclaró la identidad de la persona'],
    administracion: ['Todo lo que pueden hacer los demás perfiles', 'Cambiar la configuración: horarios, lugares, plazos y cupos de cada curso',
      'Registrar la reducción de cuota del año, los días inhábiles y las fallas del sistema', 'Corregir, juntar y ocultar empresas y carreras en «Catálogos»'],
    facturacion: ['Cargar la factura del pago (PDF y XML) desde su bandeja', 'Quitar una factura cargada por error, mientras la persona no tenga grupo']
  };
  function iniciar() {
    const P = global.APD_PERSONAL;
    const perfil = P.perfilDePrueba();
    const quien = P.quienEs(perfil);
    P.pintaSesion($('[data-sesion-personal]'), 'perfil', perfil);
    $('[data-avatar]').append(P.iconoMenu('usuario'));
    $('[data-nombre]').textContent = quien.nombre;
    $('[data-perfil]').textContent = `Perfil: ${quien.perfil}`;
    const datos = $('[data-datos]');
    [['Nombre', quien.nombre], ['Perfil', quien.perfil], ['Usuario', quien.usuario]].filter(([, v]) => v).forEach(([etq, valor]) => {
      const dt = document.createElement('dt'); dt.className = 'rev-dato-etq'; dt.textContent = etq;
      const dd = document.createElement('dd'); dd.className = 'rev-dato-valor'; dd.textContent = valor;
      datos.append(dt, dd);
    });
    $('[data-puede]').replaceChildren(...(PUEDE[perfil] || PUEDE.revision_cotejo).map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
}());
