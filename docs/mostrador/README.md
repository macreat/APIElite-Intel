# Computador del mostrador

Browsers do not let a web page play sound until someone clicks or types on it.
No page can turn that rule off by itself, so after every restart the console asked for one tap before the speaker could announce orders.
`Consola-Elite.cmd` opens the console with the browser's autoplay rule disabled for that window, so the speaker works from the first second.

## Instalación (una sola vez)

1. Copia `Consola-Elite.cmd` al Escritorio del computador del mostrador.
2. Clic derecho sobre el archivo → **Crear acceso directo**, y renombra el acceso directo a **Consola Élité**.
3. Para que abra sola al prender el computador: presiona `Win + R`, escribe `shell:startup`, Enter, y pega ahí una copia del acceso directo.
4. Ábrelo y entra a la consola con el usuario del mostrador. La sesión queda guardada en esa ventana.
5. Revisa que el altavoz de la consola esté encendido (ícono de parlante en verde).

## Cómo saber que funciona

Cierra la ventana, vuelve a abrir **Consola Élité** y no toques nada.
El aviso "Toca cualquier parte de la consola para que el altavoz pueda sonar" ya no debe aparecer, y el siguiente pedido debe sonar solo.

## Notas

- Usa su propio perfil de navegador (`%LOCALAPPDATA%\EliteConsola`), separado del Chrome de uso diario, para que el ajuste aplique aunque Chrome ya esté abierto.
- Busca Chrome y, si no está instalado, Microsoft Edge.
- Si abres la consola desde el Chrome normal en vez del acceso directo, el navegador vuelve a pedir un toque. Es una regla del navegador, no de la consola.
