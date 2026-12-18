// Plató actual de noche, en interior: un cuarto con ordenadores y un rack.
export default {
  luz: 'interior_frio',
  cielo: { nubes: 3 },
  sala: {
    ancho: 7, fondo: 6, alto: 3, pared: '#3f51b8', suelo: { tipo: 'tablones', color: '#9c7a5a', vertical: false, metros: 1.6 }, techo: '#2c3170',
    zocalo: '#dcd6f0', zocaloAlto: 0.16,
    huecos: [{ pared: 'fondo', x: -1.7, y: 1.0, ancho: 1.4, alto: 1.3 }],
  },
  fondos: [{ tipo: 'ciudad', distancia: 110, alto: 60, base: -16, luces: true, encendidas: 0.5 }],
  marcas: { puesto: [0.55, 0, -1.2], pantalla: [1.62, 1.2, -1.2] },
  piezas: [
    ['ventana', { en: [-1.7, 1.0, -3.125], cortinas: '#c9a227' }],
    ['escritorio', { en: [1.75, 0, -1.2], gira: -90, id: 'mesa' }],
    ['ordenador', { en: [1.8, 0.75, -1.2], gira: -90, pantalla: 'texto', texto: '****', luz: true, fuerza: 1.9, id: 'pc' }],
    ['lampara_flexo', { en: [1.85, 0.75, -0.62], gira: -120 }],
    ['rack', { en: [2.95, 0, -2.55], luz: true, id: 'rack' }],
    ['rack', { en: [2.3, 0, -2.55], semilla: 4 }],
    ['rack', { en: [1.65, 0, -2.55], semilla: 7 }],
    ['estanteria', { en: [-3.0, 0, -2.8] }],
    ['cama', { en: [-2.3, 0, 1.3], gira: 90, color: '#7b5cd6' }],
    ['alfombra', { en: [-0.3, 0.012, 0.1], color: '#2a7fd0', borde: '#f2c230', motivo: '#1c5fa8' }],
    ['cuadro', { en: [0.2, 1.9, -2.99], tipo: 'abstracto' }],
    ['planta', { en: [-0.5, 0, -2.6] }],
    ['papelera', { en: [1.0, 0, -2.5] }],
    ['router', { en: [-3.0, 2.02, -2.8] }],
    ['silla_oficina', { en: [-0.6, 0, -1.2], gira: 60 }],
  ],
};
