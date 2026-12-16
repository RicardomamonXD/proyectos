# Intake: qué preguntar y cómo

Objetivo: conseguir en **un solo mensaje** lo que solo el usuario sabe. Todo lo técnico lo decides tú.

## Antes de preguntar
1. Relee lo que ya dijo en la conversación.
2. Revisa el proyecto: `README`, `.agent/BRIEF.md`, textos e imágenes existentes, `package.json`, etc.
3. Tacha de la lista lo que ya sabes. Si no queda nada, no preguntes: avisa los supuestos y empieza.

## Preguntas tipo

**Página web / landing**
1. ¿Para qué es y a quién va dirigida? (por defecto: negocio local, público general)
2. ¿Qué debe lograr el visitante? (por defecto: contactar o visitar)
3. Estilo: referencias que le gusten, tono, colores o logo existentes (por defecto: limpio y cálido, según el rubro)
4. Contenido: textos, fotos, secciones, idioma(s) (por defecto: copy provisional marcado como tal, español)
5. Funciones especiales: formulario, tienda, blog, 3D, animaciones, login (por defecto: formulario de contacto)
6. ¿Dónde se publicará? Solo para dejarlo preparado; no se despliega sin permiso (por defecto: hosting estático)

**App / herramienta / script**
1. ¿Qué problema resuelve y quién la usa?
2. Entradas y salidas esperadas (un ejemplo real ayuda mucho)
3. ¿Dónde corre? (navegador, Windows, celular, servidor) y si hay un lenguaje preferido
4. Restricciones: datos sensibles, sin internet, presupuesto, plazos

**Servidor MCP**
1. ¿Qué servicio o API conecta y qué acciones debe permitir?
2. ¿Cómo se autentica? (nunca pidas la clave en el chat: variable de entorno o mecanismo seguro)
3. ¿Solo lectura o también escritura?

**Terminar o retomar un proyecto**
1. ¿Qué falta o qué está mal, según él? (por defecto: lo que diga el código, los TODO y la auditoría)
2. ¿Hay algo que no se deba tocar?

## Formato del mensaje (ejemplo)

> Antes de arrancar necesito 4 cosas. Si alguna te da igual, responde "decide tú" y uso lo que propongo entre paréntesis:
> 1. ¿A quién va dirigida la página? (clientes de la zona que buscan el taller)
> 2. ¿Qué quieres que hagan? (escribir por WhatsApp)
> 3. ¿Tienes logo, fotos o colores? (sin logo: uso tipografía y una paleta según el rubro)
> 4. ¿Quieres algo en 3D? (sí: una bici giratoria ligera en la portada, con imagen de respaldo en móviles lentos)

## Después de la respuesta
Escribe en `BRIEF.md` lo que respondió y, por separado, **los supuestos** que tomaste. Si más adelante descubres que un supuesto era clave y no se puede deducir, esa sí es una razón válida para volver a preguntar, en un solo mensaje.
