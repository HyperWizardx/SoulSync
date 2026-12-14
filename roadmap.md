# Organización del estado del usuario

- [x] Separar lectura y migración, perfil y ajustes, misiones e inventario manteniendo la fachada existente.
- [x] Añadir pruebas de traducción del progreso y actualización inmediata del perfil.
- [x] Documentar la separación y verificar pruebas y pantallas con sesión.

# Avatar y misiones AR

- [x] Unificar el personaje de Inicio y Perfil y eliminar el astronauta.
- [x] Diferenciar personajes 3D por arquetipo, con movimiento y acompañamiento durante misiones AR.
- [ ] Verificar selección, controles y presentación en móvil y escritorio.

# Hallazgos de seguridad seleccionados

- [x] Neutralizar fórmulas en CSV y comprobar la redirección ya protegida.
- [x] Restringir escritos según consentimiento actual, versiones de modelos y calendario; verificar permisos.
- [x] Invitaciones impredecibles de gremios: códigos de 16 caracteres con azar criptográfico (migración 0014, autorizado por el equipo; los códigos de 6 letras anteriores dejan de servir).
